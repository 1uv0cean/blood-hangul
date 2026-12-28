// Compiles and runs the documented Blood examples and the code the playground generates.
// BLOOD_TOOLCHAIN=local node web/tests/snippets.mjs   (BLOOD overrides the `blood` on PATH)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { snippet } from '../app.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const examples = name => [...readFileSync(join(root, name), 'utf8').replace(/\r\n/g, '\n')
  .matchAll(/^```blood\n([\s\S]*?)^```$/gm)].map(match => match[1]);

const [readme] = examples('README.md');
const [korean, ...fragments] = examples('docs/USAGE.ko.md');
assert.ok(readme, 'README.md has no blood example');
assert.equal(korean, readme, 'The first example differs between README.md and docs/USAGE.ko.md');

// Expected values are written fully escaped, independently of the escaping in app.mjs.
const literal = text => `"${[...text].map(c => `\\u{${c.codePointAt(0).toString(16)}}`).join('')}"`;
const some = text => `.Some(${literal(text)})`;

const nfd = '\u1112\u1161\u11ab\u1100\u1173\u11af'; // 한글 as conjoining jamo
const odd = ' "q" $x ${y} \\n \t\r\0\u0001\u007f\ufeff\u200d\u2028\n😀 '; // no letters that change meaning below
const keyOdd = ' "$" ${} \\ \t\r\0\u0001\u200d\n😀 '; // from_keys converts every ASCII letter

// expected: one Blood value per dbg() call in the generated code, in order.
const cases = [];
const add = (tab, state, expected, extra = []) => cases.push({ tab, state, expected, extra });
const search = (text, query, hit) => add('search', { text, query }, hit === null ? [] : [literal(hit)],
  [`assert hangul.find_match(${literal(text)}, ${literal(query)}) ${hit === null ? '==' : '!='} .None`]);

search(`😀${odd}${nfd} 교실`, 'ㅎㄱ', nfd); // the slice keeps the original conjoining bytes
search(`앞${odd}${nfd} 뒤`, `${odd}한글`, `${odd}${nfd}`); // a query that needs every escape
search('한국어', '한글', null);
add('particle', { word: `${odd}서울` }, ['은', '이', '을', '과', '로'].map(p => some(`${odd}서울${p}`)));
add('particle', { word: `${odd}부산` }, ['은', '이', '을', '과', '으로'].map(p => some(`${odd}부산${p}`)));
add('particle', { word: `${nfd}"$\\\n😀` }, Array(5).fill('.None'));
add('keys', { dir: 'from', input: `dkssud${keyOdd}gksrmf` }, [literal(`안녕${keyOdd}한글`)]);
add('keys', { dir: 'to', input: `안녕${odd}한글` }, [literal(`dkssud${odd}gksrmf`)]);
add('jamo', { op: 'decompose', style: 'compatibility', input: `값${odd}${nfd}` }, [literal(`ㄱㅏㅄ${odd}${nfd}`)]);
add('jamo', { op: 'decompose', style: 'conjoining', input: `한글${odd}` }, [literal(`${nfd}${odd}`)]);
add('jamo', { op: 'compose', style: 'compatibility', input: `ㄱㅏㅂㅅㅏ${odd}` }, [literal(`갑사${odd}`)]);
add('jamo', { op: 'compose', style: 'conjoining', input: `${nfd}${odd}` }, [literal(`한글${odd}`)]);
add('jamo', { op: 'initials', input: `대한민국${odd}${nfd}` }, [literal(`ㄷㅎㅁㄱ${odd}ㅎㄱ`)]);

// Every generated function keeps its lines. An assert is added after each dbg() of the same expression.
const sources = {};
const calls = [];
for (const lang of ['ko', 'en']) {
  for (const [i, { tab, state, expected, extra }] of cases.entries()) {
    const name = `case_${lang}_${i}`;
    let seen = 0;
    const code = snippet(tab, state, lang).replace(/^( *)let _ = dbg\((.*)\)$/gm, (line, indent, expression) => {
      const value = expected[seen++];
      // A search without a match still has its dbg() line, which must never run.
      return `${line}\n${indent}assert ${value === undefined ? 'false' : `${expression} == ${value}`}`;
    });
    assert.equal(seen, expected.length || (tab === 'search' ? 1 : 0), `${name}: unexpected number of dbg() calls`);
    assert.ok(code.includes('pub fn main() {'), `${name}: the snippet has no main()`);
    const body = code.replace('pub fn main() {', `pub fn ${name}() {`)
      .replace(/\}\n$/, `${extra.map(line => `    ${line}\n`).join('')}}\n`);
    sources[`${name}.blood`] = body;
    calls.push(name);
  }
}
for (const [i, fragment] of fragments.entries()) {
  const name = `usage_${i}`;
  sources[`${name}.blood`] = `namespace my_app\n\nfn ${name}() {\n${fragment}}\n`;
  calls.push(name);
}
sources['main.blood'] = `namespace my_app\n\npub fn main() {\n${calls.map(name => `    ${name}()`).join('\n')}\n}\n`;

const blood = process.env.BLOOD ? (/[\\/]/.test(process.env.BLOOD) ? resolve(process.env.BLOOD) : process.env.BLOOD) : 'blood';
const work = mkdtempSync(join(tmpdir(), 'hangul-snippets-'));

function run(label, files) {
  const stage = join(work, label);
  const app = join(stage, 'my_app');
  mkdirSync(join(app, 'src'), { recursive: true });
  cpSync(join(root, 'package.blood'), join(stage, 'hangul/package.blood'));
  cpSync(join(root, 'src'), join(stage, 'hangul/src'), { recursive: true });
  writeFileSync(join(stage, 'workspace.blood'), 'Workspace { members: ["hangul", "my_app"], toolchain: "0.0.25" }\n');
  writeFileSync(join(app, 'package.blood'), `Package {
    name: "my_app"
    version: "0.1.0"
    src: "src"
    entry: "my_app.main"
    caps: []
    deps: [Dep { name: "hangul", source: .Path { path: "../hangul" }, caps: [] }]
}
`);
  for (const [name, text] of Object.entries(files)) writeFileSync(join(app, 'src', name), text);
  const result = spawnSync(blood, ['--db', join(stage, 'db'), 'run'], {
    cwd: app, encoding: 'utf8', timeout: 600_000, env: { BLOOD_TOOLCHAIN: 'local', ...process.env },
  });
  if (result.error) throw result.error;
  const output = `${result.stdout}${result.stderr}`;
  assert.equal(result.status, 0, `blood run failed for ${label}\n${output}`);
  return output;
}

try {
  // The README promises that the first example prints these two slices, in this order.
  const output = run('readme', { 'main.blood': readme });
  assert.match(output, /한글[\s\S]*한국/, `Unexpected output from the README example\n${output}`);
  run('snippets', sources);
  console.log(`ok: README example, ${cases.length * 2} playground snippets, ${fragments.length} guide fragments`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
