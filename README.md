# blood-hangul

**Let people type `ㅎㄱ` to find both `한글 교실` and `한국어 사전`.** Add Korean initial search, particle selection and keyboard conversion to a [Blood](https://github.com/anomalyco/blood/tree/v0.0.25) app without external dependencies or host permissions.

[한국어 사용법](docs/USAGE.ko.md) · [Benchmarks](bench/README.md) · [MIT](LICENSE) · [CI](https://github.com/1uv0cean/blood-hangul/actions/workflows/ci.yml)

## Try it

With Blood 0.0.25, run the last command inside your project or create a small app from scratch.

```sh
blood new my_app
cd my_app
blood pkg add github:1uv0cean/blood-hangul@v0.1.1 --name hangul
```

Replace `main.blood` with this example and run `blood run`. It prints `한글 교실` and `한국어 사전` in input order.

```blood
namespace my_app

pub fn main() {
    let titles: Vec<str> = ["한글 교실", "서울역", "한국어 사전"]
    let index = hangul.InitialIndex.new(titles)
    let matches = index.find_all("ㅎㄱ")
    assert matches == [0u64, 2u64]
    assert index.count("ㅅㅇ") == 1
    assert hangul.with_particle("서울", .Direction) == .Some("서울로")
    assert hangul.with_particle("부산", .Direction) == .Some("부산으로")
    assert hangul.from_keys("dkssud") == "안녕"
    for i in matches { let _ = dbg(titles[i].clone()) }
}
```

Keep `package.lock` with your app to pin the dependency.

## When to use it

- **Search as someone types.** For one string, call `hangul.contains_initials("한글", "ㅎㄱ")`. For a list, prepare an `InitialIndex` once. It stores each row’s initials and scans those strings for every query. `find_all` returns zero-based row numbers in order, including duplicates. Use `count` to avoid allocating a result list. Rebuild the index when rows change.
- **Search across Unicode forms.** The precomposed syllable 한 and the sequence ᄒ + ᅡ + ᆫ both yield ㅎ. Spaces and emoji still separate matches. Search uses the initials of **both** arguments, so a query of `한글` can also match `한국`. Use literal string search for exact spelling.
- **Generate Korean UI text.** `with_particle` picks the suffix from the final character, including the ㄹ exception in 서울로. It returns `None` when the pronunciation is unknown, so the app can choose a fallback.
- **Offer a keyboard correction.** Convert a suspected two-set keyboard typo with `from_keys` and show it as a suggestion. It maps every ASCII letter, including intentional English.

## Performance in v0.1.1

On 1,000 sample labels, counting matches by calling `contains_initials` on each row took **113.72 µs in v0.1.0** and **85.32 µs in v0.1.1**. Building an `InitialIndex` and counting once took 84.04 µs. Reusing it took **6.16 µs** per count. The v0.1.0 baseline with manually cached initials took 8.07 µs per count after setup.

Selecting `으로` or `로` now reads the final UTF-8 character directly. For a 64-syllable input, selecting the suffix went from 289.4 ns to 7.8 ns. Appending it with `with_particle` still copies the string.

[See the inputs, first-search cost, raw timings and reproduction steps](bench/README.md). These are local measurements on Windows x86_64 with Blood 0.0.25.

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
| `InitialIndex.new(rows)` | Reusable snapshot of the initials in a `Vec<str>` |
| `index.count(query)` | `u64` number of matching rows |
| `index.find_all(query)` | `Vec<u64>` matching positions in input order |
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

## Run the repository example

The [example app](examples/main.blood) is a separate package with a local dependency on `hangul`. Run these commands from a clone with Blood 0.0.25 and a native linker installed.

```sh
blood check
blood lint
blood test --engine native
blood run hangul_example.main
```

Tests cover all **11,172** modern syllables, a mixed corpus and per-row checks against direct search. The [Windows CI workflow](.github/workflows/ci.yml) checks the package and runs the example.

## Local toolchain and validation

To use a project-local copy of Blood on Windows, run these commands from the repository root.

```powershell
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
Push-Location examples
& $blood --db ../.cache/example-compiler run hangul_example.main
Pop-Location
```

The exact [v0.0.25 release](https://github.com/anomalyco/blood/releases/tag/v0.0.25) ZIP SHA-256 is `5a1b0c39c73243f5371d05e60f9f9880255f1d8e3b5069a86c4c77f4bf81b914`. The installer checks both GitHub asset metadata and the downloaded ZIP against this pin. It changes no global PATH or toolchain setting. Upstream marks Windows support experimental. See [original toolchain verification](docs/VERIFICATION.ko.md).

If Clang/SDK are missing, `./scripts/install-native-tools.ps1` downloads pinned support archives into `.cache`, checks hashes, and extracts them without running installers. It reuses existing MSVC CRT libraries; it does not install Visual Studio. The support tools are build tools only, not library dependencies. `use-local-native-tools.ps1` sets only this PowerShell process's `BLOOD_CC` and `LIB`. Blood itself requires its general cache outside the checkout; `--db` keeps its project store local, but upstream-managed derived compiler caches still use `%LOCALAPPDATA%/blood/cache`.


Implementation follows the [Blood package guide](https://github.com/anomalyco/blood/blob/v0.0.25/docs/guide/packages.md) and [Unicode §3.12](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/).
