// Register the generated, fixed source on a dedicated Chipotle PKP.
// Neither the RPC host, the contract nor the PKP can be overridden by js_params.
function actionSource(contract, pkp, rpc, appOrigin = process.env.APP_ORIGIN) {
  const app = new URL(appOrigin);
  if (
    app.origin !== appOrigin ||
    (app.protocol !== 'https:' &&
      !(app.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(app.hostname)))
  )
    throw Error('Invalid APP_ORIGIN');
  const url = new URL(rpc);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^0x[a-fA-F0-9]{40}$/.test(contract) ||
    !/^0x[0-9a-fA-F]{1,130}$/.test(pkp)
  )
    throw Error('Invalid public Lit configuration');
  return [
    'const ORIGIN=' + JSON.stringify(app.origin) + ';',
    'const VAULT=' + JSON.stringify(contract.toLowerCase()) + ';',
    'const PKP=' + JSON.stringify(pkp) + ';',
    'const RPC=' + JSON.stringify(url.href) + ';',
    require('node:fs')
      .readFileSync(require('node:path').join(process.cwd(), 'lit', 'gate.js'), 'utf8')
      .replaceAll('\r\n', '\n')
      .trim(),
  ].join('\n');
}
module.exports = { actionSource };
if (require.main === module) {
  if (require('node:fs').existsSync('.env.local')) process.loadEnvFile('.env.local');
  process.stdout.write(
    actionSource(
      process.env.NEXT_PUBLIC_VAULT_ADDRESS,
      process.env.LIT_PKP_ID,
      process.env.LIT_PUBLIC_RPC || 'https://ethereum-sepolia-rpc.publicnode.com',
    ),
  );
}
