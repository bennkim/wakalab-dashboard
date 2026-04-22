---
description: 명세서 기반 구현 실행
argument-hint: "<task-file-path>"
allowed-tools: [Bash, Read, Write, Edit, Grep, Glob]
user-invocable: true
---
$ARGUMENTS 파일의 명세서를 읽고 그대로 구현하세요.

## 절차
1. 명세서 읽기 — "변경 파일" 섹션 확인
2. "수정 금지 파일"은 절대 건드리지 않기
3. 각 파일 수정 전 반드시 전체 읽기 (Read)
4. 명세서의 코드 예시대로 구현 (임의 해석 금지)
5. 구현 완료 후 "수용 기준"의 자동 검증 스크립트 실행
6. 검증 실패 시 에러 분석 → 수정 → 재검증 (최대 3회)
7. 전체 통과하면 변경 요약 출력

## 원칙
- "based on your findings" 금지 — 명세서에 없는 것은 하지 마라
- 스키마 변경 시 `grep -rn '필드명'` 전수 검색
- `.get("key", {})` 대신 `(x or {}).get("key")` 패턴
- 새 UI 텍스트는 locales 3개 파일에 키 추가

## 완료 시
변경 파일 목록과 각 파일의 변경 내용 요약을 출력하세요.
