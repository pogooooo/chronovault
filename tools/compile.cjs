const solc = require('solc'),
  fs = require('node:fs'),
  path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../contracts/TimeCapsule.sol'), 'utf8');
const out = JSON.parse(
  solc.compile(
    JSON.stringify({
      language: 'Solidity',
      sources: { 'TimeCapsule.sol': { content: source } },
      settings: {
        optimizer: { enabled: true, runs: 200 },
        evmVersion: 'paris',
        outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
      },
    }),
  ),
);
if (out.errors?.some((e) => e.severity === 'error'))
  throw Error(out.errors.map((e) => e.formattedMessage).join('\n'));
module.exports = out.contracts['TimeCapsule.sol'].TimeCapsule;
if (require.main === module) console.log('TimeCapsule.sol · OK', solc.version());
