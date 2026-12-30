# MARKET SENTINEL - Asset Verification

## 1. 검증 목적

ALEPH T04에서 제공하는 공개 합성 fixture와
JSON 스키마 파일의 원본 유지 및 무결성을 확인한다.

## 2. 자료 정보

- 자료명: ALEPH T04 공개 합성 fixture
- 원본 경로: assets/studio-task-assets/t04-real-information-board/
- 프로젝트 저장 경로: fixtures/aleph-t04/
- 공개 Package ID: 미확인
- 자료 확보 상태: 미확보
- 검증 상태: 보류

## 3. 파일 무결성 검증

| 파일명 | 원본 SHA-256 | 실제 SHA-256 | 결과 |
|---|---|---|---|
| README.md | 미확인 | 미확인 | 미검증 |
| public-contract.json | 미확인 | 미확인 | 미검증 |
| asset-manifest.json | 미확인 | 미확인 | 미검증 |
| Fixture 파일 | 미확인 | 미확인 | 미검증 |
| JSON 스키마 파일 | 미확인 | 미확인 | 미검증 |

실제 자료 확보 후 파일별 검증 결과를 추가한다.

## 4. 검증 방법

1. 공식 제공 자료를 내려받는다.
2. asset-manifest.json의 파일 목록과 해시를 확인한다.
3. 각 파일의 SHA-256 해시를 계산한다.
4. 원본 해시와 실제 해시를 비교한다.
5. 일치 여부를 기록한다.

PowerShell 명령어:

Get-ChildItem fixtures/aleph-t04 -Recurse -File |
    Get-FileHash -Algorithm SHA256

## 5. 자료 관리 원칙

- 공식 자료의 내용을 수정하지 않는다.
- 실제 데이터와 합성 데이터를 분리한다.
- 합성 날짜를 실제 조회 날짜로 사용하지 않는다.
- 공식 자료 확보 후 README에 출처를 명시한다.
- 자체 생성 테스트 자료를 공식 fixture로 표시하지 않는다.

## 6. 최종 결과

현재 공식 제공 자료를 확보하지 못했으므로
파일 무결성 검증은 보류 상태이다.
## 7. 2026-12-30 KST 확인

PENDING. 숨김 파일을 포함한 프로젝트 전체 열거 결과 assets와 fixtures 아래 파일 0건. 공식 README, 계약, 매니페스트, 스키마 및 fixture가 없어 Package ID와 파일별 SHA-256을 확인할 수 없다. 원본 유지와 공식 재생도 미검증이다. Diagnostics의 2099년 합성 시계 실행과 실제 JSON 보존용 해시는 공식 검증에서 제외했다.
