'use strict';
// Browser smoke tests (Node 22+). Run these from the repo root:
//   npm install --no-save --no-package-lock playwright@1.66.1
//   npx playwright install chromium
//   node --test browser-smoke.spec.cjs
// No server to start: the test opens and closes a local-only server.
// If Chromium reports missing Linux libraries, see Playwright's install-deps command.
// To reuse installed Chrome/Chromium, set PLAYWRIGHT_CHROMIUM_EXECUTABLE
// to the full path of its executable instead of running playwright install.
// Drop-frame tests are skipped on branches without drop-frame.html.
// For the unit tests only, run node --test (no Playwright needed).
//
// بالعربي: من مجلد المشروع، شغّل أوامر التثبيت والاختبار الثلاثة فوق.
// الاختبار بيشغّل سيرفر محلّي وبيسكّره لحاله. إذا صفحة drop-frame.html
// مش موجودة بهالفرع، اختبارات Drop-frame بتنترك. لاختبارات الحساب فقط،
// شغّل node --test بدون تثبيت Playwright.

const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { join } = require('node:path');
const { after, before, test } = require('node:test');
const { chromium } = require('playwright');

const paths = new Map([
  ['/', ['index.html', 'text/html']],
  ['/drop-frame.html', ['drop-frame.html', 'text/html']],
  ['/frame-window.mjs', ['frame-window.mjs', 'text/javascript']],
]);
const server = createServer(async (req, res) => {
  const entry = paths.get(req.url);
  if (!entry) return res.writeHead(404).end();
  try {
    const data = await readFile(join(__dirname, entry[0]));
    res.writeHead(200, { 'Content-Type': `${entry[1]}; charset=utf-8` }).end(data);
  } catch (error) {
    res.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
});
const hasDropFrame = existsSync(join(__dirname, 'drop-frame.html'));
const exact = text => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
let browser, origin;

before(async () => {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
  });
});

after(async () => {
  try { await browser?.close(); }
  finally { if (server.listening) await new Promise(resolve => server.close(resolve)); }
});

async function withPage(viewport, exercise) {
  const page = await browser.newPage({ viewport, locale: 'en-US' });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.setDefaultTimeout(5000);
  try {
    await exercise(page);
    assert.deepEqual(pageErrors, [], 'uncaught browser errors');
  } finally {
    await page.close();
  }
}

async function expectText(locator, text) {
  // the locator retries until the module/event handler has rendered the exact text
  await locator.filter({ hasText: exact(text) }).waitFor({ state: 'visible' });
}

for (const [label, viewport] of [
  ['desktop', { width: 1280, height: 900 }],
  ['mobile width', { width: 390, height: 844 }],
]) {
  test(`main calculator: preset, keyboard submit and error recovery (${label})`, async () => {
    await withPage(viewport, async page => {
      await page.goto(origin);
      const result = page.locator('#result');
      const end = page.getByLabel('End frame (excluded)');
      await expectText(result, '1,800 frames · 60.06 s elapsed · 00:01:00:00 (non-drop-frame)');
      await page.getByRole('button', { name: '24', exact: true }).click();
      assert.equal(await page.getByLabel('Frame rate (FPS)').inputValue(), '24');
      await expectText(result, '1,800 frames · 75 s elapsed · 00:01:15:00 (non-drop-frame)');
      await page.getByLabel('Start frame (included)').fill('24');
      await end.fill('23');
      await end.press('Enter');
      assert.match(await result.innerText(), /end.*start/i);
      assert.equal(await end.evaluate(el => el === document.activeElement), true);
      await end.fill('48');
      await end.press('Enter');
      await expectText(result, '24 frames · 1 s elapsed · 00:00:01:00 (non-drop-frame)');
    });
  });
}

for (const [rate, lastLabel, dayFrames, seconds] of [
  ['29', '23:59:59;29', 2589408, '0.033367'],
  ['59', '23:59:59;59', 5178816, '0.016683'],
]) {
  test(`drop-frame ${rate}: exclusive OUT, mode switching, invalid IN and recovery`, {
    skip: hasDropFrame ? false : 'drop-frame.html is not part of this checkout',
  }, async () => {
    await withPage({ width: 390, height: 844 }, async page => {
      await page.goto(origin);
      await page.getByRole('link', { name: /drop-frame range tool/i }).click();
      await page.getByLabel('Broadcast rate').selectOption(rate);
      await page.getByRole('button', { name: 'Load minute-boundary example' }).click();
      const count = page.locator('#count');
      const first = page.getByLabel('IN · included');
      const end = page.getByLabel('OUT · excluded');
      const mode = page.getByLabel('Enter as');
      await expectText(count, '4');
      await first.fill(lastLabel);
      await end.fill('24:00:00;00');
      await end.press('Enter');
      await expectText(count, '1');
      await expectText(page.locator('#seconds'), seconds);
      await expectText(page.locator('#out-tc'), '24:00:00;00');
      assert.equal(await end.evaluate(el => el === document.activeElement), true);
      await mode.selectOption('frames');
      assert.equal(await first.inputValue(), String(dayFrames - 1));
      assert.equal(await end.inputValue(), String(dayFrames));
      await mode.selectOption('tc');
      assert.equal(await first.inputValue(), lastLabel);
      assert.equal(await end.inputValue(), '24:00:00;00');
      await first.fill('24:00:00;00');
      await first.press('Enter');
      assert.match(await page.getByRole('alert').innerText(), /^IN:/);
      assert.equal(await first.getAttribute('aria-invalid'), 'true');
      assert.equal(await count.isVisible(), false);
      await page.getByRole('button', { name: 'Load minute-boundary example' }).click();
      await expectText(count, '4');
      assert.equal(await first.getAttribute('aria-invalid'), null);
    });
  });
}

for (const [rate, firstLabel, validOut] of [
  ['29', '00:00:59;29', '00:01:00;02'],
  ['59', '00:00:59;59', '00:01:00;04'],
]) {
  test(`drop-frame ${rate}: reject a skipped OUT label and recover after correction`, {
    skip: hasDropFrame ? false : 'drop-frame.html is not part of this checkout',
  }, async () => {
    await withPage({ width: 390, height: 844 }, async page => {
      await page.goto(`${origin}/drop-frame.html`);
      await page.getByLabel('Broadcast rate').selectOption(rate);
      const first = page.getByLabel('IN · included');
      const end = page.getByLabel('OUT · excluded');
      const alert = page.getByRole('alert');
      await first.fill(firstLabel);
      await end.fill('00:01:00;01');
      await end.press('Enter');
      assert.match(await alert.innerText(), /^OUT:.*skipped/i);
      assert.equal(await end.getAttribute('aria-invalid'), 'true');
      assert.notEqual(await first.getAttribute('aria-invalid'), 'true');
      assert.equal(await page.locator('#count').isVisible(), false);
      await end.fill(validOut);
      await end.press('Enter');
      await expectText(page.locator('#count'), '1');
      await expectText(page.locator('#out-tc'), validOut);
      assert.equal(await alert.isVisible(), false);
      assert.equal(await end.getAttribute('aria-invalid'), null);
    });
  });
}
