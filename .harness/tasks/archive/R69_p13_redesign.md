# R69: P13 재설계 — P9 흡수 + 블록별 세부 평가

## 목적
P13에 P9(훅/이탈/공유) 기능을 흡수하고, 블록별 세부 평가를 추가한다.
P9를 삭제한다.

## 설계

### P13 입력: 새 RecipeJSON 전체
- P10: 블록별 내용 분석 (summary, persuasion_role, technique)
- P7: 블록별 영상 강조 + claims
- P3: 어텐션 커브, 편집 리듬
- P2: 제품/카테고리

### P13 출력

```python
class EvaluationOutput(BaseModel):
    summary: str  # 종합 평가 요약
    strengths: list[dict]  # 강점
    improvements: list[dict]  # 개선점
    positioning: dict  # 포지셔닝 (contrast, unique_angle 등)
    
    # 블록별 평가 (신규)
    block_evaluations: list[dict]  # 블록별 세부 평가
    # 각 블록에 대해 여러 평가 포인트 가능
    # {block_index, evaluations: [{point, assessment, suggestion}]}
    
    # P9 흡수
    hook_analysis: dict  # 첫 블록/첫 3초 기반 훅 평가
    risk_zones: list[dict]  # 이탈 위험 구간 (어텐션 커브 기반)
    engagement_triggers: dict  # 공유/댓글/리워치 트리거
```

### 블록별 세부 평가 핵심
- 블록이 길면 블록 안에서 **여러 개** 평가 포인트
- 블록이 짧으면 **1개** 평가 포인트
- "이 블록은 잘했다" + "이 부분은 이렇게 고치면 좋겠다"

### Orchestrator 변경
- P9 호출 삭제
- `core/pipeline/p09_engage.py` 삭제
- P13 입력에서 P9 데이터 제거 (recipe에서 engagement 부분)
- P12에서 engagement 관련 데이터 제거 또는 단순화

## 파일 목록

| 파일 | 작업 |
|------|------|
| `core/pipeline/p13_evaluate.py` | 전면 리팩토링 |
| `core/pipeline/p09_engage.py` | 삭제 |
| `core/orchestrator.py` | P9 삭제 |
| `core/schemas/evaluation.py` | EvaluationOutput 변경 |
| `core/pipeline/p12_build.py` | P9 관련 제거 |
| `core/schemas/recipe.py` | engagement 구조 단순화 |

## 수용 기준
- [ ] 모든 Python 파일 컴파일 통과
- [ ] p09_engage.py 삭제됨
- [ ] orchestrator에서 P9 호출 없음
- [ ] P13이 블록별 세부 평가 출력
- [ ] P13이 훅 분석/이탈 위험/트리거 포함
