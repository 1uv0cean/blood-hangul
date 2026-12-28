// Optional diagnostic for layout ambiguity. No dictionary is linked into the package.
// Run after node web/build.mjs with Node 22 or later. See bench/README.md for the protocol.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createEngine } from '../web/engine.mjs';

const revision = '525f9b560de45753a5ea01069454e72e9aa541c6';
const base = 'https://raw.githubusercontent.com/hermitdave/FrequencyWords/' + revision + '/content/2018/';
const expected = {
  en: '5351ff405b1126ef555791dd4d9798a48e3e9a501a9fc481a9da957752cfb458',
  ko: '8d00401b6728c8d6feeaa5455583c1a33408dd020aae4aa55609b25004d1d99d',
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

async function words(language, valid) {
  const file = language + '_50k.txt';
  let data;
  if (process.env.WORD_DIR) {
    data = await readFile(process.env.WORD_DIR + '/' + file);
  } else {
    const response = await fetch(base + language + '/' + file, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(file + ' HTTP ' + response.status);
    data = Buffer.from(await response.arrayBuffer());
  }
  if (sha256(data) !== expected[language]) throw new Error('Unexpected checksum for ' + file);
  const tokens = data.toString('utf8').trim().split(/\r?\n/).map(line => line.split(' ')[0]);
  const sample = tokens.filter(word => valid.test(word)).slice(0, 9000);
  if (sample.length !== 9000) throw new Error('Incomplete sample for ' + language);
  return sample;
}

const english = await words('en', /^[a-z]{2,}$/);
const korean = await words('ko', /^[가-힣]+$/);
const modules = process.argv.slice(2);
if (!modules.length) modules.push('.cache/web/hangul.wasm');

const results = [];
for (const path of modules) {
  const bytes = await readFile(path);
  const engine = await createEngine(bytes);
  // The searcher means the language of the original token. Any hit in the other
  // script is a collision in this scenario. Do not treat this as production traffic.
  const collisions = (queries, rows) => {
    let matches = 0, affected = 0;
    for (const query of queries) {
      let hits = 0;
      for (const row of rows) {
        const hit = engine.smartFind(row, query);
        if (!hit) continue;
        if (!['keyboard', 'typo'].includes(hit.kind)) throw new Error('Unexpected match ' + hit.kind);
        hits++;
      }
      matches += hits;
      if (hits) affected++;
    }
    return { matches, affected, pairs: queries.length * rows.length, queries: queries.length };
  };

  // Reverse the assumption: each query uses the wrong keyboard on purpose.
  const recover = (list, encode) => list.filter(word => {
    const query = encode(word);
    const hit = engine.smartFind(word, query);
    return hit?.kind === 'keyboard' && hit.start === 0 && hit.end === Buffer.byteLength(word);
  }).length;
  const syllables = Array.from({ length: 11172 }, (_, i) => String.fromCodePoint(0xac00 + i));
  for (const letter of syllables) {
    if (engine.fromKeys(engine.toKeys(letter)) !== letter) throw new Error('Broken raw conversion');
  }
  results.push({
    revision, wasm_sha256: sha256(bytes),
    english_query: collisions(english.slice(0, 500), korean.slice(0, 2000)),
    korean_query: collisions(korean.slice(0, 500), english.slice(0, 2000)),
    next_english_query: collisions(english.slice(500, 1000), korean.slice(2000, 4000)),
    next_korean_query: collisions(korean.slice(500, 1000), english.slice(2000, 4000)),
    // Keep the next 1,000 queries and 5,000 rows separate from development.
    held_out_english_query: collisions(english.slice(1000, 2000), korean.slice(4000, 9000)),
    held_out_korean_query: collisions(korean.slice(1000, 2000), english.slice(4000, 9000)),
    recovered_korean_of_5000: recover(korean.slice(0, 5000), engine.toKeys),
    recovered_english_of_5000: recover(english.slice(0, 5000), engine.fromKeys),
    recovered_syllables_of_11172: recover(syllables, engine.toKeys),
  });
}
console.log(JSON.stringify({ node: process.version, results }, null, 2));
