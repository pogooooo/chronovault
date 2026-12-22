// In-process Hardhat EDR, no external RPC, deployed keys, disk state or HTTP listener.
const { Wallet, getBytes } = require('ethers');
const edr = require('@nomicfoundation/edr');

async function createChain() {
  const ctx = new edr.EdrContext();
  await ctx.registerProviderFactory(edr.L1_CHAIN_TYPE, edr.l1ProviderFactory());
  const accounts = Array.from({ length: 3 }, () => Wallet.createRandom());
  const instance = await ctx.createProvider(
    edr.L1_CHAIN_TYPE,
    {
      allowBlocksWithSameTimestamp: false,
      allowUnlimitedContractSize: false,
      bailOnCallFailure: true,
      bailOnTransactionFailure: true,
      chainId: 31337n,
      networkId: 31337n,
      blockGasLimit: 30000000n,
      coinbase: Buffer.alloc(20),
      hardfork: edr.CANCUN,
      precompileOverrides: [],
      minGasPrice: 0n,
      observability: {},
      mining: { autoMine: true, memPool: { order: edr.MineOrdering.Fifo } },
      ownedAccounts: accounts.map((x) => x.privateKey),
      genesisState: [
        ...edr.l1GenesisState(edr.SpecId.Cancun),
        ...accounts.map((a) => ({
          address: Buffer.from(getBytes(a.address)),
          balance: 10n ** 21n,
        })),
      ],
    },
    { enable: false, decodeConsoleLogInputsCallback: () => [], printLineCallback: () => {} },
    { subscriptionCallback: () => {} },
    new edr.ContractDecoder(),
  );
  return instance;
}
const ready = createChain();
let requestId = 0;
module.exports = {
  async request({ method, params = [] }) {
    const response = await (
      await ready
    ).handleRequest(JSON.stringify({ jsonrpc: '2.0', id: ++requestId, method, params }));
    const raw = response.data;
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (data.error) throw Object.assign(new Error(data.error.message), data.error);
    return data.result;
  },
};
