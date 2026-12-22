import {
  BrowserProvider,
  Contract,
  getAddress,
  formatEther,
  type Eip1193Provider,
  type JsonRpcSigner,
} from 'ethers';
import {
  abi,
  contractAddress,
  network,
  proof,
  sealBinding,
  validCid,
  isId,
  identifier,
  unique,
  digestText,
  checkTime,
  type Letter,
  type Item,
  members,
} from './shared';
import { lock, unlock } from './box';

export type Session = {
  user: string;
  signer: JsonRpcSigner;
  vault: Contract;
  provider: BrowserProvider;
};
export const wallet = () =>
  (
    window as Window & {
      ethereum?: Eip1193Provider & {
        on?: (name: string, handler: () => void) => void;
        removeListener?: (name: string, handler: () => void) => void;
      };
    }
  ).ethereum;
export async function connect(): Promise<Session> {
  if (!contractAddress)
    throw Error('Sepolia 계약 주소가 설정되지 않았습니다. 체험 모드를 이용해 주세요.');
  const w = wallet();
  if (!w) throw Error('MetaMask가 필요합니다.');
  if (Number(await w.request({ method: 'eth_chainId' })) !== network) {
    const chainId = '0x' + network.toString(16);
    try {
      await w.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
    } catch (e) {
      if ((e as { code: number }).code !== 4902)
        throw Error('MetaMask에서 Ethereum Sepolia를 선택해 주세요.');
      await w.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId,
            chainName: 'Sepolia',
            nativeCurrency: { name: 'Sepolia ETH', symbol: 'ETH', decimals: 18 },
            rpcUrls: ['https://ethereum-sepolia-rpc.publicnode.com'],
            blockExplorerUrls: ['https://sepolia.etherscan.io'],
          },
        ],
      });
    }
    if (Number(await w.request({ method: 'eth_chainId' })) !== network)
      throw Error('Sepolia로 전환해 주세요.');
  }
  await w.request({ method: 'eth_requestAccounts' });
  const provider = new BrowserProvider(w);
  if ((await provider.getCode(contractAddress)) === '0x')
    throw Error('해당 주소에 배포된 계약이 없습니다.');
  const signer = await provider.getSigner();
  const vault = new Contract(contractAddress, abi, signer);
  try {
    await vault.readers('0x' + '00'.repeat(32));
  } catch {
    throw Error('공동 열람을 지원하는 0.4 계약 주소를 확인해 주세요.');
  }
  return {
    user: await signer.getAddress(),
    signer,
    provider,
    vault,
  };
}
export async function balance(s: Session) {
  return formatEther(await s.provider.getBalance(s.user));
}
export async function checkGas(s: Session, gas: bigint) {
  const [fees, funds] = await Promise.all([s.provider.getFeeData(), s.provider.getBalance(s.user)]);
  const rate = fees.maxFeePerGas ?? fees.gasPrice;
  if (!rate || gas <= 0n) throw Error('가스비를 조회하지 못했어요.');
  if (funds < gas * rate)
    throw Error('Sepolia ETH가 부족합니다. 예상 비용 상한은 ' + formatEther(gas * rate) + ' ETH입니다.');
}
async function chainNow(s: Session) {
  const latest = await s.provider.getBlock('latest');
  if (!latest || (await s.provider.getNetwork()).chainId !== BigInt(network))
    throw Error('Sepolia 연결을 확인해 주세요.');
  return latest.timestamp;
}
// Bound RPC work per interaction even when another wallet has sent many capsules.
export async function inbox(s: Session, before?: number) {
  await chainNow(s);
  const count = before ?? Number(await s.vault.count(s.user));
  if (!Number.isSafeInteger(count) || count < 0) throw Error('잘못된 보관함 크기예요.');
  const out: Item[] = [];
  const remaining = Math.max(0, count - 24);
  for (let i = count - 1; i >= remaining; i -= 6) {
    const rows = await Promise.all(
      Array.from({ length: Math.min(i - remaining + 1, 6) }, async (_, j) => {
        const id = await s.vault.idAt(s.user, i - j);
        const [c, guests, opened] = await Promise.all([
          s.vault.capsules(id),
          s.vault.readers(id),
          s.vault.openedBy(id, s.user),
        ]);
        return {
          id,
          author: c.author,
          recipient: c.recipient,
          unlockAt: Number(c.unlockAt),
          damaged: BigInt(c.unlockAt) > 253402300799n || !validCid(c.cid),
          shared: guests.length ? Array.from<string>(guests) : undefined,
          openedAt: Number(guests.length ? opened : c.openedAt),
          cid: c.cid,
          digest: c.digest,
        };
      }),
    );
    out.push(...rows);
  }
  return { items: out, remaining };
}
async function call(
  op: 'seal' | 'open' | 'notify',
  id: string,
  binding: string,
  session: Session,
  extra: object = {},
) {
  const intent = { op, id, binding, user: session.user };
  async function post(path: string, body: object, detached?: object) {
    const resp = await fetch('/api/vault/' + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(detached ? { 'X-ChronoVault-Proof': JSON.stringify(detached) } : {}),
      },
      body: JSON.stringify(body),
      cache: 'no-store',
      redirect: 'error',
      credentials: 'omit',
      signal: AbortSignal.timeout(85000),
    });
    if (!resp.ok)
      throw Error('중계 요청이 거절됐어요. 등록된 지갑과 네트워크, 서명 유효 시간을 확인해 주세요.');
    return resp.json();
  }
  const { nonce, when } = await post('challenge', intent);
  if (!isId(nonce) || !Number.isSafeInteger(when)) throw Error('Challenge');
  const signature = await session.signer.signMessage(
    proof(op, id, binding, { nonce, when }, location.origin),
  );
  await chainNow(session);
  const signed = { ...intent, nonce, when, signature };
  return op === 'seal' ? post(op, extra, signed) : post(op, { ...signed, ...extra });
}
export async function send(
  s: Session,
  l: Letter,
  recipient: string,
  time: number,
  step: (v: string) => void,
  guests?: string[],
) {
  const shared = guests === undefined ? undefined : members(s.user, guests);
  if (shared && recipient !== s.user) throw Error('작성자 지갑을 확인해주세요.');
  if ((await s.provider.getBalance(s.user)) === 0n)
    throw Error('Sepolia ETH 잔액을 충전한 후 다시 시도하세요.');
  const salt = unique(),
    id = identifier(s.user, salt);
  const addr = getAddress(recipient);
  checkTime(time, await chainNow(s), true);
  step('업로드 서명 대기 · Lit 키 보호와 IPFS 저장');
  const { box, key } = await lock(id, l);
  const { cid, digest } = await call('seal', id, sealBinding(box, key, addr, time, shared), s, {
    salt,
    box,
    key,
    recipient: addr,
    shared,
    unlockAt: time,
  });
  if (!validCid(cid) || !isId(digest)) throw Error('Invalid envelope');
  step('Sepolia 봉인 거래를 확인해 주세요.');
  checkTime(time, await chainNow(s), true);
  const method = shared ? s.vault.createSharedCapsule : s.vault.createCapsule;
  const args = [salt, shared ?? addr, time, digest, cid];
  await checkGas(s, await method.estimateGas(...args));
  const tx = await method(...args);
  step('봉인 거래가 블록에 기록되기를 기다리고 있어요.');
  if (!(await tx.wait(1, 120000))) throw Error('거래 내역을 확인한 후 다시 시도해 주세요.');
  return { id, hash: tx.hash as string };
}
export async function requestReminder(s: Session, id: string, unlockAt: number, address: string) {
  const mailHash = digestText(address.trim().toLowerCase());
  const result = await call('notify', id, digestText(JSON.stringify([mailHash, unlockAt])), s, {
    mailHash,
    unlockAt,
  });
  if (!result.queued) throw Error('알림 예약 실패');
}
export async function receive(s: Session, i: Item, step: (v: string) => void) {
  await chainNow(s);
  if (!(await s.vault.canUnlock(i.id, s.user))) throw Error('개봉 시각과 수신 지갑을 확인해 주세요.');
  const c = await s.vault.capsules(i.id);
  if (!Number(await s.vault.openedBy(i.id, s.user))) {
    step('개봉 요청을 Sepolia에 기록합니다. 지갑에서 승인해 주세요.');
    await checkGas(s, await s.vault.revealCapsule.estimateGas(i.id));
    const tx = await s.vault.revealCapsule(i.id);
    if (!(await tx.wait(1, 120000))) throw Error('거래 내역을 확인한 후 다시 시도해 주세요.');
  }
  step('지갑 서명 후 저장된 편지를 확인합니다.');
  const { data, key } = await call('open', i.id, c.digest, s);
  if (digestText(data) !== c.digest) throw Error('내용이 원본과 다릅니다.');
  const saved = JSON.parse(data);
  if (saved.id !== i.id || saved.v !== 1) throw Error('캡슐 정보가 올바르지 않습니다.');
  return unlock(i.id, saved.box, key);
}
