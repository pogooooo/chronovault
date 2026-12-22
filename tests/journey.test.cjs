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
  const salt = shared.unique(),
    id = shared.identifier(sender.address, salt);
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
    const req = new Request(process.env.APP_ORIGIN + '/api/vault/' + op, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { origin: process.env.APP_ORIGIN, 'content-type': 'application/json' },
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
});
