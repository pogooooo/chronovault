import { test } from 'node:test';
import assert from 'node:assert/strict';
import { me, localSend, localItems, localReceive, resetDemo } from '../lib/demo';
import { makePayload, epoch } from '../lib/shared';

const note = { title: '봉인 테스트', body: '다시 만나는 날 🌠' };
const pass = 'test-only sample password';
const friend = '0x0000000000000000000000000000000000000069';

function fresh() {
  const rows = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      get length() {
        return rows.size;
      },
      key: (i: number) => [...rows.keys()][i] ?? null,
      getItem: (k: string) => rows.get(k) ?? null,
      setItem: (k: string, v: string) => rows.set(k, v),
      removeItem: (k: string) => rows.delete(k),
    },
  });
  return rows;
}
test('new letters have no persisted decryption key, title, body or password', async (t) => {
  const rows = fresh();
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  await assert.rejects(localSend(note, me, epoch() + 10, 'weak'));
  const id = await localSend(note, me, epoch() + 10, pass);
  const file = [...rows.values()].join('');
  for (const secret of [pass, note.title, note.body, '"key"']) assert(!file.includes(secret));
  assert.equal(localItems().length, 5);
  await assert.rejects(localReceive(id, pass), /아직/);
  t.mock.timers.tick(10000);
  await assert.rejects(localReceive(id, 'wrong passphrase'), /비밀번호/);
  assert.equal(localItems()[0].openedAt, 0);
  assert.deepEqual(await localReceive(id, pass), note);
  const first = localItems()[0].openedAt;
  assert(first > 0);
  t.mock.timers.tick(5000);
  assert.deepEqual(await localReceive(id, pass), note);
  assert.equal(localItems()[0].openedAt, first);
});
test('recipient, timestamp and ciphertext are authenticated, sent mail is inaccessible', async (t) => {
  const rows = fresh();
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const deadline = epoch() + 60;
  const sent = await localSend(note, friend, deadline, pass);
  const mine = await localSend(note, me, deadline, pass);
  t.mock.timers.tick(61000);
  await assert.rejects(localReceive(sent, pass), /아직/);
  const change = (id: string, mutate: (obj: any) => void) => {
    const key = 'chronovault-v2:' + id;
    const obj = JSON.parse(rows.get(key)!);
    mutate(obj);
    rows.set(key, JSON.stringify(obj));
  };
  change(sent, (x) => (x.recipient = me));
  await assert.rejects(localReceive(sent, pass), /손상/);
  change(mine, (x) => x.unlockAt--);
  await assert.rejects(localReceive(mine, pass), /손상/);
  change(mine, (x) => {
    x.unlockAt++;
    x.box.data = (x.box.data[0] === 'A' ? 'B' : 'A') + x.box.data.slice(1);
  });
  await assert.rejects(localReceive(mine, pass), /손상/);
});
test('malformed data cannot impersonate a sample or prevent use of other capsules', async () => {
  const rows = fresh();
  const id = await localSend(note, me, epoch() + 60, pass);
  rows.set('chronovault-v2:' + id, '{"sample":true,"label":"spoof"}');
  assert.equal(localItems()[0].damaged, true);
  await assert.rejects(localReceive(id));
  assert.equal((await localReceive('sample-0')).title, '오늘의 나에게');
  rows.set('unrelated', 'keep');
  rows.set('chronovault-demo-v1', 'legacy');
  resetDemo();
  assert.equal(rows.get('unrelated'), 'keep');
  assert.equal(rows.get('chronovault-demo-v1'), 'legacy');
  assert.equal(localItems().length, 4);
});
test('attachments reject renamed HTML and unexpected payload fields', () => {
  for (const image of [
    'data:image/png;base64,PGh0bWw+',
    'data:image/svg+xml;base64,PHN2Zz4=',
    'https://example.com/photo.jpg',
  ]) {
    assert.throws(() => makePayload({ ...note, image }));
  }
  assert.throws(() => makePayload({ ...note, title: 'a'.repeat(61) }));
  assert.throws(() => makePayload({ ...note, body: 'a'.repeat(4001) }));
  assert.throws(() => makePayload({ ...note, extra: true } as typeof note));
});
test('a full storage quota does not hide an already decrypted letter', async (t) => {
  fresh();
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const id = await localSend(note, me, epoch() + 10, pass);
  localItems();
  t.mock.timers.tick(10000);
  t.mock.method(localStorage, 'setItem', () => {
    throw new DOMException('full', 'QuotaExceededError');
  });
  assert.deepEqual(await localReceive(id, pass), note);
  await assert.rejects(localSend(note, me, epoch() + 10, pass), { name: 'QuotaExceededError' });
});

test('shared reader list is authenticated and cannot be dropped or rewritten', async (t) => {
  const rows = fresh();
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const id = await localSend(note, me, epoch() + 30, pass, [friend]);
  const slot = 'chronovault-v2:' + id;
  const data = JSON.parse(rows.get(slot)!);
  t.mock.timers.tick(31000);
  assert.deepEqual(await localReceive(id, pass), note);
  for (const shared of [undefined, ['0x0000000000000000000000000000000000000071']]) {
    rows.set(slot, JSON.stringify({ ...data, shared }));
    await assert.rejects(localReceive(id, pass), /손상/);
  }
});
test('v2 single-photo records remain readable', async (t) => {
  const rows = fresh();
  const { lockLocal } = await import('../lib/box');
  const { unique } = await import('../lib/shared');
  const id = unique(),
    unlockAt = epoch() - 1;
  const previous = {
    ...note,
    image:
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4////fwAJ+wP9KobjigAAAABJRU5ErkJggg==',
  };
  const stored = await lockLocal(
    JSON.stringify(['ChronoVault', 2, id, me, me, unlockAt]),
    previous,
    pass,
  );
  rows.set(
    'chronovault-v2:' + id,
    JSON.stringify({
      v: 2,
      id,
      author: me,
      recipient: me,
      created: unlockAt - 10,
      openedAt: 0,
      unlockAt,
      ...stored,
    }),
  );
  assert.deepEqual(await localReceive(id, pass), previous);
});
