# MARKET SENTINEL

## 프로젝트 소개

MARKET SENTINEL은 외부 금융 데이터를 수집하고,
데이터의 정확성 및 가용성을 검증하는 모니터링 대시보드입니다.

비트코인 원화 가격을 추적하며, 외부 API 장애 발생 시
마지막 정상값을 유지하고 오류 유형과 복구 상태를 표시합니다.

## 프로젝트 목적

- 공개 금융 데이터 수집
- 데이터 무결성 검증
- 외부 API 장애 감지 및 복구
- 날짜별 데이터 저장 및 변화량 비교
- 비밀값 노출 방지

## 개발 환경

- HTML5
- CSS3
- JavaScript
- JSON
- VS Code
- Git / GitHub
- GitHub Pages

## 데이터 출처

- Upbit Public API
- 추적 종목: KRW-BTC
- 표시 단위: KRW
- 기준 시간대: Asia/Seoul (KST)

## 화면 구성

### Overview
금융 데이터 조회 및 수신 상태 모니터링

### Diagnostics
외부 API 장애 재현 및 복구 상태 확인

### Audit
일별 기록 및 데이터 무결성 검증

## 개발 기준

상세 기능 및 개발 범위는 docs/MVP.md를 기준으로 합니다.

## 개발 상태

실제 Upbit 조회와 공식 합성 재생을 지원합니다. 프로젝트 루트를 정적 HTTP 서버로 열고
index.html에 접속하세요. 파일을 직접 열면 브라우저가 JSON 요청을 차단할 수 있습니다.
2027-01-02 로컬 검증에서 2026-12-30과 2027-01-02의 원본·저장·화면값이 일치했습니다.
이전 수집일 대비 변화량은 -856,000 KRW(-1.32%)입니다. 이번 재검사에서는 외부 요청을 차단하고 저장 응답을 재생했습니다.
공식 과정영수증 대조와 공개 배포·제출은 PENDING입니다. 공개 전 Git 작성자 이메일의 공개 적합성을 확인하세요.

## 테스트 자료

출처는 **ALEPH T04 공개 합성 fixture, 원본 그대로**입니다.
[공식 README](fixtures/aleph-t04/README.md)와 [공개 계약](fixtures/aleph-t04/public-contract.json)을 참고하세요.
공개 패키지 ID는 `aleph-t04-real-information-board-public-contract-v2`이며 계약 2.0.0, fixture 1.1.0을 사용합니다.
현재 판정은 [공식 35개 기준](docs/T04-checklist.md)을 따릅니다. MVP의 초기 기준 목록보다 이 표가 우선합니다.

## 짧은 확인 방법

1. 위치 — Overview에서 실제 Upbit 상태를 확인한 뒤 Diagnostics의 ALEPH T04 합성 모드로 이동합니다.
2. 절차 — ① 테스트 초기화 후 D1-A와 D1-B를 순서대로 누릅니다. ② 응답 지연을 누릅니다. ③ 재시도 및 복구를 누릅니다.
3. 통과 — 지연 직후 STALE / timeout, 105 pt, 1건을 유지합니다. 복구 후 FRESH / none, 120 pt, 2건, +15 pt가 표시됩니다.
4. 실패 — 정상값이 사라지거나 기록이 중복되거나 복구 뒤에도 STALE이 남으면 실패입니다. 파일 로드 오류는 별도 안내됩니다.

## 검증 범위

- 정상 D2는 초기화 후 D1-A → D1-B → D2로 확인합니다. 각 장애는 초기화 후 D1-A → D1-B부터 다시 시작합니다.
- 상단 상태와 새로고침은 실제 API용입니다. Diagnostics의 pt 값과 로그는 메모리에서만 유지하며 초기화로 지울 수 있습니다.
- 실제 심사용 기록은 data/daily-records.json과 data/raw/에 보존합니다. 합성 날짜와 실제 날짜를 합산하지 않습니다.
- [공식 파일 검증](docs/asset-verification.md) · [실행 결과](docs/test-results.md) · [보안 검사](docs/secret-scan.md)
