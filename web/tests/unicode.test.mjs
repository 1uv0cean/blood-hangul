// Differential tests: the real wasm against String.prototype.normalize.
// Needs .cache/web/hangul.wasm. UNICODE_SEED=<n> reruns the random test with another seed.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createEngine } from '../engine.mjs';

const engine = await createEngine(
  await readFile(new URL('../../.cache/web/hangul.wasm', import.meta.url)),
);

// Readable code points in failure messages: conjoining and precomposed text looks identical.
const show = (text) =>
  `${JSON.stringify(text)} [${Array.from(text, (c) => c.codePointAt(0).toString(16)).join(' ')}]`;

// Oracle. One unit is a modern syllable in any form (L V [T], precomposed, LV + T) or one scalar.
// Only those Hangul sequences are normalized; old Hangul and other combining text stay as they are.
const isSyllable = (c) => c >= '\uac00' && c <= '\ud7a3';
const isL = (c) => c >= '\u1100' && c <= '\u1112';
const isV = (c) => c >= '\u1161' && c <= '\u1175';
const isT = (c) => c >= '\u11a8' && c <= '\u11c2';

function units(text) {
  const chars = Array.from(text);
  const out = [];
  let end = 0;
  for (let i = 0; i < chars.length;) {
    let length = 1;
    if (isL(chars[i]) && isV(chars[i + 1])) length = isT(chars[i + 2]) ? 3 : 2;
    // Only an LV syllable (two jamo in NFD) takes a following trailing consonant.
    else if (isSyllable(chars[i]) && chars[i].normalize('NFD').length === 2 && isT(chars[i + 1])) length = 2;
    const raw = chars.slice(i, i + length).join('');
    const start = end;
    end += Buffer.byteLength(raw);
    out.push({ raw, key: length > 1 ? raw.normalize('NFC') : raw, start, end });
    i += length;
  }
  return out;
}

// The leading jamo a standalone initial stands for, or null if `c` is not a standalone initial.
function leading(c) {
  const l = c >= '\u3131' && c <= '\u314e' ? c.normalize('NFKC') : c;
  return l >= '\u1100' && l <= '\u1112' ? l : null;
}

function unitMatches(wanted, actual) {
  const l = leading(wanted);
  if (l === null) return wanted === actual;
  return isSyllable(actual) ? actual.normalize('NFD')[0] === l : leading(actual) === l;
}

function expectedMatch(text, query) {
  const haystack = units(text);
  const needle = units(query);
  if (needle.length === 0) return null;
  for (let i = 0; i + needle.length <= haystack.length; i++) {
    if (needle.every((unit, j) => unitMatches(unit.key, haystack[i + j].key))) {
      return { start: haystack[i].start, end: haystack[i + needle.length - 1].end };
    }
  }
  return null;
}

function checkFind(text, query, label) {
  assert.deepEqual(engine.find(text, query), expectedMatch(text, query),
    `${label}\ntext:  ${show(text)}\nquery: ${show(query)}`);
}

test('all 11,172 modern syllables agree with NFD and NFC', () => {
  let count = 0;
  for (let cp = 0xac00; cp <= 0xd7a3; cp++, count++) {
    const syllable = String.fromCodePoint(cp);
    const nfd = syllable.normalize('NFD');
    const label = `U+${cp.toString(16).toUpperCase()} ${syllable}`;
    assert.equal(engine.decompose(syllable, 'conjoining'), nfd, `decompose ${label}`);
    assert.equal(engine.compose(nfd, 'conjoining'), nfd.normalize('NFC'), `compose ${label}`);
    if (nfd.length === 3) {
      const lvT = nfd.slice(0, 2).normalize('NFC') + nfd[2];
      assert.equal(engine.compose(lvT, 'conjoining'), lvT.normalize('NFC'), `compose LV+T ${label}`);
    }
  }
  assert.equal(count, 11172);
});

test('search ranges in mixed precomposed, LV+T, conjoining and emoji text', () => {
  const nfd = (s) => s.normalize('NFD');
  const text = `😀ㄱ a가\u11a8 ${nfd('한글')}👩‍💻각ㅎㄱ\u1100 값${nfd('닭')}끝`;
  const queries = ['', 'ㄱ', '\u1100', 'ㅎ', 'ㅎㄱ', '\u1112\u1100', '각', nfd('각'), '가\u11a8', '가',
    '한글', nfd('한글'), 'ㅎ글', '글👩', '👩‍💻', '💻ㄱ', 'ㄱㄷㄲ', '닭끝', '달', 'ㅏ', '\u11a8', 'A', '없다'];
  for (const query of queries) checkFind(text, query, 'fixed');
  // Literal expectations so that the oracle itself is pinned down.
  assert.deepEqual(expectedMatch('😀가\u11a8', '각'), { start: 4, end: 10 });
  assert.deepEqual(expectedMatch(nfd('한글'), 'ㅎㄱ'), { start: 0, end: 18 });
  assert.equal(expectedMatch('각', '가'), null);
});

test('seeded random mixed search finds the earliest [start, end)', () => {
  const seed = Number(process.env.UNICODE_SEED ?? 20261228) >>> 0;
  let state = seed;
  const random = (n) => { // mulberry32
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
  const pick = (list) => list[random(list.length)];
  const alphabet = ['가', '각', '나', '한', '\u1100\u1161', '\u1112\u1161\u11ab', '가\u11a8', 'ㄱ', 'ㄴ',
    'ㅎ', 'ㄳ', '\u1100', '\u1112', '\u1161', '\u11a8', '\u11ab', 'ㅏ', 'a', ' ', '😀'];
  const sequence = (length) => Array.from({ length }, () => pick(alphabet)).join('');
  // Rewrites one unit of the text into another form that may or may not still match.
  const rewrite = ({ raw, key }) => {
    const l = isSyllable(key) ? key.normalize('NFD')[0] : null;
    const initial = l && 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'[l.charCodeAt(0) - 0x1100];
    return pick([raw, key, isSyllable(key) ? key.normalize('NFD') : raw, initial ?? raw, l ?? raw]);
  };

  const cases = 3000;
  let hits = 0;
  for (let i = 0; i < cases; i++) {
    const text = sequence(random(16));
    const parts = units(text);
    const from = random(parts.length || 1);
    const query = parts.length && random(3)
      ? parts.slice(from, from + 1 + random(4)).map(rewrite).join('')
      : sequence(random(4));
    checkFind(text, query, `UNICODE_SEED=${seed} case ${i}`);
    if (expectedMatch(text, query)) hits++;
  }
  assert.ok(hits > cases / 4 && hits < cases, `UNICODE_SEED=${seed}: ${hits}/${cases} hits`);
});
