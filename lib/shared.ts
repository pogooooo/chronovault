import { AbiCoder, getAddress, keccak256, toUtf8Bytes, hexlify, randomBytes } from 'ethers';

export const contractAddress = process.env.NEXT_PUBLIC_VAULT_ADDRESS || '';
export const network = 11155111;
export const abi = [
  'function createCapsule(bytes32,address,uint64,bytes32,string) returns(bytes32)',
  'function canUnlock(bytes32,address) view returns(bool)',
  'function revealCapsule(bytes32)',
  'function capsules(bytes32) view returns(address author,address recipient,uint64 unlockAt,uint64 openedAt,bytes32 digest,string cid)',
  'function count(address) view returns(uint256)',
  'function idAt(address,uint256) view returns(bytes32)',
];
export type Letter = { title: string; body: string; image?: string };
export type Item = {
  id: string;
  author: string;
  recipient: string;
  unlockAt: number;
  openedAt: number;
  cid?: string;
  digest?: string;
  label?: string;
  sample?: boolean;
  art?: number;
  damaged?: boolean;
};
export type Box = { iv: string; data: string };
export const epoch = () => Math.floor(Date.now() / 1000);
export const shorten = (s: string) => s.slice(0, 6) + '…' + s.slice(-4);
export const unique = () => hexlify(randomBytes(32));
export const identifier = (a: string, s: string) =>
  keccak256(AbiCoder.defaultAbiCoder().encode(['address', 'bytes32'], [a, s]));
export const isId = (id: unknown): id is string => typeof id === 'string' && /^0x[a-f0-9]{64}$/.test(id);
export const validCid = (cid: unknown): cid is string =>
  typeof cid === 'string' && /^b[a-z2-7]{31,98}$/.test(cid);
export type Challenge = { when: number; nonce: string };
export function sealBinding(box: Box, key: string, recipient: string, time: number) {
  return digestText(JSON.stringify([box.iv, box.data, digestText(key), getAddress(recipient), time]));
}
export function proof(
  op: 'seal' | 'open',
  id: string,
  binding: string,
  { when, nonce }: Challenge,
  origin: string,
  addr = contractAddress,
) {
  return [
    'ChronoVault v2 / ' + op,
    origin,
    'Sepolia 11155111',
    getAddress(addr).toLowerCase(),
    id,
    binding,
    String(when),
    nonce,
  ].join('\n');
}
export const digestText = (text: string) => keccak256(toUtf8Bytes(text));
export function checkTime(time: number, now: number, live: boolean) {
  if (
    !Number.isSafeInteger(time) ||
    time > 253402300799 ||
    !Number.isSafeInteger(now) ||
    time - now < (live ? 120 : 1)
  )
    throw Error(live ? '블록 시각보다 2분 이상 뒤로 설정해 주세요.' : '미래의 개봉 시각을 골라 주세요.');
}
export function makePayload(letter: Letter) {
  if (
    !letter ||
    typeof letter.title !== 'string' ||
    typeof letter.body !== 'string' ||
    (letter.image !== undefined && typeof letter.image !== 'string') ||
    Object.keys(letter).some((k) => !['title', 'body', 'image'].includes(k))
  )
    throw Error('편지 형식이 올바르지 않아요.');
  if (!letter.title.trim() || (!letter.body.trim() && !letter.image))
    throw Error('제목과 편지 또는 사진을 담아 주세요.');
  if (letter.title.length > 60 || letter.body.length > 4000) throw Error('글자 수를 확인해 주세요.');
  if (
    letter.image !== undefined &&
    (!/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(letter.image) ||
      letter.image.length > 1450000 ||
      !imageSignature(letter.image))
  )
    throw Error('1MB 이하의 PNG, JPEG, WebP 이미지를 선택하세요.');
  return JSON.stringify(letter);
}
function imageSignature(url: string) {
  const [header, data] = url.split(',');
  if (data.length % 4 !== 0 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(data)) return false;
  const start = atob(data.slice(0, 24));
  if (header === 'data:image/jpeg;base64') return start.startsWith('\xff\xd8\xff');
  if (header === 'data:image/png;base64') return start.startsWith('\x89PNG\r\n\x1a\n');
  return (
    header === 'data:image/webp;base64' && start.startsWith('RIFF') && start.slice(8, 12) === 'WEBP'
  );
}
