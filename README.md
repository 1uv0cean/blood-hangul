[![blood-hangul · Korean text processing in pure Blood](docs/banner.png)](https://1uv0cean.github.io/blood-hangul/?lang=en)

# blood-hangul

[![CI](https://github.com/1uv0cean/blood-hangul/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/1uv0cean/blood-hangul/actions/workflows/ci.yml) [![Release](https://img.shields.io/github/v/release/1uv0cean/blood-hangul?color=dc1f3a)](https://github.com/1uv0cean/blood-hangul/releases/latest) [![License](https://img.shields.io/badge/license-MIT-232323)](LICENSE)

**Keep 한글 in the results while someone types ㅎ → 하 → 한 → 한ㄱ → 한그 → 한글.** Rank exact matches ahead of suggestions and highlight the original bytes, even when a syllable is stored as separate Unicode characters. The same Blood package handles Korean particles, two-set typing and jamo conversion.

Written in [Blood](https://github.com/anomalyco/blood/tree/v0.0.25). No external dependencies, host permissions or API keys.

**[Try it in your browser](https://1uv0cean.github.io/blood-hangul/?lang=en)** · [한국어 사용법](docs/USAGE.ko.md) · [API reference](docs/API.md) · [Benchmarks](bench/README.md) · [Changelog](CHANGELOG.md)

| Search for | 한글 교실 | 한국어 사전 | 환경 보고서 |
| --- | --- | --- | --- |
| `ㅎㄱ` · two initials | **한글** 교실 | **한국**어 사전 | **환경** 보고서 |
| `한ㄱ` · a syllable and an initial | **한글** 교실 | **한국**어 사전 | — |
| `한글` · two full syllables | **한글** 교실 | — | — |

Try `한그` while the last syllable is still being composed, `gksrmf` with the wrong keyboard layout, or `한굴` with one mistyped key. Live search explains each result. Your app decides whether to offer it.

## Install

In a Blood 0.0.25 project, run

```sh
blood pkg add github:1uv0cean/blood-hangul@v0.3.1 --name hangul
```

Starting from scratch? Run `blood new my_app` and `cd my_app` first. Keep `package.lock` with your app. See [toolchain setup](CONTRIBUTING.md#toolchain) for local installs.

## Rank results and highlight the original text

Replace `main.blood` in `my_app` with this example. Run `blood run` to print `한글` and `한국`.

```blood
namespace my_app

pub fn main() {
    let titles: Vec<str> = ["한글 교실", "한국어 사전", "환경 보고서"]
    let query = hangul.SmartQuery.new("한ㄱ", hangul.SearchOptions.live())
    for result in query.top(titles, 5) {
        let title = titles[result.row]
        let hit = result.hit
        let _ = dbg(title[hit.start..hit.end].clone())
    }
    let partial = hangul.SmartQuery.new("한그", hangul.SearchOptions.live())
    assert partial.find("한글") is .Some(_)
    assert hangul.find_match("한글", "한그") == .None
}
```

`result.row` is the original zero-based row number. `hit.start` and `hit.end` are UTF-8 byte offsets, with the end excluded. If a title contains `한` stored as three jamo instead of a single `한`, the same query finds it and the slice retains the original bytes.

Try `go` on a bilingual list. It finds the literal English word and skips `해`. Type `gksrmf` to recover `한글`. If the user explicitly asks to switch layouts, `hangul.from_keys("go")` still returns `해`. [How the layout filter works](docs/API.md#keyboard-layout-suggestions) · [Measured trade-offs](bench/README.md#keyboard-layout-accuracy)

Read `hit.kind` before displaying a suggestion. A layout or typo match is a candidate, so keep the user's input intact. The [search options](docs/API.md#ranked-search) let you enable each behavior independently.

## Pick a search method

| Task | Use | Result |
| --- | --- | --- |
| Suggest up to five results while typing | `SmartQuery.new(input, SearchOptions.live()).top(rows, 5)` | Ranked rows, original ranges and match reasons |
| Search the same list after every edit | `SmartIndex.new(rows)` then `index.top(query, 5)` | The same ranked hits with a reusable snapshot |
| Check one label with selected options | `SmartQuery.new(input, options).find(label)` | A `SearchHit` or `None` |
| Offer a fix when an input method joins two initials | `expand_initial_clusters("ㄳ")` | `ㄱㅅ` for a second search. The original query stays literal. |
| Highlight a match once | `find_match("😀한글", "한ㄱ")` | `Some(Match { start: 4, end: 10 })` |
| Filter many rows by one query | `SearchQuery.new("한ㄱ")` | Reuse `find` for ranges or `matches` for a boolean |
| Match only the initials of both strings | `contains_initials("한국", "한글")` | `true` because both produce `ㅎㄱ` |
| Repeatedly search a stable list by initials | `InitialIndex.new(rows)` | `count` or `find_all` with zero-based row numbers |

**Upgrading from v0.2.0?** Existing calls keep their behavior. Use `SearchQuery` for exact syllables mixed with initials. Empty queries match every row in the initials APIs and no rows in the highlighting APIs. Rebuild either index after editing or reordering the list. See [when to build an index](docs/API.md#choosing-an-index).

## More examples

| Expression | Output |
| --- | --- |
| `hangul.with_particle("서울", .Direction)` | `Some("서울로")` |
| `hangul.with_particle("부산", .Direction)` | `Some("부산으로")` |
| `hangul.with_particle("2026", .Subject)` | `None` · the pronunciation is unknown |
| `hangul.from_keys("dkssud")` | `안녕` |
| `hangul.to_keys("한글")` | `gksrmf` |
| `hangul.decompose("값", .Compatibility)` | `ㄱㅏㅄ` |
| `hangul.compose("ㄱㅏㅂㅅㅏ", .Compatibility)` | `갑사` |
| `hangul.initials("대한민국")` | `ㄷㅎㅁㄱ` |

`from_keys` translates every ASCII letter. Offer it as a suggestion when English might be intentional. See the [API notes](docs/API.md) for limits on round trips, case sensitivity and input boundaries.

## Performance on a million labels

These are v0.3.0 median times for the best ten results with all four search options enabled. The two paths return identical row numbers, reasons and source ranges.

| Query | Prepared `SmartQuery` | Reused `SmartIndex` |
| --- | ---: | ---: |
| `한글` · complete | 229.35 ms | 29.52 ms |
| `한그` · still composing | 269.29 ms | 75.26 ms |
| `한굴` · one wrong key | 1013.73 ms | 138.12 ms |

The index took **336.28 ms** to build and requested **132.15 MiB** in cumulative heap allocations. Use it when the same list receives repeated queries. The measurements cover ten samples per query on one Windows laptop with synthetic data. See the [full benchmark, limitations and downloads](bench/README.md).

## Verification

The [reference tests](src/oracle_tests.blood) cover **11,172 modern Hangul syllables**. The [typing tests](web/tests/smart.test.mjs) check each of **41,230** intermediate and final states against precomposed and decomposed text, with keyboard and typo recovery disabled. The [example app](examples/main.blood) exercises the public package. The [browser demo](https://1uv0cean.github.io/blood-hangul/?lang=en) runs the library compiled to WebAssembly and processes input locally.

This is an independent community library for [Blood](https://blood-lang.org/). The droplet with ㅎ and the lettering are original artwork for this project.

[How to run the tests](CONTRIBUTING.md) · [Mobile keyboard tests](web/tests/mobile/README.md) · [Timing and allocation data](bench/README.md) · [Report an issue](https://github.com/1uv0cean/blood-hangul/issues/new) · [MIT license](LICENSE)
