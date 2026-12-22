const fs = require('node:fs');
const { actionSource } = require('../lit/action.cjs');
if (fs.existsSync('.env.local')) process.loadEnvFile('.env.local');
const source = actionSource(
  process.env.NEXT_PUBLIC_VAULT_ADDRESS,
  process.env.LIT_PKP_ID,
  process.env.LIT_PUBLIC_RPC || 'https://ethereum-sepolia-rpc.publicnode.com',
);
fs.writeFileSync('action.preview.js', source);
console.log('action.preview.js');
