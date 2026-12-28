// Compile the same package as the native examples. Only the bridge exports a C ABI.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const cache = join(root, '.cache');
const output = join(cache, 'web');
mkdirSync(output, { recursive: true });
if (realpathSync(cache) !== cache || realpathSync(output) !== output) {
  throw new Error('Expected a local build directory under the checkout.');
}

// Use an isolated workspace so installing the library never requires the browser bridge.
const stage = mkdtempSync(join(cache, 'wasm-build-'));
try {
  for (const [from, to] of [
    ['package.blood', 'hangul/package.blood'],
    ['src', 'hangul/src'],
    ['web/bridge', 'bridge'],
  ]) {
    cpSync(join(root, from), join(stage, to), { recursive: true });
  }
  writeFileSync(join(stage, 'workspace.blood'),
    'Workspace { members: ["hangul", "bridge"], toolchain: "0.0.25" }\n');
  const run = spawnSync(process.env.BLOOD || 'blood', [
    '--db', join(cache, 'bridge-db'),
    'build', 'hangul_web', '--release', '--emit', 'cdylib',
    '--target', 'wasm32-unknown-unknown', '-o', join(stage, 'hangul.wasm'),
  ], { cwd: stage, stdio: 'inherit' });
  if (run.error) throw run.error;
  if (run.status !== 0) throw new Error('Blood failed to build the WebAssembly module.');
  cpSync(join(stage, 'hangul.wasm'), join(output, 'hangul.wasm'));
  // Chrome can refetch an external favicon on history.replaceState (language switches).
  const icon = readFileSync(join(root, 'web/mark.svg')).toString('base64');
  const html = readFileSync(join(root, 'web/index.html'), 'utf8');
  const page = html.replace('href="./mark.svg"', `href="data:image/svg+xml;base64,${icon}"`);
  if (page === html) throw new Error('No favicon link found in the playground.');
  for (const name of ['mark.svg', 'wordmark.svg', 'assembly.svg', 'share.png', 'style.css', 'app.mjs', 'engine.mjs']) {
    cpSync(join(root, 'web', name), join(output, name));
  }
  // Tie the browser code and the wasm ABI to one cache key across Pages releases.
  const digest = createHash('sha256');
  for (const name of ['app.mjs', 'engine.mjs', 'hangul.wasm', 'style.css']) {
    digest.update(readFileSync(join(output, name)));
  }
  const build = digest.digest('hex').slice(0, 16);
  writeFileSync(join(output, 'index.html'), page.replace(/\.\/(?:app\.mjs|style\.css)"/g,
    asset => `${asset.slice(0, -1)}?build=${build}"`));
} finally {
  // Only remove the fresh directory owned by this build.
  if (dirname(stage) === cache && realpathSync(stage) === stage) rmSync(stage, { recursive: true });
}
