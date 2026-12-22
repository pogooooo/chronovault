const { ContractFactory, JsonRpcProvider, Wallet } = require('ethers');
const artifact = require('./compile.cjs');
async function deploy() {
  const url = process.env.SEPOLIA_RPC_URL;
  if (!url?.startsWith('https://') || !process.env.DEPLOYER_KEY)
    throw Error('Set a Sepolia RPC URL and a test-only deployer key in your environment.');
  const provider = new JsonRpcProvider(url);
  if ((await provider.getNetwork()).chainId !== 11155111n) throw Error('Sepolia only');
  const signer = new Wallet(process.env.DEPLOYER_KEY, provider);
  const factory = new ContractFactory(artifact.abi, artifact.evm.bytecode.object, signer);
  const contract = await factory.deploy();
  await contract.waitForDeployment();
  console.log('NEXT_PUBLIC_VAULT_ADDRESS=' + (await contract.getAddress()));
}
deploy().catch(() => {
  console.error('Deployment failed. Verify Sepolia, test ETH, and credentials.');
  process.exitCode = 1;
});
