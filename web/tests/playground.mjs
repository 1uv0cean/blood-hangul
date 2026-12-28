// End-to-end tests use the same static files as Pages. No browser dependencies ship to readers.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromium, webkit } from 'playwright-core';

const live = process.argv.includes('--live');
const browserType = process.argv.includes('--webkit') ? webkit : chromium;
const base = '/blood-hangul/';
const assets = new Map(Object.entries({
  'index.html': 'text/html', 'style.css': 'text/css', 'mark.svg': 'image/svg+xml',
  'wordmark.svg': 'image/svg+xml', 'assembly.svg': 'image/svg+xml', 'share.png': 'image/png',
  'engine.mjs': 'text/javascript', 'app.mjs': 'text/javascript', 'hangul.wasm': 'application/wasm',
}));
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const name = path.slice(base.length) || 'index.html';
  try {
    if (path.startsWith(base) && assets.has(name)) {
      const file = await readFile(new URL('../../.cache/web/' + name, import.meta.url));
      res.writeHead(200, { 'content-type': assets.get(name), 'cache-control': 'no-store' });
      return res.end(file);
    }
  } catch (error) { console.error(error.message); }
  res.writeHead(404).end();
});

async function check(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 820 }, locale: 'ko-KR' });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.setDefaultTimeout(12_000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (!r.ok()) errors.push(r.status() + ' ' + r.url()); });
  page.on('request', r => requests.push([r.method(), r.url()]));
  const $ = selector => page.locator(selector);
  const click = selector => $(selector).click();
  const field = id => $('#' + id).inputValue();
  const content = id => $('#' + id).textContent();
  const marks = () => $('#hits mark').allTextContents();
  const width = async w => {
    await page.setViewportSize({ width: w, height: 820 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'horizontal page overflow at ' + w);
  };
  await page.goto(url, { waitUntil: 'networkidle' });
  await $('#hits mark').first().waitFor();
  assert.ok(await page.evaluate(() => [...document.images].every(img => img.complete && img.naturalWidth)));
  assert.deepEqual(await marks(), ['한글', '한국', '환경']);
  for (const [method, address] of requests) {
    assert.equal(method, 'GET');
    assert.ok(address === url || (address.startsWith(url) && assets.has(address.slice(url.length))), address);
  }
  for (const w of [320, 390, 540, 768, 861, 1024, 1366]) await width(w);
  await page.waitForLoadState('networkidle');
  const loaded = requests.length;
  await click('[data-value="한ㄱ"]');
  assert.deepEqual(await marks(), ['한글', '한국']);
  await click('[data-value="한글"]');
  assert.deepEqual(await marks(), ['한글']);
  await click('[data-value="😀ㅅㅇ"]');
  assert.deepEqual(await marks(), ['😀' + '서울'.normalize('NFD')]);
  assert.match(await $('#hits .range').textContent(), /\[0, 19\)/);
  await click('[data-value="ㄳ"]');
  assert.deepEqual(await marks(), []);
  assert.equal(await field('q'), 'ㄳ');
  await click('#expand-clusters');
  assert.equal(await field('q'), 'ㄱㅅ');
  assert.deepEqual(await marks(), ['교실', '고서', '감사']);
  await $('#q').fill('');
  assert.equal(await $('#hits .empty').count(), 1);
  await click('summary');
  const rows = ['🧭한글', '😀한국', '한글', '한글', '<b>한글</b>'];
  await $('#rows').fill(rows.join('\n'));
  await $('#q').fill('한ㄱ');
  assert.deepEqual(await marks(), ['한글', '한국', '한글', '한글', '한글']);
  assert.equal(await $('#hits b').count(), 0);
  assert.match(await $('#hits .range').first().textContent(), /\[4, 10\)/);
  assert.match(await content('snippet'), /🧭한글/);
  await $('#rows').fill(('한글'.repeat(62) + '\n').repeat(31));
  assert.ok(await $('#rows-limit').isVisible());
  assert.equal((await marks()).length, 30);
  await $('#q').fill('한글'.repeat(60));
  await width(320);
  await click('#reset-rows');
  assert.ok(await $('#rows-limit').isHidden());
  await click('summary');
  await click('[data-value="ㅎㄱ"]');
  await click('#lang');
  assert.equal(await $('html').getAttribute('lang'), 'en');
  assert.equal(page.url(), url + '?lang=en');
  assert.deepEqual(await marks(), ['한글', '한국', '환경']);
  await width(320);
  await click('#lang');
  await $('#tab-search').press('ArrowRight');
  assert.equal(await $('#tab-particle').getAttribute('aria-selected'), 'true');
  assert.equal(await $('#particles dd').last().textContent(), '서울로');
  await click('[data-value="부산"]');
  assert.match(await content('particle-status'), /부산으로/);
  assert.equal(await $('#particles dd').last().textContent(), '부산으로');
  await click('[data-value="2026"]');
  assert.deepEqual(await $('#particles dd').allTextContents(), Array(5).fill('None'));
  await click('#tab-keys');
  assert.equal(await content('keys-out'), '안녕');
  await click('#key-dir [data-value="to"]');
  assert.equal(await field('keys'), '안녕');
  await $('#keys').fill('값'.repeat(40));
  assert.equal(await content('keys-out'), 'rkqt'.repeat(40));
  await click('#key-dir [data-value="from"]');
  assert.equal(await field('keys'), 'rkqt'.repeat(40));
  assert.equal(await content('keys-out'), '값'.repeat(40));
  await width(390);
  await click('#tab-jamo');
  assert.equal(await content('jamo-out'), 'ㅎㅏㄴㄱㅡㄹ');
  await $('#jamo').fill('한'.repeat(120));
  await click('#jamo-op [data-value="compose"]');
  assert.equal(await field('jamo'), 'ㅎㅏㄴ'.repeat(120));
  assert.equal(await content('jamo-out'), '한'.repeat(120));
  await click('#jamo-style [data-value="conjoining"]');
  assert.equal(await field('jamo'), '한'.normalize('NFD').repeat(120));
  assert.equal(await content('jamo-out'), '한'.repeat(120));
  await click('[data-value="대한민국"]');
  assert.equal(await content('jamo-out'), 'ㄷㅎㅁㄱ');
  await width(320);

  // Exercise the visible copy fallback without reading or overwriting the machine clipboard.
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  for (const [button, expected] of [
    ['#copy-install', 'blood pkg add github:1uv0cean/blood-hangul@v0.2.0 --name hangul'],
    ['#copy-code', await content('snippet')], ['[data-copy="jamo"]', 'ㄷㅎㅁㄱ'],
  ]) {
    await click(button);
    assert.ok(await $('#manual').isVisible());
    assert.equal(await field('manual-text'), expected);
    await click('#manual button');
  }
  assert.deepEqual(requests.slice(loaded), [], 'interaction triggered a network request');
  assert.equal(page.url(), url);
  assert.deepEqual(errors, []);
  console.log(browserType.name() + ' OK | ' + (live ? 'Pages' : 'local') +
    ' | 4 tools, Korean and English, 320–1366px, 3 copy fallbacks, no input requests');
  await context.close();
}

let browser;
try {
  if (!live) {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
  }
  const url = live ? 'https://1uv0cean.github.io' + base : 'http://127.0.0.1:' + server.address().port + base;
  browser = await browserType.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined });
  await check(browser, url);
} finally {
  await browser?.close();
  if (server.listening) server.close();
}
