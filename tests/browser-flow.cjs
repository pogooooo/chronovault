// Only uses a fresh headless profile, local fixtures and a loopback-only production server.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const fs = require('node:fs');
const { createServer } = require('node:http');
const next = require('next');
const offline = pathToFileURL(resolve('체험.html')).href;
fs.mkdirSync('artifacts', { recursive: true });
const errors = [];
async function exercise(browser, url, local) {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    reducedMotion: local ? 'no-preference' : 'reduce',
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
  });
  try {
    const page = await ctx.newPage();
    page.setDefaultTimeout(12500);
    page.on('pageerror', (err) => {
      console.error(err.message);
      errors.push(err.message);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') {
        console.error(m.text().slice(0, 300));
        errors.push(m.text().slice(0, 140));
      }
    });
    await page.route('**/*', async (r) => {
      const value = r.request().url();
      if (
        (local && value === offline) ||
        (!local && value.startsWith(url)) ||
        value.startsWith('data:') ||
        value.startsWith('blob:')
      )
        return r.continue();
      errors.push('outside request');
      await r.abort();
    });
    const response = await page.goto(url);
    if (!local) {
      const csp = response.headers()['content-security-policy'];
      assert.match(csp, /script-src 'nonce-/);
      const again = await ctx.request.get(url);
      assert.notEqual(again.headers()['content-security-policy'], csp);
      const rejected = await ctx.request.post(url + 'api/vault/challenge', {
        data: {},
        headers: { Origin: 'https://foreign.example' },
      });
      assert.equal(rejected.status(), 403);
      assert.match(rejected.headers()['cache-control'], /no-store/);
    }
    const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
    const click = async (name) => button(name).click();
    const waitText = async (txt) => page.getByText(txt, { exact: true }).waitFor({ state: 'visible' });
    const card = (n) => page.locator('.card').nth(n);
    const close = () => click('닫기');
    const shot = async (name) =>
      page.screenshot({ path: 'artifacts/' + name + '.png', fullPage: true, animations: 'disabled' });
    const desktop = page.locator('.docket');
    const selectedTitle = desktop.locator('h2');
    const readyFrame = () =>
      page.evaluate(
        () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(true)))),
      );
    async function viewport(width, height = 844) {
      await page.setViewportSize({ width, height });
      await desktop.waitFor({ state: width > 840 ? 'visible' : 'hidden' });
      await readyFrame();
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'horizontal overflow at ' + width,
      );
    }
    await page.locator('.hero canvas').waitFor();
    await card(3).waitFor();
    await page.evaluate(() => document.fonts.ready);
    await readyFrame();
    await shot(local ? 'offline' : 'desktop');
    assert.equal(await selectedTitle.innerText(), '오늘의 나에게');
    assert.equal(
      await page
        .locator('.stamp i')
        .evaluateAll((els) => new Set(els.map((el) => getComputedStyle(el).backgroundImage)).size),
      4,
    );
    if (!local) {
      await button('애니메이션 재생').waitFor();
      const orb = desktop.locator('.orb');
      const image = await orb.screenshot();
      await orb.press('ArrowRight');
      await readyFrame();
      assert(!image.equals(await orb.screenshot()), 'arrow key should rotate model');
      await orb.press('Home');
    }
    if (local) {
      const hero = page.locator('.hero canvas');
      const box = await hero.boundingBox();
      const before = await hero.screenshot();
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 100, y + 25, { steps: 4 });
      const after = await hero.screenshot();
      assert(!before.equals(after), 'drag should change the rendered angle');
      await page.mouse.up();
      await click('애니메이션 일시정지');
      await button('애니메이션 재생').waitFor();
      await click('애니메이션 재생');
    }
    console.log(local ? 'offline' : 'Next', 'loaded');
    await card(1).click();
    assert.equal(await selectedTitle.innerText(), '겨울의 첫눈');
    assert.equal(await card(1).getAttribute('aria-pressed'), 'true');
    assert.equal(await card(0).getAttribute('aria-pressed'), 'false');
    assert(await desktop.locator('.primary').isDisabled());
    await click('격자로 보기');
    assert.equal(await selectedTitle.innerText(), '겨울의 첫눈');
    await click('목록으로 보기');
    await viewport(390);
    if (!local) await shot('mobile');
    await card(1).click();
    await page.locator('dialog canvas').waitFor();
    assert(await page.locator('dialog .primary').isDisabled());
    await close();
    for (const width of [320, 360, 390, 600, 601, 768, 840, 841, 1024, 1366, 1440])
      await viewport(width);
    await viewport(1440, 960);
    await desktop.locator('canvas').waitFor();
    await click('봉인 중');
    assert.equal(await page.locator('.card').count(), 1);
    await card(0).click();
    assert(await desktop.locator('.primary').isDisabled());
    assert(!(await page.locator('dialog').isVisible()));
    await click('보낸 캡슐');
    await card(0).click();
    assert.equal(await desktop.locator('.primary').count(), 0);
    await desktop.locator('.sent-note').waitFor();
    await click('개봉 가능');
    await card(0).click();
    await click('캡슐 열기');
    await page.locator('.letter').waitFor();
    if (local)
      await page
        .locator('dialog .letter')
        .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    await shot(local ? 'opened-offline' : 'opened');
    await click('보관함으로');
    await click('전체');
    await click('목록으로 보기');
    await page.setViewportSize({ width: 360, height: 800 });
    await shot('list');
    await click('격자로 보기');
    for (const width of [320, 360, 390, 600, 601, 768, 840, 841, 1024, 1366, 1440]) {
      await viewport(width);
      if (width === 390 || width === 1024) await shot('vault-' + width);
    }
    await viewport(390);
    await click('사용 안내');
    await click('확인');
    await click('새 캡슐 만들기');
    await shot('new');
    await click('다음');
    await page.locator('dialog').getByRole('alert').waitFor();
    const title = '검증용 비공개 제목';
    const note = '<b>평문 확인</b> 안녕! 🌙';
    const pass = 'this is test data 123';
    await page.getByPlaceholder('편지 제목').fill(title);
    await page.locator('textarea').fill(note);
    await page.locator('input[type=file]').setInputFiles({
      name: 'photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64',
      ),
    });
    await page.locator('img.preview').waitFor();
    const fileInput = page.locator('input[type=file]');
    await fileInput.setInputFiles({
      name: 'wrong.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('<html>invalid</html>'),
    });
    await page.locator('dialog').getByRole('alert').waitFor();
    assert.equal(await page.locator('.attachment').count(), 1);
    const video = await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const stream = canvas.captureStream(10);
      const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });
      const chunks = [];
      const done = new Promise((resolve) => {
        rec.ondataavailable = (e) => chunks.push(e.data);
        rec.onstop = async () =>
          resolve(Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer())));
      });
      rec.start();
      for (const color of ['teal', 'orange', 'teal']) {
        const pen = canvas.getContext('2d');
        pen.fillStyle = color;
        pen.fillRect(0, 0, 64, 64);
        await new Promise((resolve) => setTimeout(resolve, 130));
      }
      rec.stop();
      stream.getTracks().forEach((t) => t.stop());
      return done;
    });
    const pdf = Buffer.alloc(520000, 32);
    pdf.write('%PDF-1.4\n% Test document\n');
    pdf.write('%%EOF', pdf.length - 5);
    const wav = Buffer.alloc(8044, 128);
    wav.write('RIFF');
    wav.writeUInt32LE(wav.length - 8, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(8000, 24);
    wav.writeUInt32LE(8000, 28);
    wav.writeUInt16LE(1, 32);
    wav.writeUInt16LE(8, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(8000, 40);
    await fileInput.setInputFiles([
      { name: 'memo.pdf', mimeType: 'application/pdf', buffer: pdf },
      { name: 'sound.wav', mimeType: 'audio/wav', buffer: wav },
      { name: 'clip.webm', mimeType: 'video/webm', buffer: Buffer.from(video) },
    ]);
    await page.locator('.attachment').nth(3).waitFor();
    assert.equal(await page.locator('.attachment').count(), 4);
    await click('다음');
    await click('다른 지갑');
    await page.getByPlaceholder('0x…').fill('invalid');
    await click('다음');
    await page.locator('dialog').getByRole('alert').waitFor();
    await click('나에게 보내기');
    await click('함께 열기');
    const input = page.locator('#guest');
    const address = '0x' + '0'.repeat(38);
    for (const suffix of ['69', '70']) {
      await input.fill(address + suffix);
      await click('추가');
    }
    await input.fill(address + '69');
    await click('추가');
    await page.locator('dialog').getByRole('alert').waitFor();
    assert.equal(await page.locator('.reader').count(), 3);
    await input.fill('');
    await click('공유 2 삭제');
    await input.fill(address + '71');
    await click('추가');
    await shot('shared');
    assert(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth));
    await click('다음');
    await click('1시간 뒤');
    await click('5분 뒤');
    await click('30초 뒤');
    await click('다음');
    await page.locator('input[type=password]').first().fill(pass);
    await page.locator('input[type=password]').last().fill('different');
    await click('봉인하기');
    await waitText('두 비밀번호가 일치하지 않아요.');
    await page.locator('input[type=password]').last().fill(pass);
    await click('봉인하기');
    await waitText('캡슐을 봉인했어요.');
    const safe = await page.evaluate(
      (values) => values.every((v) => !JSON.stringify(localStorage).includes(v)),
      [title, pass, '평문 확인', 'data:image', '"key"'],
    );
    assert(safe);
    const stored = async () =>
      page.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const req = indexedDB.open('chronovault-files-v2');
            req.onerror = () => reject(req.error);
            req.onsuccess = () => {
              const db = req.result;
              const read = db.transaction('ciphertext').objectStore('ciphertext').getAll();
              read.onsuccess = () => {
                db.close();
                resolve(
                  read.result.map((row) => [
                    row.length,
                    /memo\.pdf|sound\.wav|평문 확인|data:image|this is test data/.test(row),
                  ]),
                );
              };
              read.onerror = () => reject(read.error);
            };
          }),
      );
    const rows = await stored();
    assert(rows.length === 1 && rows[0][0] > 500000 && !rows[0][1]);
    await page.reload();
    await card(4).waitFor();
    await card(0).click();
    assert(await page.locator('dialog .primary').isDisabled());
    if (!local) await page.clock.setFixedTime(new Date(Date.now() + 360000));
    const pwd = page.locator('input[type=password]');
    await pwd.waitFor({ timeout: 42000 });
    await pwd.fill('wrong password');
    await click('캡슐 열기');
    await page.locator('dialog').getByRole('alert').waitFor();
    await pwd.fill(pass);
    await click('캡슐 열기');
    await waitText(note);
    await waitText(title);
    assert.equal(await page.locator('.letter .paper *').count(), 0);
    assert(await page.locator('.letter img').isVisible());
    await page.locator('.letter video').scrollIntoViewIfNeeded();
    await page.locator('.letter audio').scrollIntoViewIfNeeded();
    await page.locator('.letter video,.letter audio').evaluateAll((els) =>
      Promise.all(
        els.map(async (el) => {
          el.muted = true;
          await el.play();
          el.pause();
        }),
      ),
    );
    await page
      .waitForFunction(
        () =>
          ['audio', 'video'].every((tag) => document.querySelector('.letter ' + tag)?.readyState >= 1),
        undefined,
        { timeout: 7000 },
      )
      .catch(async (e) => {
        console.log(
          await page
            .locator('video,audio')
            .evaluateAll((els) =>
              els.map((el) => [
                el.tagName,
                el.readyState,
                el.networkState,
                el.error?.message,
                el.currentSrc.slice(0, 12),
              ]),
            ),
        );
        await shot('media-fail');
        throw e;
      });
    assert.equal(await page.locator('.letter .attachment').count(), 4);
    const pending = page.waitForEvent('download');
    await page.getByRole('link', { name: 'memo.pdf 저장' }).click();
    const download = await pending;
    assert.equal(download.suggestedFilename(), 'memo.pdf');
    const parts = [];
    for await (const part of await download.createReadStream()) parts.push(part);
    assert.deepEqual(Buffer.concat(parts), pdf);
    await shot('attachments');
    assert(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth));
    await click('보관함으로');
    await viewport(1280, 800);
    await click('개봉 완료');
    assert((await selectedTitle.innerText()).startsWith('비공개 편지'));
    assert(!(await page.locator('body').innerText()).includes(title));
    await click('다시 읽기');
    await pwd.fill(pass);
    await page.locator('dialog').getByRole('button', { name: '다시 읽기' }).click();
    await waitText(note);
    await click('보관함으로');
    await click('체험 모드');
    await click('체험 기록 초기화');
    await click('초기화');
    await waitText('체험 기록을 초기화했어요.');
    assert.equal(await page.locator('.card').count(), 4);
    assert.deepEqual(await stored(), []);
    console.log('flows passed');
  } finally {
    await ctx.close();
  }
}
async function main() {
  const app = next({ dev: false, hostname: '127.0.0.1' });
  await app.prepare();
  const server = createServer(app.getRequestHandler());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.BROWSER_CHANNEL || 'chrome',
      headless: true,
      args: ['--enable-unsafe-swiftshader'],
    });
    await exercise(browser, 'http://127.0.0.1:' + server.address().port + '/', false);
    await exercise(browser, offline, true);
    const fallback = await browser.newPage({ viewport: { width: 320, height: 735 } });
    await fallback.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...options) {
        if (type === 'webgl2') return null;
        return original.call(this, type, ...options);
      };
    });
    await fallback.goto(offline);
    await fallback.locator('.card').first().click();
    await fallback.getByRole('button', { name: '캡슐 열기' }).click();
    await fallback.locator('dialog .split:not(.ready)').waitFor();
    const reader = fallback.locator('.letter');
    await reader.waitFor();
    await reader.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    assert.equal(await reader.evaluate((el) => getComputedStyle(el).opacity), '1');
    assert.match(await reader.innerText(), /어느새 이 편지를/);
    await fallback.screenshot({ path: 'artifacts/fallback.png' });
    assert.equal(await fallback.locator('canvas').count(), 0);
    await fallback.getByRole('button', { name: '보관함으로' }).click();
    await fallback.locator('dialog').waitFor({ state: 'hidden' });
    assert.deepEqual(errors, []);
    console.log('Offline without WebGL passed');
  } finally {
    await browser?.close();
    server.closeAllConnections();
    server.close();
    await app.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
