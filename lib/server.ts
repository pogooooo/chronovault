import {
  getAddress,
  verifyMessage,
  isAddress,
  JsonRpcProvider,
  Contract,
  FetchRequest,
  ZeroAddress,
} from 'ethers';
import {
  abi,
  proof,
  network,
  contractAddress,
  digestText,
  epoch,
  identifier,
  isId,
  unique,
  validCid,
  sealBinding,
  checkTime,
  type Challenge,
  members,
} from './shared';
import { MAX_BOX } from './attachments';
import { enqueue } from './reminders';
import { actionSource } from '../lit/action.cjs';

export const json = (o: unknown, status = 200) =>
  Response.json(o, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    },
  });
export function permitted(user: string) {
  return (process.env.ALLOWED_WALLETS || '')
    .split(',')
    .some((x) => x.trim().toLowerCase() === user.toLowerCase());
}
type Operation = 'seal' | 'open' | 'notify';
type Intent = { id: string; binding: string; user: string; op: Operation };
type Proof = Intent & Challenge & { signature: string };
type SealInput = Proof & {
  salt: string;
  key: string;
  box: { iv: string; data: string };
  recipient: string;
  shared?: string[];
  unlockAt: number;
};
const pending = new Map<string, Intent & { when: number }>();
const usage = new Map<string, { at: number; count: number }>();
const origin = () => {
  const url = new URL(process.env.APP_ORIGIN || '');
  if (
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw Error('Origin');
  return url.origin;
};
// This bounded registry belongs to one relay process. A restart fails outstanding requests closed.
export function challenge(input: Intent): Challenge {
  const { op, id, binding, user } = input;
  if (
    contractAddress === ZeroAddress ||
    !isAddress(contractAddress) ||
    !isId(id) ||
    !isId(binding) ||
    !['open', 'seal', 'notify'].includes(op) ||
    typeof user !== 'string' ||
    !isAddress(user) ||
    !permitted(user)
  )
    throw Error('Intent');
  origin();
  const when = epoch();
  for (const [token, row] of pending) if (when - row.when > 150) pending.delete(token);
  if (pending.size >= 512) throw Error('Too many challenges');
  const nonce = unique();
  pending.set(nonce, { op, id, binding, user: getAddress(user), when });
  return { nonce, when };
}
export function authenticate(b: Proof, op: Operation) {
  const row = pending.get(b.nonce);
  if (
    !row ||
    b.op !== op ||
    row.op !== op ||
    row.id !== b.id ||
    row.binding !== b.binding ||
    row.when !== b.when ||
    row.user !== b.user ||
    b.when > epoch() + 5 ||
    epoch() - b.when > 150 ||
    typeof b.signature !== 'string' ||
    !/^0x[a-fA-F0-9]{130}$/.test(b.signature)
  )
    throw Error('Invalid challenge');
  const user = verifyMessage(proof(op, b.id, b.binding, b, origin()), b.signature);
  if (user !== row.user || !permitted(user)) throw Error('Account not allowed');
  pending.delete(b.nonce);
  const now = epoch();
  let budget = usage.get(user);
  if (!budget || now - budget.at >= 60) {
    budget = { at: now, count: 0 };
    usage.set(user, budget);
  }
  if (++budget.count > 12) throw Error('Request limit');
  return user;
}
export async function bodyOf(request: Request, limit: number) {
  if (
    !process.env.APP_ORIGIN ||
    request.headers.get('origin') !== origin() ||
    request.headers.has('content-encoding') ||
    Number(request.headers.get('content-length')) > limit ||
    request.headers.get('content-type') !== 'application/json' ||
    !request.body
  )
    throw Error('Origin');
  return JSON.parse(await limited(request.body, limit));
}
async function limited(stream: ReadableStream<Uint8Array> | null, limit: number) {
  if (!stream) throw Error('Empty response');
  const reader = stream.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      throw Error('Size');
    }
    chunks.push(Buffer.from(value));
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
}
export async function runLit(op: 'seal' | 'open', b: Proof, secret: unknown) {
  const apiKey = process.env.LIT_USAGE_KEY;
  if (!apiKey || !process.env.LIT_PKP_ID) throw Error('Configure Lit');
  // Load exact action bytes outside the bundler. Minifying main() changes the allowed CID.

  const code = actionSource(
    contractAddress,
    process.env.LIT_PKP_ID,
    process.env.LIT_PUBLIC_RPC || 'https://ethereum-sepolia-rpc.publicnode.com',
  );
  const res = await fetch('https://api2.chipotle.litprotocol.com/core/v1/lit_action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey, 'X-Privacy-Mode': 'true' },
    body: JSON.stringify({
      code,
      js_params: {
        op,
        nonce: b.nonce,
        id: b.id,
        binding: b.binding,
        when: b.when,
        signature: b.signature,
        secret,
      },
    }),
    signal: AbortSignal.timeout(30000),
    cache: 'no-store',
    redirect: 'error',
  });
  if (!res.ok) throw Error('Lit unavailable');
  const result = JSON.parse(await limited(res.body, 65536));
  if (result.has_error || !result.response) throw Error('Lit rejected');
  return typeof result.response === 'string' ? JSON.parse(result.response) : result.response;
}
// Verify a small detached proof before buffering a large, encrypted attachment.
let inflight = 0;
export async function upload(req: Request) {
  const header = req.headers.get('x-chronovault-proof');
  if (!header) return seal(await bodyOf(req, 2100000));
  if (header.length > 1800 || req.headers.get('origin') !== origin() || inflight >= 2)
    throw Error('Request refused');
  const { op, nonce, when, user, signature, id, binding } = JSON.parse(header);
  const proof = { op, nonce, when, user, signature, id, binding };
  const verified = authenticate(proof, 'seal');
  inflight++;
  try {
    const body = await bodyOf(req, MAX_BOX + 8192);
    return await pin({ ...body, ...proof }, verified);
  } finally {
    inflight--;
  }
}
export async function seal(b: SealInput) {
  return pin(b, authenticate(b, 'seal'));
}
async function pin(b: SealInput, user: string) {
  const shared = b.shared === undefined ? undefined : members(user, b.shared);
  if (shared && (b.recipient !== user || shared.some((a) => !permitted(a))))
    throw Error('Shared addresses');

  if (
    typeof b.salt !== 'string' ||
    typeof b.key !== 'string' ||
    typeof b.box?.iv !== 'string' ||
    !/^0x[a-f0-9]{64}$/.test(b.salt) ||
    identifier(user, b.salt) !== b.id ||
    !/^([A-Za-z0-9+/]{43}=)$/.test(b.key) ||
    !/^[A-Za-z0-9+/]{16}$/.test(b.box?.iv) ||
    typeof b.box?.data !== 'string' ||
    !/^[A-Za-z0-9+/]{16,}={0,2}$/.test(b.box.data)
  )
    throw Error('Shape');
  checkTime(b.unlockAt, epoch(), true);
  if (
    typeof b.recipient !== 'string' ||
    !isAddress(b.recipient) ||
    b.recipient === ZeroAddress ||
    !permitted(b.recipient) ||
    Buffer.from(b.key, 'base64').toString('base64') !== b.key ||
    b.box.data.length > MAX_BOX ||
    Buffer.from(b.box.data, 'base64').toString('base64') !== b.box.data
  )
    throw Error('Invalid seal');
  const box = { iv: b.box.iv, data: b.box.data };
  if (sealBinding(box, b.key, b.recipient, b.unlockAt, shared) !== b.binding || !process.env.PINATA_JWT)
    throw Error('Cannot seal');
  const { wrapped } = await runLit('seal', b, b.key);
  if (!wrapped || JSON.stringify(wrapped).includes(b.key) || JSON.stringify(wrapped).length > 32000)
    throw Error('Missing key envelope');
  const data = JSON.stringify({ v: 1, id: b.id, box, wrapped, shared });
  const form = new FormData();
  form.append('network', 'public');
  form.append('file', new Blob([data], { type: 'application/octet-stream' }), 'capsule.bin');
  const res = await fetch('https://uploads.pinata.cloud/v3/files', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.PINATA_JWT },
    body: form,
    signal: AbortSignal.timeout(30000),
    redirect: 'error',
  });
  if (!res.ok) throw Error('IPFS unavailable');
  const cid = JSON.parse(await limited(res.body, 32000)).data?.cid;
  if (!validCid(cid)) throw Error('Expected CIDv1');
  return { cid, digest: digestText(data) };
}
export async function checkAuthor(id: string, user: string, unlockAt: number, due: boolean) {
  if (
    !permitted(user) ||
    !isId(id) ||
    !Number.isSafeInteger(unlockAt) ||
    !process.env.SEPOLIA_RPC_URL?.startsWith('https://')
  )
    return false;
  const rpc = new FetchRequest(process.env.SEPOLIA_RPC_URL);
  rpc.timeout = 12000;
  const provider = new JsonRpcProvider(rpc);
  try {
    if ((await provider.getNetwork()).chainId !== BigInt(network)) return false;
    const contract = new Contract(contractAddress, abi, provider);
    const c = await contract.capsules(id);
    if (c.author !== user || Number(c.unlockAt) !== unlockAt) return false;
    return !due || Number((await provider.getBlock('latest'))?.timestamp) >= unlockAt;
  } finally {
    provider.destroy();
  }
}
export async function notifyAuthor(b: Proof & { unlockAt: number; mailHash: string }) {
  const user = authenticate(b, 'notify');
  if (
    !isId(b.mailHash) ||
    digestText(JSON.stringify([b.mailHash, b.unlockAt])) !== b.binding ||
    !(await checkAuthor(b.id, user, b.unlockAt, false))
  )
    throw Error('Invalid authorization');
  return enqueue(b.id, user, b.unlockAt, b.mailHash);
}

export async function open(b: Proof) {
  const user = authenticate(b, 'open');
  if (!process.env.SEPOLIA_RPC_URL?.startsWith('https://')) throw Error('Missing RPC');
  const rpc = new FetchRequest(process.env.SEPOLIA_RPC_URL);
  rpc.timeout = 12000;
  const provider = new JsonRpcProvider(rpc);
  try {
    if ((await provider.getNetwork()).chainId !== BigInt(network)) throw Error('Chain');
    const contract = new Contract(contractAddress, abi, provider);
    const c = await contract.capsules(b.id);
    if (
      c.digest !== b.binding ||
      !c.openedAt ||
      !(await contract.openedBy(b.id, user)) ||
      !(await contract.canUnlock(b.id, user))
    )
      throw Error('Access');
    if (!validCid(c.cid)) throw Error('CID');
    const origin = new URL(process.env.IPFS_GATEWAY || 'https://ipfs.io');
    if (origin.protocol !== 'https:') throw Error('Gateway');
    const res = await fetch(origin.origin + '/ipfs/' + c.cid, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok || !res.body) throw Error('No content');
    const data = await limited(res.body, MAX_BOX + 50000);
    if (digestText(data) !== b.binding) throw Error('Digest');
    const payload = JSON.parse(data);
    if (
      payload.v !== 1 ||
      payload.id !== b.id ||
      !payload.wrapped ||
      JSON.stringify(payload.wrapped).length > 32000 ||
      typeof payload.box?.iv !== 'string' ||
      !/^[A-Za-z0-9+/]{16}$/.test(payload.box.iv) ||
      typeof payload.box?.data !== 'string' ||
      payload.box.data.length > MAX_BOX ||
      !/^[A-Za-z0-9+/]{16,}={0,2}$/.test(payload.box.data)
    )
      throw Error('Mismatched id');
    const shared = await contract.readers(b.id);
    if (!Array.isArray(shared) || JSON.stringify(shared) !== JSON.stringify(payload.shared ?? []))
      throw Error('Reader list mismatch');
    const result = await runLit('open', b, payload.wrapped);
    if (typeof result?.key !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(result.key))
      throw Error('No key');
    return { data, key: result.key };
  } finally {
    provider.destroy();
  }
}
