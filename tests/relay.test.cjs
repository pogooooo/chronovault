const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Wallet, ethers } = require('ethers');
const w = Wallet.createRandom();
process.env.NEXT_PUBLIC_VAULT_ADDRESS = Wallet.createRandom().address;
process.env.ALLOWED_WALLETS = w.address;
process.env.APP_ORIGIN = 'http://127.0.0.1:3000';
process.env.PINATA_JWT = 'mock-pin';
process.env.LIT_USAGE_KEY = 'mock-usage';
process.env.LIT_PKP_ID = '0x1234';
const s = require('../lib/shared.ts');
const server = require('../lib/server.ts');
const { lock } = require('../lib/box.ts');
const { actionSource } = require('../lit/action.cjs');
test('relay pins only an encrypted envelope and checks the signer', async (t) => {
  const salt = s.unique(),
    id = s.identifier(w.address, salt);
  const locked = await lock(id, { title: '달에게', body: 'a private note' });
  const unlockAt = s.epoch() + 600;
  const binding = s.sealBinding(locked.box, locked.key, w.address, unlockAt);
  const intent = { op: 'seal', id, binding, user: w.address };
  const token = server.challenge(intent);
  const msg = s.proof('seal', id, binding, token, process.env.APP_ORIGIN);
  const signature = await w.signMessage(msg);
  const body = { ...locked, salt, ...intent, ...token, signature, recipient: w.address, unlockAt };
  const cid = 'bafy' + 'a'.repeat(48);
  let stored = '';
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  globalThis.fetch = async (url, options) => {
    if (url === 'https://api2.chipotle.litprotocol.com/core/v1/lit_action') {
      const q = JSON.parse(options.body);
      assert.equal(
        q.code,
        actionSource(s.contractAddress, '0x1234', 'https://ethereum-sepolia-rpc.publicnode.com'),
      );
      assert.equal(q.js_params.secret, locked.key);
      assert.equal(options.headers['X-Privacy-Mode'], 'true');
      return Response.json({ response: { wrapped: 'mockwrapped' }, has_error: false });
    }
    assert.equal(url, 'https://uploads.pinata.cloud/v3/files');
    stored = await options.body.get('file').text();
    assert.equal(options.body.get('network'), 'public');
    return Response.json({ data: { cid } });
  };
  const stranger = Wallet.createRandom();
  await assert.rejects(server.seal({ ...body, signature: await stranger.signMessage(msg) }));
  assert.deepEqual(await server.seal(body), { cid, digest: s.digestText(stored) });
  assert(!stored.includes(locked.key));
  assert(!stored.includes('a private note'));
  await assert.rejects(server.seal(body));
});
test('API rejects foreign origin and oversized bodies', async () => {
  const req = (origin) =>
    new Request('http://127.0.0.1:3000/api/vault/seal', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: '{"a":1}',
    });
  await assert.rejects(server.bodyOf(req('http://example.invalid'), 100));
  await assert.rejects(server.bodyOf(req(process.env.APP_ORIGIN), 2));
  assert.deepEqual(await server.bodyOf(req(process.env.APP_ORIGIN), 100), { a: 1 });
});

async function newProof(op = 'open', origin = process.env.APP_ORIGIN) {
  const intent = { op, user: w.address, id: s.unique(), binding: s.unique() };
  const token = server.challenge(intent);
  return {
    ...intent,
    ...token,
    signature: await w.signMessage(s.proof(op, intent.id, intent.binding, token, origin)),
  };
}
test('challenge binds origin, account, operation, capsule, digest and nonce', async () => {
  const bad = await newProof('open', 'https://unrelated.invalid');
  assert.throws(() => server.authenticate(bad, 'open'));
  const p = await newProof();
  assert.throws(() => server.challenge({ ...p, user: Wallet.createRandom().address }));
  for (const changes of [
    { binding: s.unique() },
    { nonce: s.unique() },
    { user: Wallet.createRandom().address },
    { id: s.unique() },
    { op: 'seal' },
    { when: p.when - 1 },
  ]) {
    assert.throws(() => server.authenticate({ ...p, ...changes }, 'open'));
  }
  assert.throws(() => server.authenticate(p, 'seal'));
  assert.equal(server.authenticate(p, 'open'), w.address);
  assert.throws(() => server.authenticate(p, 'open'));
});
test('server expires a signed challenge even with a valid signature', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const p = await newProof();
  t.mock.timers.tick(151000);
  assert.throws(() => server.authenticate(p, 'open'));
});
test('changed recipient, key, ciphertext, or unlock time blocks upload', async (t) => {
  const recipient = Wallet.createRandom().address;
  const old = process.env.ALLOWED_WALLETS;
  process.env.ALLOWED_WALLETS += ',' + recipient;
  t.after(() => {
    process.env.ALLOWED_WALLETS = old;
  });
  let hits = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    hits++;
    throw Error('unexpected network access');
  });
  const salt = s.unique(),
    id = s.identifier(w.address, salt);
  const { box, key } = await lock(id, { title: 'note', body: 'private' });
  const unlockAt = s.epoch() + 600;
  const binding = s.sealBinding(box, key, w.address, unlockAt);
  for (const changed of [
    { key: ethers.encodeBase64(ethers.randomBytes(32)) },
    { box: { ...box, data: ethers.encodeBase64(ethers.randomBytes(64)) } },
    { recipient },
    { unlockAt: unlockAt + 1 },
  ]) {
    const intent = { op: 'seal', user: w.address, id, binding };
    const token = server.challenge(intent);
    const signature = await w.signMessage(s.proof('seal', id, binding, token, process.env.APP_ORIGIN));
    await assert.rejects(
      server.seal({
        ...intent,
        ...token,
        box,
        key,
        salt,
        recipient: w.address,
        unlockAt,
        signature,
        ...changed,
      }),
    );
  }
  assert.equal(hits, 0);
});
test('an accidentally echoed raw key never reaches IPFS', async (t) => {
  const salt = s.unique(),
    id = s.identifier(w.address, salt),
    unlockAt = s.epoch() + 600;
  const { box, key } = await lock(id, { title: 'test', body: 'message' });
  const binding = s.sealBinding(box, key, w.address, unlockAt);
  const intent = { op: 'seal', user: w.address, id, binding };
  const token = server.challenge(intent);
  const signature = await w.signMessage(s.proof('seal', id, binding, token, process.env.APP_ORIGIN));
  const urls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    urls.push(url);
    return Response.json({ response: { wrapped: key } });
  });
  await assert.rejects(
    server.seal({ ...intent, ...token, box, key, salt, recipient: w.address, unlockAt, signature }),
    /envelope/,
  );
  assert.deepEqual(urls, ['https://api2.chipotle.litprotocol.com/core/v1/lit_action']);
});
test('requests exceeding the wallet budget are refused', async () => {
  let limited = false;
  for (let i = 0; i < 13; i++) {
    const b = await newProof();
    try {
      server.authenticate(b, 'open');
    } catch (e) {
      assert.match(e.message, /limit/);
      limited = true;
      break;
    }
  }
  assert(limited);
});
