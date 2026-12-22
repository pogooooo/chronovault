// Render our model at both end positions for browsers with WebGL disabled.
const { chromium } = require('playwright-core');
const esbuild = require('esbuild');
const fs = require('node:fs');
async function main() {
  const js = esbuild.buildSync({
    stdin: {
      contents: `
   import {buildCapsule} from './app/capsule';
   import { WebGLRenderer, PerspectiveCamera } from 'three';
   const renderer=new WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
   renderer.setSize(1440,960);
   const camera=new PerspectiveCamera(27,1.5,.05,60);
   const model=buildCapsule();
   window.frame = p=>{
    camera.position.z=p?7.95:7.24;
    model.animate(.25,p,0,0);
    renderer.render(model.scene,camera);
    return renderer.domElement.toDataURL();
   }
  `,
      resolveDir: process.cwd(),
    },
    write: false,
    bundle: true,
    minify: true,
  }).outputFiles[0].text;
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage();
    page.on('pageerror', (msg) => console.error(msg));
    await page.addScriptTag({ content: js });
    for (const [file, p] of [
      ['capsule', 0],
      ['opened', 1],
    ]) {
      const png = await page.evaluate((n) => window.frame(n), p);
      fs.writeFileSync('public/' + file + '.png', Buffer.from(png.split(',')[1], 'base64'));
    }
  } finally {
    await browser.close();
  }
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
