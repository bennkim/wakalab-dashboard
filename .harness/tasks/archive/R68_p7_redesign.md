# R68: P7 재설계 — 영상 강조 분석 + P7.5/P8 흡수

## 목적
P7을 "영상이 각 블록 구간에서 뭘 강조하는가"로 재설계한다.
P7.5(소구 그루핑)과 P8(시각 스타일)을 P7에 흡수하고, orchestrator에서 삭제한다.

## 설계

### P7 역할 변경
```
현재: 영상+STT → claims[] 추출 (제품 소구만)
변경: 영상+STT+P10 blocks → 블록별 영상 강조 + claims + claim_groups
```

### 대본 있는 영상 (voice)
- 단위: P10 블록별
- 질문: "이 블록 구간에서 영상이 뭘 보여주는가? 대본과 어떤 관계인가?"
- 출력: 블록별 visual_emphasis, script_visual_relation, claims

### 대본 없는 영상 (caption/silent)
- 단위: P3 씬 경계별
- 질문: "이 씬에서 영상이 뭘 보여주는가? 소구 포인트가 뭔가?"
- 출력: 씬별 visual_emphasis, claims

### P7 출력 스키마

```python
class ProductBlock(BaseModel):
    block_index: int  # P10 블록 인덱스 (대본 있을 때)
    time_range: list[float]
    visual_emphasis: str  # 영상이 강조하는 것
    script_visual_relation: str  # 대본↔영상 관계 (보강/대비/무관)
    claims: list[dict]  # 이 구간의 소구 포인트

class ProductOutput(BaseModel):
    blocks: list[ProductBlock]
    claim_groups: list[dict]  # 전체 소구 그룹
    core_selling_point: str
    purchase_reasons: list[str]
```

### Orchestrator 변경
- P7: P10 완료 후 실행 (P10 blocks 참조)
- P7.5 호출 삭제
- P8 호출 삭제
- P7 입력: video_path + stt_output + p10_result + scan_output

### 삭제
- `core/pipeline/p7_5_claim_grouping.py` — P7에 흡수
- `core/pipeline/p08_visual.py` — P7에 흡수
- orchestrator에서 P7.5, P8 호출 제거

## 파일 목록

| 파일 | 작업 | 설명 |
|------|------|------|
| `core/pipeline/p07_product.py` | 전면 리팩토링 | 블록별 영상 강조 분석 |
| `core/pipeline/p7_5_claim_grouping.py` | 삭제 | P7에 흡수 |
| `core/pipeline/p08_visual.py` | 삭제 | P7에 흡수 |
| `core/schemas/pipeline.py` | 수정 | ProductOutput 변경 |
| `core/orchestrator.py` | 수정 | P7.5/P8 삭제, P7에 P10 결과 전달 |
| `core/pipeline/p12_build.py` | 수정 | 새 ProductOutput + P8 없는 구조 반영 |
| `core/schemas/recipe.py` | 수정 | RecipeProduct에 블록별 영상 강조 추가 |

## 수용 기준
- [ ] 모든 Python 파일 컴파일 통과
- [ ] p7_5_claim_grouping.py, p08_visual.py 삭제됨
- [ ] orchestrator에서 P7_5, P8 호출 없음
- [ ] P7이 P10 결과(blocks)를 참조하여 블록별 분석
- [ ] STT 없는 경우 씬 기반 폴백
