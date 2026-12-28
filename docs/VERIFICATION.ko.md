# v0.1.0 구현 및 검증 기록

이 문서는 첫 버전의 도구 설치와 검증 기록입니다. [v0.1.1 성능 비교와 실행 방법](https://github.com/1uv0cean/blood-hangul/blob/v0.1.1/bench/README.md)에는 최적화 빌드로 측정한 기능별 결과가 있습니다.

2026-12-28, Windows x86_64에서 Blood 0.0.25로 `hangul` v0.1.0을 검증했습니다. 타입 검사와 린트를 통과했고 **네이티브 테스트 13개가 모두 통과**했습니다. 라이브러리는 순수 Blood로 작성했고 외부 의존성·FFI·unsafe·호스트 권한이 없습니다.

## 핵심 결과

- 현대 한글 11,172자를 한 글자씩 분해하고 다시 조립했습니다. 호환 자모·결합 자모·두벌식 변환 모두 원래 음절을 복원했습니다. 전 음절을 연결하고 공백, 숫자, 이모지, 줄바꿈을 더한 문자열도 복원했습니다.
- 초성 검색에서 결합 자모로 저장한 `대한민국`의 중성·종성이 남아 `ㅎㅁ`을 찾지 못하는 문제를 재현하고 수정했습니다. 현대 한글 음절을 이루는 자모만 묶고, 독립된 중성·종성과 이모지는 유지합니다.
- 왕복 검사와 별개로 .NET의 `String.Normalize(NormalizationForm.FormD)`로 생성한 분해 결과를 19개 초성별로 588자씩 묶어 비교했습니다. 전 음절의 결합 자모, 재조립, 초성이 일치했습니다. 별도로 작성한 호환 자모표와 두벌식 키 표도 일치했습니다. 이 비교는 로컬에서 추가로 진행했으며 라이브러리나 테스트에 .NET 의존성은 없습니다.
- 예제 패키지와 README의 두 코드 블록으로 구성한 별도 앱을 각각 실행했습니다. 두 앱에서 모두 `ㅎㅏㄴ`, `한`, `ㄷㅎㅁㄱ`, `true`, `서울로`, `안녕`, `dkssud`를 확인했습니다.

## 파일

| 경로 | 내용 |
| --- | --- |
| `package.blood`, `workspace.blood` | `hangul` 0.1.0, `src`, `caps: []`, 0.0.25 고정 workspace 및 예제·벤치 멤버 |
| `src/hangul.blood` | 현대 음절 산술, 호환/결합 자모 분해·조립, 초성 추출·연속 검색 |
| `src/particles.blood` | 받침/끝문자 분류, 조사 5쌍, ㄹ 예외, unknown 처리 |
| `src/keyboard.blood` | 두벌식 영문키 양방향 변환, Shift·복모음·겹받침 |
| `src/*_tests.blood` | 경계·혼합 문자열·모호성·조사·키 변환·11,172자 전수 회귀 테스트 |
| `examples/package.blood`, `examples/main.blood`, `examples/main_tests.blood` | `.Path` 로컬 의존성만 이용하는 별도 소비 패키지와 실행 검증 |
| `bench/package.blood`, `bench/main.blood` | 고정 입력, 워밍업, checksum이 있는 독립 벤치마크 패키지 |
| `scripts/install-blood.ps1` | 공식 ZIP digest 확인, 프로젝트 도구 캐시 설치 |
| `scripts/install-native-tools.ps1`, `scripts/use-local-native-tools.ps1` | 선택적 네이티브 도구 압축 해제, 현재 프로세스의 컴파일 환경 구성 |
| `README.md`, `docs/USAGE.ko.md`, 이 파일 | 영어 README, 한국어 사용법, 검증·한계 |
| `.github/workflows/ci.yml`, `.gitignore` | Windows CI, 캐시·빌드 산출물 제외 |

도구와 프로젝트 저장소는 `.cache/`에 두고 소스 압축본에서는 제외했습니다. Blood 0.0.25는 일반 컴파일러 캐시를 프로젝트 밖의 `%LOCALAPPDATA%/blood/cache`에 생성합니다. 전역 PATH와 영구 PowerShell 실행 정책은 변경하지 않았습니다.

## 공식 도구 확인

공식 [v0.0.25 릴리스](https://github.com/anomalyco/blood/releases/tag/v0.0.25)의 Windows x86_64 ZIP을 다운로드했습니다. 릴리스 본문, GitHub assets API의 `digest`, `SHA256SUMS.txt`, 실제 파일 SHA-256이 일치합니다.

| 항목 | 값 |
| --- | --- |
| ZIP | `.cache/blood/blood-0.0.25-windows-x86_64.zip`, 123,827,721 bytes |
| ZIP SHA-256 | `5a1b0c39c73243f5371d05e60f9f9880255f1d8e3b5069a86c4c77f4bf81b914` |
| SHA256SUMS 파일 SHA-256 | `d7dd09e1e62810dd0f5e1f4718a248fb5ba74f5f84a6119ba427ac52635c12f9` |
| 컴파일러 | `.cache/blood/0.0.25/bin/blood.exe` |
| 실제 버전 출력 | `blood 0.0.25 (#02fef4fd, store vintage #e480e909)` |
| 릴리스 소스 태그 | `v0.0.25`, release metadata source `427981f4d5a53da52eaa1f70b75170bd23c2de46` |

컴파일러와 함께 배포된 sealed std-store를 사용했습니다. [공식 language](https://github.com/anomalyco/blood/blob/v0.0.25/docs/guide/language.md), [packages](https://github.com/anomalyco/blood/blob/v0.0.25/docs/guide/packages.md), [testing](https://github.com/anomalyco/blood/blob/v0.0.25/docs/guide/testing.md), [targets](https://github.com/anomalyco/blood/blob/v0.0.25/docs/targets.md) 문서 및 동일 버전 `std.text.Builder`, `str.chars`, `std.perf.now_ns`를 참조했습니다. 산술은 [Unicode 3.12 Hangul](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)을 기준으로 구현했습니다.

네이티브 실행을 위한 보조 도구는 라이브러리 의존성이 아닙니다.

| 도구 | 로컬 경로 / 검증 |
| --- | --- |
| LLVM Clang 21.1.8 | `.cache/llvm/21.1.8/bin/clang.exe`, target `x86_64-pc-windows-msvc` |
| LLVM ZIP 대신 원본 installer archive | `LLVM-21.1.8-win64.exe`, SHA-256 `7a5386c26497db1691f320121e5b113364dd0274b98e55f15f4dbc00c0450113`, 공식 GitHub asset digest 일치; 설치 실행 없이 압축 해제 |
| LLD | `.cache/llvm/21.1.8/bin/lld-link.exe` |
| 7-Zip 26.06 | `.cache/llvm/7zip/7z.exe`; 공식 `7zr.exe`와 `7z2606-x64.exe` digest를 확인하여 압축 해제용으로만 사용 |
| Windows SDK | 공식 NuGet `Microsoft.Windows.SDK.CPP.x64` 10.0.28000.3231, `.cache/sdk/x64/c/{um,ucrt}/x64` |
| SDK 아카이브 SHA-256 | `283f33573d4a2208247400dec0a62b287d7f35777b4cd039ac09500ffc12b020` (내려받은 공식 패키지의 재현용 pin) |
| 기존 MSVC CRT | Visual Studio 2019, MSVC 14.29.30133, onecore/x64 |

## 실행 명령과 결과

PowerShell 스크립트 차단 정책이 있어 검증 프로세스에만 실행을 허용했습니다. 다음 설정은 현재 프로세스에만 적용됩니다.

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
./scripts/install-blood.ps1
./scripts/install-native-tools.ps1
. ./scripts/use-local-native-tools.ps1
$blood = (Get-Item .cache/blood/0.0.25/bin/blood.exe).FullName
& $blood --db .cache/compiler check
& $blood --db .cache/compiler lint
```

결과는 `ok: check`, `ok: 0 lint findings`입니다. 설치 스크립트 두 개도 기존 아카이브 해시를 다시 검증하며 정상 종료했고 PowerShell 3개 스크립트의 구문 분석도 통과했습니다.

개발 중 실행한 기능별 네이티브 테스트는 아래 **10개**이며 모두 통과했습니다. 한 번에 전체 테스트를 실행하지 않았습니다.

```powershell
& $blood --db .cache/compiler test src/hangul_tests.blood -k 'syllable boundary' --engine native
& $blood --db .cache/compiler test src/hangul_tests.blood -k 'jamo representations' --engine native
& $blood --db .cache/compiler test src/hangul_tests.blood -k 'all compound' --engine native
& $blood --db .cache/compiler test src/hangul_tests.blood -k 'mixed strings' --engine native
& $blood --db .cache/compiler test src/hangul_tests.blood -k 'initials contiguous' --engine native
& $blood --db .cache/compiler test src/particles_tests.blood --engine native
& $blood --db .cache/compiler test src/keyboard_tests.blood --engine native
& $blood --db .cache/compiler test examples/main_tests.blood --engine native
```

각 hangul 필터는 1개, particles·keyboard는 각각 2개, consumer는 1개입니다. Clang 준비 전 주요 기능 테스트 8개를 VM에서도 통과시켰습니다. 이후 Conjoining LV+T 및 compound 표 회귀를 추가하고 해당 기능의 네이티브 테스트를 다시 확인했습니다.

독립 소비 패키지에서 다음 실행이 성공했습니다.

```powershell
Push-Location examples
& $blood --db ../.cache/example-compiler check
& $blood --db ../.cache/example-compiler run hangul_example.main
Pop-Location
```

출력: `ㅎㅏㄴ`, `한`, `ㄷㅎㅁㄱ`, `true`, `서울로`, `안녕`, `dkssud`. 소비 예제 내부 assertion도 통과했습니다.

초성 검색 회귀 테스트를 추가한 뒤 새 저장소에서 캐시된 테스트 판정을 사용하지 않고 전체 테스트를 한 번 실행했습니다. 두 전수 테스트를 포함해 `picked=13 executed=13 passed=13 failed=0 skipped=0 refused=0`이었습니다.

```powershell
$env:BLOOD_NO_VERDICT_CACHE = '1'
& $blood --db .cache/final-compiler test --engine native --slowest 15
```

## 벤치마크

```powershell
Push-Location bench
& $blood --db ../.cache/bench-compiler build hangul_bench.main --dev -o ../.cache/hangul-bench.exe
for ($run = 1; $run -le 5; $run++) { & ../.cache/hangul-bench.exe }
Pop-Location
```

Intel Core Ultra 5 125U / Windows NT 10.0.26300.0 / Blood 0.0.25 / Clang 21.1.8, dev 빌드입니다. 고정 corpus는 UTF-8 55 bytes이며 워밍업 100회, 측정 10,000회입니다. 최종 소스로 빌드한 실행 파일의 단독 연속 5회 결과는 아래와 같습니다.

| 회차 | 경과 ns | checksum |
| --- | ---: | ---: |
| 1 | 382532900 | 1671000 |
| 2 | 372979500 | 1671000 |
| 3 | 457822000 | 1671000 |
| 4 | 505481200 | 1671000 |
| 5 | 464859800 | 1671000 |

중앙값은 10,000회에 **457.8ms**입니다. 빌드 시간은 제외하며 할당과 checksum 계산은 포함합니다. 개발 빌드에서 측정했으며 실행 환경에 따라 편차가 큽니다. `dbg` 출력을 보려면 `--dev`가 필요합니다.

## 해결한 실패와 남은 한계

- 첫 native 테스트는 `could not start clang.exe`로 거절되었습니다. 로컬 Clang/SDK와 기존 MSVC CRT를 연결해 네이티브 테스트·예제·벤치 실행을 해결했습니다.
- `.Path { path: ".." }`만 선언한 소비 패키지는 `does not resolve to a workspace member`로 거절되었습니다. 공식 0.0.25 방식에 맞춰 `workspace.blood`에 세 패키지를 등록했고 정상 실행했습니다. 외부 로컬 소비 패키지도 공통 부모 workspace가 필요합니다.
- workspace 멤버의 `toolchain` 필드는 root-only라 거절되어 workspace에만 두었습니다. 예제의 `dbg`가 소유권을 소비하는 문제와 bench 마지막 식의 반환 타입 문제도 컴파일 진단대로 수정했습니다.
- PowerShell 스크립트 실행이 처음 차단되어 현재 프로세스 범위의 실행 정책으로 재실행했습니다. 영구 실행 정책은 바꾸지 않았습니다.
- 일반 캐시를 프로젝트 안으로 옮기는 시도는 Blood가 거절했습니다. 프로젝트 저장소만 `--db`로 로컬화했으며 위에 명시한 사용자 캐시 예외는 남습니다.
- [GitHub Actions](https://github.com/1uv0cean/blood-hangul/actions/workflows/ci.yml)에서 최신 실행 결과를 확인할 수 있습니다. Blood 0.0.25의 Windows 지원은 실험 단계입니다. MSVC CRT 자체의 새 설치는 자동화하지 않습니다.
- 옛한글·일반 Unicode 정규화·발음 추정·영어 의도 탐지·상태형 IME는 범위 밖입니다. 호환 자모와 임의 영문 혼합의 모호성, 빈 값·이모지 정책은 영어 README와 한국어 안내에 명시했습니다.
