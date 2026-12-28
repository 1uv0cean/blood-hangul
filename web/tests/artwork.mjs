// Optional maintainer tool. Renders the original SVG assets for GitHub and link previews.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const asset = async name => 'data:image/svg+xml;base64,' +
  (await readFile(new URL('../' + name + '.svg', import.meta.url))).toString('base64');
const output = name => fileURLToPath(new URL(name, import.meta.url));
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.setContent(`
    <style>
      * { box-sizing: border-box }
      body { margin: 0; background: #0b0b0b; color: #f7f5f2; font: 30px "Cascadia Mono", Consolas, monospace }
      header, footer, section { display: flex; align-items: center; justify-content: space-between }
      header { width: 1200px; height: 240px; padding: 0 64px }
      main { margin: 0 64px; border-block: 1px solid #484645; padding: 38px 0 44px }
      p { margin: 0 0 34px; font-size: 42px; letter-spacing: -1px }
      section { font: 800 52px "Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; letter-spacing: -2px }
      b { background: #ed3049; color: #0b0b0b; padding: 0 10px 3px; display: inline-block; transform: rotate(-1deg) }
      i { color: #777; font-weight: 400; font-style: normal }
      footer { margin: 44px 64px 0; color: #bbb; font-size: 27px }
      svg { width: 62px; margin-right: 16px; vertical-align: middle; stroke-width: 1.6; stroke-linejoin: round; stroke: #ee344c; fill: none }
    </style>
    <header><img width="662" src="${await asset('wordmark')}"><img width="325" src="${await asset('assembly')}"></header>
    <main>
      <p>Korean text processing in pure Blood.</p>
      <section lang="ko"><span>ㅎㄱ</span><i>→</i><span><b>한글</b> 교실</span><span><b>한국</b>어 사전</span><span><b>환경</b> 보고서</span></section>
    </main>
    <footer>
      <span><svg viewBox="0 0 40 16"><path d="M0 8h11l3-5 4 12 4-14 3 10 2-3h13"/></svg>1uv0cean/blood-hangul</span>
      <span>MIT · WebAssembly</span>
    </footer>`);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('header').screenshot({ path: output('../../docs/banner.png') });
  await page.screenshot({ path: output('../share.png') });
} finally {
  await browser.close();
}
