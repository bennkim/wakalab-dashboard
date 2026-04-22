# R67: P10 Segment 기반 그룹핑 + P5→P3 흡수 + 순서 변경

## 목적
P10을 segment 기반 그룹핑으로 전면 재설계하여 대본 블록 분류의 일관성을 확보한다.
동시에 P5를 P3에 흡수하고, orchestrator에서 P10 실행 순서를 P1 직후로 변경한다.

## 기반 문서
- `wakain_pipeline_redesign.md` v3 (최종)

## 설계

### A. P10 전면 재설계 — Segment 기반 그룹핑 + 내용 분석

#### 현재
```
텍스트 덩어리 → Gemini 1회 → blocks[] (경계+분류 동시, 비결정적)
```

#### 변경
```
STT segments[0~N] → Gemini 1회 → groups[] (묶기+내용분석)
→ 코드에서 segments 인덱스로 text + time_range 복원 → blocks[]
```

#### 프롬프트 구조 (p10_prompts.py 전면 교체)

입력:
```
[0] 친정엄마한테 등짝 맞을 뻔했어요.
[1] 빨래 널어둔 거 보시더니, 이거 새로 산 거냐고 물어보시는 거예요.
[2] 몇 년은 신던 건데, 전날 빨아서 널어둔 거라 했더니...
...
```

출력:
```json
{
  "groups": [
    {
      "segments": [0, 1, 2],
      "summary": "친정엄마 에피소드로 제품 효과를 간접 체험시킴",
      "persuasion_role": "호기심 유발 + 전후 비교 암시",
      "technique": "스토리텔링, 과장법, 간접 증명"
    },
    {
      "segments": [3],
      "summary": "세탁소 사장님의 권위를 빌려 사용법 제시",
      "persuasion_role": "전문가 추천으로 신뢰 구축",
      "technique": "권위 활용, 간편함 강조"
    }
  ]
}
```

프롬프트 규칙:
- 연속 인덱스만 (비연속 금지)
- 모든 segment가 정확히 1개 그룹에 속할 것
- 같은 의미라도 따로 나온 문장이면 분리 유지 (강제 병합 금지)
- 블록 타입 라벨(benefit/demo 등) 사용하지 않음
- summary, persuasion_role, technique을 한국어로

#### 코드 구조 (p10_script.py 전면 리팩토링)

```python
def _format_segments(stt_output: STTOutput) -> str:
    """STT segments를 번호 매긴 텍스트로 변환."""
    return "\n".join(f"[{i}] {seg.text}" for i, seg in enumerate(stt_output.segments))

def _groups_to_blocks(groups: list[dict], stt_output: STTOutput) -> list[dict]:
    """Gemini 그룹핑 결과 → ScriptBlock 목록 변환."""
    blocks = []
    for group in groups:
        seg_indices = group["segments"]
        segs = [stt_output.segments[i] for i in seg_indices]
        blocks.append({
            "text": " ".join(s.text for s in segs),
            "time_range": [segs[0].start, segs[-1].end],
            "summary": group.get("summary", ""),
            "persuasion_role": group.get("persuasion_role", ""),
            "technique": group.get("technique", ""),
            "segment_indices": seg_indices,
        })
    return blocks

def _validate_groups(groups: list[dict], total_segments: int) -> bool:
    """그룹핑 검증: 연속성, 완전성, 비중복."""
    all_indices = []
    for g in groups:
        indices = g.get("segments", [])
        if not indices:
            return False
        # 연속성 체크
        for j in range(1, len(indices)):
            if indices[j] != indices[j-1] + 1:
                return False
        all_indices.extend(indices)
    # 완전성 + 비중복
    return sorted(all_indices) == list(range(total_segments))
```

삭제할 함수:
- `_format_transcript` → `_format_segments`로 대체
- `merge_consecutive_blocks` → 삭제 (Gemini가 그룹으로 묶음)
- `merge_short_blocks` → 삭제
- `_assign_time_ranges` → `_groups_to_blocks`에 통합
- `_VALID_BLOCK_TYPES`, `_EXEMPT_SHORT_TYPES` → 삭제
- `_reclassify_other` → 삭제
- `_OTHER_RECLASSIFY_RULES` → 삭제

유지할 것:
- `_call_gemini` → 수정 (stt_output 받아서 groups→blocks 변환)
- `_extract_usage` → 유지
- `run()` → 수정 (인터페이스 동일, 내부만 변경)

#### ScriptBlock 스키마 변경 (pipeline.py)

```python
class ScriptBlock(BaseModel):
    text: str = Field(description="블록 전체 텍스트")
    time_range: list[float] = Field(default_factory=lambda: [0, 0])
    summary: str = Field(default="", description="블록 내용 요약")
    persuasion_role: str = Field(default="", description="설득 역할")
    technique: str = Field(default="", description="화법/기법")
    segment_indices: list[int] = Field(default_factory=list, description="STT segment 인덱스")
```

삭제할 필드:
- `block` (BlockType) → 삭제 (라벨 분류 안 함)
- `benefit_sub` → 삭제
- `product_claim_ref` → 삭제 (P7에서 처리)
- `other_reason` → 삭제
- `alpha` (AlphaTechnique) → 삭제 (technique 텍스트로 대체)
- `utterances` → 삭제

ScriptOutput 변경:
```python
class ScriptOutput(BaseModel):
    blocks: list[ScriptBlock]
    flow_order: list[str] → 삭제 (블록 타입 라벨 없으므로)
    alpha_summary: AlphaSummary → 삭제
```

### B. P5 → P3 흡수

P5의 핵심 함수들을 P3에 이동:
- `_compute_attention_curve()` → P3 `run()` 끝에서 호출
- `_classify_cut_rhythm()` → P3에 이동
- `_classify_tempo()` → P3에 이동
- `_classify_attention_arc()` → P3에 이동

P3 ExtractOutput에 temporal 필드 추가:
```python
class ExtractOutput(BaseModel):
    frames: list[FrameData]
    scene_boundaries: list[list[float]]
    total_frames: int
    fps: int
    # P5에서 흡수
    attention_curve: AttentionCurve | None = None
    cut_rhythm_detail: CutRhythmDetail | None = None
    tempo_level: TempoLevel | None = None
    attention_arc: AttentionArc | None = None
```

P5 파일 삭제: `core/pipeline/p05_temporal.py`

### C. Orchestrator 순서 변경

```python
# 변경 전
병렬①: P1 + P2 + P3
병렬②: P4 + P7 + P8 + P9
순차: P5 → P6 → P7.5 → P10 → P11 → P12 → P13

# 변경 후
병렬①: P1 + P2 + P3(+P5 흡수)
순차: P10 ← P1만 기다림 (P2, P3 불필요)
병렬②: P4 + P7(기존 그대로, 재설계는 R68에서)
순차: P6 → P11 → P12 → P13
# 주의: P8, P9, P7.5는 R67에서 아직 삭제하지 않음 — R68, R69에서 처리
```

orchestrator.py 변경:
1. P5 호출 제거 → P3에서 처리
2. P10을 병렬② 앞으로 이동 (P1 완료 후 바로 실행)
3. P10 호출에서 scan_output, product_output 제거 (STT segments만 사용)
4. P8, P9, P7.5는 이 라운드에서 그대로 유지 (R68, R69에서 삭제)

```python
# 병렬① : P1 + P2 + P3(+temporal)
p1_result, p2_result, p3_result = await asyncio.gather(...)

# P10: P1 직후 바로 (STT segments만)
p10_result = await _run_phase("P10_SCRIPT",
    p10_script.run(output_dir, stt_output=p1_result, api_key=..., output_language=...),
    ...)

# 병렬② : P4 + P7 + P8 + P9 (P8/P9는 R68/R69에서 삭제 예정)
p4_result, p7_result, p8_result, p9_result = await asyncio.gather(...)

# 순차: P6 → P7.5 → P11 → P12 → P13
```

## 산출물

### 파일 목록

| 파일 | 작업 | 설명 |
|------|------|------|
| `core/pipeline/p10_prompts.py` | 전면 교체 | segment 기반 프롬프트 |
| `core/pipeline/p10_script.py` | 전면 리팩토링 | groups 기반 파이프라인 |
| `core/schemas/pipeline.py` | 수정 | ScriptBlock/ScriptOutput 변경, ExtractOutput 확장 |
| `core/schemas/enums.py` | 수정 | BlockType enum은 유지 (P12/프론트 호환), 향후 R70에서 삭제 |
| `core/pipeline/p03_extract.py` | 수정 | P5 함수들 흡수 (attention_curve, cut_rhythm 등) |
| `core/pipeline/p05_temporal.py` | 삭제 | P3에 흡수됨 |
| `core/orchestrator.py` | 수정 | P10 순서 변경, P5 호출 제거 |
| `core/pipeline/p12_build.py` | 수정 | 새 ScriptOutput 구조에 맞게 _build_script() 수정 |

### P12 변경 상세

`_build_script()` 함수가 새 ScriptBlock 구조를 RecipeJSON에 매핑:
- `block.block` → 삭제됨, flow_order도 삭제
- `block.summary`, `block.persuasion_role`, `block.technique` → RecipeBlock에 추가
- `block.segment_indices` → RecipeBlock에 추가
- alpha_summary → 삭제

RecipeScript 스키마 변경:
```python
class RecipeScript(BaseModel):
    blocks: list[RecipeBlock]
    # flow_order 삭제
    # alpha_summary 삭제
```

RecipeBlock 스키마 변경:
```python
class RecipeBlock(BaseModel):
    text: str
    time_range: list[float]
    summary: str = ""
    persuasion_role: str = ""
    technique: str = ""
    segment_indices: list[int] = []
    # block, alpha, benefit_sub, product_claim_ref, utterances, dropoff_risk → 삭제
```

## 수용 기준 (Acceptance Criteria)

### 자동 검증 가능 (check-acceptance.sh)
- [ ] `python -m py_compile core/pipeline/p10_script.py` 통과
- [ ] `python -m py_compile core/pipeline/p10_prompts.py` 통과
- [ ] `python -m py_compile core/pipeline/p03_extract.py` 통과
- [ ] `python -m py_compile core/orchestrator.py` 통과
- [ ] `python -m py_compile core/pipeline/p12_build.py` 통과
- [ ] `python -m py_compile core/schemas/pipeline.py` 통과
- [ ] `test ! -f core/pipeline/p05_temporal.py` (P5 삭제 확인)
- [ ] `grep "_format_segments" core/pipeline/p10_script.py` — 함수 존재
- [ ] `grep "_groups_to_blocks" core/pipeline/p10_script.py` — 함수 존재
- [ ] `grep "_validate_groups" core/pipeline/p10_script.py` — 함수 존재
- [ ] `grep "merge_consecutive_blocks\|merge_short_blocks\|_assign_time_ranges\|_format_transcript" core/pipeline/p10_script.py` — 0건
- [ ] `grep "p05_temporal" core/orchestrator.py` — 0건 (P5 호출 제거)

### AI 리뷰 검증 (ai-review.sh)
- [ ] P10 프롬프트에 segment 인덱스 기반 입출력
- [ ] 프롬프트에 "연속 인덱스만 허용" 규칙 명시
- [ ] Gemini 응답의 groups → ScriptBlock 변환이 정확
- [ ] _validate_groups 실패 시 폴백 존재 (전체를 1블록으로)
- [ ] STT가 None이거나 segments 0개일 때 크래시 없음
- [ ] P3에서 attention_curve 계산이 정상 동작
- [ ] orchestrator에서 P10이 P1 직후 실행됨
- [ ] P12 _build_script가 새 ScriptBlock 구조 처리
- [ ] P8, P9, P7.5는 아직 유지됨 (이번 라운드에서 삭제하지 않음)

### 파괴 테스트 (ai-break.sh)
- [ ] STT segments 0개 (무음 영상) → 빈 ScriptOutput 반환, 파이프라인 정상 진행
- [ ] STT segments 1개 → 1블록 정상
- [ ] Gemini가 비연속 인덱스 반환 → validation 실패 → 폴백
- [ ] Gemini가 segment 누락 → validation 실패 → 폴백
- [ ] P3에서 프레임 0개 → attention_curve None, 크래시 없음

## 테스트 계획

### 배포 후 검증
1. 주인님 계정으로 양말 세정제 영상 2개 재분석
2. 두 결과의 groups (묶음)이 동일한지 확인
3. 각 블록의 summary/persuasion_role/technique이 타당한지 주인님 검토
4. 어텐션 커브가 정상 생성되는지 확인 (P5→P3 흡수 후)
5. 전체 파이프라인 시간이 이전 대비 비슷하거나 빠른지 확인

## 비고
- R67은 P10 + P5→P3 + orchestrator 순서만 변경
- P7 재설계(R68), P9/P13 재설계(R69), P6/P11 정리(R70), 프론트(R71)는 별도 라운드
- P8, P9, P7.5는 이번 라운드에서 그대로 유지 (호출은 됨, 결과는 recipe에 포함)
- RecipeJSON의 다른 필드 (visual, engagement, product 등)는 이번에 변경하지 않음
- 프론트엔드는 이번에 변경하지 않음 (recipe.script 구조 변경으로 일부 UI 깨질 수 있음 — R71에서 처리)
