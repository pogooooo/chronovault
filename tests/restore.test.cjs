const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Wallet } = require('ethers');
const author = Wallet.createRandom().address;
const address = 'notify@example.org';
process.env.NEXT_PUBLIC_VAULT_ADDRESS = Wallet.createRandom().address;
const { members, epoch, makePayload, unique, digestText, mayRead } = require('../lib/shared.ts');
const { lock, unlock } = require('../lib/box.ts');
const {
  encode,
  validateLimits,
  MAX_FILE,
  validateAttachments,
  safeName,
} = require('../lib/attachments.ts');
const { checkGas } = require('../lib/client.ts');
const { enqueue, deliverDue } = require('../lib/reminders.ts');

test('wallet selection preserves direct-only access and includes the author in groups', () => {
  const guest = Wallet.createRandom().address;
  const third = Wallet.createRandom().address;
  const group = members(author, [guest.toLowerCase(), third]);
  assert.deepEqual(group, [guest, third]);
  for (const list of [[guest, guest.toLowerCase()], [author], ['invalid'], [], [null]])
    assert.throws(() => members(author, list));
  assert(!mayRead({ author, recipient: guest }, author));
  assert(mayRead({ author, recipient: author, shared: group }, guest));
  assert(mayRead({ author, recipient: author, shared: group }, author));
  assert(!mayRead({ author, recipient: author, shared: group }, Wallet.createRandom().address));
});
test('file types, filenames, counts and byte limits are checked on decoded letters', () => {
  const file = {
    name: 'book.pdf',
    type: 'application/pdf',
    data: encode(Buffer.from('%PDF-1.4\n%%EOF')),
  };
  const note = { title: '파일만', body: '', files: [file] };
  assert.doesNotThrow(() => makePayload(note));
  for (const change of [
    { name: '../../secret.pdf' },
    { name: 'doc.exe' },
    { data: 'YWJjZA==' },
    { type: 'image/png' },
    { type: 'text/html' },
    { type: 'image/svg+xml' },
    { type: '__proto__' },
    { url: 'https://example.org' },
  ]) {
    assert.throws(() => validateAttachments([{ ...file, ...change }]));
  }
  assert.equal(safeName('report.exe.pdf', 'application/pdf'), 'report_exe.pdf');
  assert.throws(() => validateAttachments(Array(9).fill(file)));
  assert.doesNotThrow(() => validateLimits([MAX_FILE, MAX_FILE]));
  assert.throws(() => validateLimits([MAX_FILE, MAX_FILE, 1]));
  assert.throws(() => validateLimits([MAX_FILE + 1]));
});
test('10 MiB attachment round trip keeps filename and content encrypted', async () => {
  const pdf = Buffer.alloc(MAX_FILE, 32);
  pdf.write('%PDF-1.7\n');
  pdf.write('%%EOF', pdf.length - 5);
  const note = {
    title: '첨부',
    body: '',
    files: [{ name: 'private-report.pdf', type: 'application/pdf', data: encode(pdf) }],
  };
  const id = unique();
  const { key, box } = await lock(id, note);
  assert(!box.data.includes('private-report'));
  const restored = await unlock(id, box, key);
  assert.equal(restored.files[0].data === note.files[0].data, true);
});
test('balance check honors fee caps and insufficient test funds', async () => {
  const session = {
    user: author,
    provider: { getFeeData: async () => ({ maxFeePerGas: 4n }), getBalance: async () => 400n },
  };
  await checkGas(session, 100n);
  await assert.rejects(checkGas(session, 101n), /부족/);
});
test('reminders bound to registered addresses survive restarts, retry failures and suppress duplicates', async (t) => {
  const folder = path.resolve('artifacts');
  fs.mkdirSync(folder, { recursive: true });
  const db = path.join(folder, unique() + '.sqlite');
  t.after(() => fs.unlinkSync(db));
  Object.assign(process.env, {
    REMINDER_DB: db,
    RESEND_API_KEY: 'test',
    EMAIL_FROM: 'test@example.org',
    REMINDER_RECIPIENTS: JSON.stringify({ [author.toLowerCase()]: address }),
  });
  const now = epoch(),
    id = unique(),
    due = now + 300;
  const clock = t.mock.method(Date, 'now', () => now * 1000);
  const seen = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(options.redirect, 'error');
    assert.deepEqual(JSON.parse(options.body).to, [address]);
    assert(!options.body.includes(id));
    seen.push(options.headers['Idempotency-Key']);
    return seen.length === 1 ? new Response(null, { status: 503 }) : Response.json({ id: 'test-only' });
  });
  assert.throws(() => enqueue(id, author, due, digestText('unregistered@example.org')));
  for (let n = 0; n < 2; n++) enqueue(id, author, due, digestText(address));
  assert(!fs.readFileSync(db).includes(address));
  const current = async (i, w, d) => i === id && w === author && d === due;
  assert.deepEqual(await deliverDue(current), { sent: 0, failed: 0 });
  clock.mock.mockImplementation(() => (due + 1) * 1000);
  assert.deepEqual(await deliverDue(async () => false), { sent: 0, failed: 1 });
  assert.equal(seen.length, 0);
  clock.mock.mockImplementation(() => (due + 80) * 1000);
  assert.deepEqual(await deliverDue(current), { sent: 0, failed: 1 });
  clock.mock.mockImplementation(() => (due + 300) * 1000);
  const stats = await Promise.all([deliverDue(current), deliverDue(current)]);
  assert.equal(
    stats.reduce((s, r) => s + r.sent, 0),
    1,
  );
  assert.deepEqual(await deliverDue(current), { sent: 0, failed: 0 });
  assert.equal(seen.length, 2);
  assert.equal(seen[0], seen[1]);
});
