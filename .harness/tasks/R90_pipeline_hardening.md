# R90: Pipeline Hardening — 안정성 + 타입 안전 + 데이터 정합성

> Claude Code 분석 → Bridge 검증 → 유효 항목만 선별하여 반영

## 배경
- Claude Code가 전체 백엔드를 분석하여 문제점 리스트 제출
- Bridge가 실제 코드 대조 검증 → Critical 오진 4건 제거, 유효 12건 확인
- 이 중 High/Medium 6건을 R90으로 실행, Low 6건은 R90-B로 분리

---

## Task 목록

### T1: gemini_utils.py 폴링 타임아웃 (High)
### T2: p01_stt.py 폴링 타임아웃 (High)
### T3: ProductClaim Literal 타입 + validator 폴백 (Medium)
### T4: RecipeScene transition_intent 필드 추가 + P12 매핑 (Medium)
### T5: normalized.py claim 필드 안전망 (Medium)
### T6: evaluation 전체 JSON DB 저장 (Medium)

---

## 완료 기준
- [ ] T1~T6 각각 코드 수정 + 문법 검증 통과
- [ ] 실제 영상 1건 파이프라인 실행 → RecipeJSON 정상 출력
- [ ] DB 저장 검증 (claims, scenes, evaluation)
- [ ] 기존 테스트 regression 없음

---

## 작업 순서
1. T1 + T2 (독립, 병렬 가능)
2. T3 (스키마 변경 — 다른 Task의 의존성 없음)
3. T4 (스키마 + P12 변경)
4. T5 + T6 (DB 저장 — T3/T4 이후)
