// Compare two compiled releases with a fixed seed. No network, dictionary or private data.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createEngine, STRICT } from '../web/engine.mjs';

const paths = process.argv.slice(2);
if (paths.length !== 2) throw new Error('Usage: node bench/compatibility.mjs before.wasm after.wasm');
const modules = await Promise.all(paths.map(file => readFile(file)));
const [before, after] = await Promise.all(modules.map(bytes => createEngine(bytes)));
const seed = 20261228;
let state = seed;
function pick() {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return parts[Math.floor(state * parts.length / 2 ** 32)];
}

const parts = [
  '', 'gksrmf', '한ㄱ', '한글', '한그', 'ㅎㄱ', '한', '한글'.normalize('NFD'), 'ㄱㅅ', 'ㄳ', '감사',
  'hello', 'ㅗ디ㅣㅐ', '서울 역', '서울역', 'work', 'worker', 'network', 'word', '재가', '재가'.normalize('NFD'),
  'go', 'GO', '해', '해'.normalize('NFD'), 'ㄴ', '교실', '한글 굣', '익', '문', 'means', 'SK', 'sk', 'sns',
  'SNS', '떡', '고', '한굴', '갤럭씨 S24', '갤럭시 S24', '한글 교실', '서울', '서ㅇ', 'ㅅㅇ', '😄', '　',
  ' ', '_', '22', '-', 'go!', '무', '잡지', '시계', 'eorn', 'ㄱㅗ', 'ㅎㅏㄴ', '대구', 'test', 'ㅅㄷㄴㅅ',
  'eogksalsrnr', 'sork',
];
const higherPriority = new Set(['exact', 'initial', 'spacing', 'composing']);
const report = {
  seed,
  wasm_sha256: modules.map(bytes => createHash('sha256').update(bytes).digest('hex')),
  explicit_conversions: 0, keyboard_off_pairs: 0, keyboard_off_top10: 0, higher_priority_pairs: 0,
};

for (let mask = 0; mask < 16; mask++) {
  const options = Object.fromEntries(Object.keys(STRICT).map((key, i) => [key, Boolean(mask & (1 << i))]));
  for (let i = 0; i < 500; i++) {
    const query = pick() + (i % 3 === 0 ? pick() : '');
    const rows = Array.from({ length: 24 }, () => pick() + pick() + pick());
    const korean = before.fromKeys(query);
    const latin = before.toKeys(query);
    assert.equal(after.fromKeys(query), korean, query);
    assert.equal(after.toKeys(query), latin, query);
    report.explicit_conversions += 2;
    rows.push(query, pick() + query + pick(), korean, latin);

    for (const row of rows) {
      const original = before.smartFind(row, query, options);
      const updated = after.smartFind(row, query, options);
      // With layout suggestions enabled, only keyboard, typo or no match may change.
      if (!options.keyboard) report.keyboard_off_pairs++;
      else if (higherPriority.has(original?.kind) || higherPriority.has(updated?.kind)) report.higher_priority_pairs++;
      else continue;
      assert.deepEqual(updated, original, JSON.stringify({ mask, i, query, row }));
    }
    if (!options.keyboard) {
      assert.deepEqual(after.top(rows, query, options, 10), before.top(rows, query, options, 10),
        JSON.stringify({ mask, i, query }));
      report.keyboard_off_top10++;
    }
  }
}
console.log(JSON.stringify(report, null, 2));
