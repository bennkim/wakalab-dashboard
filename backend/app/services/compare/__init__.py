"""Compare service — 비교 분석 (소구점 매칭 + AI 코칭).

모든 공개 API를 re-export하여 기존 import 경로 호환 유지:
  from app.services.compare import build_structure_comparison, ...
"""

# DB 조회
from app.services.compare.db import (
    resolve_result_ids,
    fetch_content_dna_rows,
    fetch_recipe_claims,
)

# 구조 비교 + 유틸
from app.services.compare.structure import (
    build_structure_comparison,
    build_structure_comparison_v2,
    build_appeal_comparison,
)

# Gemini AI 호출
from app.services.compare.ai import (
    match_claims_via_gemini,
    generate_coaching_via_gemini,
    generate_cross_insights,
)

# 레시피 추출 + 저장
from app.services.compare.report import (
    extract_recipe_summary,
    save_comparison_report,
)

__all__ = [
    "resolve_result_ids",
    "fetch_content_dna_rows",
    "fetch_recipe_claims",
    "build_structure_comparison",
    "build_structure_comparison_v2",
    "build_appeal_comparison",
    "match_claims_via_gemini",
    "generate_coaching_via_gemini",
    "generate_cross_insights",
    "extract_recipe_summary",
    "save_comparison_report",
]
