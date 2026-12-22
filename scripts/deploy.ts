import pkg from "hardhat";
const { ethers } = pkg as any;

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying TimeCapsule with account:", deployer.address);

  const balance = await deployer.provider.getBalance(deployer.address);
  console.log("Account balance:", ethers.formatEther(balance), "ETH");

  const TimeCapsule = await ethers.getContractFactory("TimeCapsule");
  const contract = await TimeCapsule.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log("\n✅ TimeCapsule deployed to:", address);
  console.log("\n👉 .env.local에 아래 줄을 붙여넣으세요:");
  console.log(`NEXT_PUBLIC_CONTRACT_ADDRESS=${address}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
