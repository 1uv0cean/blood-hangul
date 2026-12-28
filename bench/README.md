# Hangul benchmarks

[All 63 measurements (CSV)](results/v0.1.1.csv) · [Eight raw JSON files](https://github.com/1uv0cean/blood-hangul/releases/download/v0.1.1/blood-hangul-benchmarks-v0.1.1.zip) · [한국어 요약](../docs/USAGE.ko.md#검증과-벤치마크)

We compared the published v0.1.0 implementation with v0.1.1 on one Windows 11 x64 laptop (Intel Core Ultra 5 125U, Blood 0.0.25, Clang 21.1.8). Times include the work inside the benchmark loop. Lower is faster.

## Searching a list of 1,000 labels

**A single query and a repeated query have different costs.** Building an index and counting the first matches took 84.04 µs. Each subsequent count took 6.16 µs. If you already store initials in your app, compare the manual reuse row with the index row. The new API gives you a reusable snapshot and original row numbers.

| Work per query | v0.1.0 µs | v0.1.1 µs | v0.1.1 allocations | v0.1.1 heap bytes |
| --- | ---: | ---: | ---: | ---: |
| Call `contains_initials` per row and count | 113.72 | 85.32 | 1000 | 32,000 |
| Transform the query once and each row on demand | 67.71 | 76.13 | 1000 | 32,000 |
| Count with a manually prepared list of initials | 8.07 | 7.84 | 0 | 0 |
| Build `InitialIndex`, count once and drop it | — | 84.04 | 1001 | 56,008 |
| Count with an existing `InitialIndex` | — | 6.16 | 0 | 0 |
| Scan each row and collect matching positions | 100.18 | 83.13 | 1007.5 | 38,196 |
| Collect positions with an existing `InitialIndex` | — | 6.05 | 7.5 | 6,196 |

The fixture appends numbers 0–99 to ten labels, including `한글 문서` and `서울역`. It alternates two queries, `ㅎㄱ` (300 hits) and `ㅅㅇ` (200 hits). The [equivalence test](bench_tests.blood) checks nine queries and compares the returned positions in order. A dash means the API was unavailable in that release.

Manual reuse and index reuse exclude setup. The index keeps one transformed string per row and still scans each row. Rebuild it when the data changes. Heap bytes measure cumulative allocations per operation. Retained index memory is excluded. Alternating queries can produce fractional average allocation counts. Returning positions requires an output vector.

**How consistent were the results?** The per-row `contains_initials` count was faster in all four paired runs. Its range was 93.23–201.23 µs in v0.1.0 and 69.37–116.09 µs in v0.1.1. When only the query was cached, the median rose from 67.71 to 76.13 µs, even though three of the four pairs were faster. The ranges overlap, so use the full [run data](results/v0.1.1.csv) to evaluate small differences.

## Individual operations

The following table uses **nanoseconds** per call. There are 1,000 ns in 1 µs.

| Operation | v0.1.0 ns | v0.1.1 ns | Allocations per call |
| --- | ---: | ---: | ---: |
| Select a directional particle, 4 syllables | 21.4 | 8.1 | 0 → 0 |
| Select a directional particle, 64 syllables | 289.4 | 7.8 | 0 → 0 |
| Select a directional particle, 4,096 syllables | 18,012.6 | 8.0 | 0 → 0 |
| Append the particle, 4,096 syllables | 20,963.4 | 582.3 | 2 → 2 |
| Extract initials, 4,096 syllables | 40,943.9 | 36,140.3 | 9 → 1 |
| Search 4,096 syllables | 37,784.8 | 35,032.1 | 10 → 1 |
| Search after 4,092 ASCII characters | 12,731.5 | 1,395.6 | 9 → 1 |
| Search 4,096 decomposed syllables | 71,186.1 | 70,665.8 | 10 → 1 |

The particle selector reads the final UTF-8 scalar. Appending a particle also copies the text. The distinction matters for long strings. Very short timings include loop and input-selection overhead.

For decomposed syllables, reserving the input size up front reduced allocations from 10 to 1 but increased cumulative heap bytes from 32,848 to 33,800. The timings for that case were close. Some unchanged functions also varied substantially. For instance, composing 4,096 syllables took 93.89 µs in v0.1.0 and 112.45 µs in v0.1.1.

The plain strings alternate repetitions of `대한민국` and `한글학교`. The mixed case uses 1,023 copies of `ABCD` followed by one of those words. The conjoining case decomposes the inputs before timing. Search uses `ㅎㄱ`. The [CSV](results/v0.1.1.csv) also includes jamo composition, decomposition and two-set keyboard conversions as controls. Results vary with background load and compiler version. Variation in unchanged functions shows why small timing differences need cautious interpretation.

## Reproduce

From the repository root with Blood 0.0.25 and a native linker on PATH, run the current version only with

```sh
blood bench bench/ --samples 21 --warmup-ms 80 --min-ms 300 --json
```

For the paired comparison, use a Git clone of v0.1.1 with the original v0.1.0 tag available. Run the following in PowerShell after [setting up the compiler](../README.md#local-toolchain-and-validation).

```powershell
./bench/compare.ps1 -Blood $blood
```

The [script](compare.ps1) exports the pinned [baseline](https://github.com/1uv0cean/blood-hangul/tree/559c49caf358174e4e8a4618db900e8429ceaba6), copies the local package and uses the same [30 cases](cases.blood) for both versions. Three [index cases](index.blood) run only on v0.1.1. No branches are switched. The script prints the path to a new directory under `.cache` containing `summary.csv` and `raw/`.

Each version runs four times in alternating order (AB, BA, AB, BA). Each run uses the [Blood O3 benchmark driver](https://github.com/anomalyco/blood/blob/v0.0.25/compiler/drive/test_run/bench.blood), 80 ms of warmup, a 300 ms minimum timing target and 21 samples per case. We report the median of four per-run medians, averaging the two middle values. Allocation columns use the median of the four per-run averages. Setup runs before the first `b.step()` except where explicitly measured. Inputs alternate and `black_box` keeps the results live.

CI runs a shorter smoke benchmark and reports its own timings in the job summary. It checks for zero measured allocations when selecting a particle from 4,096 syllables and counting the two initial queries on a prepared index. The published numbers come from the local paired run.
