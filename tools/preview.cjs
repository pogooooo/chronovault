// A self-contained, network-disabled entry. No string substitution of component source.
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const esbuild = require('esbuild');
const { outputFiles } = esbuild.buildSync({
  stdin: {
    contents: `
   import Vault from './app/page';
   import {createRoot} from 'react-dom/client';
   createRoot(document.getElementById('app')).render(<Vault/>);
 `,
    loader: 'tsx',
    resolveDir: process.cwd(),
  },
  alias: { 'next/dynamic': './tools/offline-dynamic.ts' },
  write: false,
  bundle: true,
  minify: true,
  legalComments: 'inline',
  jsx: 'automatic',
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_VAULT_ADDRESS': '""' },
});
const code = outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const digest = (s) => "'sha256-" + createHash('sha256').update(s).digest('base64') + "'";
const styles = fs
  .readFileSync('app/style.css', 'utf8')
  .replace(/\r\n?/g, '\n')
  .replace(/url\('\/(.*?)'\)/g, (_, name) => {
    const mime = name.endsWith('woff2')
      ? 'font/woff2'
      : name.endsWith('webp')
        ? 'image/webp'
        : 'image/png';
    return 'url(data:' + mime + ';base64,' + fs.readFileSync('public/' + name).toString('base64') + ')';
  });
const policy =
  "default-src 'none'; base-uri 'none'; form-action 'none'; img-src data: blob:; media-src blob:; font-src data:; style-src " +
  digest(styles) +
  '; script-src ' +
  digest(code) +
  "; connect-src 'none'";
fs.writeFileSync(
  '체험.html',
  '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="' +
    policy +
    '"><title>ChronoVault · 오프라인 체험</title><style>' +
    styles +
    '</style></head><body><div id="app"></div><script>' +
    code +
    '</script></body></html>',
);
console.log('체험.html');
