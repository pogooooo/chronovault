async function main({ op, id, signature, when, binding, secret, nonce }) {
  const utils = ethers.utils || ethers;
  if (
    !/^0x[a-f0-9]{64}$/.test(id) ||
    !/^0x[a-f0-9]{64}$/.test(binding) ||
    typeof nonce !== 'string' ||
    !/^0x[a-f0-9]{64}$/.test(nonce) ||
    !Number.isSafeInteger(when) ||
    !['open', 'seal'].includes(op)
  )
    throw Error('Bad request');
  const text = [
    'ChronoVault v2 / ' + op,
    ORIGIN,
    'Sepolia 11155111',
    VAULT,
    id,
    binding,
    String(when),
    nonce,
  ].join('\n');
  const user = utils.verifyMessage(text, signature);
  async function ask(method, params) {
    const r = await fetch(RPC, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    if (!r.ok) throw Error('Chain unavailable');
    const body = await r.json();
    if (!body.result || body.error) throw Error('No RPC result');
    return body.result;
  }
  if (Number(await ask('eth_chainId', [])) !== 11155111) throw Error('Wrong network');
  const block = await ask('eth_getBlockByNumber', ['latest', false]);
  if (!Number.isSafeInteger(Number(block.timestamp)) || Math.abs(Number(block.timestamp) - when) > 180)
    throw Error('Expired');
  if (op === 'seal') {
    if (typeof secret !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(secret)) throw Error('Key format');
    const message = JSON.stringify({ v: 1, id, key: secret, author: user.toLowerCase(), vault: VAULT });
    return { wrapped: await Lit.Actions.Encrypt({ pkpId: PKP, message }) };
  }
  const api = new utils.Interface([
    'function openedBy(bytes32,address) view returns(uint64)',
    'function canUnlock(bytes32,address) view returns(bool)',
    'function capsules(bytes32) view returns(address author,address recipient,uint64 unlockAt,uint64 openedAt,bytes32 digest,string cid)',
  ]);
  async function read(name, args) {
    const data = api.encodeFunctionData(name, args);
    return api.decodeFunctionResult(name, await ask('eth_call', [{ to: VAULT, data }, block.number]));
  }
  const [allowed] = await read('canUnlock', [id, user]);
  if (allowed !== true) throw Error('Locked');
  const c = await read('capsules', [id]);
  const [openedBy] = await read('openedBy', [id, user]);
  if (c.digest !== binding || String(openedBy) === '0') throw Error('Unconfirmed');
  const result = JSON.parse(await Lit.Actions.Decrypt({ pkpId: PKP, ciphertext: secret }));
  if (
    result.v !== 1 ||
    result.id !== id ||
    result.vault !== VAULT ||
    result.author !== c.author.toLowerCase()
  )
    throw Error('Wrong capsule');
  return { key: result.key };
}
