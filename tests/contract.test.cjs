const test = require('node:test'),
  assert = require('node:assert/strict');
const { ethers } = require('ethers'),
  chain = require('./evm.cjs');
const artifact = require('../tools/compile.cjs');
const { actionSource } = require('../lit/action.cjs');
const provider = new ethers.BrowserProvider(chain);
const salt = ethers.id('fixture'),
  digest = ethers.id('public envelope');
const cid = 'bafy' + 'x'.repeat(48);
const rpc = (method, params = []) => chain.request({ method, params });
let vault, author, recipient, other, id, at;
test.before(async () => {
  [author, recipient, other] = await Promise.all([0, 1, 2].map((n) => provider.getSigner(n)));
  vault = await new ethers.ContractFactory(artifact.abi, artifact.evm.bytecode.object, author).deploy();
  await vault.waitForDeployment();
  id = ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(['address', 'bytes32'], [author.address, salt]),
  );
  at = Number((await rpc('eth_getBlockByNumber', ['latest', false])).timestamp) + 400;
});
test('invalid: unknown capsule, zero address, past time', async () => {
  assert.equal(await vault.canUnlock(id, recipient.address), false);
  await assert.rejects(vault.createCapsule(salt, ethers.ZeroAddress, at, digest, cid));
  await assert.rejects(vault.createCapsule(salt, recipient.address, at - 500, digest, cid));
});
test('unreadable CID, zero digest and out-of-range timestamp are refused', async () => {
  for (const malformed of ['bafy', 'bafy' + 'z'.repeat(96), cid + '/', cid + '1', 'Q' + cid.slice(1)]) {
    await assert.rejects(vault.createCapsule(salt, recipient.address, at, digest, malformed));
  }
  await assert.rejects(vault.createCapsule(salt, recipient.address, at, ethers.ZeroHash, cid));
  await assert.rejects(vault.createCapsule(salt, recipient.address, 253402300800, digest, cid));
});
test('create once and index both participants', async () => {
  const r = await (await vault.createCapsule(salt, recipient.address, at, digest, cid)).wait();
  assert.equal(r.logs[0].args.id, id);
  assert.equal(await vault.idAt(recipient.address, 0), id);
  assert.equal(await vault.count(author.address), 1n);
  assert.equal(await vault.count(other.address), 0n);
  await assert.rejects(vault.createCapsule(salt, other.address, at + 1, digest, cid));
});
test('self-addressed letter is indexed once', async () => {
  await (await vault.createCapsule(ethers.id('self'), author.address, at, digest, cid)).wait();
  assert.equal(await vault.count(author.address), 2n);
});
test('one second before deadline remains locked', async () => {
  await rpc('evm_setNextBlockTimestamp', [at - 1]);
  await rpc('evm_mine');
  assert.equal(await vault.canUnlock(id, recipient.address), false);
  await assert.rejects(vault.connect(recipient).revealCapsule.staticCall(id));
});
test('at deadline only recipient can open, first open is recorded once', async () => {
  await rpc('evm_setNextBlockTimestamp', [at]);
  await rpc('evm_mine');
  assert.equal(await vault.canUnlock(id, recipient.address), true);
  for (const u of [author, other]) await assert.rejects(vault.connect(u).revealCapsule.staticCall(id));
  const receipt = await (await vault.connect(recipient).revealCapsule(id)).wait();
  assert.equal(receipt.logs[0].args.recipient, recipient.address);
  await assert.rejects(vault.connect(recipient).revealCapsule.staticCall(id));
  assert.equal(await vault.canUnlock(id, recipient.address), true);
});
test('Lit Action with mock transport and mock key service, real EVM reads/signatures', async () => {
  const addr = await vault.getAddress();
  const source = actionSource(addr, '0x1234', 'https://sepolia.example', 'https://vault.example');
  const mockedFetch = async (_, args) => {
    const call = JSON.parse(args.body);
    return {
      ok: true,
      json: async () => ({
        result: call.method === 'eth_chainId' ? '0xaa36a7' : await rpc(call.method, call.params),
      }),
    };
  };
  let hits = 0;
  const lit = {
    Actions: {
      Encrypt: async ({ message }) => message,
      Decrypt: async ({ ciphertext }) => {
        hits++;
        return ciphertext;
      },
    },
  };
  const main = new Function('ethers', 'Lit', 'fetch', source + '\nreturn main;')(
    ethers,
    lit,
    mockedFetch,
  );
  const key = ethers.encodeBase64(ethers.randomBytes(32));
  async function request(op, signer, secret, when = at) {
    const nonce = ethers.hexlify(ethers.randomBytes(32));
    const sig = await signer.signMessage(
      [
        'ChronoVault v2 / ' + op,
        'https://vault.example',
        'Sepolia 11155111',
        addr.toLowerCase(),
        id,
        digest,
        String(when),
        nonce,
      ].join('\n'),
    );
    return main({ id, op, nonce, when, binding: digest, signature: sig, secret });
  }
  const envelope = await request('seal', author, key);
  await assert.rejects(request('open', other, envelope.wrapped));
  await assert.rejects(request('open', recipient, envelope.wrapped, at - 600));
  assert.equal(hits, 0);
  assert.equal((await request('open', recipient, envelope.wrapped)).key, key);
  await assert.rejects(
    request(
      'open',
      recipient,
      JSON.stringify({ ...JSON.parse(envelope.wrapped), id: ethers.id('mismatch') }),
    ),
  );
});
test('shared lists reject empty, duplicate, self, zero and oversized recipients', async () => {
  const create = (list) =>
    vault.createSharedCapsule.staticCall(ethers.id('group'), list, at + 600, digest, cid);
  for (const list of [
    [],
    [recipient.address, recipient.address],
    [author.address],
    [ethers.ZeroAddress],
    Array(11).fill(other.address),
  ]) {
    await assert.rejects(create(list));
  }
});
test('author and guests are indexed once and must open independently', async () => {
  const list = [recipient.address, other.address],
    deadline = at + 600;
  const result = await (
    await vault.createSharedCapsule(ethers.id('group'), list, deadline, digest, cid)
  ).wait();
  const group = result.logs[0].args.id;
  assert.deepEqual([...(await vault.readers(group))], list);
  assert.equal(await vault.count(author.address), 3n);
  assert.equal(await vault.count(recipient.address), 2n);
  assert.equal(await vault.count(other.address), 1n);
  assert.equal(await vault.canUnlock(group, author.address), false);
  await rpc('evm_setNextBlockTimestamp', [deadline]);
  await rpc('evm_mine');
  assert.equal(await vault.canUnlock(group, ethers.Wallet.createRandom().address), false);
  for (const who of [author, recipient, other]) {
    assert(await vault.canUnlock(group, who.address));
    assert.equal(await vault.openedBy(group, who.address), 0n);
    await (await vault.connect(who).revealCapsule(group)).wait();
    assert((await vault.openedBy(group, who.address)) > 0n);
    await assert.rejects(vault.connect(who).revealCapsule.staticCall(group));
  }
  assert.equal((await vault.capsules(group)).openedAt, await vault.openedBy(group, author.address));
});
test.after(() => provider.destroy());
