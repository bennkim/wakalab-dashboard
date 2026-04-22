# R88: P13 축소 (10섹션 → 6섹션) + 조회수 수집

## 목적
P13을 코칭에만 집중하도록 축소. 훅/씬/risk는 다른 Phase로 이관 완료.
URL 분석 시 조회수 수집 로직 추가.

---

## Task 1: P13 프롬프트 축소 (`core/pipeline/p13_evaluate.py`)

### 제거할 섹션
- `hook_analysis` → P_HOOK이 담당
- `scene_evaluations` → P_SCENE이 담당
- `risk_zones` → P12 정량 계산
- `engagement_triggers` → 삭제

### 유지할 섹션 (6개)
```json
{
  "summary": "종합 평가 2~3문장",
  "strengths": [{"fact": "...", "comment": "..."}],
  "improvements": [{"fact": "...", "comment": "...", "suggestion": "..."}],
  "positioning": {"unique_angle": "...", "storytelling_format": "...", "why_it_works": "...", "contrast": {...}},
  "block_evaluations": [{"block_index": 0, "evaluations": [{"point": "...", "assessment": "...", "suggestion": "..."}]}],
  "core_persuasion": "핵심 설득 공식 한 문장"
}
```

### 프롬프트에서 삭제
- `## Hook Analysis Rules` 전체 블록
- `## Risk Zones Rules` 전체 블록
- `## Engagement Triggers Rules` 전체 블록
- `"scene_evaluations"` 관련 출력 요구

### EvaluationOutput 스키마 수정 (`core/schemas/evaluation.py`)

```python
class EvaluationOutput(BaseModel):
    summary: str = ""
    strengths: list[dict] = Field(default_factory=list)
    improvements: list[dict] = Field(default_factory=list)
    positioning: dict = Field(default_factory=dict)
    block_evaluations: list[dict] = Field(default_factory=list)
    core_persuasion: str = ""
    # 삭제: hook_analysis, risk_zones, engagement_triggers, scene_evaluations
    # 하위 호환: 있어도 무시, 없어도 에러 없음
```

---

## Task 2: 조회수 수집 (`backend/app/routes/analyze.py` 또는 `backend/app/worker.py`)

### URL 분석 시 조회수 수집

`analyze_video_url()` 함수에서 source_url이 있을 때:

```python
async def _collect_views(source_url: str) -> int | None:
    """플랫폼별 조회수 수집. 실패 시 None."""
    try:
        if "instagram.com" in source_url or "instagr.am" in source_url:
            # Instagram Reels — RapidAPI 또는 크롤링
            return None  # TODO: 구현
        elif "youtube.com" in source_url or "youtu.be" in source_url:
            # YouTube Shorts — YouTube Data API 또는 크롤링
            return None  # TODO: 구현
        elif "tiktok.com" in source_url:
            # TikTok — RapidAPI 또는 크롤링
            return None  # TODO: 구현
    except Exception:
        return None
    return None
```

### worker.py에서 조회수 저장

분석 완료 후 analysis_summary에 저장:
```python
# source_url이 있으면 조회수 수집 시도
if source_url:
    views = await _collect_views(source_url)
    if views is not None:
        sb.table("analysis_summary").update({
            "views": views,
            "views_collected_at": datetime.now(timezone.utc).isoformat(),
        }).eq("job_id", job_id).execute()
```

**참고**: 실제 플랫폼 API 연동은 별도 태스크. 이번에는 **수집 함수 스켈레톤 + 저장 로직**만 구현.

---

## 수정 금지
- `core/pipeline/p01_stt.py` ~ `p_scene.py` (P13 외 파이프라인)
- `core/orchestrator.py`
- `frontend/`

## 수용 기준
- [ ] P13 프롬프트에서 hook/risk/triggers/scene 섹션 제거
- [ ] EvaluationOutput 6개 필드만 유지
- [ ] 조회수 수집 스켈레톤 함수 생성
- [ ] analysis_summary에 views 저장 로직
- [ ] 전체 Python 컴파일 통과
- [ ] git commit

## 예상 공수: 1~1.5시간
