// End-to-end tests use the same static files as Pages. No browser dependencies ship to readers.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromium, devices, webkit } from 'playwright-core';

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
  const versioned = new Set(['app.mjs', 'style.css', 'engine.mjs', 'hangul.wasm']);
  const build = new URL(await $('script[type=module][src]').getAttribute('src'), url).searchParams.get('build');
  assert.match(build, /^[a-f0-9]{16}$/);
  for (const [method, address] of requests) {
    assert.equal(method, 'GET');
    if (address === url) continue;
    const name = address.slice(url.length).split('?')[0];
    assert.ok(address.startsWith(url) && assets.has(name), address);
    assert.equal(address, url + name + (versioned.has(name) ? '?build=' + build : ''));
  }
  for (const name of versioned) assert.ok(requests.some(([, target]) => target === url + name + '?build=' + build));
  for (const w of [320, 390, 540, 768, 861, 1024, 1366]) await width(w);
  await page.waitForLoadState('networkidle');
  const loaded = requests.length;
  await click('[data-value="한ㄱ"]');
  assert.deepEqual(await marks(), ['한글', '한국']);
  await click('[data-value="한글"]');
  assert.deepEqual(await marks(), ['한글']);
  // Typing 한글 one key at a time narrows the sample list.
  for (const [typed, count] of [['ㅎ', 3], ['하', 2], ['한', 2], ['한ㄱ', 2], ['한그', 1], ['한글', 1]]) {
    await $('#q').fill(typed);
    assert.equal((await marks()).length, count, typed);
  }
  // Every smart example finds its row and says why; classic search misses the same query.
  for (const [query, first, badge] of [['한그', '한글', '입력 중'], ['삭', '사과', '입력 중'], ['성', '서울', '입력 중'],
    ['서울 역', '서울역', '띄어쓰기 무시'], ['gksrmf', '한글', '영문 자판 gksrmf → 한글'], ['한굴', '한글', '오타 1타']]) {
    await click(`.chips[data-for="q"] [data-value="${query}"]`);
    assert.equal((await marks())[0], first, query);
    assert.equal(await $('#hits .badge').first().textContent(), badge, query);
    assert.match(await content('snippet'), /hangul\.SmartQuery\.new/);
    await click('#search-mode [data-value="legacy"]');
    assert.deepEqual(await marks(), [], 'classic ' + query);
    assert.match(await content('snippet'), /hangul\.find_match/);
    await click('#search-mode [data-value="smart"]');
  }
  // Each advanced option is a keyboard-operable checkbox that changes both the list and the code.
  await $('#advanced summary').press('Enter');
  for (const [option, field, query] of [['composing', 'composing', '삭'], ['ignoreSpaces', 'ignore_spaces', '서울 역'],
    ['keyboard', 'keyboard', 'gksrmf'], ['typo', 'typo', '한굴']]) {
    await $('#q').fill(query);
    assert.ok((await marks()).length, query);
    await $(`[data-option="${option}"]`).press('Space');
    assert.deepEqual(await marks(), [], option + ' off');
    assert.match(await content('snippet'), new RegExp(`SearchOptions \\{.*${field}: false`));
    await $(`[data-option="${option}"]`).press('Space');
    assert.match(await content('snippet'), /SearchOptions\.live\(\)/);
  }
  await $('#q').fill('ㅎㄱ');
  assert.doesNotMatch(await content('snippet'), /\.top\(/);
  await click('#list-code');
  assert.match(await content('snippet'), /let rows: Vec<str> = \[[\s\S]*"한국어 사전",[\s\S]*query\.top\(rows, 30\)/);
  await width(320);
  await click('#list-code');
  // Synthetic composition events (not a real IME): intermediate values keep their results and are not rewritten.
  const compose = (type, value) => $('#q').evaluate((input, [type, value]) => {
    if (value !== null) input.value = value;
    input.dispatchEvent(type === 'input'
      ? new InputEvent('input', { bubbles: true, isComposing: true, data: value })
      : new CompositionEvent(type, { bubbles: true }));
  }, [type, value]);
  await compose('compositionstart', null);
  for (const [value, count] of [['ㅎ', 3], ['하', 2], ['한', 2], ['한ㄱ', 2], ['한그', 1], ['한글', 1]]) {
    await compose('input', value);
    assert.equal((await marks()).length, count, 'composing ' + value);
    assert.equal(await field('q'), value);
  }
  await compose('input', '가'.repeat(121));
  assert.equal(await field('q'), '가'.repeat(121), 'trimmed during composition');
  await compose('compositionend', null);
  assert.equal(await field('q'), '가'.repeat(120));
  // Let Chromium update the composing range itself. This covers replacement and commit
  // in the browser's editor, independently of the synthetic event handler checks above.
  if (browserType === chromium) {
    const input = await context.newCDPSession(page);
    await $('#q').fill('');
    await $('#q').focus();
    for (const text of ['ㅎ', '하', '한', '한ㄱ', '한그', '한글']) {
      await input.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
      assert.equal(await field('q'), text);
      assert.equal((await marks())[0], text.length === 1 ? '한' : '한글');
    }
    await input.send('Input.insertText', { text: '한글' });
    assert.equal(await field('q'), '한글');
    assert.deepEqual(await marks(), ['한글']);
    // At the limit the editor's own composition stays whole until commit, then only the excess goes.
    const full = '가'.repeat(120);
    await $('#q').fill(full);
    await $('#q').press('End');
    for (const text of ['ㅎ', '하', '한']) {
      await input.send('Input.imeSetComposition', { text, selectionStart: 1, selectionEnd: 1 });
      assert.equal(await field('q'), full + text);
    }
    await input.send('Input.insertText', { text: '한' });
    assert.equal(await field('q'), full);
    // Deleting a composition jamo by jamo, then a space and the next word.
    await $('#q').fill('');
    for (const text of ['ㅎ', '하', '한', '하', 'ㅎ', '']) {
      await input.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
      assert.equal(await field('q'), text);
    }
    for (const [typed, commit] of [['서울', true], [' ', true], ['여', false], ['역', true]]) {
      if (typed === ' ') await input.send('Input.insertText', { text: typed });
      else await input.send('Input.imeSetComposition', { text: typed, selectionStart: typed.length, selectionEnd: typed.length });
      if (commit && typed !== ' ') await input.send('Input.insertText', { text: typed });
    }
    assert.equal(await field('q'), '서울 역');
    assert.deepEqual(await marks(), ['서울역']);
    await input.detach();
  }
  // The badge names the direction of the keyboard layout correction.
  await click('#rows-details summary');
  await $('#rows').fill('go\n해\n해리\n대구\n재가\nwork\nnetwork\nmeans');
  for (const [query, expected] of [['go', ['go']], ['work', ['work', 'work']], ['eorn', ['대구']],
    ['문', []], ['재가', ['재가', 'work']]]) {
    await $('#q').fill(query);
    assert.deepEqual(await marks(), expected, query);
    if (query === 'work') assert.deepEqual(await $('#hits .text').allTextContents(), ['work', 'network']);
  }
  await $('#rows').fill('hello');
  await $('#q').fill('ㅗ디ㅣㅐ');
  assert.equal(await $('#hits .badge').textContent(), '한글 자판 ㅗ디ㅣㅐ → hello');
  await $('#rows').fill('한글\n한글 교실');
  await $('#q').fill('GKSRMF');
  assert.equal(await $('#hits .badge').first().textContent(), '영문 자판 GKSRMF → 한글');
  await $('#rows').fill('날씨\n우리 나랴\n날');
  await $('#q').fill('나라');
  assert.deepEqual(await marks(), ['나랴']);
  await $('#rows').fill('갤럭시 S24\n갤럭시 S25');
  await $('#q').fill('갤럭씨 S24');
  assert.deepEqual(await marks(), ['갤럭시 S24']);
  await click('#reset-rows');
  await click('#rows-details summary');
  await click('[data-value="😀ㅅㅇ"]');
  assert.deepEqual(await marks(), ['😀' + '서울'.normalize('NFD')]);
  assert.match(await $('#hits .range').textContent(), /\[0, 19\)/);
  await click('[data-value="ㄳ"]');
  assert.deepEqual(await marks(), ['감사', '교실', '고서']); // smart search splits the cluster
  assert.ok(await $('#expand-clusters').isHidden());
  await click('#search-mode [data-value="legacy"]');
  assert.deepEqual(await marks(), []);
  assert.equal(await field('q'), 'ㄳ');
  await click('#expand-clusters');
  assert.equal(await field('q'), 'ㄱㅅ');
  assert.deepEqual(await marks(), ['교실', '고서', '감사']);
  await click('#search-mode [data-value="smart"]');
  await $('#q').fill('');
  assert.equal(await $('#hits .empty').count(), 1);
  await click('#rows-details summary');
  const rows = ['🧭한글', '😀한국', '한글', '한글', '<b>한글</b>'];
  await click('#search-mode [data-value="legacy"]'); // classic search keeps row order
  await $('#rows').fill(rows.join('\n'));
  await $('#q').fill('한ㄱ');
  assert.deepEqual(await marks(), ['한글', '한국', '한글', '한글', '한글']);
  assert.equal(await $('#hits b').count(), 0);
  assert.match(await $('#hits .range').first().textContent(), /\[4, 10\)/);
  assert.match(await content('snippet'), /🧭한글/);
  await click('#search-mode [data-value="smart"]');
  assert.match(await $('#hits .range').first().textContent(), /\[0, 6\)/); // whole rows rank first
  await $('#rows').fill(('한글'.repeat(62) + '\n').repeat(31));
  assert.ok(await $('#rows-limit').isVisible());
  assert.equal((await marks()).length, 30);
  await $('#q').fill('한글'.repeat(60));
  await width(320);
  await click('#reset-rows');
  assert.ok(await $('#rows-limit').isHidden());
  await click('#rows-details summary');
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
  await $('#keys').fill('go');
  assert.equal(await content('keys-out'), '해');
  await $('#keys').fill('dkssud');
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
    ['#copy-install', 'blood pkg add github:1uv0cean/blood-hangul@v0.3.1 --name hangul'],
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

// Touch emulation in a desktop engine with scripted events. It is not a phone or a soft keyboard.
async function mobile(browser, url) {
  const context = await browser.newContext({ ...devices[browserType === webkit ? 'iPhone 13' : 'Pixel 7'], locale: 'ko-KR' });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  await page.goto(url);
  await page.locator('#hits mark').first().waitFor();
  const q = page.locator('#q');
  const state = () => q.evaluate(i => [i.value, i.selectionStart, document.activeElement === i]);
  await q.tap();
  // The keyboard can leave very little space above it. Check focus and the first result together.
  const initialSize = page.viewportSize();
  // A keyboard can overlay a WKWebView without reducing visualViewport.height.
  // Reproduce a partly scrolled view and a keyboard/accessory starting 420 CSS px down.
  await page.setViewportSize({ width: 402, height: 750 });
  await q.evaluate(i => window.scrollBy(0, i.getBoundingClientRect().top - 175));
  await q.fill('한글 교실');
  await page.waitForFunction(() => {
    const input = document.querySelector('#q');
    const hit = document.querySelector('#hits li');
    return document.activeElement === input && input.getBoundingClientRect().top >= -1 &&
      hit && hit.getBoundingClientRect().bottom <= 420;
  }, undefined, { timeout: 3000 });
  // iOS may recenter the field after every keystroke, leaving ~235 pt before its toolbar.
  const rowDepth = () => page.evaluate(() => document.querySelector('#hits li').getBoundingClientRect().bottom -
    document.querySelector('#q').getBoundingClientRect().top);
  assert.ok(await rowDepth() <= 230, 'First result under an overlay after native focus centering');
  // Once positioned, do not fight the person scrolling back to see options while typing.
  await q.evaluate(i => window.scrollBy(0, i.getBoundingClientRect().top - 90));
  const manualTop = await q.evaluate(i => i.getBoundingClientRect().top);
  await q.fill('한글');
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  assert.ok(Math.abs(await q.evaluate(i => i.getBoundingClientRect().top) - manualTop) < 2);
  await page.setViewportSize({ width: 320, height: 360 });
  await q.fill('한그');
  await page.waitForFunction(() => {
    const v = visualViewport;
    const input = document.querySelector('#q');
    const hit = document.querySelector('#hits li');
    return input === document.activeElement && input.getBoundingClientRect().top >= v.offsetTop - 1 &&
      hit && hit.getBoundingClientRect().bottom <= v.offsetTop + v.height + 1;
  });
  assert.deepEqual(await page.locator('#hits mark').allTextContents(), ['한글']);
  await page.setViewportSize(initialSize);
  const examples = page.locator('#search-examples');
  await examples.locator('summary').tap();
  await examples.locator('[data-value="gksrmf"]').tap();
  assert.equal((await state())[0], 'gksrmf');
  await page.locator('#advanced summary').tap();
  await page.locator('[data-option="typo"]').uncheck();
  await q.tap();
  await q.fill('한글 교실');
  assert.ok(await rowDepth() <= 230);
  assert.equal(await page.locator('[data-option="typo"]').isChecked(), false, 'collapsing keeps settings');
  assert.ok(await examples.locator('summary').isVisible());
  // Layout correction reads key case (Rk is 까, rk is 가), so phones must not capitalize or correct keys.
  for (const id of ['q', 'keys']) {
    for (const name of ['autocapitalize', 'autocorrect']) {
      assert.equal(await page.locator('#' + id).getAttribute(name), 'off', id + ' ' + name);
    }
  }
  // Some mobile IMEs report isComposing false between compositionstart and compositionend.
  const long = '가'.repeat(120) + 'ㅎ';
  await q.evaluate((i, value) => {
    i.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    i.value = value;
    i.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: false, inputType: 'insertCompositionText' }));
  }, long);
  assert.equal((await state())[0], long, 'rewritten during composition');
  await q.evaluate(i => i.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })));
  assert.deepEqual(await state(), ['가'.repeat(120), 120, true]);
  // Trimming after an edit in the middle keeps the caret and focus there.
  await q.evaluate(i => i.setSelectionRange(1, 1));
  await page.keyboard.insertText('나');
  assert.deepEqual(await state(), ['가나' + '가'.repeat(118), 2, true]);
  // A keyboard that disappears without compositionend must not leave limits disabled.
  await q.evaluate((i, value) => {
    i.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    i.value = value;
    i.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
    i.blur();
  }, long);
  assert.deepEqual(await state(), ['가'.repeat(120), 120, false]);
  await q.focus();
  await page.keyboard.insertText('마');
  assert.deepEqual(await state(), ['가'.repeat(120), 120, true]);
  // Deletion, spaces and continued typing go through untouched.
  await q.fill('');
  await page.keyboard.insertText('서울');
  await page.keyboard.insertText(' ');
  await page.keyboard.insertText('역');
  await page.keyboard.press('Backspace');
  await page.keyboard.insertText('역');
  assert.deepEqual(await state(), ['서울 역', 4, true]);
  assert.deepEqual(await page.locator('#hits mark').allTextContents(), ['서울역']);
  await context.close();
  console.log(browserType.name() + ' touch emulation OK | composition, limit, caret, keyboard hints');
}

async function retryOnce(browser, url) {
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  const wasm = [];
  await page.route('**/hangul.wasm*', async route => {
    wasm.push(new URL(route.request().url()));
    if (wasm.length === 1) return route.fulfill({ status: 503, body: 'test' });
    return route.continue();
  });
  await page.goto(url);
  await page.locator('#engine-error').waitFor();
  await page.locator('#q').fill('GKSRMF');
  await page.locator('#retry').click();
  await page.locator('#hits mark').first().waitFor();
  assert.deepEqual(await page.locator('#hits mark').allTextContents(), ['한글']);
  assert.ok(await page.locator('#engine-error').isHidden());
  assert.equal(wasm.length, 2);
  assert.equal(wasm[0].searchParams.get('build'), wasm[1].searchParams.get('build'));
  assert.equal(wasm[1].searchParams.get('retry'), '1');
  await page.close();
  console.log('Recovered from unavailable wasm, retaining the query');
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
  await mobile(browser, url);
  if (!live) await retryOnce(browser, url);
} finally {
  await browser?.close();
  if (server.listening) server.close();
}
