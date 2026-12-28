# blood-hangul 0.1.1 사용 안내

Blood 0.0.25용 순수 Blood 라이브러리입니다. 패키지 이름은 `hangul`이며 외부 의존성과 호스트 권한이 없습니다. [MIT 라이선스](../LICENSE)를 적용합니다.

## 언제 쓰면 좋을까요?

- **목록 검색**에서 사용자가 `ㅎㄱ`만 입력해도 `한글 교실`과 `한국어 사전`을 모두 찾을 수 있습니다. 완성형과 유니코드 자모로 나뉜 한글에 같은 규칙을 적용합니다.
- **안내 문구**에 지역명을 넣을 때 `서울로`와 `부산으로`를 구분합니다. 숫자나 영문처럼 발음을 판단하기 어렵다면 `None`을 반환합니다.
- **검색창**에서 `dkssud`를 입력했을 때 `안녕`을 제안할 수 있습니다. 실제 영문까지 바뀔 수 있어 사용자가 선택하는 보정 기능에 적합합니다.

## 내 앱에 설치하기

Blood 0.0.25를 설치한 뒤 앱 폴더에서 실행하세요.

```sh
blood pkg add github:1uv0cean/blood-hangul@v0.1.1 --name hangul
```

이제 `hangul.initials("대한민국")`으로 `ㄷㅎㅁㄱ`을 얻을 수 있습니다. 앱에서 같은 버전을 계속 쓰려면 생성된 `package.lock`도 함께 커밋하세요.

## 초성으로 목록 검색하기

Blood로 만든 `my_app`의 `main.blood`에 다음 예제를 넣고 `blood run`을 실행하세요. `ㅎㄱ`에 일치하는 `한글 교실`과 `한국어 사전`이 원래 순서대로 출력됩니다.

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

한 문장은 `hangul.contains_initials("한글", "ㅎㄱ")`로 바로 검색할 수 있습니다. 같은 목록을 반복 검색할 때는 `InitialIndex.new`로 항목별 초성을 미리 만들어 두세요.

- `find_all`은 일치하는 항목의 번호를 0부터 시작하는 원래 순서로 반환합니다. 중복 항목은 따로 남습니다. 개수만 필요하면 `count`를 사용하세요.
- 인덱스는 생성 당시의 초성 문자열을 보관합니다. 매번 모든 항목을 비교하므로 목록이 커지면 검색 시간도 늘어납니다. 원본을 추가·삭제·수정하거나 정렬했다면 인덱스도 다시 만드세요.
- 검색어도 초성으로 바꾸므로 `한글`을 검색하면 `한국`도 일치합니다. 글자 그대로 검색하려면 문자열의 `contains`를 사용하세요.

## 저장소 예제 실행하기

루트에서 `./scripts/install-blood.ps1`을 실행하면 공식 Windows x86_64 ZIP을 내려받아 SHA-256을 확인한 뒤 `.cache/blood/0.0.25`에 풉니다. 전역 PATH와 사용자 설정은 바꾸지 않습니다.

```powershell
./scripts/install-blood.ps1
$blood = (Get-ChildItem .cache/blood/0.0.25 -Recurse -Filter blood.exe | Select-Object -First 1).FullName
$env:BLOOD_TOOLCHAIN = 'local'
# Clang 또는 SDK가 없을 때만 다음 두 줄의 주석을 해제하세요. MSVC CRT는 미리 설치돼 있어야 합니다.
# ./scripts/install-native-tools.ps1
# . ./scripts/use-local-native-tools.ps1
Push-Location examples
& $blood --db ../.cache/example-compiler run hangul_example.main
Pop-Location
```

[저장소의 예제 앱](../examples/main.blood)은 [로컬 의존성](../examples/package.blood)으로 이 라이브러리를 참조합니다. 루트·examples·bench가 [워크스페이스](../workspace.blood)에 등록돼 있어 바로 실행할 수 있습니다. 다른 앱에서는 위의 GitHub 설치 명령을 사용하세요.

Clang/SDK가 없으면 `./scripts/install-native-tools.ps1`으로 고정 버전 지원 도구를 `.cache`에 다운로드·해시 검증·압축 해제할 수 있습니다. 설치 프로그램은 실행하지 않고 기존 MSVC CRT 라이브러리는 읽어서 사용합니다. `. ./scripts/use-local-native-tools.ps1`은 현재 PowerShell 프로세스의 환경변수만 설정합니다. Blood는 일반 캐시를 프로젝트 내부로 지정하면 거절하므로 `--db`로 프로젝트 저장소만 로컬화하며 일부 자동 생성 캐시는 `%LOCALAPPDATA%/blood/cache`를 사용합니다. 다른 프로젝트의 소스나 전역 설정을 수정하지 않습니다.

```blood
hangul.decompose("한", .Compatibility) // ㅎㅏㄴ
hangul.compose("ㅎㅏㄴ", .Compatibility) // 한
hangul.decompose("값 괜 쌍", .Compatibility) // ㄱㅏㅄ ㄱㅙㄴ ㅆㅏㅇ
hangul.initials("대한민국") // ㄷㅎㅁㄱ
hangul.contains_initials("대한민국", "ㅎㅁ") // true
hangul.with_particle("길", .Direction) // Some("길로")
hangul.with_particle("닭", .Direction) // Some("닭으로")
hangul.from_keys("dkssud") // 안녕
hangul.to_keys("안녕") // dkssud
```

## 자모와 모호성

현대 완성형 U+AC00–U+D7A3만 분해합니다. 호환 자모 `.Compatibility`는 사람이 읽기 좋은 ㄱ·ㅏ·ㄳ 등을 쓰고, 결합 자모 `.Conjoining`는 초성 U+1100–U+1112, 중성 U+1161–U+1175, 종성 U+11A8–U+11C2를 씁니다. 한은 결합 자모로 U+1112 U+1161 U+11AB입니다. 두 모드는 섞어서 해석하지 않습니다.

겹받침·복모음·쌍자음은 분해할 때 한 자모로 남깁니다. 호환 자모 조립은 두벌식 방식으로 `ㄱㅗㅏ→과`, `ㄱㅏㅂㅅ→값`, `ㄱㅏㅂㅅㅏ→갑사`를 지원합니다. `ㄱㄱㅏ`는 ㄱ가이며 쌍자음을 만들려면 ㄲ 또는 영문 대문자 R을 입력합니다. 이미 하나인 겹받침을 뒤 모음 앞에서 다시 쪼개지 않습니다(`ㄱㅏㄳㅏ→갃ㅏ`).

호환 자모는 음절 경계가 없으므로 임의 혼합 자모의 원문 복원은 보장하지 않습니다. 예를 들어 `고ㅏ`를 호환 자모로 분해한 뒤 조립하면 과가 됩니다. 결합 자모 모드도 기존 L·V·T 배열을 조립하므로 임의 문자열 전체의 무손실 인코딩은 아닙니다. 결합 자모 모드는 완성형 LV 뒤 결합 종성도 조합합니다(`하 + U+11AB → 한`). 옛한글·채움 문자·일반 NFC/NFD는 지원하지 않습니다. 현대 완성형 음절의 분해와 조립은 왕복 대상입니다.

## 검색·조사·키 변환 정책

- 완성형과 유니코드 결합 자모로 분리된 현대 한글은 음절마다 같은 초성을 냅니다. 따로 떨어진 중성·종성은 보존합니다. 검색은 양쪽 문자열을 초성으로 바꾼 뒤 **연속된 글자**를 찾습니다. `ㅎㅁ`은 `대한민국`에서 찾을 수 있고, `대한 민국`에서는 공백 때문에 일치하지 않습니다. 빈 검색어는 true입니다.
- 받침 및 조사는 마지막 문자 하나만 봅니다. 공백·문장부호를 건너뛰지 않습니다. 한글 음절·호환 자모·결합 중성/종성을 인식하며, 빈 값·영문·숫자·이모지·결합 초성만 있는 경우는 Unknown/None입니다. 호출자가 원하는 대체 조사를 명시할 수 있습니다.
- `Particle.Topic / Subject / Object / And / Direction`은 각각 은/는, 이/가, 을/를, 과/와, 으로/로입니다. ㄹ 단일 받침만 로를 선택하며 ㄺ 등은 으로입니다. `particle`은 조사만, `with_particle`은 원문에 조사를 붙여 반환합니다.
- `from_keys`는 ASCII 영문 연속 구간을 모두 변환합니다. 영어 의도를 추측하지 않습니다. 기존 한글·자모·숫자·공백·이모지는 경계로 남습니다. 대문자 R E Q T W O P만 Shift에 따른 별도 자모이고 나머지 대문자는 소문자와 같습니다.
- `to_keys`는 현대 한글과 자모를 정규 두벌식 키로 바꾸고 나머지는 남깁니다. 영문이 섞인 임의 문자열의 양방향 무손실은 보장하지 않습니다(`A→ㅁ`). 세벌식, 커서·백스페이스, 실제 입력기 상태는 지원하지 않습니다.
- 빈 변환 결과는 빈 문자열이고, 이모지·혼합문자는 명시된 변환 범위 밖에서 보존됩니다. 유효한 UTF-8 `str`만 받으며 손상된 원시 바이트 입력 API는 없습니다.

## 검증과 벤치마크

프로젝트 루트에서 `blood test --engine native`로 전체 테스트를 실행합니다. 현대 한글 11,172개 음절과 혼합 문자열의 왕복 변환, 조사의 ㄹ 예외와 빈 값, 중복 항목 및 인덱스 검색 결과를 확인합니다.

같은 PC에서 입력과 실행 순서를 맞춰 v0.1.0과 v0.1.1을 각각 네 번 측정했습니다. 아래 시간은 각 실행에서 얻은 중앙값 네 개의 중앙값입니다.

| 1,000개 항목 검색 | v0.1.0 | v0.1.1 |
| --- | ---: | ---: |
| 항목마다 초성 검색 후 개수 확인 | 113.72µs | 85.32µs |
| 초성을 직접 저장한 뒤 개수 확인 | 8.07µs | 7.84µs |
| 인덱스 생성과 첫 검색 | — | 84.04µs |
| 기존 인덱스로 개수 확인 | — | 6.16µs |
| 기존 인덱스로 일치한 행 번호 반환 | — | 6.05µs |

초성을 직접 저장해 두던 앱은 새 인덱스를 사용하면 행 번호와 중복 항목 처리를 라이브러리에 맡길 수 있습니다. 인덱스를 보관하는 메모리는 별도로 필요합니다.

항목마다 `contains_initials`를 부르는 방식은 네 번 모두 빨라졌습니다. 검색어만 한 번 초성으로 변환하고 항목별 초성은 그때마다 구하는 방식은 중앙값이 67.71µs에서 76.13µs로 늘었습니다. 분해형 한글 4,096자 검색에서는 할당 횟수가 10회에서 1회로 줄었지만 누적 할당량은 32,848바이트에서 33,800바이트로 늘었습니다.

64자 입력에서 방향 조사만 고르는 시간은 289.4ns에서 7.8ns로 줄었습니다. `with_particle`은 원문을 복사해 붙이는 시간도 듭니다. 실제 앱의 응답 시간은 입력과 환경에 따라 달라집니다.

[측정 결과와 재현 방법](../bench/README.md) · [항목별 원본 요약 CSV](../bench/results/v0.1.1.csv) · [첫 버전 도구 검증 기록](VERIFICATION.ko.md)
