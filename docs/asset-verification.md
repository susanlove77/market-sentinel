# ALEPH T04 공식 자료 검증

2026-12-30 KST · **PASS 17/17**. 제공된 [asset-manifest.json](../fixtures/aleph-t04/asset-manifest.json)의 bytes와 sha256을 각각 파일 길이와 Get-FileHash SHA256 결과에 대조했다. 이동 전과 후에 모두 일치했다. 원본 배포처에 대한 별도 서명 인증은 범위에 포함하지 않았다.

- Package ID `aleph-t04-real-information-board-public-contract-v2` (공개 계약과 매니페스트 일치)
- 공개 계약 2.0.0 · fixture 1.1.0 · registry schema_version 2 · 필수 기준 35개
- course_package_id `aleph-free-course-vnext-20260823`는 공개 패키지 ID와 구분한다.
- 원래 중첩 폴더 t04-real-information-board-public-v1 아래 18개 파일을 fixtures/aleph-t04/ 기준으로 이동했다. 공식 README와 프로젝트 README는 각각 유지했다.
- 매니페스트 자체는 명세에 따라 제외된다. 이동 전후 자체 해시 `8adc0f6caea09e45c8fcdd42e239653e942227e306f688c780a18d441a6b7b41` 동일. ZIP 및 fixture-manifest의 canonical_sha256은 아래 원본 바이트 검사와 별개다.
- Git 자동 줄바꿈 변환에 대비해 공식 경로에 -text를 적용했다.

| 상대 경로 | 실제 bytes | 실제 SHA-256 | 크기와 해시 |
|---|---:|---|---|
| README.md | 5017 | b9d0d4c076f8c1e1d9faf1a42d5bea42b0c47e5018e8f46af31f3798adc8d80c | PASS |
| adapter-reset.example.js | 7702 | 94617445e79e165a9cdfb80926c458e70cb61a44c2e856be71b3d3594e6a696a | PASS |
| criterion-registry.json | 14360 | f645270a7872f21870846cdb6df1af46c86d315cb16d61b41482ff08f75c1688 | PASS |
| fixture-manifest.json | 1631 | 97e0e7999135f943912b3ac24d3d2855b2a22a778fde52b455a50dc2e0bc7e68 | PASS |
| fixture.schema.json | 1869 | 022a0f279fc740a04f8c04989cb7fa242456313f826b848224009709b36f9109 | PASS |
| fixtures/auth-401.json | 591 | 43137419d6cc220dabb2d2a99e63c369070f8686393d34fd3eea741d0b1ae5fd | PASS |
| fixtures/normal-d1-a.json | 939 | 14bcc9267f40b4bec2ecb87f2886abbe0536905ef6d398d21ab4041f3410f696 | PASS |
| fixtures/normal-d1-b.json | 982 | 4a9a688a94acbf8decba59f6f01991121fd03a322364239606f39872bab866b1 | PASS |
| fixtures/normal-d2.json | 945 | 8194b41d81838446d99611b34343b12b10afcf8a3e7a56d8a5e5ad6f7afc86f4 | PASS |
| fixtures/offline.json | 539 | 61760d554088196e2979cfde2509482fc5dfe1f2c5772e92a824ce8dde12446d | PASS |
| fixtures/rate-429.json | 643 | 788652bf624f91d00b35843372bc5c6dcc810712a0bf29e16c0f337052c37a11 | PASS |
| fixtures/recover-d2.json | 979 | fecab12b34fac4d7c053083bad220748fceca88f91e2b5a024907a34e6620b04 | PASS |
| fixtures/schema-break.json | 918 | 21bef6532b1f9a008fcf2f4d97b7330125eaeb5de8414fafde2bb991a1b935ee | PASS |
| fixtures/timeout.json | 548 | 4516eca5129dcce6c43d06d76c37889a9dd27c7d4f70371c63f9d9019db3aceb | PASS |
| normalized-reading.schema.json | 1448 | fd073a784a38f9965620b51c2c100fb6b2bf0d9b4112c0b5c9d9f6c6703fdaa8 | PASS |
| public-contract.json | 3855 | 647d2ea2ce97005aebcbe9ccd62f380bc6efb10967729464bb1df67b3588edeb | PASS |
| reading-status.schema.json | 908 | b84ab1cc8430384ce31de6d675d34ac1458bfeaabd9cacd1017c5cac642a7c1e | PASS |

## 계약 동작

공식 참조 어댑터를 수정 없이 로드한다. 9개 fixture의 파일명과 ID, 외부 구조를 대조하고 실행 중 정규화 값과 상태 조합을 해당 스키마 규칙으로 확인했다. SCHEMA-BREAK는 정상 fixture 구조를 가지되 payload의 문자열 값이 정규화 검증에서 거부된다. [실행 내역](test-results.md)을 참고한다.
