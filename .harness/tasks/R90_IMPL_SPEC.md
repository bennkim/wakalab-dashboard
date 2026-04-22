# R90 상세 구현 명세서

> 포지(Coder Agent) 작업 지침. 각 Task별 수정 파일, 정확한 변경 내용, 검증 방법 포함.

---

## T1: gemini_utils.py 폴링 타임아웃

**파일**: `core/gemini_utils.py`

**변경 위치**: `upload_video()` 함수 (현재 약 라인 120~140)

**현재 코드**:
```python
# 처리 완료 대기
while uploaded.state.name == "PROCESSING":
    logger.info("  처리 중... (state=%s)", uploaded.state.name)
    time.sleep(poll_interval)
    uploaded = client.files.get(name=uploaded.name)
```

**수정 코드**:
```python
# 처리 완료 대기 (최대 5분)
MAX_POLL_ATTEMPTS = 60  # 5초 × 60 = 300초
poll_count = 0
while uploaded.state.name == "PROCESSING":
    poll_count += 1
    if poll_count > MAX_POLL_ATTEMPTS:
        raise RuntimeError(
            f"Video upload processing timed out after {MAX_POLL_ATTEMPTS * poll_interval:.0f}s "
            f"(file: {Path(abs_path).name})"
        )
    logger.info("  처리 중... (state=%s, poll=%d/%d)", uploaded.state.name, poll_count, MAX_POLL_ATTEMPTS)
    time.sleep(poll_interval)
    uploaded = client.files.get(name=uploaded.name)
```

**검증**: `python3 -c "import ast; ast.parse(open('core/gemini_utils.py').read()); print('OK')"`

---

## T2: p01_stt.py 폴링 타임아웃

**파일**: `core/pipeline/p01_stt.py`

**변경 위치**: `SonioxClient.transcribe()` 메서드 내 while True 루프 (현재 약 라인 167~178)

**현재 코드**:
```python
while True:
    resp = requests.get(
        f"{self.API_BASE}/v1/transcriptions/{transcription_id}",
        headers=self.headers,
    )
    resp.raise_for_status()
    status_data = resp.json()
    if status_data["status"] == "completed":
        break
    if status_data["status"] == "error":
        raise RuntimeError(
            f"Soniox transcription failed: "
            f"{status_data.get('error_message', 'unknown')}"
        )
    time.sleep(2)
```

**수정 코드**:
```python
MAX_POLL_ATTEMPTS = 90  # 2초 × 90 = 180초 (3분)
poll_count = 0
while True:
    poll_count += 1
    if poll_count > MAX_POLL_ATTEMPTS:
        raise RuntimeError(
            f"STT transcription timed out after {MAX_POLL_ATTEMPTS * 2}s "
            f"(transcription_id: {transcription_id})"
        )
    resp = requests.get(
        f"{self.API_BASE}/v1/transcriptions/{transcription_id}",
        headers=self.headers,
    )
    resp.raise_for_status()
    status_data = resp.json()
    if status_data["status"] == "completed":
        break
    if status_data["status"] == "error":
        raise RuntimeError(
            f"Soniox transcription failed: "
            f"{status_data.get('error_message', 'unknown')}"
        )
    time.sleep(2)
```

**검증**: `python3 -c "import ast; ast.parse(open('core/pipeline/p01_stt.py').read()); print('OK')"`

---

## T3: ProductClaim Literal 타입 + validator 폴백

**파일**: `core/schemas/pipeline.py`

**변경 위치**: `ProductClaim` 클래스 (현재 약 라인 200~215)

**현재 코드**:
```python
class ProductClaim(BaseModel):
    """소구 포인트 모델"""
    type: str = Field(description="소구 타입 (composition/function/experience/trust/value/comparison)")
    text: str = Field(default="", description="소구 내용")
    confidence: float = Field(default=1.0, description="신뢰도 (0~1)")
    sub_type: str | None = Field(default=None, description="세부 소구 타입")
    claim: str | None = Field(default=None, description="소구 주장 (text 대체)")
    evidence: str | None = Field(default=None, description="근거/증거")
    objectivity: str | None = Field(default=None, description="fact/function/experience")
    strategy: str | None = Field(default=None, description="설득 전략 (experience_shift/loss_aversion/...)")
    level: str | None = Field(default=None, description="소구 구체성 (category/product/proof/offer/urgency)")
    appeal_direction: str | None = Field(default=None, description="소구 프레이밍 (advantage/differentiation/risk_removal/...)")
```

**수정 코드**:
```python
from typing import Literal
from pydantic import field_validator

# ProductClaim 허용 값 (P07 프롬프트와 일치)
CLAIM_TYPE_VALUES = ("composition", "function", "experience", "trust", "value", "comparison", "emotion")
CLAIM_LEVEL_VALUES = ("category", "product", "proof", "offer", "urgency")
APPEAL_DIRECTION_VALUES = ("advantage", "differentiation", "risk_removal", "authority", "specific_result", "experience", "urgency_trigger", "value_deal", "spec", "social_validation")
OBJECTIVITY_VALUES = ("fact", "function", "experience")
STRATEGY_VALUES = ("experience_shift", "loss_aversion", "info_preempt", "social_evidence", "price_anchor")


class ProductClaim(BaseModel):
    """소구 포인트 모델"""
    type: str = Field(description="소구 타입 (composition/function/experience/trust/value/comparison/emotion)")
    text: str = Field(default="", description="소구 내용")
    confidence: float = Field(default=1.0, description="신뢰도 (0~1)")
    sub_type: str | None = Field(default=None, description="세부 소구 타입")
    claim: str | None = Field(default=None, description="소구 주장 (text 대체)")
    evidence: str | None = Field(default=None, description="근거/증거")
    objectivity: str | None = Field(default=None, description="fact/function/experience")
    strategy: str | None = Field(default=None, description="설득 전략")
    level: str | None = Field(default=None, description="소구 구체성")
    appeal_direction: str | None = Field(default=None, description="소구 프레이밍")

    @field_validator("type", mode="before")
    @classmethod
    def validate_type(cls, v):
        if isinstance(v, str) and v.lower() in CLAIM_TYPE_VALUES:
            return v.lower()
        return v  # type은 필수라 None 불가 — 원본 유지하되 DB에서 분석 가능

    @field_validator("level", "objectivity", "strategy", "appeal_direction", mode="before")
    @classmethod
    def validate_enum_fields(cls, v, info):
        if v is None:
            return None
        v_lower = v.lower() if isinstance(v, str) else v
        allowed = {
            "level": CLAIM_LEVEL_VALUES,
            "objectivity": OBJECTIVITY_VALUES,
            "strategy": STRATEGY_VALUES,
            "appeal_direction": APPEAL_DIRECTION_VALUES,
        }
        if v_lower not in allowed.get(info.field_name, ()):
            return None  # 잘못된 값 → None 폴백
        return v_lower
```

**주의사항**:
- `type` 필드는 `str` 유지 (필수 필드라 None 불가, LLM이 새 값을 만들 수 있어 Literal 강제 안 함)
- 나머지 Optional 필드는 잘못된 값 → None 폴백
- `from typing import Literal`은 file 상단 import에 추가 (이미 있으면 무시)
- `from pydantic import field_validator`를 import에 추가 (기존 `from pydantic import BaseModel, Field` 라인에 병합)

**검증**:
```bash
python3 -c "
from core.schemas.pipeline import ProductClaim
# 정상값
pc = ProductClaim(type='function', level='category', appeal_direction='advantage')
assert pc.level == 'category'
# 잘못된 값 → None 폴백
pc2 = ProductClaim(type='function', level='WRONG', appeal_direction='invalid')
assert pc2.level is None
assert pc2.appeal_direction is None
# 대소문자 정규화
pc3 = ProductClaim(type='FUNCTION', level='Category')
assert pc3.type == 'function'
assert pc3.level == 'category'
print('T3 OK')
"
```

---

## T4: RecipeScene transition_intent 필드 추가 + P12 매핑

**파일 1**: `core/schemas/recipe.py`

**변경 위치**: `RecipeScene` 클래스 (현재 약 라인 115~130)

**추가할 필드** (description 다음 줄에):
```python
    transition_intent: str | None = Field(default=None, description="이전 씬에서 전환 이유 (P_SCENE)")
```

**파일 2**: `core/pipeline/p12_build.py`

**변경 위치**: `run()` 함수 내 `# ── P_SCENE 결과 통합 (R87) ──` 블록 (현재 약 라인 890~900)

**현재 코드**:
```python
        # ── P_SCENE 결과 통합 (R87) ──
        if p_scene_output:
            for scene_analysis in p_scene_output.scenes:
                for scene in recipe.scenes:
                    if scene.scene_id == scene_analysis.scene_id:
                        scene.style = scene_analysis.style
                        scene.role = scene_analysis.role
                        scene.description = scene_analysis.description
                        break
```

**수정 코드**:
```python
        # ── P_SCENE 결과 통합 (R87) ──
        if p_scene_output:
            for scene_analysis in p_scene_output.scenes:
                for scene in recipe.scenes:
                    if scene.scene_id == scene_analysis.scene_id:
                        scene.style = scene_analysis.style
                        scene.role = scene_analysis.role
                        scene.description = scene_analysis.description
                        scene.transition_intent = scene_analysis.transition_intent
                        break
```

**검증**:
```bash
python3 -c "
from core.schemas.recipe import RecipeScene, RecipeProduction
from core.schemas.enums import ShotType, TextUsage
s = RecipeScene(
    scene_id=0, time_range=[0,3], duration=3.0,
    production=RecipeProduction(dominant_shot_type=ShotType.MEDIUM, text_usage=TextUsage.NONE),
    transition_intent='제품 소개에서 사용 후기로 전환'
)
assert s.transition_intent == '제품 소개에서 사용 후기로 전환'
d = s.model_dump()
assert 'transition_intent' in d
print('T4 OK')
"
```

---

## T5: normalized.py claim 필드 안전망

**파일**: `backend/app/services/normalized.py`

**변경 위치 1**: `_save_normalized_data()` 내 block_analyses claims 루프 (라인 94)

**현재 코드**:
```python
                "claim": c.get("claim", ""),
```

**수정 코드**:
```python
                "claim": c.get("claim") or c.get("text", ""),
```

**변경 위치 2**: 기존 claims fallback 루프 (라인 112) — 동일 패턴 적용

**현재 코드**:
```python
                "claim": c.get("claim", ""),
```

**수정 코드**:
```python
                "claim": c.get("claim") or c.get("text", ""),
```

**검증**:
```bash
python3 -c "
# claim 필드가 없고 text만 있는 경우
c = {'text': '비타민C 1000mg 함유', 'type': 'composition'}
result = c.get('claim') or c.get('text', '')
assert result == '비타민C 1000mg 함유'

# claim 필드가 있는 경우 (기존 동작 유지)
c2 = {'claim': '피부 개선 효과', 'text': '', 'type': 'function'}
result2 = c2.get('claim') or c2.get('text', '')
assert result2 == '피부 개선 효과'

# 둘 다 빈 경우
c3 = {'type': 'trust'}
result3 = c3.get('claim') or c3.get('text', '')
assert result3 == ''

print('T5 OK')
"
```

---

## T6: evaluation 전체 JSON DB 저장

**파일**: `backend/app/services/normalized.py`

**변경 위치**: `_save_analysis_summary()` 함수 내 `row = {` 딕셔너리 (라인 ~165~200)

**현재**: `core_persuasion`만 evaluation에서 추출

**추가할 필드** (row 딕셔너리 `core_persuasion` 라인 뒤에):
```python
        "evaluation_json": json.dumps(evaluation, ensure_ascii=False) if evaluation else None,
```

**주의사항**:
- `analysis_summary` 테이블에 `evaluation_json` 컬럼이 필요 (JSONB 또는 TEXT)
- Migration SQL도 작성해야 함

**Migration SQL** (파일: `backend/migrations/R90_evaluation_json.sql`):
```sql
-- R90: evaluation 전체 JSON을 analysis_summary에 저장
ALTER TABLE analysis_summary
ADD COLUMN IF NOT EXISTS evaluation_json JSONB DEFAULT NULL;

COMMENT ON COLUMN analysis_summary.evaluation_json IS 'P13 evaluation 전체 JSON (summary, strengths, improvements, block_evaluations, core_persuasion, positioning)';
```

**검증**: migration SQL 실행 후, 분석 1건 실행 → `analysis_summary.evaluation_json`이 채워지는지 확인

---

## 전체 검증 (모든 Task 완료 후)

```bash
# 1. 문법 검증
python3 -c "import ast, pathlib; [ast.parse(p.read_text()) for p in pathlib.Path('core').rglob('*.py') if '__pycache__' not in str(p)]; print('core OK')"
python3 -c "import ast, pathlib; [ast.parse(p.read_text()) for p in pathlib.Path('backend/app').rglob('*.py') if '__pycache__' not in str(p)]; print('backend OK')"

# 2. Import 검증
python3 -c "from core.schemas.pipeline import ProductClaim; from core.schemas.recipe import RecipeScene, RecipeJSON; print('imports OK')"

# 3. ProductClaim validator 검증
python3 -c "
from core.schemas.pipeline import ProductClaim
pc = ProductClaim(type='invalid', level='WRONG', appeal_direction='bad')
assert pc.level is None
assert pc.appeal_direction is None
print('validator OK')
"
```

---

## 커밋 메시지
```
R90: pipeline hardening — timeout, type safety, data integrity

- T1: gemini_utils upload_video polling timeout (5min max)
- T2: p01_stt Soniox polling timeout (3min max)
- T3: ProductClaim field_validator with fallback to None
- T4: RecipeScene.transition_intent + P12 mapping
- T5: normalized.py claim field fallback (claim or text)
- T6: evaluation_json column in analysis_summary
```
