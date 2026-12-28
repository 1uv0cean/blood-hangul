# blood-hangul benchmarks · v0.2.0

[All 80 rows (CSV)](results/v0.2.0.csv) · [Eight raw JSON runs and the CSV](https://github.com/1uv0cean/blood-hangul/releases/download/v0.2.0/blood-hangul-benchmarks-v0.2.0.zip) · [한국어 요약](../docs/USAGE.ko.md#성능-측정) · [v0.1.1 report](https://github.com/1uv0cean/blood-hangul/blob/v0.1.1/bench/README.md)

The biggest change is in repeated initials search. On a stable list of 10,000 labels, an existing index returned the row numbers of 2,050 or 2,901 matches in **1.55 µs per query**, down from **201.48 µs**. Creating the index and counting the first matches took **2.08 ms**, up from **1.52 ms**. That makes reuse important.

These are native timings from one Windows 11 x64 laptop (Intel Core Ultra 5 125U, Blood 0.0.25, Clang 21.1.8). They describe the workloads below. A browser UI, a different corpus or other hardware can give different results.

## Search 10,000 labels

[The generator](scale.blood) uses a fixed seed, Korean region and place names, numbers, whitespace, punctuation and emoji. It writes about one row in ten as conjoining jamo and deliberately duplicates about one in seventeen. The [fixture tests](scale_tests.blood) check counts and row order against a direct scan. Each iteration uses one of two alternating queries.

| Work per iteration | v0.1.1 | v0.2.0 | Allocations, before → after | Heap bytes, before → after |
| --- | ---: | ---: | ---: | ---: |
| Build + first count, `ㅎㄱ` or `ㅅㅇ` | 1.52 ms | 2.08 ms | 10,001 → 10,022 | 628,512 → 1,497,384 |
| Reuse + collect row numbers, `ㅎㄱ` or `ㅅㅇ` | 201.48 µs | 1.55 µs | 11 → 1 | 65,616 → 19,812 |
| Reuse + count, `ㅎㄱ` or `ㅅㅇ` | 204.40 µs | 25.84 ns | 0 → 0 | 0 → 0 |
| Reuse + count, `ㄷㅅㄱ` or `ㅊㅁㄷ` | 222.26 µs | 503.63 ns | 0 → 0 | 0 → 0 |
| Reuse + count, `ㅃㅉ` or `ㅋㄸ` | 179.09 µs | 25.91 ns | 0 → 0 | 0 → 0 |

Why are a few counts so cheap? At 4,096 or more rows, `InitialIndex` can store ordered row numbers for individual initials and adjacent pairs. The count for an exact pair comes directly from two offsets. Returning the rows still copies every matching number. Longer queries can start from the smallest candidate list and recheck those rows. See the [memory limits and fallback](../docs/API.md#choosing-an-index).

The two common queries found 2,901 and 2,050 rows. The longer queries found 46 and 49. Neither of the last two queries matched. The first-count case includes the index lifetime. The reuse cases exclude construction. Cumulative heap bytes include temporary allocations and do not measure peak or retained memory.

## Mix initials and full syllables

These [two cases](mixed.blood) use the new v0.2.0 API on the same 10,000 rows. `한ㄱ` matches 918 rows and `서ㅇ` matches 1,037. Both scans read the first match's byte offsets in each row. They use no initials index.

| One scan | Time | Allocations | Heap bytes |
| --- | ---: | ---: | ---: |
| Call `find_match` for every row | 1.59 ms | 10,000 | 320,000 |
| Prepare `SearchQuery` once before timing, then call `find` | 1.26 ms | 0 | 0 |

Prepare once per query when filtering a list. For one short string the direct call can be simpler. The prepared matcher can still do work proportional to text length times query length when many partial matches fail near the end.

## Convert two-set keyboard input

| Work per iteration | v0.1.1 | v0.2.0 | Allocations, before → after | Heap bytes, before → after |
| --- | ---: | ---: | ---: | ---: |
| `to_keys`, 4,096 syllables | 226.74 µs | 105.85 µs | 20 → 9 | 163,872 → 32,776 |
| `from_keys`, keys for 4,096 syllables | 202.52 µs | 56.48 µs | 35 → 22 | 372,904 → 163,968 |
| `from_keys`, short runs mixed with spaces, emoji and punctuation | 85.63 µs | 33.68 µs | 1,809.5 → 9.5 | 118,252 → 24,612 |

The long strings alternate repetitions of 대한민국 and 한글학교. The mixed case alternates two inputs with different numbers of runs, which explains the fractional average. Conversion now writes to the result builder without first creating a decomposed string or a temporary array for each English run.

## Smaller lists, regressions and uncertainty

| Work on 1,000 labels | v0.1.1 | v0.2.0 |
| --- | ---: | ---: |
| Build + first count | 85.72 µs | 91.00 µs |
| Reuse + count | 6.41 µs | 6.11 µs |
| Reuse + collect matching row numbers | 5.99 µs | 6.81 µs |
| Transform the query once, then transform rows on demand | 86.68 µs | 104.99 µs |

These lists use a linear scan. Some measurements regressed, including collecting positions on the smaller list. Timings also varied within versions. For example, the four v0.2.0 runs of the last row ranged from 68.86 to 131.57 µs. The 10,000-row position runs ranged from 1.30 to 2.73 µs. Treat small changes cautiously. The CSV includes all runs, controls and slowdowns.

For a manual million-row run with its own harness, see [the large-list benchmark](large/README.md).

## Reproduce

Use a checkout of v0.2.0 with the original v0.1.1 tag available. Follow the [toolchain instructions](../CONTRIBUTING.md#toolchain). To run only the current version with Blood on PATH, run

```sh
blood bench bench/ --samples 21 --warmup-ms 80 --min-ms 300 --json
```

To compare both versions from the project root on Windows, run

```powershell
./bench/compare.ps1 -Blood $blood
```

The [comparison script](compare.ps1) exports the [pinned baseline](https://github.com/1uv0cean/blood-hangul/tree/917d6b9434544e3dc6f6fcaf4e78562f16c65f6f) and copies the current source into separate local workspaces. Both versions run [30 core](cases.blood), [three index](index.blood) and [six scale](scale.blood) cases. Two additional mixed-search cases run only on v0.2.0. The script prints the location of `summary.csv` and `raw/` under `.cache`. It leaves the current branch in place.

Four runs per version alternate order (AB, BA, AB, BA). Each uses the [Blood O3 benchmark driver](https://github.com/anomalyco/blood/blob/v0.0.25/compiler/drive/test_run/bench.blood) with an 80 ms warmup, a 300 ms minimum target and 21 samples per case. The time is the median of the four per-run medians, averaging the middle two. The allocation columns are medians of per-run averages. Inputs alternate and `black_box` keeps results observable. Setup is outside the first `b.step()` unless marked above.

Windows CI runs a shorter smoke test and publishes its measurements in the job summary. It checks case coverage and selected allocation counts. The tables above use the local paired measurements.

SHA-256 of the [release ZIP](https://github.com/1uv0cean/blood-hangul/releases/download/v0.2.0/blood-hangul-benchmarks-v0.2.0.zip) is `2ca3cff224e2ab577fe5e71b8759508b426b60ccef89782fdf64f0520f77586e`.
