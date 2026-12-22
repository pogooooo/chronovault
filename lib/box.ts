import { decodeBase64, encodeBase64 } from 'ethers';
import { type Box, type Letter, makePayload } from './shared';

const bytes = (s: string) => new Uint8Array(decodeBase64(s));
const utf = (s: string) => new TextEncoder().encode(s);
const random = (size: number) => crypto.getRandomValues(new Uint8Array(size));

async function encrypt(context: string, letter: Letter, key: CryptoKey): Promise<Box> {
  const iv = random(12);
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: utf(context) },
    key,
    utf(makePayload(letter)),
  );
  return { iv: encodeBase64(iv), data: encodeBase64(new Uint8Array(data)) };
}
async function decrypt(context: string, box: Box, key: CryptoKey): Promise<Letter> {
  const value = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes(box.iv), additionalData: utf(context) },
    key,
    bytes(box.data),
  );
  const letter = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(value));
  makePayload(letter);
  return letter;
}

// The relay forwards a fresh content key to the Lit Action. Never persist this key in the browser.
export async function lock(id: string, letter: Letter) {
  const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  return {
    key: encodeBase64(new Uint8Array(await crypto.subtle.exportKey('raw', k))),
    box: await encrypt(id, letter, k),
  };
}
export async function unlock(id: string, box: Box, key: string) {
  const k = await crypto.subtle.importKey('raw', bytes(key), 'AES-GCM', false, ['decrypt']);
  return decrypt(id, box, k);
}

export function checkPassword(password: string) {
  if (password.trim().length < 12 || password.length > 128)
    throw Error('비밀번호는 앞뒤 공백을 빼고 12자 이상 입력해 주세요.');
}
async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  checkPassword(password);
  if (salt.byteLength !== 16) throw Error('Salt');
  const material = await crypto.subtle.importKey('raw', utf(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function lockLocal(context: string, letter: Letter, password: string) {
  const salt = random(16);
  const box = await encrypt(context, letter, await derive(password, salt));
  return { box, salt: encodeBase64(salt) };
}
export async function unlockLocal(
  context: string,
  payload: { box: Box; salt: string },
  password: string,
) {
  return decrypt(context, payload.box, await derive(password, bytes(payload.salt)));
}
