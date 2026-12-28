// Run `node web/build.mjs` first, then `node --test web/tests/engine.test.mjs`.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createEngine } from '../engine.mjs';

const bytes = await readFile(new URL('../../.cache/web/hangul.wasm', import.meta.url));

// Capture the instance so the tests can watch linear memory.
const instantiate = WebAssembly.instantiate;
let instance;
WebAssembly.instantiate = async (...args) => {
  const result = await instantiate(...args);
  instance = result.instance;
  return result;
};
const engine = await createEngine(bytes);
WebAssembly.instantiate = instantiate;

const slice = (text, range) =>
  Buffer.from(text).subarray(range.start, range.end).toString('utf8');

test('module needs no imports and accepts an ArrayBuffer', async () => {
  assert.deepEqual(WebAssembly.Module.imports(new WebAssembly.Module(bytes)), []);
  const copy = new Uint8Array(bytes).buffer;
  assert.equal((await createEngine(copy)).fromKeys('gks'), '한');
  assert.ok(Object.isFrozen(engine));
});

test('find returns UTF-8 byte ranges in the original text', () => {
  assert.deepEqual(engine.find('대한민국', 'ㅎㅁ'), { start: 3, end: 9 });
  assert.deepEqual(engine.find('😀 한글', '한글'), { start: 5, end: 11 });
  assert.deepEqual(engine.find('\uFEFFa\0한', '한'), { start: 5, end: 8 });
  const nfd = '대한민국'.normalize('NFD');
  assert.equal(slice(nfd, engine.find(nfd, '한민')), '한민'.normalize('NFD'));
  assert.equal(engine.find('한글', '국'), null);
  assert.equal(engine.find('', '한'), null);
  assert.equal(engine.find('한', ''), null);
});

test('transforms run the hangul package', () => {
  assert.equal(engine.initials('대한민국 😀'), 'ㄷㅎㅁㄱ 😀');
  assert.equal(engine.fromKeys('dkssud, gksrmf!'), '안녕, 한글!');
  assert.equal(engine.toKeys('안녕'), 'dkssud');
  assert.equal(engine.decompose('한'), 'ㅎㅏㄴ');
  assert.equal(engine.decompose('한', 'conjoining'), '한'.normalize('NFD'));
  assert.equal(engine.compose('ㅎㅏㄴ'), '한');
  assert.equal(engine.compose('한'.normalize('NFD'), 'conjoining'), '한');
});

test('particles, and null for an unknown ending', () => {
  const cases = { topic: '집은', subject: '집이', object: '집을', and: '집과', direction: '집으로' };
  for (const [kind, expected] of Object.entries(cases)) {
    assert.equal(engine.withParticle('집', kind), expected);
    assert.equal(engine.withParticle('abc', kind), null);
    assert.equal(engine.withParticle('', kind), null);
  }
  assert.equal(engine.withParticle('길', 'direction'), '길로');
});

test('empty strings, U+0000, BOM and lone surrogates', () => {
  for (const name of ['initials', 'fromKeys', 'toKeys', 'decompose', 'compose']) {
    assert.equal(engine[name](''), '');
    assert.equal(engine[name]('\uFEFF\0😀'), '\uFEFF\0😀');
  }
  assert.equal(engine.initials('\uD800'), '\uFFFD');
});

test('invalid arguments and the input limit', () => {
  assert.throws(() => engine.initials(1), TypeError);
  assert.throws(() => engine.find('a'), TypeError);
  assert.throws(() => engine.decompose('한', 'nfd'), TypeError);
  assert.throws(() => engine.compose('한', null), TypeError);
  assert.throws(() => engine.withParticle('한', 'toString'), TypeError);
  assert.equal(engine.initials('a'.repeat(4096)).length, 4096);
  assert.throws(() => engine.initials('a'.repeat(4097)), RangeError);
  assert.throws(() => engine.initials('한'.repeat(1366)), RangeError);
  assert.throws(() => engine.find('a', 'a'.repeat(4097)), RangeError);
});

test('raw ABI rejects bad input', () => {
  const { blood_alloc, blood_free, hangul_text, hangul_find, memory } = instance.exports;
  const base = blood_alloc(16, 16) >>> 0;
  new Uint8Array(memory.buffer)[base] = 0xff;
  assert.equal(hangul_text(0, base, 1, base + 8, 8), -2);
  assert.equal(hangul_find(base, 1, base, 1), -2n);
  assert.equal(hangul_text(0, base + 8, 4097, base, 8), -3);
  assert.equal(hangul_text(99, base, 0, base + 8, 8), -4);
  new Uint8Array(memory.buffer)[base] = 0x61;
  assert.equal(hangul_text(0, base, 1, base + 8, 0), -5);
  blood_free(base, 16);
});

test('largest inputs and repeated calls do not leak memory', () => {
  const hangul = '값'.repeat(1365);
  const keys = 'r'.repeat(4096);
  const run = () => {
    assert.equal(engine.decompose(hangul).length, 1365 * 3);
    assert.equal(engine.fromKeys(keys), 'ㄱ'.repeat(4096));
    assert.equal(engine.toKeys(hangul), 'rkqt'.repeat(1365));
    assert.equal(engine.withParticle(hangul, 'direction'), `${hangul}으로`);
    assert.deepEqual(engine.find(hangul, 'ㄱ'.repeat(1365)), { start: 0, end: 4095 });
    assert.equal(engine.find('가'.repeat(1365), `${'가'.repeat(600)}나`), null);
  };
  for (let i = 0; i < 20; i++) run();
  const size = instance.exports.memory.buffer.byteLength;
  for (let i = 0; i < 200; i++) run();
  for (let i = 0; i < 20000; i++) engine.find('대한민국 만세', 'ㅁㄱ');
  assert.equal(instance.exports.memory.buffer.byteLength, size);
});

test('expanding an IME cluster is optional and preserves all other scalars', () => {
  assert.equal(engine.expandInitialClusters('ㄳㄵㄶㄺㄻㄼㄽㄾㄿㅀㅄ'), 'ㄱㅅㄴㅈㄴㅎㄹㄱㄹㅁㄹㅂㄹㅅㄹㅌㄹㅍㄹㅎㅂㅅ');
  assert.equal(engine.expandInitialClusters('값 ㄲ 😀ᆪ ㄳ'), '값 ㄲ 😀ᆪ ㄱㅅ');
  assert.equal(engine.find('감사 인사', 'ㄳ'), null);
  assert.deepEqual(engine.find('감사 인사', engine.expandInitialClusters('ㄳ')), { start: 0, end: 6 });
  assert.equal(engine.expandInitialClusters('ㄳ'.repeat(1365)), 'ㄱㅅ'.repeat(1365));
  assert.throws(() => engine.expandInitialClusters('ㄳ'.repeat(1366)), RangeError);
});

test('repeated ranked lookups reuse wasm memory after warmup', () => {
  const rows = ['한글', 'gksrmf', '갤럭시 S24', '서울 역', '한글 교실', '한글'.normalize('NFD'), '감사'];
  const queries = ['ㅎㄱ', '한그', '한굴', 'GKSRMF', 'gksrmf', '갤럭씨 S24', 'ㄳ', '서울역', 'zzqx'];
  const run = () => {
    for (const query of queries) {
      engine.smartFind(rows[0], query);
      engine.top(rows, query);
    }
  };
  for (let i = 0; i < 32; i++) run();
  const size = instance.exports.memory.buffer.byteLength;
  for (let i = 0; i < 1200; i++) run();
  assert.equal(instance.exports.memory.buffer.byteLength, size);
});
