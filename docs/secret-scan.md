# MARKET SENTINEL 보안 검사

2026-12-30 KST · SEC-01 부분 검사, T04-C11 SKIP · SEC-02 및 C25 PASS는 현재 프로젝트와 관찰한 데이터에 한정한다.

| 대상 | 판정 | 근거 |
|---|---|---|
| 로컬 전체 및 정적 배포 후보 | PASS | 숨김 포함 재귀 열거 12개. HTML, CSS, JS, README, docs 5개, JSON 2개, PowerShell 1개. 실제 비밀값·개인 식별정보·개인 거래 내역 발견 0건 |
| Edge Sources | PASS | Debugger.getScriptSource로 실행 중 app.js 30,151자와 디스크 원문 일치, HTML과 CSS는 로드된 응답 본문 검사 |
| Network 요청 | PASS | 별도 정상 세션 요청 URL, 요청 이벤트와 추가 헤더 검사. 공개 ticker의 markets=KRW-BTC, 인증값 발견 0건 |
| Network 응답 | PASS | 같은 세션 응답 헤더와 본문 7건. HTML, CSS, JS, 일별 JSON 2회, 원본, ticker 831자. 실제 비밀값 및 개인정보 발견 0건 |
| 실제 배포본 | PENDING | URL 미정. 배포 파일 목록 확정 후 공개 경로 재검사 필요 |
| Git 현재 트리·과거 커밋 | SKIP | git status와 git rev-list --all --count 모두 저장소 없음. 이력 포함 저장소에서 전체 참조와 커밋별 파일을 재검사해야 함 |

대소문자와 구분자 변형을 포함해 API Key, Secret, Access Key, Token, Password, Authorization, Bearer, Private Key, 이메일, 전화번호, 주민번호 형태 및 로컬 긴 문자열을 검색했다. HTML의 API Key 미사용은 설명이며 문서의 검색어, 주석 구분선, 자료 경로도 자격 증명이 아니다. JSON은 공개 시장 집계와 시각·가격 정보다.

최초 세션은 새로고침 후 이전 응답을 회수하지 못했다. Network 본문 판정은 별도 정상 조회와 Audit 재실행 세션에 한한다. 패턴 검사는 임의 형식 또는 인코딩된 모든 정보의 부재를 보장하지 않는다. 노출 확인 시 원문을 기록하지 않고 폐기·재발급한다.
