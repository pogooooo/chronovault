const { test } = require('node:test');
const assert = require('node:assert/strict');
const ethers = require('ethers');
const chain = require('./evm.cjs');
const artifact = require('../tools/compile.cjs');

test('end-to-end relay with a local contract and simulated Lit, PKP and IPFS transports', async (t) => {
  const provider = new ethers.BrowserProvider(chain);
  t.after(() => provider.destroy());
  const [sender, recipient] = await Promise.all([provider.getSigner(0), provider.getSigner(1)]);
  const vault = await new ethers.ContractFactory(
    artifact.abi,
    artifact.evm.bytecode.object,
    sender,
  ).deploy();
  await vault.waitForDeployment();
  Object.assign(process.env, {
    NEXT_PUBLIC_VAULT_ADDRESS: await vault.getAddress(),
    ALLOWED_WALLETS: [sender.address, recipient.address].join(','),
    APP_ORIGIN: 'https://vault.example',
    SEPOLIA_RPC_URL: 'https://rpc.example',
    LIT_PUBLIC_RPC: 'https://rpc.example',
    LIT_USAGE_KEY: 'mock',
    LIT_PKP_ID: '0x1234',
    PINATA_JWT: 'mock',
    IPFS_GATEWAY: 'https://gateway.example',
  });
  const server = require('../lib/server.ts');
  const shared = require('../lib/shared.ts');
  const { lock, unlock } = require('../lib/box.ts');
  const route = require('../app/api/vault/[op]/route.ts');
  const cid = 'bafy' + 'y'.repeat(48);
  const note = { title: '배달 시험', body: '첫눈이 오면 읽어 줘.' };
  const salt = shared.unique();
  let id = shared.identifier(sender.address, salt);
  const { box, key } = await lock(id, note);
  const at = shared.epoch() + 360;
  let file,
    requested = 0,
    decrypted = 0,
    wrongNetwork = false;
  const envelopes = new Map();
  async function rpc(call) {
    const result =
      call.method === 'eth_chainId' ? (wrongNetwork ? '0x1' : '0xaa36a7') : await chain.request(call);
    return { jsonrpc: '2.0', id: call.id, result };
  }
  const original = new ethers.FetchRequest('https://rpc.example').getUrlFunc;
  t.after(() => ethers.FetchRequest.registerGetUrl(original));
  ethers.FetchRequest.registerGetUrl(async (req) => {
    assert.equal(new URL(req.url).origin, 'https://rpc.example');
    const call = JSON.parse(ethers.toUtf8String(req.body));
    const result = Array.isArray(call) ? await Promise.all(call.map(rpc)) : await rpc(call);
    return {
      statusCode: 200,
      statusMessage: 'OK',
      headers: {},
      body: ethers.toUtf8Bytes(JSON.stringify(result)),
    };
  });
  const lit = {
    Actions: {
      Encrypt: async ({ message }) => {
        const handle = shared.unique();
        envelopes.set(handle, message);
        return handle;
      },
      Decrypt: async ({ ciphertext }) => {
        decrypted++;
        return envelopes.get(ciphertext);
      },
    },
  };
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.redirect, 'error');
    if (url.startsWith('/api/vault/')) {
      const op = url.split('/').pop();
      const req = new Request(process.env.APP_ORIGIN + url, {
        ...init,
        headers: { ...init.headers, origin: process.env.APP_ORIGIN },
      });
      return route.POST(req, { params: Promise.resolve({ op }) });
    }
    if (url === 'https://uploads.pinata.cloud/v3/files') {
      file = await init.body.get('file').text();
      return Response.json({ data: { cid } });
    }
    if (url === 'https://gateway.example/ipfs/' + cid) {
      requested++;
      return new Response(file);
    }
    assert.equal(url, 'https://api2.chipotle.litprotocol.com/core/v1/lit_action');
    const { js_params, code } = JSON.parse(init.body);
    const run = new Function('ethers', 'Lit', 'fetch', code + '\nreturn main;')(
      ethers,
      lit,
      async (host, request) => {
        assert.equal(host, 'https://rpc.example/');
        return Response.json(await rpc(JSON.parse(request.body)));
      },
    );
    return Response.json({ has_error: false, response: JSON.stringify(await run(js_params)) });
  });
  async function post(op, body) {
    const { op: operation, nonce, when, user, id: slot, binding: digest, signature, ...payload } = body;
    const separate = op === 'seal';
    const req = new Request(process.env.APP_ORIGIN + '/api/vault/' + op, {
      method: 'POST',
      body: JSON.stringify(separate ? payload : body),
      headers: {
        ...(separate
          ? {
              'x-chronovault-proof': JSON.stringify({
                op: operation,
                nonce,
                when,
                user,
                id: slot,
                binding: digest,
                signature,
              }),
            }
          : {}),
        origin: process.env.APP_ORIGIN,
        'content-type': 'application/json',
      },
    });
    return route.POST(req, { params: Promise.resolve({ op }) });
  }
  async function sign(signer, op, binding) {
    const intent = { op, user: signer.address, id, binding };
    const challenge = await post('challenge', intent);
    assert.equal(challenge.status, 200);
    const token = await challenge.json();
    const signature = await signer.signMessage(
      shared.proof(op, id, binding, token, process.env.APP_ORIGIN),
    );
    return { ...intent, ...token, signature };
  }
  const binding = shared.sealBinding(box, key, recipient.address, at);
  const seal = await post('seal', {
    ...(await sign(sender, 'seal', binding)),
    box,
    key,
    salt,
    recipient: recipient.address,
    unlockAt: at,
  });
  assert.equal(seal.status, 200);
  const envelope = await seal.json();
  assert.equal(envelope.cid, cid);
  assert.equal(envelope.digest, shared.digestText(file));
  assert(!file.includes(key) && !file.includes(note.body) && !file.includes(note.title));
  await (await vault.createCapsule(salt, recipient.address, at, envelope.digest, cid)).wait();
  const proof = (signer = recipient) => sign(signer, 'open', envelope.digest);
  assert.equal((await post('open', await proof())).status, 403);
  await chain.request({ method: 'evm_setNextBlockTimestamp', params: [at] });
  await chain.request({ method: 'evm_mine' });
  t.mock.method(Date, 'now', () => 1000 * (at + 2));
  assert.equal((await post('open', await proof())).status, 403);
  await (await vault.connect(recipient).revealCapsule(id)).wait();
  assert.equal((await post('open', await proof(sender))).status, 403);
  wrongNetwork = true;
  assert.equal((await post('open', await proof())).status, 403);
  wrongNetwork = false;
  assert.equal(requested, 0);
  const saved = file;
  file += ' ';
  assert.equal((await post('open', await proof())).status, 403);
  assert.equal(decrypted, 0);
  file = saved;
  const token = await proof();
  const result = await post('open', token);
  assert.equal(result.status, 200);
  assert.match(result.headers.get('cache-control'), /no-store/);
  const clear = await result.json();
  assert.deepEqual(await unlock(id, JSON.parse(clear.data).box, clear.key), note);
  assert.equal((await post('open', token)).status, 403);
  assert.equal((await post('open', await proof())).status, 200);
  assert.equal(decrypted, 2);

  // Exercise real API handlers and Lit checks again for a shared capsule.
  const guest = await provider.getSigner(2);
  const groupSalt = shared.unique(),
    deadline = at + 480;
  id = shared.identifier(sender.address, groupSalt);
  const locked = await lock(id, note);
  const list = [recipient.address, guest.address];
  const target = shared.sealBinding(locked.box, locked.key, sender.address, deadline, list);
  const groupBody = async (sharedWith) => ({
    ...(await sign(sender, 'seal', target)),
    ...locked,
    salt: groupSalt,
    recipient: sender.address,
    unlockAt: deadline,
    shared: sharedWith,
  });
  assert.equal((await post('seal', await groupBody(list))).status, 403);
  process.env.ALLOWED_WALLETS += ',' + guest.address;
  assert.equal((await post('seal', await groupBody(list.slice(0, 1)))).status, 403);
  const groupResponse = await post('seal', await groupBody(list));
  assert.equal(groupResponse.status, 200);
  const group = await groupResponse.json();
  await (await vault.createSharedCapsule(groupSalt, list, deadline, group.digest, cid)).wait();
  assert.equal(await server.checkAuthor(id, guest.address, deadline, false), false);
  assert.equal(await server.checkAuthor(id, sender.address, deadline, false), true);
  const fs = require('node:fs');
  fs.mkdirSync('artifacts', { recursive: true });
  const db = require('node:path').resolve('artifacts', shared.unique() + '.sqlite');
  t.after(() => {
    if (fs.existsSync(db)) fs.unlinkSync(db);
  });
  const mail = 'author@example.org';
  Object.assign(process.env, {
    EMAIL_FROM: 'sender@example.org',
    RESEND_API_KEY: 'mock',
    REMINDER_DB: db,
    REMINDER_RECIPIENTS: JSON.stringify({ [sender.address.toLowerCase()]: mail }),
  });
  const mailHash = shared.digestText(mail),
    reminder = shared.digestText(JSON.stringify([mailHash, deadline]));
  const job = async (who) => ({
    ...(await sign(who, 'notify', reminder)),
    unlockAt: deadline,
    mailHash,
  });
  assert.equal((await post('notify', await job(guest))).status, 403);
  assert.equal(
    (
      await post('notify', {
        ...(await job(sender)),
        mailHash: shared.digestText('foreign@example.net'),
      })
    ).status,
    403,
  );
  const first = await job(sender);
  assert.equal((await post('notify', first)).status, 200);
  assert.equal((await post('notify', first)).status, 403);
  assert(!fs.readFileSync(db).includes(mail));
  await chain.request({ method: 'evm_setNextBlockTimestamp', params: [deadline] });
  await chain.request({ method: 'evm_mine' });
  t.mock.method(Date, 'now', () => 1000 * (deadline + 5));
  const tryOpen = async (who) => post('open', await sign(who, 'open', group.digest));
  for (const who of [guest, sender, recipient]) {
    assert.equal((await tryOpen(who)).status, 403);
    await (await vault.connect(who).revealCapsule(id)).wait();
    const response = await tryOpen(who);
    assert.equal(response.status, 200);
    const clear = await response.json();
    assert.deepEqual(await unlock(id, JSON.parse(clear.data).box, clear.key), note);
  }
  assert.equal(decrypted, 5);

  // The local provider carries real transactions. Only network identification,
  // injected-wallet UI and transport to the external services are simulated.
  const client = require('../lib/client.ts');
  let network = '0x1',
    changed = false;
  global.window = {
    ethereum: {
      request: async (raw) => {
        if (raw.method === 'eth_chainId') return network;
        if (raw.method === 'wallet_switchEthereumChain') {
          assert.equal(raw.params[0].chainId, '0xaa36a7');
          changed = true;
          throw Object.assign(Error('Unknown chain'), { code: 4902 });
        }
        if (raw.method === 'wallet_addEthereumChain') {
          network = raw.params[0].chainId;
          return null;
        }
        if (raw.method === 'eth_requestAccounts' || raw.method === 'eth_accounts')
          return [sender.address];
        return chain.request(raw);
      },
    },
  };
  global.location = { origin: process.env.APP_ORIGIN };
  const session = await client.connect();
  t.after(() => {
    session.provider.destroy();
    delete global.window;
    delete global.location;
  });
  assert(changed);
  assert.equal(session.user, sender.address);
  assert(Number(await client.balance(session)) > 0);
  const dashboard = await client.inbox(session);
  assert.equal(dashboard.items.length, 2);
  assert.deepEqual(dashboard.items[0].shared, list);
  assert.equal(dashboard.items[0].openedAt, Number(await vault.openedBy(id, sender.address)));
  assert.deepEqual(await client.receive(session, dashboard.items[0], () => {}), note);
  const txSession = { ...session, vault, signer: sender };
  const receipt = await client.send(txSession, note, sender.address, deadline + 600, () => {}, list);
  assert(shared.isId(receipt.hash));
  assert.deepEqual([...(await vault.readers(receipt.id))], list);
  await client.requestReminder(txSession, receipt.id, deadline + 600, mail);
});
