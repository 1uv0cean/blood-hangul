[![blood-hangul · 브라우저에서 체험하기](banner.png)](https://1uv0cean.github.io/blood-hangul/)

# blood-hangul 0.3.0 한국어 사용법

[브라우저에서 체험하기](https://1uv0cean.github.io/blood-hangul/) · [전체 API](API.md) · [성능 측정](../bench/README.md) · [변경 내역](../CHANGELOG.md) · [English](../README.md)

두벌식으로 `한글`을 입력하다가 `하`나 `한그`에서 멈춰도 `한글 교실`을 찾을 수 있습니다. 초성과 완성형을 섞어 검색하고, 추천 이유를 확인한 뒤 일치한 **원문**을 강조하세요. 조사 선택, 한글 조합과 분리, 두벌식 키 변환도 지원합니다. `hangul` 패키지는 외부 의존성이나 호스트 권한이 필요 없고 네트워크를 사용하지 않습니다.

## 1. 앱에 추가하기

Blood 0.0.25 프로젝트 폴더에서 아래 명령을 실행하세요. 프로젝트가 없으면 먼저 `blood new my_app`과 `cd my_app`을 실행하면 됩니다. [운영체제별 도구 설치](../CONTRIBUTING.md#toolchain)도 참고하세요.

```sh
blood pkg add github:1uv0cean/blood-hangul@v0.3.0 --name hangul
```

생성된 `package.lock`을 앱과 함께 커밋하면 같은 버전을 다시 설치할 수 있습니다.

## 2. 검색창 만들기

| 입력 | 일치하는 문서 | 이유 |
| --- | --- | --- |
| `ㅎㄱ` | **한글** 교실, **한국**어 사전, **환경** 보고서 | 두 자리 모두 초성으로 찾습니다. |
| `한ㄱ` | **한글** 교실, **한국**어 사전 | 첫 글자는 한, 두 번째는 초성이 ㄱ인 글자입니다. |
| `한글` | **한글** 교실 | 두 음절이 모두 일치해야 합니다. |

`my_app/main.blood`를 아래 내용으로 바꾸고 앱 폴더에서 `blood run`을 실행하세요. 결과는 `한글`과 `한국`입니다.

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

### 입력 중에 제안하기

`SmartQuery.new`는 검색어를 한 번 준비합니다. `top(목록, 개수)`는 순위가 높은 결과부터 최대 해당 개수만 돌려줍니다. `row`는 원본 목록에서 0부터 세는 행 번호입니다. 한 항목을 확인할 때는 `find`를 쓰세요. 빈 검색어는 결과가 없습니다.

| 입력 | 원문 | `hit.kind` | 추천 이유 |
| --- | --- | --- | --- |
| `한글` | 한글 교실 | `.Exact` | 완성된 글자가 일치합니다. |
| `한ㄱ` | 한국어 사전 | `.Initial` | ㄱ이 국의 초성과 일치합니다. |
| `서울역` | 서울 역 | `.Spacing` | 원문 사이에 공백이 있습니다. |
| `삭` | 사과 | `.Composing` | 사과를 치는 중 ㄱ이 잠시 받침으로 보입니다. |
| `gksrmf` | 한글 | `.Keyboard` | 영문 자판으로 한글을 친 키와 같습니다. |
| `한굴` | 한글 | `.Typo` | 두벌식 키 하나가 다릅니다. |

`SearchOptions.live()`는 네 가지 보정을 모두 켭니다. 잘못된 제안을 피하려면 `SearchOptions.strict()`에서 필요한 보정만 켜세요. 아래 예제는 입력 중인 글자와 띄어쓰기만 허용합니다.

```blood
let options = hangul.SearchOptions.strict()
options.composing = true
options.ignore_spaces = true
let query = hangul.SmartQuery.new("서울역", options)
let label = "😀서울 역"
if query.find(label) is .Some(hit) {
    assert hit.kind == .Spacing
    assert label[hit.start..hit.end] == "서울 역"
} else { assert false }
assert hangul.SmartQuery.new("gksrmf", options).find("한글") == .None
```

한영 전환과 오타 보정은 각각 `keyboard`와 `typo`로 설정합니다. 보정으로 찾은 결과는 추천으로 표시하세요. 사용자의 검색어나 원본 데이터를 자동으로 고치지 않습니다.

- 정확히 일치하는 결과부터 위 표의 순서대로 보여 줍니다. 같은 종류라면 문장 전체, 문장 시작, 그 밖의 위치 순으로 정렬하고, 일치 위치까지 같으면 원래 행 순서를 지킵니다. 중복한 행도 각각 반환합니다.
- 조합 중인 마지막 글자를 검사할 때는 `성`으로 `서울`도 찾을 수 있습니다. 입력이 끝나면 `composing`을 끄고, 입력한 음절과 같은 결과만 필요할 때는 기존 `SearchQuery`를 쓰세요.
- 공백 무시는 검색어와 원문 양쪽에 적용합니다. 탭과 줄바꿈도 공백으로 봅니다. 문장부호를 뛰어넘지 않습니다.
- 한영 보정은 한글 음절이 만들어질 때 영문 키를 한글로 해석합니다. ASCII 입력에 영문 대문자가 3자 이상이고 소문자가 없으면 Caps Lock을 끈 경우도 시도합니다. `GKSRMF`는 `한끌`과 `한글`을 모두 찾습니다. 반대 방향은 영문 키로 바꾼 결과가 ASCII 3바이트 이상일 때 시도합니다. 영어 `go`도 `해`로 읽힐 수 있어 식별자 검색에서는 끄는 편이 좋습니다.
- 오타 보정은 한글 음절이 포함된 두벌식 4~32타 구간에서 키 하나가 빠지거나 더 들어간 경우, 키 하나를 바꾸거나 이웃한 두 키를 뒤집은 경우를 찾습니다. 두 글자를 한 글자로 줄이지 않아 `나라`로 `날씨`의 `날`을 추천하지 않습니다. 한영 보정으로 완성된 음절은 5~32타에서만 오타를 보정하며 Caps Lock을 끈 해석에는 추가 보정을 하지 않습니다.
- `갤럭씨 S24`는 `갤럭시 S24`를 찾습니다. 한글 앞뒤의 영문 대소문자와 숫자는 그대로 비교하므로 `S25`는 제외합니다. 부분 검색이라 `S2`는 `S24`의 앞부분에 일치합니다. 한글 구간 중간에 영문, 숫자, 문장부호가 있으면 오타를 보정하지 않습니다.

[체험판](https://1uv0cean.github.io/blood-hangul/)에서 **고급 옵션**을 펼쳐 설정을 바꿔 보세요. 목록 전체를 대상으로 하는 예제도 복사할 수 있습니다. [옵션과 제한](API.md#ranked-search)

### 같은 목록을 여러 번 검색하기

매번 같은 목록에서 검색한다면 `SmartIndex`를 한 번 만들어 두고 입력이 바뀔 때마다 검색어만 새로 준비하세요. 결과는 같은 목록에 `query.top`을 호출한 것과 같습니다.

```blood
let rows: Vec<str> = ["한글 교실", "한국어 사전", "한글"]
let catalog = hangul.SmartIndex.new(rows)
for input in ["ㅎ", "하", "한", "한ㄱ", "한그", "한글"] {
    let query = hangul.SmartQuery.new(input, hangul.SearchOptions.live())
    let hits = catalog.top(query, 2)
    assert hits == query.top(rows, 2)
    assert hits.len() > 0
}
```

인덱스에는 목록 복사본과 행당 64바이트의 필터가 들어갑니다. 필터로 후보를 추린 뒤 원문에서 다시 검사합니다. 한 번만 찾거나 행이 아주 길고 대부분의 행이 일치한다면 생성 비용을 먼저 고려하세요. 원문이나 순서가 바뀌면 인덱스를 다시 만들어야 합니다.

### 기존 방식으로 일치한 글자 강조하기

한 문장을 한 번 찾을 때는 `hangul.find_match(text, query)`를 쓰세요. 같은 검색어로 여러 문장을 확인할 때는 `SearchQuery.new`로 검색어를 한 번 준비하면 됩니다. `matches`는 일치 여부를, `find`는 처음 일치하는 구간을 반환합니다.

- `start`는 시작 위치, `end`는 일치한 구간 바로 뒤의 위치입니다. 둘 다 원문 기준 **UTF-8 바이트** 단위입니다. `😀한글`에서 `한ㄱ`의 범위는 `[4, 10)`입니다.
- `한`, `한`(초성·중성·종성), `한`(음절·종성)을 같은 음절로 찾습니다. 강조한 부분을 잘라 내면 사용자가 입력했던 형태가 보존됩니다.
- 단독 현대 초성 19개와 결합 초성만 초성으로 취급합니다. 겹받침 `ㄳ`은 한 글자입니다. `하`는 `한`과 다릅니다. 영문 대소문자를 구분하고 공백이나 이모지를 건너뛰지 않습니다.
- 기존 `find_match`는 가장 먼저 일치한 곳을 돌려줍니다. `한국 ㅎㄱ`에서 `ㅎㄱ`을 찾으면 `한국`입니다. `SmartQuery`는 `strict()`에서도 정확히 일치하는 종류를 우선하므로 뒤쪽 `ㅎㄱ`이 선택됩니다.
- 빈 검색어는 강조할 부분이 없어 `None`입니다. 빈 검색창에서 전체 목록을 보여 주려면 앱에서 별도로 처리하세요.

### 입력기가 두 초성을 합쳤을 때

두벌식 입력기가 `ㄱㅅ`을 `ㄳ`으로 합치면 기존 `SearchQuery`는 `ㄳ` 한 글자를 찾습니다. 사용자가 초성 검색을 원할 때만 아래처럼 펼치세요.

```blood
let expanded = hangul.expand_initial_clusters("ㄳ")
assert expanded == "ㄱㅅ"
assert hangul.SearchQuery.new(expanded).matches("감사")
assert hangul.expand_initial_clusters("값 ㄲ ㅄ") == "값 ㄲ ㅂㅅ"
```

이 함수는 호환 자모 겹받침 11종만 분리합니다. `ㄱㅏㅄ`도 `ㄱㅏㅂㅅ`으로 바뀌며, 변환된 검색어로는 원문 속 `ㄳ` 한 글자가 일치하지 않습니다.

### 기존 초성 검색과 함께 쓰기

`contains_initials("한국", "한글")`은 양쪽을 모두 `ㅎㄱ`으로 바꾸므로 참입니다. v0.1.1과 동작이 같습니다. `한글`과 `한국`을 구별하려면 `find_match`를 사용하세요.

같은 목록에 여러 초성 검색어가 들어오면 `InitialIndex`로 각 항목의 초성을 한 번만 구할 수 있습니다. `find_all`은 원래 순서대로 0부터 시작하는 행 번호를 반환하고, 중복된 행도 그대로 남깁니다. 개수만 필요하면 `count`를 쓰세요.

```blood
let rows: Vec<str> = ["한국어", "서울역", "한글", "한글"]
let index = hangul.InitialIndex.new(rows)
assert index.find_all("ㅎㄱ") == [0u64, 2u64, 3u64]
assert index.count("서울") == 1
assert index.count("") == 4
```

인덱스는 생성 당시의 목록을 기억합니다. 원본을 추가·삭제·수정하거나 순서를 바꾸면 인덱스를 다시 만드세요. 한 번만 검색할 때는 생성 비용도 고려하세요. [벤치마크](../bench/README.md)는 이 비용을 따로 측정합니다.

## 3. 조사와 두벌식 변환

| 호출 | 결과 |
| --- | --- |
| `hangul.with_particle("서울", .Direction)` | `Some("서울로")` |
| `hangul.with_particle("부산", .Direction)` | `Some("부산으로")` |
| `hangul.particle("사과", .Object)` | `Some("를")` |
| `hangul.particle("2026", .Subject)` | `None` |
| `hangul.from_keys("dkssud")` | `안녕` |
| `hangul.to_keys("한글")` | `gksrmf` |
| `hangul.initials("대한민국")` | `ㄷㅎㅁㄱ` |

`from_keys`는 영어 단어도 두벌식 한글로 바꿉니다. 입력값을 덮어쓰기 전에 변환 결과를 제안하고 사용자가 선택하게 하세요.

## 4. 자모 조합과 분리

```blood
assert hangul.decompose("값", .Compatibility) == "ㄱㅏㅄ"
assert hangul.compose("ㄱㅏㅂㅅㅏ", .Compatibility) == "갑사"
assert hangul.compose("한", .Conjoining) == "한"
```

현대 완성형 U+AC00–U+D7A3만 분해합니다. 호환 자모 `.Compatibility`는 사람이 읽기 좋은 ㄱ·ㅏ·ㄳ 등을 쓰고, 결합 자모 `.Conjoining`는 초성 U+1100–U+1112, 중성 U+1161–U+1175, 종성 U+11A8–U+11C2를 씁니다. 한은 결합 자모로 U+1112 U+1161 U+11AB입니다. 두 모드는 섞어서 해석하지 않습니다.

겹받침·복모음·쌍자음은 분해할 때 한 자모로 남깁니다. 호환 자모 조립은 두벌식 방식으로 `ㄱㅗㅏ→과`, `ㄱㅏㅂㅅ→값`, `ㄱㅏㅂㅅㅏ→갑사`를 지원합니다. `ㄱㄱㅏ`는 ㄱ가이며 쌍자음을 만들려면 ㄲ 또는 영문 대문자 R을 입력합니다. 이미 하나인 겹받침을 뒤 모음 앞에서 다시 쪼개지 않습니다(`ㄱㅏㄳㅏ→갃ㅏ`).

호환 자모는 음절 경계가 없으므로 임의 혼합 자모의 원문 복원은 보장하지 않습니다. 예를 들어 `고ㅏ`를 호환 자모로 분해한 뒤 조립하면 과가 됩니다. 결합 자모 모드도 기존 L·V·T 배열을 조립하므로 임의 문자열 전체의 무손실 인코딩은 아닙니다. 결합 자모 모드는 완성형 LV 뒤 결합 종성도 조합합니다(`하 + U+11AB → 한`). 옛한글·채움 문자·일반 NFC/NFD는 지원하지 않습니다. 현대 완성형 음절의 분해와 조립은 왕복 대상입니다.

## 검색·조사·키 변환 정책

- 완성형과 유니코드 결합 자모로 분리된 현대 한글은 음절마다 같은 초성을 냅니다. 따로 떨어진 중성·종성은 보존합니다. 기존 `contains_initials`와 `InitialIndex`는 양쪽 문자열을 초성으로 바꾼 뒤 **연속된 글자**를 찾습니다. `ㅎㅁ`은 `대한민국`에서 찾을 수 있고, `대한 민국`에서는 공백 때문에 일치하지 않습니다. 이 두 API에서 빈 검색어는 모든 항목과 일치합니다.
- 받침 및 조사는 마지막 문자 하나만 봅니다. 공백·문장부호를 건너뛰지 않습니다. 한글 음절·호환 자모·결합 중성/종성을 인식하며, 빈 값·영문·숫자·이모지·결합 초성만 있는 경우는 Unknown/None입니다. 호출자가 원하는 대체 조사를 명시할 수 있습니다.
- `Particle.Topic / Subject / Object / And / Direction`은 각각 은/는, 이/가, 을/를, 과/와, 으로/로입니다. ㄹ 단일 받침만 로를 선택하며 ㄺ 등은 으로입니다. `particle`은 조사만, `with_particle`은 원문에 조사를 붙여 반환합니다.
- `from_keys`는 ASCII 영문 연속 구간을 모두 변환합니다. 영어 의도를 추측하지 않습니다. 기존 한글·자모·숫자·공백·이모지는 경계로 남습니다. 대문자 R E Q T W O P만 Shift에 따른 별도 자모이고 나머지 대문자는 소문자와 같습니다.
- `to_keys`는 현대 한글과 자모를 정규 두벌식 키로 바꾸고 나머지는 남깁니다. 영문이 섞인 임의 문자열의 양방향 무손실은 보장하지 않습니다(`A→ㅁ`). 단독 겹모음과 겹받침도 키 입력으로 바꿨다가 되돌리면 각각 `ㅘ → ㅗㅏ`, `ㄳ → ㄱㅅ`이 됩니다. 세벌식, 커서·백스페이스, 실제 입력기 상태는 지원하지 않습니다.
- 빈 변환 결과는 빈 문자열이고, 이모지·혼합문자는 명시된 변환 범위 밖에서 보존됩니다. 유효한 UTF-8 `str`만 받으며 손상된 원시 바이트 입력 API는 없습니다.

## 성능 측정

10,000개 항목에서 `ㅎㄱ`과 `ㅅㅇ`을 번갈아 찾았습니다. 인덱스가 있을 때 일치하는 **모든 행 번호**를 얻는 데 걸린 시간은 검색 한 번당 201.48µs에서 1.55µs로 줄었습니다. 인덱스를 만들고 처음 일치 건수를 구하는 데는 1.52ms에서 2.08ms로 더 오래 걸렸습니다. 누적 힙 할당량도 628,512바이트에서 1,497,384바이트로 늘었습니다.

`한ㄱ`처럼 완성형을 함께 찾는 검색은 `SearchQuery`로 준비하세요. 준비한 뒤 1만 행을 모두 검사하는 데 1.26ms가 걸렸고 그동안 추가 할당은 관측되지 않았습니다. Windows 노트북 한 대에서 네이티브 빌드로 측정한 값입니다. [측정 조건과 느려진 항목](../bench/README.md) · [전체 결과](../bench/results/v0.2.0.csv)

## 검증과 기여

[독립 대조 테스트](../src/oracle_tests.blood)는 현대 한글 11,172개 음절을 자모표와 자판표에 대조하고 받침, 조사 5쌍, 조합 경계를 확인합니다. [예제 앱](../examples/main.blood)은 공개 API로만 동작합니다. 브라우저 체험판은 같은 패키지를 WebAssembly로 빌드해 사용합니다. 입력한 글을 서버로 전송하지 않습니다. 체험판은 직접 입력할 때 120자, 검색 대상은 빈 줄을 빼고 30줄에 줄당 120자까지 처리합니다. 변환 결과를 다시 입력으로 쓸 때는 최대 600자까지 유지합니다. 이 제한은 Blood 라이브러리의 입력 길이와 무관합니다.

[개발 환경과 테스트](../CONTRIBUTING.md) · [첫 버전 검증 기록](VERIFICATION.ko.md) · [MIT 라이선스](../LICENSE)
