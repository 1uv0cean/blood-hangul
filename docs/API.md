# API reference

[Quick start](../README.md) · [한국어](USAGE.ko.md) · [Try the examples](https://1uv0cean.github.io/blood-hangul/?lang=en)

All names use the `hangul` package. The core library needs no network, file system or foreign function interface.

## Highlighting and mixed search

| API | Result |
| --- | --- |
| `find_match(text: str, query: str)` | `Option<Match>` for the first contiguous hit |
| `expand_initial_clusters(query: str)` | `str` with the 11 standalone compatibility compound finals expanded into pairs |
| `SearchQuery.new(query: str)` | A reusable query that owns its prepared pattern |
| `query.find(text: str)` | `Option<Match>` with the same semantics as `find_match` |
| `query.matches(text: str)` | `bool` indicating whether a range was found |
| `Match { start: u64, end: u64 }` | Half-open UTF-8 **byte** offsets in the original string |

A standalone modern initial in the query matches a syllable with that initial. A complete syllable matches only the same syllable. Both compatibility initials (`ㅎ`) and conjoining leading jamo (`ᄒ`) work. An initial also matches the corresponding standalone jamo in the source. A compound final like `ㄳ` stays literal. A vowel by itself cannot match the middle of a syllable.

```blood
let label = "😀한글 학교"
if hangul.find_match(label, "한ㄱ") is .Some(m) {
    assert label[0..m.start] == "😀"
    assert label[m.start..m.end] == "한글"
    assert label[m.end..label.len()] == " 학교"
}
```

If an input method merges `ㄱㅅ` into `ㄳ`, offer `hangul.expand_initial_clusters(query)` as a second query. It changes `ㄳ` to `ㄱㅅ` even next to other compatibility letters. For example, `ㄱㅏㅄ` becomes `ㄱㅏㅂㅅ`. It leaves `값`, conjoining jamo and tense consonants alone. After expansion, a single literal `ㄳ` in the source will no longer match. The search functions never expand these clusters automatically.

The matcher treats modern precomposed syllables, L V [T] and LV + T as equivalent. It preserves the number of bytes actually matched. For `한` it returns `[0, 3)`, for `한` it returns `[0, 6)`, and for `한` it returns `[0, 9)`. A lone `하` query does not match any of those three forms.

- An empty query never yields a highlight. To show all rows in a blank search box, handle that condition separately.
- Whitespace, punctuation, case, emoji and non-Hangul combining marks are literal. Match boundaries are valid UTF-8 boundaries. Extended grapheme clusters such as multi-scalar emoji can span more than one unit.
- Prepare a query once per input change. The matcher reads the source directly without allocating a normalized copy of each row. Its worst case is proportional to source length times query length for repeated partial matches. Bound user input for long documents.
- The offsets can slice an unchanged Blood string directly. In a UTF-16 UI, first slice the UTF-8 bytes and then decode each part. See the [live example](../web/app.mjs).

## Initials, syllables, particles and keyboard input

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

`Syllable` fields are zero-based `u32` with initial 0–18, medial 0–20, final 0–27 (0 = no final). Invalid indices return `None`, including very large values, without overflowing arithmetic.

`Particle.Topic / Subject / Object / And / Direction` select 은/는, 이/가, 을/를, 과/와 and 으로/로. A single final ㄹ selects 로. Compound finals such as ㄺ select 으로.

## Input and ambiguity policies

- All string APIs take valid Blood UTF-8 `str`. No raw-byte decoder or malformed UTF-8 API is provided. Scalar arithmetic accepts `u32`. Non-Hangul values return `None` from `split_syllable`.
- `decompose` transforms **only modern precomposed syllables**. Existing jamo, emoji, Latin text, combining marks, whitespace and punctuation pass through. Compounds and tense consonants are atomic: `값 괜 쌍` → `ㄱㅏㅄ ㄱㅙㄴ ㅆㅏㅇ`.
- `.Conjoining` emits explicit modern L/V/[T] (e.g. 한 → U+1112 U+1161 U+11AB). Its composer accepts those roles strictly, including precomposed LV + conjoining T (하 + U+11AB → 한). Compatibility jamo do not compose in this mode. It does not implement general NFC/NFD, archaic Hangul, fillers or mixed-role conversion.
- `.Compatibility` accepts initial + vowel + optional final, with lookahead for the next syllable. It combines the seven two-key compound vowels and eleven compound finals. `ㄱㅏㄴㅏ` → 가나, `ㄱㅏㅂㅅㅏ` → 갑사, `ㄱㅏㅂㅅ` → 값. Repeating single consonants does **not** create tense consonants: `ㄱㄱㅏ` → ㄱ가. Supply ㄲ or shifted `R`.
- An atomic compound final is not split before a vowel: `ㄱㅏㄳㅏ` → 갃ㅏ. Compatibility jamo lack original syllable roles. Arbitrary jamo-containing text therefore cannot promise a lossless round trip (`고ㅏ` decomposes into `ㄱㅗㅏ`, which composes into 과). Choose conjoining output when role boundaries matter. Even that is not lossless for arbitrary existing L/V/T sequences because composition intentionally recognizes them. Modern syllable-only text and text separated by non-jamo characters round trip.
- Search with `contains_initials` or `InitialIndex` is **contiguous** and case-sensitive after transforming both arguments. Modern precomposed syllables, conjoining L V [T] sequences and LV + T sequences produce the same initials. Isolated vowels and trailing jamo are preserved. Spaces, punctuation and emoji remain boundaries. For example, `ㅎㅁ` matches 대한민국 but misses 대한 민국. An empty query matches any string.
- Ending classification inspects exactly the last scalar. Modern syllables, compatibility consonants/vowels, and conjoining V/T are recognized. Empty strings, Latin text, digits, punctuation, emoji and isolated conjoining L return `Unknown`. All particle functions return `None` for unknown endings. No trimming, transliteration or pronunciation guessing occurs. Callers can explicitly choose a fallback.
- `from_keys` converts **every ASCII letter run**. It cannot detect intended English. Other scalars, including existing Hangul/jamo, are preserved and break composition. Only `R E Q T W O P` are shifted keys. Other uppercase letters map like lowercase letters. `to_keys` converts modern Hangul/jamo and preserves everything else, using canonical lowercase/shifted keys. Arbitrary mixed text is not reversible (`from_keys("A")` is ㅁ). A standalone compound can return as two keys after a round trip (`ㅘ` → `hk` → `ㅗㅏ`, `ㄳ` → `rt` → `ㄱㅅ`). There is no cursor, backspace handling, three-set layout, auto-detection or full interactive IME.
- Empty transformation inputs return `""`. An empty initials query matches every string, an empty highlighting query returns `None`. Unknown particle input returns `None`. No function removes emoji or mixed text outside its stated mapping.

## Choosing an index

`SearchQuery` prepares one mixed query for many strings. `InitialIndex` prepares many strings for repeated initials-only queries. It always uses the same matching rules as `contains_initials`, including folding complete query syllables to their initials.

```blood
let rows: Vec<str> = ["한글", "서울", "한국", "한글"]
let index = hangul.InitialIndex.new(rows)
assert index.find_all("한글") == [0u64, 2u64, 3u64]
assert index.count("") == 4
```

The index owns its snapshot and preserves ordering and duplicate rows. Recreate it after any edit or reorder. `count` avoids a result vector. `find_all` returns row numbers and allocates space for the hits. Large lists can use extra memory for faster queries. With 4,096 or more rows, the implementation can store row numbers for 19 individual initials and 361 ordered pairs. Exact one- and two-initial queries use those lists directly. For longer queries, the smallest relevant list limits how many rows need to be checked. The index falls back to a scan when it cannot use an initial, or when the list exceeds its density or size budget. The budget is 48 entries per row on average, checked after 256 rows and over the full list, and at most 16,777,216 entries. That count limits the stored row numbers, excluding strings, vector overhead and temporary allocations. These thresholds are implementation details.

The [benchmark report](../bench/README.md) measures both construction and reuse.

## Specifications

The syllable arithmetic follows [Unicode 17.0, §3.12](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/). Scope is limited to modern Hangul. The [Blood package guide](https://github.com/anomalyco/blood/blob/v0.0.25/docs/guide/packages.md) describes package pinning and permissions.
