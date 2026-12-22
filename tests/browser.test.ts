import test from 'node:test';
import assert from 'node:assert/strict';
import { lock, unlock } from '../lib/box';
import { checkTime, makePayload, unique } from '../lib/shared';
test('Korean letter and attachment round trip via WebCrypto', async () => {
  const note = {
    title: '기억',
    body: '오늘의 나에게 🌙',
    image:
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4////fwAJ+wP9KobjigAAAABJRU5ErkJggg==',
  };
  const id = unique(),
    { box, key } = await lock(id, note);
  assert.deepEqual(await unlock(id, box, key), note);
  await assert.rejects(unlock(unique(), box, key));
});
test('live mode reserves a two-minute margin, demo can use one second', () => {
  assert.throws(() => checkTime(219, 100, true));
  checkTime(220, 100, true);
  checkTime(101, 100, false);
  assert.throws(() => checkTime(NaN, 100, false));
});
test('empty messages and unsupported attachments rejected', () => {
  assert.throws(() => makePayload({ title: '', body: 'ok' }));
  assert.throws(() => makePayload({ title: 'title', body: '' }));
  assert.throws(() => makePayload({ title: 'title', body: '', image: 'data:text/html;base64,AAAA' }));
});
