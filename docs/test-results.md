# MARKET SENTINEL 검증 기록

2026-12-30 KST · Windows · Edge 159 headless · 임시 프로필과 로컬 file URL에서 파일 읽기를 허용했다. DevTools Protocol로 DOM, 저장소, Network, Runtime과 Log를 확인했다. 배포 환경과 실기기 검사는 포함하지 않는다.

과제 기준 27건은 T04-checklist.md에 집계했다. 아래 개발 테스트와 추가 결함은 별도이며 공식 fixture 결과로 합산하지 않는다.

## 정상 조회와 보존 기록

| 검사 | 결과 | 관찰값 |
|---|---|---|
| API-01~04 최초 조회, 가격, 단위, 출처 | PASS | FRESH ₩64,624,000 · KRW · Upbit Public API · https://api.upbit.com/v1/ticker?markets=KRW-BTC |
| API-05~09 시간 및 검증 | PASS | 최초 출처·조회 모두 13시 51분 26초 KST, Asia/Seoul, 64 ms, 스키마 PASS |
| API-10 수동 갱신 | PASS | 버튼 활성화 후 클릭, FRESH ₩64,667,000, 25 ms, 출처·조회 모두 13시 51분 36초 |
| 별도 Network 대조 | PASS | 새 세션 HTTP 200, trade_price 64624000과 DOM ₩64,624,000 일치 |
| DATA-05 새로고침 | PASS | 재접속 때 API만 429로 대체, RATE_LIMIT과 ₩64,667,000 표시, localStorage의 값·시각 유지 |
| DATA-06 분리 | PASS | 실시간 가격 변경 후에도 표 ₩65,018,000, Diagnostics 전후 캐시 문자열 동일, 일별 유형 real 한 건 |

수동 갱신 캐시에서 출처 13시 51분 36.585초가 조회 36.251초보다 334 ms 앞섰다. 표시 초는 일치한다. 양쪽 시계 오차 여부는 확인하지 못했다. 최초 세션의 응답 본문은 reload 후 회수할 수 없어 별도 세션에서 대조했다. 정상 외부 조회 총 3회, 장애는 모두 내부 대체 응답이다.

### 첫째 날 Audit PASS

2026-12-30 KRW-BTC, 위 URL, 원본 trade_timestamp 1798601547779, 출처 12시 32분 27.779초, 조회 12시 32분 29.3845330초 KST. 원본 trade_price = daily-records.value = 65,018,000 KRW. Overview 일별 표 및 Audit 원본·저장·화면 열 모두 ₩65,018,000. 무결성과 중복 검사 PASS. 둘째 날과 실제 변화량 PENDING.

검사 전후 SHA-256 동일. capture-live.ps1은 실행하지 않았다.

- data/daily-records.json `F16E0CD89E29697F2B60D5EDFA6662A5ED07189C5305546B82EEFA3CC199BAA1`
- data/raw/2026-12-30.json `9ED0A3F9EF6D62E93A805618C15793C780FD17B5211808BEB51342F272B5FB55`

## 개발용 장애 및 날짜 검사

Diagnostics 버튼을 표 순서로 실행했다. 빈 상태의 오프라인은 ERROR, 0건이었다. 초기화 후 진행했다.

| 검사 | 결과 | 코드 및 화면 |
|---|---|---|
| ERR-01~02, DATA-01~02 | PASS | 2099-01-01 D1-A → D1-B → D1-B, 1→1→1건, 1억→1억 100만→1억 100만 원 |
| ERR-03 지연 | PASS | timeout · 잠시 후 재시도 |
| ERR-04 거부 | PASS | access_denied · 권한 확인 |
| ERR-05 제한 | PASS | rate_limit · 제한 시간 후 재시도 |
| ERR-06 오프라인 | PASS | offline · 연결 확인 |
| ERR-07 형식 | PASS | schema_error · JSON 스키마 확인 |
| ERR-08~09, DATA-04 | PASS | 다섯 장애마다 STALE, ₩101,000,000, 1건 유지 |
| ERR-10~11, DATA-03 | PASS | 복구 클릭, 합성 D2 ₩103,000,000, FRESH, error_code none, 1→2건 |
| 초기화 | PASS | 로그 9→0, IDLE, none, 0건, 정상값 — |

Overview의 fetch를 임시 대체하고 버튼 대기만 해제했다. 401과 403 모두 ACCESS_DENIED, 429 RATE_LIMIT, 요청 중단 10초 TIMEOUT, onLine=false와 요청 거절 OFFLINE, 빈 객체 SCHEMA_ERROR. 모두 STALE과 ₩64,667,000 유지, 캐시 불변 PASS. 기본 분류는 대소문자를 제외하고 일치했다.

중복 검사 PASS. 일별 읽기 응답에 동일 행을 두 번 반환하자 Audit 중복 판정 FAIL. 별도의 메모리 내 합성 배열로 renderRecords와 auditChange를 호출했다. 100→110, 90, 100 각각 +10, −10, 0원과 10.00%, −10.00%, 0.00% 일치 PASS. 파일 저장 경로와 실제 이틀 검증은 PENDING.

## 화면과 콘솔

- UI-01~05 PASS. 1440×900, 390×900, 320×900에서 Overview → Diagnostics → Audit 클릭 후 제목과 Audit 재실행 결과 확인. 문서 폭 각각 1425, 390, 320px. 버튼·strong·표 셀·dd 내부 폭 초과 0건. 자동 치수 검사 범위이며 시각 품질 전체를 보증하지 않는다.
- 콘솔 PASS 범위는 별도 정상 조회와 Audit 세션이다. Runtime 예외와 console 및 Log 오류 0건. 최초 장애 세션은 본문 회수 중 집계가 중단됐다. 별도 세션에서 Overview 429 대체, 세 메뉴, D1과 5종 장애·복구·초기화, Audit을 다시 실행해 오류 0건 확인 PASS.
- WEB-01~02 PENDING. 공개 URL 미정. SEC-01~02는 secret-scan.md 참조.

## 수정 전 추가 결함

1. FAIL · HTTP 200 본문을 JSON null로 주면 Overview는 data[0] 선접근으로 NETWORK_ERROR, 합성 검증은 schema_error다. [null]이면 Overview는 SCHEMA_ERROR, validateMockResponse는 ticker.market 접근에서 TypeError다. 두 경로 모두 배열과 첫 객체 확인 후 필드를 검사하도록 공통화하고 두 입력을 회귀 검사한다.
2. FAIL · 정상 조회 뒤 429 등을 대체하면 Overview는 원인과 보존 문구만 표시한다. Diagnostics 전용 조치 매핑이 실제 조회 경로에 없어 재시도 시점을 알기 어렵다. 코드 대소문자를 정규화하고 조치 문구를 공유한다.

## 2026-12-30 수정 후 회귀 검사

Edge 임시 프로필 2회 실행. 아래 수치는 최종 실행 기준이다. 최초 및 재시도만 실제 Upbit를 호출했다. 장애는 페이지의 fetch와 합성 어댑터를 일시 대체해 refreshData와 runDiagnostic을 실행했다. 반복 입력 때 버튼 대기만 해제하고 지연은 실제 10초 중단 경로를 사용했다.

| 결함 | 수정 전 | 수정 후 |
|---|---|---|
| 스키마 분류 | FAIL · null과 [null]에서 경로별 불일치 | PASS · validateTickerResponse로 통합, 8종 모두 Overview SCHEMA_ERROR 및 Diagnostics schema_error |
| 대응 안내 | FAIL · Overview에 다음 조치 누락 | PASS · errorActions 공유, 두 화면의 5종 안내 일치 |

HTTP 200 본문으로 null, [null], 빈 배열, 단일 객체, market 누락, 문자열 가격, 범위 밖 타임스탬프 1e18, 닫히지 않은 JSON 객체를 각각 입력했다. 모두 Overview 스키마 표시가 FAIL로 바뀌고 두 화면에 API 응답 형식 확인 안내가 나타났다.

지연은 잠시 후 재시도, 401·403은 API 접근 권한 확인, 429는 제한 시간 이후 재시도, 오프라인은 연결 확인을 안내했다. 위 8건과 합쳐 13/13건에서 두 화면의 코드·안내·STALE, Overview ₩64,711,000 및 캐시 불변, Diagnostics ₩101,000,000 및 1건 보존 확인.

- 정상 조회와 재시도 PASS. HTTP 200 원본과 화면 각각 ₩64,711,000(94 ms), ₩64,665,000 일치. 양쪽 조회 모두 FRESH, 스키마 PASS.
- 합성 날짜와 복구 PASS. D1-A → D1-B → D1-B 각 1건, D2 복구 2건·₩103,000,000·FRESH·none, 초기화 IDLE 0건. 합성 복구 후 실제 캐시 불변.
- 세 메뉴 전환 PASS. Audit 원본·저장·화면 ₩65,018,000 일치, 중복 검사 PASS, real 1건. Runtime 예외 및 콘솔·Log 오류 0건.
- 실제 JSON 두 파일 모두 수정 전후 SHA-256이 위 첫째 날 해시와 동일하다. 공식 fixture와 실제 이틀 검증은 PENDING이다.

