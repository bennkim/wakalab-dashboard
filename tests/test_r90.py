"""R90 Pipeline Hardening — 단계별 검증 테스트.

Usage:
    cd /path/to/wakain
    source .secrets/dev.env  (또는 export 필요 환경변수)
    python -m pytest tests/test_r90.py -v
"""

import json
import pytest
import sys
from pathlib import Path

# 프로젝트 루트를 path에 추가
PROJECT_ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(PROJECT_ROOT))


# ── T1: gemini_utils 타임아웃 ──────────────────────────────────────────────

class TestT1GeminiTimeout:
    def test_upload_video_has_timeout(self):
        """upload_video 함수에 MAX_POLL_ATTEMPTS가 있는지 확인."""
        source = (PROJECT_ROOT / "core" / "gemini_utils.py").read_text()
        assert "MAX_POLL_ATTEMPTS" in source, "MAX_POLL_ATTEMPTS 상수가 없습니다"
        assert "poll_count" in source or "poll_count" in source, "poll 카운터가 없습니다"

    def test_syntax(self):
        """문법 검증."""
        import ast
        source = (PROJECT_ROOT / "core" / "gemini_utils.py").read_text()
        ast.parse(source)


# ── T2: p01_stt 타임아웃 ──────────────────────────────────────────────────

class TestT2SttTimeout:
    def test_stt_has_timeout(self):
        """Soniox 폴링에 MAX_POLL_ATTEMPTS가 있는지 확인."""
        source = (PROJECT_ROOT / "core" / "pipeline" / "p01_stt.py").read_text()
        assert "MAX_POLL_ATTEMPTS" in source, "MAX_POLL_ATTEMPTS 상수가 없습니다"

    def test_syntax(self):
        import ast
        source = (PROJECT_ROOT / "core" / "pipeline" / "p01_stt.py").read_text()
        ast.parse(source)


# ── T3: ProductClaim validator ─────────────────────────────────────────────

class TestT3ProductClaimValidator:
    def test_valid_values(self):
        from core.schemas.pipeline import ProductClaim
        pc = ProductClaim(type="function", level="category", appeal_direction="advantage")
        assert pc.level == "category"
        assert pc.appeal_direction == "advantage"

    def test_invalid_values_fallback_to_none(self):
        from core.schemas.pipeline import ProductClaim
        pc = ProductClaim(type="function", level="WRONG", appeal_direction="invalid")
        assert pc.level is None, f"Expected None, got {pc.level}"
        assert pc.appeal_direction is None, f"Expected None, got {pc.appeal_direction}"

    def test_case_normalization(self):
        from core.schemas.pipeline import ProductClaim
        pc = ProductClaim(type="FUNCTION", level="Category", appeal_direction="Advantage")
        assert pc.type == "function"
        assert pc.level == "category"
        assert pc.appeal_direction == "advantage"

    def test_none_values_preserved(self):
        from core.schemas.pipeline import ProductClaim
        pc = ProductClaim(type="composition")
        assert pc.level is None
        assert pc.appeal_direction is None
        assert pc.strategy is None

    def test_all_valid_types(self):
        from core.schemas.pipeline import ProductClaim, CLAIM_TYPE_VALUES
        for t in CLAIM_TYPE_VALUES:
            pc = ProductClaim(type=t)
            assert pc.type == t

    def test_all_valid_levels(self):
        from core.schemas.pipeline import ProductClaim, CLAIM_LEVEL_VALUES
        for lv in CLAIM_LEVEL_VALUES:
            pc = ProductClaim(type="function", level=lv)
            assert pc.level == lv


# ── T4: RecipeScene transition_intent ──────────────────────────────────────

class TestT4TransitionIntent:
    def test_field_exists(self):
        from core.schemas.recipe import RecipeScene
        fields = RecipeScene.model_fields
        assert "transition_intent" in fields, "transition_intent 필드가 RecipeScene에 없습니다"

    def test_field_value(self):
        from core.schemas.recipe import RecipeScene, RecipeProduction
        from core.schemas.enums import ShotType, TextUsage
        s = RecipeScene(
            scene_id=0, time_range=[0, 3], duration=3.0,
            production=RecipeProduction(dominant_shot_type=ShotType.MEDIUM, text_usage=TextUsage.NONE),
            transition_intent="제품 소개에서 사용 후기로 전환",
        )
        assert s.transition_intent == "제품 소개에서 사용 후기로 전환"

    def test_default_none(self):
        from core.schemas.recipe import RecipeScene, RecipeProduction
        from core.schemas.enums import ShotType, TextUsage
        s = RecipeScene(
            scene_id=0, time_range=[0, 3], duration=3.0,
            production=RecipeProduction(dominant_shot_type=ShotType.MEDIUM, text_usage=TextUsage.NONE),
        )
        assert s.transition_intent is None

    def test_serialization(self):
        from core.schemas.recipe import RecipeScene, RecipeProduction
        from core.schemas.enums import ShotType, TextUsage
        s = RecipeScene(
            scene_id=0, time_range=[0, 3], duration=3.0,
            production=RecipeProduction(dominant_shot_type=ShotType.MEDIUM, text_usage=TextUsage.NONE),
            transition_intent="test",
        )
        d = s.model_dump()
        assert "transition_intent" in d
        assert d["transition_intent"] == "test"


# ── T5: normalized.py claim 필드 ───────────────────────────────────────────

class TestT5ClaimFieldSafety:
    def test_claim_field_present(self):
        """normalized.py에 claim or text 패턴이 있는지 확인."""
        source = (PROJECT_ROOT / "backend" / "app" / "services" / "normalized.py").read_text()
        # claim or text 패턴 존재 확인
        assert 'c.get("claim") or c.get("text"' in source, \
            "claim or text 폴백 패턴이 없습니다"

    def test_claim_fallback_logic(self):
        """text만 있는 경우 claim으로 추출되는지."""
        c = {"text": "비타민C 1000mg", "type": "composition"}
        result = c.get("claim") or c.get("text", "")
        assert result == "비타민C 1000mg"

    def test_claim_priority(self):
        """claim과 text 둘 다 있으면 claim 우선."""
        c = {"claim": "피부 개선", "text": "비타민", "type": "function"}
        result = c.get("claim") or c.get("text", "")
        assert result == "피부 개선"


# ── T6: evaluation_json 컬럼 ───────────────────────────────────────────────

class TestT6EvaluationJson:
    def test_migration_file_exists(self):
        """migration SQL 파일이 존재하는지."""
        migrations = list((PROJECT_ROOT / "backend" / "migrations").glob("*evaluation*"))
        assert len(migrations) > 0, "evaluation migration SQL 파일이 없습니다"

    def test_normalized_has_evaluation_json(self):
        """normalized.py에 evaluation_json 필드가 있는지."""
        source = (PROJECT_ROOT / "backend" / "app" / "services" / "normalized.py").read_text()
        assert "evaluation_json" in source, "evaluation_json 필드가 normalized.py에 없습니다"


# ── 전체 Import 검증 ──────────────────────────────────────────────────────

class TestImports:
    def test_core_schemas(self):
        from core.schemas.pipeline import ProductClaim, HookJudgment, SceneAnalysisOutput
        from core.schemas.recipe import RecipeScene, RecipeJSON, HookFacts

    def test_core_pipeline(self):
        import ast
        for p in (PROJECT_ROOT / "core" / "pipeline").rglob("*.py"):
            if "__pycache__" not in str(p):
                ast.parse(p.read_text())

    def test_backend(self):
        import ast
        for p in (PROJECT_ROOT / "backend" / "app").rglob("*.py"):
            if "__pycache__" not in str(p):
                ast.parse(p.read_text())
