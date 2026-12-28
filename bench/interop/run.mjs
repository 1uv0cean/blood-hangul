// Optional: counts the harness's raw_initials_scan cases with es-hangul on Node.
// Usage: node run.mjs <.cache/scale-* directory written by scripts/scale.ps1>
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { getChoseong } from 'es-hangul'

const dir = process.argv[2]
if (!dir) throw new Error('Pass the result directory of scripts/scale.ps1.')
const { reps } = JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8')).environment
const lines = readFileSync(join(dir, 'raw-current-1.jsonl'), 'utf8').trim().split(/\r?\n/)
const native = lines.map((line) => JSON.parse(line))
// u64 checksums exceed Number precision, so read the digits from the text.
const nativeChecksum = BigInt(/"checksum":(\d+)/.exec(lines[0])[1])
if (native.at(-1).phase !== 'verify' || native.at(-1).count !== 0) throw new Error('Native verification failed.')

// The same generator as bench/large/corpus.blood. The checksum below proves it.
function corpus(count) {
  const regions = ['서울', '수원', '부산', '대전', '광주', '인천', '제주', '울산', '강릉', '전주', '성남', '세종']
  const places = ['역', '한글 교실', '한글학교', '사과 농장', '성당', '닭갈비', '값싼 시장', '괜찮은 카페', '꽃시장',
    '읽기 모임', '앉은뱅이 식당', '시청 앞 광장', '국립중앙도서관', '한강 공원', '어린이 놀이터', '버스 터미널']
  const latin = ['Blue Bottle', 'GS25 store', 'CGV IMAX', 'Wi-Fi zone', 'parking B2', 'hangul lab']
  const gaps = [' ', ' ', ' ', '  ', '-', '']
  const marks = ['', '', '', '', ' 😀', ' 📍', ' 👩‍💻']
  let seed = 20261228n
  const next = () => { seed = BigInt.asUintN(64, seed * 6364136223846793005n + 1442695040888963407n) }
  const pick = (n) => Number((seed >> 33n) % BigInt(n))
  const rows = []
  for (let i = 0; i < count; i++) {
    next()
    if (i % 17 === 16) { rows.push(rows[pick(i)]); continue }
    let label
    if (pick(20) === 0) {
      next(); label = latin[pick(latin.length)]
    } else {
      next(); label = regions[pick(regions.length)]
      next(); label += gaps[pick(gaps.length)]
      next(); label += places[pick(places.length)]
    }
    next(); label += ' ' + pick(10000)
    next(); label += marks[pick(marks.length)]
    rows.push(i % 10 === 9 ? label.normalize('NFD') : label)
  }
  return rows
}

function checksum(rows) {
  let hash = 14695981039346656037n
  const step = (byte) => { hash = BigInt.asUintN(64, (hash ^ byte) * 1099511628211n) }
  for (const row of rows) {
    for (const byte of Buffer.from(row, 'utf8')) step(BigInt(byte))
    step(0xffn)
  }
  return hash
}

const rows = corpus(native[0].count)
if (checksum(rows) !== nativeChecksum) throw new Error('Invalid comparison: the corpus checksum differs.')

// keepNonHangul keeps spaces, digits and punctuation, like Blood's initials(). getChoseong applies
// NFD itself, so the mixed NFC/NFD rows are passed as they are and no separate normalization is timed.
const results = []
for (const { query, count } of native.filter((r) => r.phase === 'raw_initials_scan')) {
  const needle = getChoseong(query, { keepNonHangul: true })
  const samplesNs = []
  let found
  for (let rep = 0; rep < reps; rep++) {
    const start = process.hrtime.bigint()
    found = 0
    for (const row of rows) if (getChoseong(row, { keepNonHangul: true }).includes(needle)) found++
    samplesNs.push(Number(process.hrtime.bigint() - start))
  }
  // Verify the ordered row numbers outside the timer, including repeated labels.
  const line = native.findIndex(r => r.phase === 'index_reused_find_all' && r.query === query)
  const expected = BigInt(/"checksum":(\d+)/.exec(lines[line])[1])
  let hash = 0n
  for (const [i, row] of rows.entries()) {
    if (getChoseong(row, { keepNonHangul: true }).includes(needle)) {
      hash = BigInt.asUintN(64, hash * 31n + BigInt(i))
    }
  }
  results.push(found === count && hash === expected
    ? { query, valid: true, count: found, positions_checksum: String(hash), samples_ns: samplesNs }
    : { query, valid: false, reason: 'count or position checksum differs', count: found, blood_count: count })
}
if (results.length !== 4) throw new Error('Expected four initials scans.')

const report = {
  note: 'es-hangul on Node (JIT) beside native Blood raw_initials_scan. Different runtimes, one workload: not a general speed ranking.',
  library: `es-hangul ${createRequire(import.meta.url)('es-hangul/package.json').version}`,
  runtime: `node ${process.version}`,
  rows: rows.length,
  corpus_checksum: String(nativeChecksum),
  results,
}
writeFileSync(join(dir, 'interop-es-hangul.json'), JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify(report, null, 2))
if (results.some((r) => !r.valid)) process.exitCode = 1
