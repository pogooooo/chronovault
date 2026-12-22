import { type Item, type Letter, type Box, epoch, unique, checkTime, isId, members } from './shared';
import { MAX_BOX } from './attachments';
import { getAddress, ZeroAddress } from 'ethers';
import { lockLocal, unlockLocal } from './box';

const prefix = 'chronovault-v2:';
export const me = '0x0000000000000000000000000000000000000042';
const friend = '0x0000000000000000000000000000000000000069';
type Local = Item & { box: Box; salt: string; created: number; v: 2; large?: boolean };

// The local index never contains filenames or previews. Only ciphertext goes into IndexedDB.
async function blobs(op: 'put' | 'read' | 'delete' | 'clear', id = '', data = ''): Promise<string> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('chronovault-files-v2', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('ciphertext');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('다른 보관함 창을 닫고 다시 시도하세요.'));
  });
  try {
    return await new Promise<string>((resolve, reject) => {
      const tx = db.transaction('ciphertext', op === 'read' ? 'readonly' : 'readwrite');
      const store = tx.objectStore('ciphertext');
      const request =
        op === 'put'
          ? store.add(data, id)
          : op === 'read'
            ? store.get(id)
            : op === 'clear'
              ? store.clear()
              : store.delete(id);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || Error('첨부 파일 저장에 실패했습니다.'));
    });
  } finally {
    db.close();
  }
}
const seeds = [
  [
    '오늘의 나에게',
    '어느새 이 편지를 열어 볼 날이 됐네.\n\n오늘 가장 오래 기억하고 싶은 순간은 뭐야? 나는 집으로 돌아오는 길에 보던 노을이 아직도 생각나. 나중에 이 편지를 읽는 너도 잠깐 하늘을 올려다봤으면 좋겠어.',
  ],
  [
    '겨울의 첫눈',
    '창가에 앉아 첫눈이 내리는 걸 같이 봤던 날을 기억해?\n\n다음 눈이 내리면 따뜻한 코코아를 들고 다시 그 길을 걷자.',
  ],
  ['다음 여행을 위해', '어디에서 이 편지를 읽고 있을까? 우리 또 멋진 여행을 떠나자.'],
  [
    '졸업을 앞두고',
    '지난 학기 내내 기다렸던 날이 왔다. 오늘은 조금 천천히 걸어가 보자.\n\n도서관 창가, 늘 앉았던 자리도 마지막으로 한 번 보고 가야지.',
  ],
];
function samples(): Item[] {
  let t = Number(localStorage.getItem(prefix + 'start'));
  if (!Number.isSafeInteger(t) || t <= 0 || t > 253000000000) {
    t = epoch();
    localStorage.setItem(prefix + 'start', String(t));
  }
  return seeds.map(([label], i) => ({
    id: 'sample-' + i,
    label,
    sample: true,
    art: i,
    author: i === 0 ? friend : me,
    recipient: i === 2 ? friend : me,
    unlockAt: t + [-500, 86400 * 2 + 400, 86400 * 67, -86400][i],
    openedAt: i === 3 ? t - 61000 : opened('sample-' + i),
  }));
}
function opened(id: string) {
  const value = Number(localStorage.getItem(prefix + 'opened:' + id));
  return Number.isSafeInteger(value) && value > 0 && value <= epoch() ? value : 0;
}
function ids() {
  const out: string[] = [];
  for (let k = 0; k < localStorage.length; k++) {
    const name = localStorage.key(k);
    if (name?.startsWith(prefix)) out.push(name.slice(prefix.length));
  }
  return out;
}
// Include immutable display metadata in the authenticated associated data.
function context(i: Item) {
  return JSON.stringify([
    'ChronoVault',
    2,
    i.id,
    i.author,
    i.recipient,
    i.unlockAt,
    ...(i.shared ? [i.shared] : []),
  ]);
}
function stored(id: string): Local {
  const raw = localStorage.getItem(prefix + id);
  if (!raw || !isId(id)) throw Error('캡슐을 찾을 수 없어요.');
  const c = JSON.parse(raw);
  if (
    c?.id !== id ||
    c.v !== 2 ||
    c.author !== me ||
    getAddress(c.recipient) !== c.recipient ||
    !Number.isSafeInteger(c.created) ||
    !Number.isSafeInteger(c.unlockAt) ||
    c.unlockAt <= c.created ||
    c.unlockAt > 253402300799 ||
    typeof c.salt !== 'string' ||
    c.salt.length !== 24 ||
    typeof c.box?.iv !== 'string' ||
    c.box.iv.length !== 16 ||
    typeof c.box.data !== 'string' ||
    c.box.data.length > 2100000
  )
    throw Error('손상된 캡슐이에요.');
  if (c.shared !== undefined) {
    if (c.recipient !== me) throw Error('손상된 공유 목록입니다.');
    c.shared = members(me, c.shared);
  }
  if (c.large !== undefined && (c.large !== true || c.box.data !== ''))
    throw Error('손상된 저장 형식입니다.');
  return c;
}
export function localItems(): Item[] {
  const rows = ids()
    .filter(isId)
    .map((id) => {
      try {
        const { author, recipient, created, unlockAt, shared } = stored(id);
        return { id, author, recipient, created, unlockAt, shared, openedAt: opened(id) };
      } catch {
        return { id, author: me, recipient: me, created: 0, unlockAt: 0, openedAt: 0, damaged: true };
      }
    })
    .sort((a, b) => b.created - a.created);
  return [...rows, ...samples()];
}
export async function localSend(
  l: Letter,
  to: string,
  time: number,
  password: string,
  guests?: string[],
) {
  const created = epoch();
  checkTime(time, created, false);
  const recipient = getAddress(to);
  if (recipient === ZeroAddress) throw Error('수신 주소를 확인해 주세요.');
  const shared = guests === undefined ? undefined : members(me, guests);
  if (shared && recipient !== me) throw Error('공동 열람에는 작성자가 포함됩니다.');
  const item = { id: unique(), author: me, recipient, shared, unlockAt: time, openedAt: 0, created };
  const payload = await lockLocal(context(item), l, password);
  checkTime(time, epoch(), false);
  const large = payload.box.data.length > 500000;
  if (large) {
    if (payload.box.data.length > MAX_BOX) throw Error('파일 용량을 줄여주세요.');
    await blobs('put', item.id, payload.box.data);
    payload.box.data = '';
  }
  try {
    localStorage.setItem(
      prefix + item.id,
      JSON.stringify({ ...item, v: 2, ...payload, large: large || undefined }),
    );
  } catch (error) {
    if (large) await blobs('delete', item.id);
    throw error;
  }
  return item.id;
}
export function resetDemo() {
  for (const id of ids()) localStorage.removeItem(prefix + id);
  if (typeof indexedDB !== 'undefined') return blobs('clear');
}
export async function localReceive(id: string, password = ''): Promise<Letter> {
  const example = samples().find((x) => x.id === id);
  const item = example || stored(id);
  if (item.recipient !== me || epoch() < item.unlockAt) throw Error('아직 열 수 없습니다.');
  let letter: Letter;
  if (example) {
    const [title, body] = seeds[example.art!];
    letter = { title, body };
  } else {
    try {
      const record = item as Local;
      if (record.large) {
        const data = await blobs('read', id);
        if (typeof data !== 'string' || !data.length || data.length > MAX_BOX) throw Error('Data');
        record.box.data = data;
      }
      letter = await unlockLocal(context(item), record, password);
    } catch {
      throw Error('비밀번호가 다르거나 캡슐이 손상됐어요.');
    }
  }
  if (!item.openedAt && !opened(id)) {
    // A full browser quota must not make an already decrypted letter inaccessible.
    try {
      localStorage.setItem(prefix + 'opened:' + id, String(epoch()));
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'QuotaExceededError')) throw error;
    }
  }
  return letter;
}
