# Changelog

## [0.3.1](https://github.com/1uv0cean/blood-hangul/compare/v0.3.0...v0.3.1) · 2026-12-28

- Reduced unintended English/Korean matches for live queries such as `go`, `work` and `문`. Preserved explicit two-set conversion, strict matching and ranking order. See [examples and limits](docs/API.md#keyboard-layout-suggestions).
- Protected in-progress input on mobile, preserved the cursor when trimming to 120 characters and disabled autocorrection and capitalization in the query and keyboard fields. On small touchscreens the first edit folds examples and advanced options into a single row above the results. You can reopen them without losing settings.
- Added [keyboard accuracy and recovery measurements](bench/README.md#keyboard-layout-accuracy) and [Android and iOS keyboard tests](web/tests/mobile/README.md).

## [0.3.0](https://github.com/1uv0cean/blood-hangul/compare/v0.2.0...v0.3.0) · 2026-12-28

- Added [`SmartQuery`](docs/API.md#ranked-search) for Korean typeahead. Choose composition, space handling, keyboard layout recovery and single-key typo suggestions independently.
- Added ranked results with the original row number, UTF-8 byte range and match reason. Existing `SearchQuery`, `find_match` and `InitialIndex` calls keep their behavior.
- Added `SmartIndex` for repeated ranked searches, optional Caps Lock recovery and typo suggestions that preserve surrounding ASCII letters and digits.
- Updated the [playground](https://1uv0cean.github.io/blood-hangul/?lang=en) and [Blood example](examples/main.blood) to show live suggestions alongside strict matching.
- Added two-set typing checks through every modern Hangul syllable and a [large-list benchmark](bench/README.md).

## [0.2.0](https://github.com/1uv0cean/blood-hangul/compare/v0.1.1...v0.2.0) · 2026-12-28

- `find_match` and `SearchQuery` match a mix of initials and complete syllables. They return the first matching half-open UTF-8 byte range in the unchanged source. An empty query returns `None`.
- `expand_initial_clusters` optionally expands standalone compound finals such as ㄳ, preserving the literal default.
- `InitialIndex` can speed up repeated lookups in large lists. Building it costs more time and memory. The existing initials-only behavior is unchanged, including matching every row for an empty query.
- Two-set conversions create fewer intermediate strings. See the [paired measurements and raw data](bench/README.md).
- The [browser playground](https://1uv0cean.github.io/blood-hangul/?lang=en) runs the same Blood library via WebAssembly. It includes Korean and English examples, byte ranges and copyable code.
- Added independent tables for all 11,172 modern syllables, Unicode comparisons, generated-code checks and browser tests.

## [0.1.1](https://github.com/1uv0cean/blood-hangul/releases/tag/v0.1.1) · 2026-12-28

- Added `InitialIndex` for counting and locating rows by initials.
- Reduced work in particle selection and initial extraction. Published the [first paired benchmark](https://github.com/1uv0cean/blood-hangul/blob/v0.1.1/bench/README.md).

## [0.1.0](https://github.com/1uv0cean/blood-hangul/releases/tag/v0.1.0) · 2026-12-28

- First release with syllable composition, decomposition, initials, particles and two-set keyboard conversion.
