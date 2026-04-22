"""제작가이드 대본 생성 비동기 워커."""

import logging
import sys
from datetime import datetime, timezone
from pathlib import Path

from app.services.storage import _supabase
from app.services.quota import increment_quota

# core/ 패키지 접근을 위한 경로 추가 (backend 밖의 core 모듈)
_PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent.parent
if str(_PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(_PROJECT_ROOT))

from core.gemini_utils import make_client as _make_gemini_client

logger = logging.getLogger(__name__)

_LANG_INSTRUCTIONS = {
    "ko": "자연스러운 한국어 구어체로 작성",
    "en": "Write in natural, conversational English",
    "ja": "自然な日本語の口語体で作成してください",
}

_LANG_NAMES = {"ko": "한국어", "en": "English", "ja": "日本語"}


def run_guide(job_id: str, user_id: str, language: str = "ko") -> None:
    """대본 생성 실행 + 결과 저장."""
    sb = _supabase()
    try:
        # job 정보 조회
        job_row = (
            sb.table("guide_jobs")
            .select("result_id, language")
            .eq("id", job_id)
            .single()
            .execute()
        )
        if not job_row.data:
            raise ValueError(f"guide_jobs row not found: {job_id}")

        result_id = job_row.data["result_id"]
        language = job_row.data.get("language") or language or "ko"

        sb.table("guide_jobs").update({
            "status": "processing",
            "started_at": datetime.now(timezone.utc).isoformat(),
        }).eq("id", job_id).execute()

        # recipe_json 조회
        resp = (
            sb.table("results")
            .select("recipe_json")
            .eq("job_id", result_id)
            .single()
            .execute()
        )
        if not resp.data or not resp.data.get("recipe_json"):
            raise ValueError("분석 결과를 찾을 수 없습니다")

        recipe = resp.data["recipe_json"]

        # 데이터 추출
        identity = recipe.get("identity", {})
        product = recipe.get("product", {})
        script = recipe.get("script", {})
        evaluation = recipe.get("evaluation") or {}

        # blocks 요약
        blocks_text = ""
        for i, block in enumerate(script.get("blocks", []), 1):
            tr = block.get("time_range", [0, 0])
            blocks_text += (
                f"{i}. [{tr[0]}-{tr[1]}s] "
                f"{block.get('block', '')}: {block.get('text', '')[:80]}\n"
            )

        # claims 나열
        claims_text = ""
        claim_groups = product.get("claim_groups")
        if claim_groups:
            for g in claim_groups:
                core = g.get("core_message", "")
                count = g.get("mention_count", 0)
                claims_text += f"- '{core}' (mentioned {count}x)\n"
        else:
            for claim in product.get("claims", []):
                claims_text += f"- {claim.get('claim', '')} ({claim.get('type', '')})\n"

        # improvements 나열
        improvements_text = ""
        for imp in evaluation.get("improvements", []):
            improvements_text += (
                f"- Current: {imp.get('fact', '')}\n"
                f"  Suggestion: {imp.get('suggestion', '')}\n"
            )

        lang_name = _LANG_NAMES.get(language, language)
        lang_instruction = _LANG_INSTRUCTIONS.get(language, _LANG_INSTRUCTIONS["en"])

        # 프롬프트 구성
        prompt = f"""Based on the video analysis data below, write a short-form script draft with a similar structure.

ALL output MUST be in {lang_name}.

## Video Info
- Category: {identity.get('category_ko', identity.get('category', ''))}
- Product: {identity.get('name', '')}
- Brand: {identity.get('brand', '')}

## Current Script Structure (block order)
{blocks_text}

## Claims / Selling Points
{claims_text}

## Coaching Improvements
{improvements_text}

## Instructions
1. Maintain the structure above but incorporate coaching improvements
2. Write each block separately (hook, benefit, proof, cta, etc.)
3. Include time allocation (e.g., [0-3s] Hook)
4. {lang_instruction}"""

        # Gemini 호출
        client = _make_gemini_client()
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )
        script_text = response.text or ""

        increment_quota(user_id, "script")

        # 활동 로그
        try:
            sb.table("user_activity_logs").insert({
                "user_id": user_id,
                "action": "script_generate",
                "metadata": {"result_id": result_id},
            }).execute()
        except Exception:
            pass

        sb.table("guide_jobs").update({
            "status": "completed",
            "result": {"script": script_text},
            "completed_at": datetime.now(timezone.utc).isoformat(),
        }).eq("id", job_id).execute()

    except Exception as e:
        logger.error("run_guide failed: %s", e)
        sb.table("guide_jobs").update({
            "status": "failed",
            "error_message": str(e)[:500],
            "completed_at": datetime.now(timezone.utc).isoformat(),
        }).eq("id", job_id).execute()
        raise
