# Large-list benchmark (Blood)

This native, optimized (`--release --opt 3`) run uses a fixed seed and synthetic place names, spaces, emoji and Latin text. About 1 in 10 rows use NFD jamo, 1 in 17 repeat and 1 in 20 contain no Hangul. CI runs a **5,000-row** correctness check alongside the [`blood bench` cases](../README.md). The million-row run is manual.

## Run

On Windows with Blood 0.0.25 and Clang set up as in [CONTRIBUTING](../../CONTRIBUTING.md#toolchain), from the repository root:

```powershell
./scripts/scale.ps1 -Blood $blood                                                  # smoke: 20,000 rows
./scripts/scale.ps1 -Blood $blood -Rows 1000000 -Reps 5 -Rounds 2 -Baseline        # full run, manual
```

`-Baseline` also builds v0.2.0 (commit `e39cf2b`, must be present in the clone) with the same harness and compiler, and alternates the order between rounds. The script writes a new `.cache/scale-*` directory with `results.csv`, `results.json` (environment, source hashes, every sample) and the raw JSON lines. It deletes nothing.

The full run keeps a million strings, a transformed copy and the index in memory, and `SmartQuery` scans every row on each call, so expect it to take minutes.

## What is measured

| Phase | Work in one sample |
| --- | --- |
| `generate` | Build the corpus. Not part of any search time. |
| `index_build` | `InitialIndex.new` |
| `index_first_count` | The first `count` on a freshly built index |
| `index_reused_count`, `index_reused_find_all` | Later calls on one index (`count` is batched 100 at a time) |
| `raw_initials_scan` | `contains_initials` on every row, the baseline without an index |
| `search_query_scan` | A prepared `SearchQuery.find` on every row |
| `smart_live_top10` | `SmartQuery.top(rows, 10)` with `live()` options (v0.3.0 only) |
| `smart_live_no_typo_top10` | The same with `typo = false`. The difference is the cost of typo correction |
| `smart_index_build` | `SmartIndex.new(rows)` (v0.3.0 only) |
| `smart_index_live_top10`, `smart_index_live_no_typo_top10` | `index.top(query, 10)` on one reused index, same queries and options as the two rows above |
| `smart_live_total_hits` | Rows that `find` matches. A count, not a timing |

`raw_initials_scan`, `InitialIndex` and `SearchQuery` exist in both versions and compare like with like. `SmartIndex` returns the same results as `SmartQuery.top` and is only worth its build time and copy of the rows when one list is searched repeatedly. `SmartQuery` matches more rows by design, so do not compare its time with an initials or literal scan.

## Checks

A run fails if a record is missing, if `verify` is absent or nonzero, or if counts or checksums differ between rounds or versions. The harness checks index results against the raw scan, `SearchQuery` counts against a small compose-then-compare matcher, every `SmartQuery.top` and `SmartIndex.top` call (row, kind, start and end) against a ranked list of all `find` hits, the same for `strict()` options, and strict `SmartQuery` match decisions against `SearchQuery`.

## Reading the numbers

- `allocs` and `heap_bytes` count allocations requested during the last sample, per call. They are not retained memory.
- `rss_bytes` and `peak_rss_bytes` are process-wide. They include the corpus and allocator slack, so they are not the size of an index. The peak never goes down.
- Blood destroys a value right after its last use. The harness uses each index again after stopping the timer so destruction is not counted as search time.
- Times are wall clock on one machine. The first samples include cold caches. Keep `min_ns` and `median_ns` together and do not read small differences as real.

## Optional: the same raw scan with es-hangul

[`bench/interop`](../interop/run.mjs) repeats the `raw_initials_scan` cases on Node with `getChoseong(row, { keepNonHangul: true })` from [es-hangul](https://www.npmjs.com/package/es-hangul) 2.4.0 (MIT, used only here, pinned in its lockfile). It needs Node and a result directory from the run above:

```sh
cd bench/interop
npm ci --ignore-scripts
node run.mjs ../../.cache/scale-<run>
```

It regenerates the corpus and stops if the checksum differs. The row count, repetitions and queries come from the native run. It checks the match count and a checksum of the ordered row numbers outside the timer, then writes `interop-es-hangul.json` beside the native results. `getChoseong` handles NFD, so no separate normalization is timed. Compare only the two unindexed initials scans. They run on different runtimes and cover one workload.
