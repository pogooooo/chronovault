import { ethers, BrowserProvider, Contract } from 'ethers';

export const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS || '0x0000000000000000000000000000000000000000';
export const CHAIN_ID = parseInt(process.env.NEXT_PUBLIC_CHAIN_ID || '11155111');
export const SEPOLIA_RPC = 'https://ethereum-sepolia-rpc.publicnode.com';
// 여러 퍼블릭 RPC를 순서대로 시도
const SEPOLIA_RPC_FALLBACKS = [
  'https://ethereum-sepolia-rpc.publicnode.com',
  'https://rpc.sepolia.org',
  'https://sepolia.drpc.org',
  'https://1rpc.io/sepolia',
];

export const ABI = [
  // functions
  'function createCapsule(string calldata _ipfsCID, uint256 _unlockTime, address[] calldata _sharedWith) external returns (uint256)',
  'function canUnlock(uint256 _id, address _caller) external view returns (bool)',
  'function revealCapsule(uint256 _id) external',
  'function getCapsule(uint256 _id) external view returns (uint256, address, string, uint256, address[], bool)',
  'function getCreatorCapsules(address _creator) external view returns (uint256[])',
  'function getSharedCapsules(address _user) external view returns (uint256[])',
  'function totalCapsules() external view returns (uint256)',
  // events
  'event CapsuleCreated(uint256 indexed id, address indexed creator, string ipfsCID, uint256 unlockTime, address[] sharedWith)',
  'event CapsuleRevealed(uint256 indexed id, address indexed revealer, uint256 timestamp)',
  // custom errors — MetaMask 시뮬레이션에서 원인 파악에 필수
  'error UnlockTimeMustBeFuture()',
  'error CapsuleNotFound()',
  'error NotAuthorized()',
  'error TooEarlyToUnlock(uint256 unlockTime, uint256 currentTime)',
  'error AlreadyRevealed()',
];

export interface CapsuleData {
  id: number;
  creator: string;
  ipfsCID: string;
  unlockTime: number;
  sharedWith: string[];
  isRevealed: boolean;
}

export async function getProvider(): Promise<BrowserProvider> {
  if (typeof window === 'undefined' || !window.ethereum) {
    throw new Error('MetaMask not found');
  }
  return new BrowserProvider(window.ethereum);
}

export async function getContract(withSigner = false): Promise<Contract> {
  if (withSigner) {
    const provider = await getProvider();
    const signer = await provider.getSigner();
    return new Contract(CONTRACT_ADDRESS, ABI, signer);
  }
  // Read-only: use MetaMask if available, otherwise use public RPC
  if (typeof window !== 'undefined' && window.ethereum) {
    const provider = new BrowserProvider(window.ethereum);
    return new Contract(CONTRACT_ADDRESS, ABI, provider);
  }
  const provider = new ethers.JsonRpcProvider(SEPOLIA_RPC);
  return new Contract(CONTRACT_ADDRESS, ABI, provider);
}

export async function ensureSepolia(): Promise<void> {
  const provider = await getProvider();
  const network = await provider.getNetwork();
  if (Number(network.chainId) !== CHAIN_ID) {
    try {
      await window.ethereum!.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: '0x' + CHAIN_ID.toString(16) }],
      });
    } catch (err: any) {
      if (err.code === 4902 || err.code === -32603) {
        // Sepolia가 없으면 추가
        await window.ethereum!.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: '0x' + CHAIN_ID.toString(16),
            chainName: 'Sepolia Test Network',
            nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
            rpcUrls: [SEPOLIA_RPC],
            blockExplorerUrls: ['https://sepolia.etherscan.io'],
          }],
        });
      } else {
        throw new Error('Sepolia 네트워크로 전환이 필요합니다.');
      }
    }
  }
}

/** Sepolia 실시간 baseFee 조회 후 적정 가스비 계산
 *  - baseFee × 1.5 + 1 gwei 버퍼 → MetaMask "too low" 오류 방지
 *  - 실패 시 안전한 fallback 값 사용
 */
async function getMinGasConfig(gasLimit: bigint = BigInt(200_000)) {
  try {
    const res = await fetch(SEPOLIA_RPC, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0', method: 'eth_getBlockByNumber', params: ['latest', false], id: 1,
      }),
    });
    const json = await res.json();
    const baseFeeHex: string | undefined = json.result?.baseFeePerGas;
    if (baseFeeHex) {
      const baseFee = BigInt(baseFeeHex);
      // baseFee × 1.5 올림 + 1 gwei 팁 = 충분한 여유
      const maxFee = baseFee + baseFee / BigInt(2) + ethers.parseUnits('1', 'gwei');
      return {
        gasLimit,
        maxPriorityFeePerGas: ethers.parseUnits('1', 'gwei'),
        maxFeePerGas: maxFee,
      };
    }
  } catch { /* fallback으로 */ }
  // Fallback: 고정값 (Sepolia 일반 수준)
  return {
    gasLimit,
    maxPriorityFeePerGas: ethers.parseUnits('1', 'gwei'),
    maxFeePerGas: ethers.parseUnits('5', 'gwei'),
  };
}

function parseContractError(err: any): Error {
  // MetaMask 사용자 거부
  if (err.code === 'ACTION_REJECTED' || err.code === 4001 || err?.info?.error?.code === 4001) {
    return new Error('MetaMask에서 취소되었습니다.');
  }
  // 잔액 부족 (-32000)
  const msg: string = err?.message || err?.error?.message || '';
  if (msg.toLowerCase().includes('insufficient funds') || err?.code === -32000 || err?.info?.error?.code === -32000) {
    return new Error('Sepolia ETH 잔액이 부족합니다. sepoliafaucet.com에서 충전 후 다시 시도해 주세요.');
  }
  // ethers v6 커스텀 에러 디코딩
  const errName: string = err?.errorName || err?.revert?.name || '';
  if (errName === 'UnlockTimeMustBeFuture') return new Error('개봉 시간이 현재 시각보다 이후여야 합니다. MetaMask 확인 전에 시간이 지난 경우 캡슐을 다시 생성해 주세요.');
  if (errName === 'TooEarlyToUnlock') return new Error('아직 개봉 시간이 아닙니다.');
  if (errName === 'NotAuthorized') return new Error('개봉 권한이 없습니다. 생성자 또는 공유 대상자만 열 수 있습니다.');
  if (errName === 'AlreadyRevealed') return new Error('이미 개봉된 캡슐입니다.');
  if (errName === 'CapsuleNotFound') return new Error('캡슐을 찾을 수 없습니다.');
  // raw selector fallback
  const data: string = err?.data || err?.error?.data || '';
  if (data.startsWith('0xd683c306')) return new Error('개봉 시간이 현재 시각보다 이후여야 합니다. 더 나중 시간으로 다시 시도해 주세요.');
  // string revert fallback
  const reason = err?.reason || err?.data?.message || err?.error?.message || err?.message || '';
  return new Error(reason || '트랜잭션 실패. 잠시 후 다시 시도해 주세요.');
}

export async function getSepoliaBalance(address: string): Promise<string> {
  // ethers.JsonRpcProvider 대신 fetch 직접 사용 (브라우저 CORS 우회 안정성)
  let lastErr: unknown;
  for (const rpc of SEPOLIA_RPC_FALLBACKS) {
    try {
      const res = await fetch(rpc, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'eth_getBalance',
          params: [address, 'latest'],
          id: 1,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json.error) throw new Error(json.error.message);
      // hex wei → ETH
      const weiHex: string = json.result;
      const wei = BigInt(weiHex);
      const eth = Number(wei) / 1e18;
      return eth.toFixed(6);
    } catch (e) {
      lastErr = e;
      console.warn(`Sepolia RPC 실패 (${rpc}):`, e);
    }
  }
  console.error('모든 Sepolia RPC 실패:', lastErr);
  return '0';
}

export async function createCapsule(
  ipfsCID: string,
  unlockTime: number,
  sharedWith: string[]
): Promise<{ txHash: string; capsuleId: number }> {
  // MetaMask 확인 + 블록 포함 시간 고려: 2분 여유 확인
  const nowSec = Math.floor(Date.now() / 1000);
  if (unlockTime <= nowSec + 120) {
    throw new Error('개봉 시간이 너무 가깝습니다. 현재 시각으로부터 최소 3분 이후로 설정해 주세요.');
  }

  await ensureSepolia();

  // 네트워크 전환 반영 대기 후 재확인
  const provider = await getProvider();
  const network = await provider.getNetwork();
  if (Number(network.chainId) !== CHAIN_ID) {
    throw new Error('Sepolia 테스트넷이 아닙니다. MetaMask에서 Sepolia로 전환 후 다시 시도해 주세요.');
  }

  // 가스 설정 먼저 계산 (실제 baseFee 기반)
  const gasConfig = await getMinGasConfig(BigInt(200_000));

  // Sepolia 잔액 확인 — 실제 예상 가스비와 비교
  const signer = await provider.getSigner();
  const signerAddress = await signer.getAddress();
  const balanceStr = await getSepoliaBalance(signerAddress);
  const balanceWei = BigInt(Math.floor(parseFloat(balanceStr) * 1e18));
  const estimatedCost = gasConfig.gasLimit * gasConfig.maxFeePerGas;
  if (balanceWei < estimatedCost) {
    const needed = (Number(estimatedCost) / 1e18).toFixed(6);
    const have   = parseFloat(balanceStr).toFixed(6);
    throw new Error(`Sepolia ETH 잔액 부족 (필요: ${needed} ETH, 현재: ${have} ETH). sepoliafaucet.com에서 충전 후 다시 시도해 주세요.`);
  }

  const contract = await getContract(true);

  try {
    const tx = await contract.createCapsule(ipfsCID, unlockTime, sharedWith, gasConfig);
    const receipt = await tx.wait();

    const event = receipt.logs
      .map((log: any) => {
        try { return contract.interface.parseLog(log); } catch { return null; }
      })
      .find((e: any) => e?.name === 'CapsuleCreated');

    const capsuleId = event ? Number(event.args[0]) : 0;
    return { txHash: tx.hash, capsuleId };
  } catch (err: any) {
    throw parseContractError(err);
  }
}

export async function revealCapsule(capsuleId: number): Promise<string> {
  await ensureSepolia();
  const provider = await getProvider();
  const network = await provider.getNetwork();
  if (Number(network.chainId) !== CHAIN_ID) {
    throw new Error('Sepolia 테스트넷이 아닙니다. MetaMask에서 Sepolia로 전환 후 다시 시도해 주세요.');
  }
  const contract = await getContract(true);

  try {
    const gasConfig = await getMinGasConfig(BigInt(65_000));
    const tx = await contract.revealCapsule(capsuleId, gasConfig);
    await tx.wait();
    return tx.hash;
  } catch (err: any) {
    throw parseContractError(err);
  }
}

export async function fetchCapsule(id: number): Promise<CapsuleData> {
  const contract = await getContract(false);
  const result = await contract.getCapsule(id);
  return {
    id: Number(result[0]),
    creator: result[1],
    ipfsCID: result[2],
    unlockTime: Number(result[3]),
    sharedWith: result[4],
    isRevealed: result[5],
  };
}

export async function fetchMyCapsules(address: string): Promise<CapsuleData[]> {
  const contract = await getContract(false);
  const [createdIds, sharedIds] = await Promise.all([
    contract.getCreatorCapsules(address),
    contract.getSharedCapsules(address),
  ]);

  const allIdsSet = new Set([...createdIds.map(Number), ...sharedIds.map(Number)]);
  const allIds = Array.from(allIdsSet);
  return Promise.all(allIds.map(fetchCapsule));
}
