// SmartQuery through the real wasm. Needs .cache/web/hangul.wasm (node web/build.mjs).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createEngine, LIVE, STRICT } from '../engine.mjs';

const engine = await createEngine(await readFile(new URL('../../.cache/web/hangul.wasm', import.meta.url)));
const bytes = (text) => Buffer.byteLength(text);
const only = (name) => ({ ...STRICT, [name]: true });

// Fixed two-set tables, written independently of the package: one entry per jamo index.
const L_KEYS = 'r R s e E f a q Q t T d w W c z x v g'.split(' ');
const V_KEYS = 'k o i O j p u P h hk ho hl y n nj np nl b m ml l'.split(' ');
const T_KEYS = ['', ...'r R rt s sw sg e f fr fa fq ft fx fv fg a q qt t T d w c z x v g'.split(' ')];
const COMPAT_L = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
// Compound vowel or final index -> the index after its first keystroke.
const V_FIRST = { 9: 8, 10: 8, 11: 8, 14: 13, 15: 13, 16: 13, 19: 18 };
const T_FIRST = { 3: 1, 5: 4, 6: 4, 9: 8, 10: 8, 11: 8, 12: 8, 13: 8, 14: 8, 15: 8, 18: 17 };
// Final index -> [final that stays, initial that moves to the next syllable].
const T_SHIFT = {
  1: [0, 0], 2: [0, 1], 3: [1, 9], 4: [0, 2], 5: [4, 12], 6: [4, 18], 7: [0, 3], 8: [0, 5], 9: [8, 0],
  10: [8, 6], 11: [8, 7], 12: [8, 9], 13: [8, 16], 14: [8, 17], 15: [8, 18], 16: [0, 6], 17: [0, 7],
  18: [17, 9], 19: [0, 9], 20: [0, 10], 21: [0, 11], 22: [0, 12], 23: [0, 14], 24: [0, 15], 25: [0, 16],
  26: [0, 17], 27: [0, 18],
};
const syllable = (l, v, t = 0) => String.fromCodePoint(0xac00 + l * 588 + v * 28 + t);

function* syllables() {
  for (let l = 0; l < 19; l++) {
    for (let v = 0; v < 21; v++) {
      for (let t = 0; t < 28; t++) yield { l, v, t, text: syllable(l, v, t) };
    }
  }
}

// What an IME shows after each keystroke of one syllable, with the number of keys typed so far.
function typed({ l, v, t }) {
  const states = [COMPAT_L[l]];
  if (v in V_FIRST) states.push(syllable(l, V_FIRST[v]));
  states.push(syllable(l, v));
  if (t in T_FIRST) states.push(syllable(l, v, T_FIRST[t]));
  if (t) states.push(syllable(l, v, t));
  return states;
}

test('every two-set prefix of all 11,172 syllables matches it, precomposed and NFD', () => {
  let count = 0;
  let stages = 0;
  let lostWithClassic = 0;
  for (const s of syllables()) {
    count++;
    const keys = L_KEYS[s.l] + V_KEYS[s.v] + T_KEYS[s.t];
    assert.equal(engine.toKeys(s.text), keys, `key table ${s.text}`);
    const states = typed(s);
    assert.equal(states.length, keys.length, `one IME state per key ${s.text}`);
    stages += states.length;
    if (states.some(query => !engine.find(s.text, query))) lostWithClassic++;
    for (const text of [s.text, s.text.normalize('NFD')]) {
      for (const query of states) {
        const kind = query === s.text ? 'exact' : query === COMPAT_L[s.l] ? 'initial' : 'composing';
        assert.deepEqual(engine.smartFind(text, query, only('composing')), { start: 0, end: bytes(text), kind },
          `${query} in ${s.text} (${bytes(text)} bytes)`);
      }
    }
  }
  assert.equal(count, 11172);
  assert.equal(stages, 41230);
  // Classic search needs a completed syllable. Each of these has a final or a compound vowel.
  assert.equal(lostWithClassic, 10906);
});

test('a final consonant may still move to the next syllable, for every syllable with a final', () => {
  for (const s of syllables()) {
    if (!s.t) continue;
    const [stays, moves] = T_SHIFT[s.t];
    const text = syllable(s.l, s.v, stays) + syllable(moves, 0);
    for (const form of [text, text.normalize('NFD')]) {
      assert.deepEqual(engine.smartFind(form, s.text, only('composing')),
        { start: 0, end: bytes(form), kind: 'composing' }, `${s.text} -> ${text}`);
    }
  }
});

test('explicit conversion preserves all 11,172 syllables even when a spelling is ambiguous', () => {
  for (const s of syllables()) {
    const keys = L_KEYS[s.l] + V_KEYS[s.v] + T_KEYS[s.t];
    const converted = engine.fromKeys(keys);
    assert.equal(converted, s.text, keys);
    assert.deepEqual(engine.smartFind(s.text, converted, STRICT), { start: 0, end: 3, kind: 'exact' }, keys);
  }
});

test('automatic layout only skips the expected ambiguous single-syllable spellings', () => {
  // Public behavior, intentionally independent of the implementation's lookup table.
  const ambiguous = new Set(('ah ai air am an and cm cut did die dirt do doc dog eh em end eu eye fix for fort ' +
    'gb gif gift git go god got gps rod roe rot row she shoe short shot show sir sit six so sofa soft sort sos ' +
    'tb the tie to via who wow xls xml').split(' '));
  let skipped = 0;
  for (const s of syllables()) {
    const keys = L_KEYS[s.l] + V_KEYS[s.v] + T_KEYS[s.t];
    const skip = ambiguous.has(keys.toLowerCase());
    if (skip) skipped++;
    const expected = skip ? null : { start: 0, end: 3, kind: 'keyboard' };
    for (const flags of [LIVE, only('keyboard')]) {
      assert.deepEqual(engine.smartFind(s.text, keys, flags), expected, keys);
    }
  }
  assert.equal(skipped, 111);
});

test('preserve literal matches and deliberate layout switches while filtering collisions', () => {
  for (const query of ['go', 'TO', 'Do', 'Work', 'THE', 'SK', 'SNS', 'em']) {
    const converted = engine.fromKeys(query);
    assert.equal(engine.smartFind(converted, query), null, query);
    assert.deepEqual(engine.top([converted, query], query, LIVE, 2), [
      { row: 1, start: 0, end: bytes(query), kind: 'exact' },
    ]);
  }
  for (const [query, text] of [['eorn', '대구'], ['sork', '내가'], ['sns', '눈'], ['sk', '나'],
    ['gksrmf go', '한글 해'], ['ㅗ디ㅣㅐ', 'hello'], ['재가', 'work']]) {
    assert.deepEqual(engine.smartFind(text, query), { start: 0, end: bytes(text), kind: 'keyboard' }, query);
    assert.equal(engine.smartFind(text, query, STRICT), null);
  }
  for (const [query, text] of [['문', 'means'], ['재가', 'network'], ['재가', 'work_1'], ['재가', 'work2'],
    ['재가', 'w ork'], ['한글', 'gksrmf'], ['ㅎㄷㅅ', 'forget']]) {
    assert.equal(engine.smartFind(text, query), null, query);
  }
  const prefix = '😄 network (';
  for (const query of ['재가', '재가'.normalize('NFD')]) {
    assert.deepEqual(engine.smartFind(prefix + 'work)', query),
      { start: bytes(prefix), end: bytes(prefix + 'work'), kind: 'keyboard' });
  }
});

test('strict options agree with find_match, and reject half-typed syllables', () => {
  for (const s of syllables()) {
    const nfd = s.text.normalize('NFD');
    for (const [text, query] of [[s.text, s.text], [nfd, s.text], [s.text, nfd]]) {
      const range = engine.find(text, query);
      assert.deepEqual(range, { start: 0, end: bytes(text) });
      assert.deepEqual(engine.smartFind(text, query, STRICT), { ...range, kind: 'exact' }, s.text);
    }
    assert.deepEqual(engine.smartFind(s.text, COMPAT_L[s.l], STRICT), { ...engine.find(s.text, COMPAT_L[s.l]), kind: 'initial' });
    if (s.t) assert.equal(engine.smartFind(s.text, syllable(s.l, s.v), STRICT), null, s.text);
  }
});

test('multi-syllable queries: kind and original byte offsets, also in NFD text', () => {
  const cases = [
    ['한글 교실', '한글', '한글', 'exact'], ['한글 교실', 'ㅎㄱ', '한글', 'initial'], ['한글 교실', '한ㄱ', '한글', 'initial'],
    ['한글 교실', '한그', '한글', 'composing'], ['사과', '삭', '사과', 'composing'], ['서울', '성', '서울', 'composing'],
    ['닭고기', '달', '닭', 'composing'], ['달기', '닭', '달기', 'composing'], ['갑사', '값', '갑사', 'composing'],
    ['서울역', '서울 역', '서울역', 'spacing'], ['한글', 'gksrmf', '한글', 'keyboard'], ['한글', '한굴', '한글', 'typo'],
    ['한글 한그', 'gksrm', '한글', 'keyboard'], ['한글 한끌', 'GKSRMF', '한글', 'keyboard'],
    ['갤럭시 S24', '갤럭씨 S24', '갤럭시 S24', 'typo'], ['X한글2', 'X한굴2', 'X한글2', 'typo'],
  ];
  for (const [text, query, hit, kind] of cases) {
    for (const form of ['NFC', 'NFD']) {
      const prefix = '😀 ';
      const whole = prefix + text.normalize(form);
      // The matched syllables are a prefix of the text; a hit ends on a whole syllable.
      const matched = text.slice(0, hit.length).normalize(form);
      assert.deepEqual(engine.smartFind(whole, query), { start: bytes(prefix), end: bytes(prefix + matched), kind },
        `${query} in ${text} (${form})`);
    }
  }
});

test('no result, empty query and literal English', () => {
  assert.equal(engine.smartFind('한글', ''), null);
  assert.equal(engine.smartFind('', '한'), null);
  assert.equal(engine.smartFind('한글', '바다'), null);
  assert.deepEqual(engine.smartFind('hello world', 'world'), { start: 6, end: 11, kind: 'exact' });
  assert.deepEqual(engine.smartFind('gksrmf 한글', 'gksrmf'), { start: 0, end: 6, kind: 'exact' });
  assert.equal(engine.smartFind('Hello', 'hELLO', STRICT), null);
  for (const [row, query] of [['날씨', '나라'], ['익명', '이가'], ['한', '하나'], ['앉', '안ㅈ'], ['대가', 'work']]) {
    assert.equal(engine.smartFind(row, query), null, query);
  }
  assert.deepEqual(engine.smartFind('날 우리 나랴', '나라'), { start: 11, end: 17, kind: 'typo' });
});

test('top ranks by kind, whole row, prefix, position, then row id, and caps the result', () => {
  const rows = ['새 한글', '한글 교실', '하늘 한ㄱ', '한국', '한글', '', '한글'];
  const ids = (limit) => engine.top(rows, '한글', LIVE, limit).map((hit) => hit.row);
  assert.deepEqual(ids(4), [4, 6, 1, 0]);
  assert.deepEqual(ids(0), []);
  assert.deepEqual(engine.top(rows, ''), []);
  assert.deepEqual(engine.top([], '한'), []);
  for (const hit of engine.top(rows, '한ㄱ')) {
    const { row, ...best } = hit;
    assert.deepEqual(best, engine.smartFind(rows[row], '한ㄱ'));
  }
  assert.equal(engine.top(Array(30).fill('값'.repeat(120)), '값').length, 30);
  assert.throws(() => engine.top(['a\nb'], 'a'), TypeError);
  assert.throws(() => engine.top([, '한글'], 'ㅎ'), TypeError);
  assert.throws(() => engine.top('한글', 'ㅎ'), TypeError);
  assert.throws(() => engine.top(['a'.repeat(16384)], 'a'), RangeError);
  assert.throws(() => engine.top(['가'.repeat(5462)], '가'), RangeError);
  assert.deepEqual(engine.top(['', '가'.repeat(5460), '', ''], '가'), [{ row: 1, start: 0, end: 3, kind: 'exact' }]);
});

test('top with a cutoff agrees with sorting every find hit under all 16 option combinations', () => {
  const parts = ['한', '한글', '한굴', 'ㅎㄱ', '한그', '서울', '서울 역', '한글'.normalize('NFD'), '한',
    'ㄳ', '삭', 'gksrmf', 'GKSRMF', '사과', '감사', 'ㅗ디ㅣㅐ', 'hello', '갤럭시 S24', '갤럭씨 S24', '😄', ' ', '　', ''];
  const kinds = ['exact', 'initial', 'spacing', 'composing', 'keyboard', 'typo'];
  let seed = 1961;
  const pick = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return parts[seed % parts.length];
  };
  for (let mask = 0; mask < 16; mask++) {
    const opts = Object.fromEntries(Object.keys(STRICT).map((key, i) => [key, Boolean(mask & (1 << i))]));
    for (const query of parts) {
      const rows = Array.from({ length: 20 }, () => pick() + pick() + pick());
      rows.push(query, '', query);
      const all = [];
      for (const [row, label] of rows.entries()) {
        const hit = engine.smartFind(label, query, opts);
        if (!hit) continue;
        const buf = Buffer.from(label);
        const blank = chunk => !chunk.length || (opts.ignoreSpaces && !chunk.toString().trim());
        const head = blank(buf.subarray(0, hit.start));
        const tail = blank(buf.subarray(hit.end));
        assert.ok(hit.start < hit.end && hit.end <= buf.length);
        assert.ok(!buf.subarray(hit.start, hit.end).toString().includes('�'));
        all.push({ row, ...hit, place: head ? (tail ? 0 : 1) : 2 });
      }
      all.sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind) ||
        a.place - b.place || a.start - b.start || a.row - b.row);
      for (const k of [1, 3, 7, rows.length]) {
        const expected = all.slice(0, k).map(({ place, ...result }) => result);
        assert.deepEqual(engine.top(rows, query, opts, k), expected, JSON.stringify({ mask, query, k }));
      }
    }
  }
});
