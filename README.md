# blood-hangul 0.1.0

A standalone, dependency-free library written entirely in [Blood](https://github.com/anomalyco/blood/tree/v0.0.25). Supports modern Hangul (U+AC00–U+D7A3), explicit jamo representations, contiguous initial search, Korean particles and two-set keyboard conversion. Tested toolchain target: Blood **0.0.25**, Windows x86_64.

[한국어 안내](docs/USAGE.ko.md) · [MIT License](LICENSE) · [Tests](https://github.com/1uv0cean/blood-hangul/actions/workflows/ci.yml)

## Install

Run this in a Blood project with Blood 0.0.25.

```sh
blood pkg add github:1uv0cean/blood-hangul@v0.1.0 --name hangul
```

Call the package as `hangul`. For example, `hangul.from_keys("dkssud")` returns `"안녕"` and `hangul.initials("대한민국")` returns `"ㄷㅎㅁㄱ"`. Commit `package.lock` with your application to pin the dependency.

## Use as `hangul`

To run the bundled example, see [Local toolchain and validation](#local-toolchain-and-validation). To integrate the library into a separate workspace, copy `package.blood` and `src/` into a folder named `blood-hangul` next to `my_app`. Use the following `my_app/package.blood`.

```blood
Package {
    name: "my_app"
    entry: "my_app.main"
    deps: [Dep { name: "hangul", source: .Path { path: "../blood-hangul" }, caps: [] }]
}
```

Blood 0.0.25 requires local `.Path` dependencies to be workspace members. At the common parent, declare `Workspace { members: ["blood-hangul", "my_app"], toolchain: "0.0.25" }` in `workspace.blood` (and use that parent workspace instead of a nested workspace). This project's own workspace already registers `.`, `examples` and `bench`. Each member is a separate package; the library itself consists of `package.blood` and `src` and needs no example or benchmark dependency.

In `my_app/src/main.blood`, call functions by their qualified names.

```blood
namespace my_app
pub fn main() {
    dbg(hangul.decompose("한", .Compatibility)) // ㅎㅏㄴ
    dbg(hangul.compose("ㅎㅏㄴ", .Compatibility)) // 한
    dbg(hangul.initials("대한민국")) // ㄷㅎㅁㄱ
    dbg(hangul.contains_initials("대한민국", "ㅎㅁ")) // true
    dbg(hangul.with_particle("서울", .Direction)) // Some("서울로")
    dbg(hangul.from_keys("dkssud")) // 안녕
    let _ = dbg(hangul.to_keys("안녕")) // dkssud
}
```

The [examples](examples) directory is a separate consumer package with a real `.Path` dependency. The production package has `caps: []`, no external dependencies, no FFI and no unsafe code. Example output uses `dbg` (visible in dev builds).

## Public API

| Function | Result / behavior |
| --- | --- |
| `is_syllable(cp: u32)` | `bool`, modern precomposed range only |
| `split_syllable(cp)` | `Option<Syllable>`, Unicode L/V/T indices |
| `join_syllable(Syllable { initial, medial, final })` | `Option<u32>`, validates 19/21/28 bounds |
| `decompose(text, JamoStyle)` | `str`, compatibility or conjoining jamo |
| `compose(text, JamoStyle)` | `str`, representation-specific composition |
| `initials(text)` | `str`, syllables/modern conjoining L → compatibility initials |
| `contains_initials(text, query)` | `bool`, contiguous substring of both transformed strings |
| `ending(text)` | `Ending.Unknown / Vowel / Consonant / Rieul` |
| `has_batchim(text)` | `Option<bool>`, unknown pronunciation → `None` |
| `particle(text, Particle)` | `Option<str>`, suffix only |
| `with_particle(text, Particle)` | `Option<str>`, original text plus suffix |
| `from_keys(text)` / `to_keys(text)` | `str`, Korean two-set keyboard mapping |

`Syllable` fields are zero-based `u32`: initial 0–18, medial 0–20, final 0–27 (0 = no final). Invalid indices return `None`, including very large values, without overflowing arithmetic.

`Particle.Topic / Subject / Object / And / Direction` select 은/는, 이/가, 을/를, 과/와 and 으로/로. A single final ㄹ selects 로; compound finals such as ㄺ select 으로.

## Input and ambiguity policies

- All string APIs take valid Blood UTF-8 `str`. No raw-byte decoder or malformed UTF-8 API is provided. Scalar arithmetic accepts `u32`; non-Hangul values return `None` from `split_syllable`.
- `decompose` transforms **only modern precomposed syllables**. Existing jamo, emoji, Latin text, combining marks, whitespace and punctuation pass through. Compounds and tense consonants are atomic: `값 괜 쌍` → `ㄱㅏㅄ ㄱㅙㄴ ㅆㅏㅇ`.
- `.Conjoining` emits explicit modern L/V/[T] (e.g. 한 → U+1112 U+1161 U+11AB). Its composer accepts those roles strictly, including precomposed LV + conjoining T (하 + U+11AB → 한). Compatibility jamo do not compose in this mode. It does not implement general NFC/NFD, archaic Hangul, fillers or mixed-role conversion.
- `.Compatibility` accepts initial + vowel + optional final, with lookahead for the next syllable; combines the seven two-key compound vowels and eleven compound finals. `ㄱㅏㄴㅏ` → 가나, `ㄱㅏㅂㅅㅏ` → 갑사, `ㄱㅏㅂㅅ` → 값. Repeating single consonants does **not** create tense consonants: `ㄱㄱㅏ` → ㄱ가; supply ㄲ or shifted `R`.
- An atomic compound final is not split before a vowel: `ㄱㅏㄳㅏ` → 갃ㅏ. Compatibility jamo lack original syllable roles; arbitrary jamo-containing text therefore cannot promise a lossless round trip (`고ㅏ` decomposes into `ㄱㅗㅏ`, which composes into 과). Choose conjoining output when role boundaries matter; even that is not lossless for arbitrary existing L/V/T sequences because composition intentionally recognizes them. Modern syllable-only text and text separated by non-jamo characters round trip.
- Initial search is **contiguous** and case-sensitive after transforming both arguments. Modern precomposed syllables, conjoining L V [T] sequences and LV + T sequences produce the same initials. Isolated vowels and trailing jamo are preserved. Spaces, punctuation and emoji remain boundaries. For example, `ㅎㅁ` matches 대한민국 but misses 대한 민국. An empty query matches any string.
- Ending classification inspects exactly the last scalar. Modern syllables, compatibility consonants/vowels, and conjoining V/T are recognized. Empty strings, Latin text, digits, punctuation, emoji and isolated conjoining L return `Unknown`; all particle functions return `None` for unknown endings. No trimming, transliteration or pronunciation guessing occurs. Callers can explicitly choose a fallback.
- `from_keys` converts **every ASCII letter run**; it cannot detect intended English. Other scalars, including existing Hangul/jamo, are preserved and break composition. Only `R E Q T W O P` are shifted keys; other uppercase letters map like lowercase letters. `to_keys` converts modern Hangul/jamo and preserves everything else, using canonical lowercase/shifted keys. Arbitrary mixed text is not reversible (`from_keys("A")` is ㅁ). There is no cursor, backspace handling, three-set layout, auto-detection or full interactive IME.
- Empty transformation inputs return `""`; empty search query returns `true`; unknown particle input returns `None`. No function removes emoji or mixed text outside its stated mapping.

## Local toolchain and validation

Install the official Windows release into this folder only:

```powershell
# If this Windows session blocks local scripts, scope the change to this process:
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
./scripts/install-blood.ps1
$blood = (Get-ChildItem .cache/blood/0.0.25 -Recurse -Filter blood.exe | Select-Object -First 1).FullName
$env:BLOOD_TOOLCHAIN = 'local'
& $blood --version
& $blood --db .cache/compiler check
& $blood --db .cache/compiler lint
# Native tests/builds need Clang 16+ and Windows/MSVC libraries.
# If Clang or the SDK is missing, uncomment both lines below. An installed MSVC CRT is required.
# ./scripts/install-native-tools.ps1
# . ./scripts/use-local-native-tools.ps1
& $blood --db .cache/compiler test src/hangul_tests.blood -k 'jamo representations' --engine native
& $blood --db .cache/compiler test src/particles_tests.blood --engine native
& $blood --db .cache/compiler test src/keyboard_tests.blood --engine native
Push-Location examples
& $blood --db ../.cache/example-compiler run hangul_example.main
Pop-Location
```

The exact [v0.0.25 release](https://github.com/anomalyco/blood/releases/tag/v0.0.25) ZIP SHA-256 is `5a1b0c39c73243f5371d05e60f9f9880255f1d8e3b5069a86c4c77f4bf81b914`. The installer checks both GitHub asset metadata and the downloaded ZIP against this pin. It changes no global PATH or toolchain setting. Upstream marks Windows support experimental. See [toolchain provenance and verification](docs/VERIFICATION.ko.md).

If Clang/SDK are missing, `./scripts/install-native-tools.ps1` downloads pinned support archives into `.cache`, checks hashes, and extracts them without running installers. It reuses existing MSVC CRT libraries; it does not install Visual Studio. The support tools are build tools only, not library dependencies. `use-local-native-tools.ps1` sets only this PowerShell process's `BLOOD_CC` and `LIB`. Blood itself requires its general cache outside the checkout; `--db` keeps its project store local, but upstream-managed derived compiler caches still use `%LOCALAPPDATA%/blood/cache`.

Run the full native test suite from the project root.

```powershell
& $blood --db .cache/compiler test --engine native
```

The two tests tagged `exhaustive` cover all **11,172** syllables individually and in a mixed string. They check arithmetic, both jamo forms, keyboard conversion, initials, final consonants and directional particles. The [CI workflow](.github/workflows/ci.yml) runs on pushes to main, pull requests and manual runs.

## Reproducible small benchmark

```powershell
Push-Location bench
& $blood --db ../.cache/bench-compiler build hangul_bench.main --dev -o ../.cache/hangul-bench.exe
& ../.cache/hangul-bench.exe
Pop-Location
```

The benchmark uses a fixed corpus, 100 warmup rounds and 10,000 timed rounds. It exercises conjoining decomposition/composition, keyboard conversion, initials and initial search, consuming output lengths in a checksum. Dev builds print rounds, UTF-8 corpus bytes, elapsed nanoseconds and checksum using `dbg`; compilation is outside the timed interval. Run five times on the same machine and compare the median. Record CPU, OS and compiler version; there is no portable performance threshold. Do not use `--release` with this `dbg` driver because that suppresses its output. This is a basic end-to-end allocation benchmark, not a statistical or cross-language comparison.

Implementation follows the tagged official [language](https://github.com/anomalyco/blood/blob/v0.0.25/docs/guide/language.md), [package](https://github.com/anomalyco/blood/blob/v0.0.25/docs/guide/packages.md) and [test](https://github.com/anomalyco/blood/blob/v0.0.25/docs/guide/testing.md) guides and `std.text.Builder`, `str.chars`, `std.perf.now_ns` APIs from the same release. Modern syllable arithmetic follows [Unicode §3.12](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/).
