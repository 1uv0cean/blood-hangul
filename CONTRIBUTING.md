# Contributing to blood-hangul

The package is pure Blood. You can build the library, run its tests and try the example without installing Node. The [playground](web/) is an optional consumer of the same package.

## Toolchain

The workspace pins [Blood 0.0.25](https://github.com/anomalyco/blood/releases/tag/v0.0.25). Use a native Clang toolchain for the tests and example. The scripts below check the upstream archives against SHA-256 pins and put the compiler under `.cache/blood`. They leave the global PATH unchanged. Run commands from the repository root.

### Linux x64, Linux ARM64 and macOS ARM64

Install Clang and your platform's link tools. Run

```sh
sh scripts/install-blood.sh
export BLOOD_TOOLCHAIN=local
export BLOOD="$PWD/.cache/blood/0.0.25/blood"
export BLOOD_CC="$(command -v clang-18 || command -v clang)"
"$BLOOD" --version
"$BLOOD" --db .cache/compiler check
"$BLOOD" --db .cache/compiler lint
"$BLOOD" --db .cache/compiler test --engine native
(cd examples && "$BLOOD" --db ../.cache/compiler run hangul_example.main)
```

### Windows x64

Use PowerShell with Clang 16 or newer, the Windows SDK and the MSVC C runtime libraries. The upstream Windows ZIP has SHA-256 `5a1b0c39c73243f5371d05e60f9f9880255f1d8e3b5069a86c4c77f4bf81b914`. The installer checks both the published digest and the downloaded ZIP.

```powershell
./scripts/install-blood.ps1
$blood = (Get-Item .cache/blood/0.0.25/bin/blood.exe).FullName
$env:BLOOD_TOOLCHAIN = 'local'
$env:BLOOD = $blood
$env:BLOOD_CC = (Get-Command clang.exe -CommandType Application).Source
& $blood --version
& $blood --db .cache/compiler check
& $blood --db .cache/compiler lint
& $blood --db .cache/compiler test --engine native
Push-Location examples
& $blood --db ../.cache/compiler run hangul_example.main
Pop-Location
```

If Clang or the SDK is missing, replace the `BLOOD_CC` line with these two commands. They download and check pinned build tools and reuse the installed MSVC libraries.

```powershell
./scripts/install-native-tools.ps1
. ./scripts/use-local-native-tools.ps1
```

The tools stay in `.cache`. The second script sets compiler, linker and library environment variables only for this PowerShell session. Blood itself keeps a general cache outside the checkout even with a local `--db`. See the [original toolchain record](docs/VERIFICATION.ko.md).

## Make a change

1. Write a small failing example that shows the input, actual result and expected result. For a Unicode issue, include the original sequence of code points.
2. Add a focused test next to the implementation. During development, use a name filter such as `blood test --engine native -k search`. Check both the original string and its UTF-8 byte offsets for new matching behavior.
3. Keep the [API reference](docs/API.md), [Korean guide](docs/USAGE.ko.md), README and [consumer example](examples/main.blood) consistent. Run the native checks above on the final change. Include [reproducible measurements](bench/README.md) for performance changes.

## Browser playground

Use Node 22, the `BLOOD` environment variable from the setup above and LLVM's `wasm-ld`. If the linker is versioned or outside PATH, set `BLOOD_WASM_LD` to its executable path. From the root, run

```sh
node web/build.mjs
node --test web/tests/engine.test.mjs web/tests/unicode.test.mjs web/tests/smart.test.mjs
node web/tests/snippets.mjs
```

The first command builds the core and the [C ABI bridge](web/bridge/main.blood) in a temporary workspace. The output under `.cache/web` is the complete site. Serve that directory over HTTP to try it. For example, run `python -m http.server 8080 --bind 127.0.0.1 --directory .cache/web` and open <http://127.0.0.1:8080/>. Only static files are served. Search, conversion and code generation run on the device.

The JS bridge accepts up to 4,096 UTF-8 bytes per string argument and up to 16,384 bytes for a newline-delimited list. The page accepts 120 Unicode scalars per typed field, up to 30 nonempty rows, and preserves up to 600 scalars when feeding a conversion result back into the opposite direction. These are demo limits. The native package applies its own [eligibility rules for typo suggestions](docs/API.md#ranked-search).

The Unicode test compares every modern syllable with the browser runtime's normalization data and runs 3,000 deterministic mixed searches. Set `UNICODE_SEED` to replay another sequence. The smart search tests exercise 41,230 typing stages in both precomposed and decomposed form, then compare ranked results to a full sort for all 16 combinations of options. The snippet test compiles and runs the introductory example, code generated in both languages, Korean guide fragments and API examples.

When a matching rule changes, check the prefilter in [ranked_index.blood](src/ranked_index.blood) too. Every hit must pass at least one filter for its own kind or a higher-ranked kind. The [index tests](src/ranked_index_tests.blood) check this invariant and compare the indexed results with the direct search. The [large-list harness](bench/large/README.md) repeats the comparison on deterministic labels.

### Optional browser tests

The only npm dependency is test-only. From the repository root run

```sh
cd web/tests
npm ci --ignore-scripts --no-audit --no-fund
npx --no-install playwright-core install chromium
node playground.mjs
```

To use an existing Chrome/Chromium binary, set `BROWSER_EXECUTABLE` instead of downloading a browser. For WebKit, install the matching Playwright WebKit build and run `node playground.mjs --webkit`. The tests start a local loopback server, use synthetic input, check both languages and all four tools, and fail on network requests during interaction. Use `--live` only when testing the matching release on GitHub Pages.

For changes to typed input, see [Testing Korean keyboards](web/tests/mobile/README.md). For layout heuristics, compare [both accidental matches and recovery](bench/README.md#keyboard-layout-accuracy) and keep `SmartQuery.top` and `SmartIndex.top` in agreement.

The wordmark, droplet favicon and jamo assembly diagram are self-contained SVGs. When changing them, use `node artwork.mjs` in `web/tests` to render the README banner and social preview. Check that a Korean font is available locally and inspect both PNGs before committing.

[CI](.github/workflows/ci.yml) tests the native package, runs the Windows benchmark smoke checks and builds the browser page separately. Only a successful main-branch run deploys the static output to Pages.
