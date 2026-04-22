"""Compare AI — Gemini AI 호출 함수들."""

import json
import logging
import sys
from pathlib import Path
from typing import Any

# core/ 패키지 접근을 위한 경로 추가 (backend 밖의 core 모듈)
_PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent.parent.parent
if str(_PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(_PROJECT_ROOT))

from core.gemini_utils import make_client as _make_gemini_client

logger = logging.getLogger(__name__)

_LANG_NAMES = {"ko": "한국어", "en": "English", "ja": "日本語"}


def _has_claim_groups(claims_by_video: dict[str, list[dict]]) -> bool:
    """하나라도 claim_groups 기반 데이터가 있으면 True."""
    for claims in claims_by_video.values():
        if claims and claims[0].get("_from_group"):
            return True
    return False


def _parse_gemini_json(text: str) -> dict | None:
    """Gemini 응답에서 JSON 파싱. ```json 래핑 제거."""
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return None


def match_claims_via_gemini(
    claims_by_video: dict[str, list[dict]],
    video_labels: list[str],
    language: str = "ko",
) -> dict:
    """Gemini로 소구점 매칭. claims_by_video: {result_id: claims[]}.

    claim_groups 기반이면 core_message 단위로 그룹 비교,
    아니면 기존 개별 claims 비교.
    """
    use_groups = _has_claim_groups(claims_by_video)

    # 프롬프트용 데이터 준비
    claims_prompt_parts = []
    for label, (rid, claims) in zip(video_labels, claims_by_video.items()):
        if use_groups:
            claims_text = json.dumps(
                [{"core_message": c.get("claim", ""), "mention_count": c.get("mention_count", 0)} for c in claims],
                ensure_ascii=False,
            )
        else:
            claims_text = json.dumps(
                [{"claim": c.get("claim", ""), "type": c.get("type", ""), "time_range": c.get("time_range"), "strategy": c.get("strategy", "")} for c in claims],
                ensure_ascii=False,
            )
        claims_prompt_parts.append(f"영상 {label} (id: {rid}):\n{claims_text}")

    lang_name = _LANG_NAMES.get(language, language)

    if use_groups:
        prompt = f"""Below are claim groups (core_message) from {len(video_labels)} videos.
Compare the core messages and match claims with similar intent.
Example: Video A's 'exceptional value' vs Video B's 'premium quality'
mention_count is how many times the claim was repeated in the video.
Unmatched claims go to "unique_claims".

ALL text output (theme, etc.) MUST be in {lang_name}.

{chr(10).join(claims_prompt_parts)}

Output format (JSON only, no explanation):
{{
  "matched_groups": [
    {{
      "theme": "group theme (in {lang_name})",
      "claims": [
        {{"video": "A", "result_id": "...", "core_message": "...", "mention_count": 0}}
      ]
    }}
  ],
  "unique_claims": [
    {{"video": "A", "result_id": "...", "core_message": "...", "mention_count": 0}}
  ]
}}"""
    else:
        prompt = f"""Below are claims from {len(video_labels)} videos.
Group claims with similar topics/intent together.
Unmatched claims go to "unique_claims".

ALL text output (theme, etc.) MUST be in {lang_name}.

{chr(10).join(claims_prompt_parts)}

Output format (JSON only, no explanation):
{{
  "matched_groups": [
    {{
      "theme": "group theme (in {lang_name})",
      "claims": [
        {{"video": "A", "result_id": "...", "claim": "...", "type": "...", "time_range": [0,0], "strategy": "..."}}
      ]
    }}
  ],
  "unique_claims": [
    {{"video": "A", "result_id": "...", "claim": "...", "type": "...", "time_range": [0,0]}}
  ]
}}"""

    client = _make_gemini_client()
    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
    )
    text = (response.text or "").strip()

    # JSON 파싱 (```json 래핑 제거)
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()

    try:
        parsed = json.loads(text)
        if isinstance(parsed, list):
            return {"matched_groups": parsed, "unique_claims": []}
        return parsed
    except json.JSONDecodeError:
        logger.warning("claim_matching JSON parse failed: %s", text[:200])
        return {"matched_groups": [], "unique_claims": [], "raw": text}


def generate_coaching_via_gemini(
    scenario: str,
    base_result_id: str | None,
    dna_rows: list[dict],
    claim_matching: dict,
    video_labels: list[str],
    result_ids: list[str],
    language: str = "ko",
) -> dict:
    """Gemini로 AI 코칭 생성."""
    # DNA 요약
    id_to_row = {r["result_id"]: r for r in dna_rows}
    summaries = []
    for label, rid in zip(video_labels, result_ids):
        row = id_to_row.get(rid, {})
        appeal = row.get("appeal_distribution")
        if isinstance(appeal, str):
            try:
                appeal = json.loads(appeal)
            except (json.JSONDecodeError, TypeError):
                pass
        summary = {
            "label": label,
            "result_id": rid,
            "category": row.get("category"),
            "platform": row.get("platform"),
            "duration": row.get("duration"),
            "block_sequence": row.get("block_sequence"),
            "appeal_distribution": appeal,
            "hook_type": row.get("hook_type"),
            "hook_strength": row.get("hook_strength"),
            "first_3s_dynamics": row.get("first_3s_dynamics"),
            "dynamics_avg": row.get("dynamics_avg"),
            "cut_count": row.get("cut_count"),
            "cut_avg_duration": row.get("cut_avg_duration"),
        }
        summaries.append(summary)

    base_label = None
    if scenario == "A" and base_result_id:
        for label, rid in zip(video_labels, result_ids):
            if rid == base_result_id:
                base_label = label
                break

    lang_name = _LANG_NAMES.get(language, language)

    scenario_desc = (
        f'Scenario A: Improve base video "{base_label}". Direction: "Change this to match the others."'
        if scenario == "A"
        else 'Scenario B: Pattern extraction. Direction: "What common patterns do these videos share, and why are they effective?"'
    )

    prompt = f"""You are a short-form video structure expert.

ALL output text MUST be in {lang_name}.

[Scenario]
{scenario_desc}

[Analysis Data]
{json.dumps(summaries, ensure_ascii=False, indent=2)}

[Claim Matching Results]
{json.dumps(claim_matching, ensure_ascii=False, indent=2)}

[Coaching Rules]
1. No generalities. Only facts found in these videos' data.
2. Include quantitative evidence (numbers, ratios, differences) in every suggestion.
3. Include time ranges when possible.
4. Maximum 3 key suggestions. Quality over quantity.

Output format (JSON only, no explanation):
{{
  "title": "coaching title (in {lang_name})",
  "items": [
    {{
      "topic": "item title",
      "current": "current state (data-based)",
      "suggestion": "suggestion",
      "evidence": "quantitative evidence"
    }}
  ],
  "pattern_summary": "common pattern summary (scenario B only)"
}}"""

    client = _make_gemini_client()
    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
    )
    text = (response.text or "").strip()

    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()

    try:
        parsed = json.loads(text)
        # Gemini가 list 반환하면 dict로 래핑
        if isinstance(parsed, list):
            return {"title": "AI 코칭", "items": parsed}
        return parsed
    except json.JSONDecodeError:
        logger.warning("coaching JSON parse failed: %s", text[:200])
        return {"title": "AI 코칭", "items": [], "raw": text}


def generate_cross_insights(
    recipe_jsons: list[dict],
    job_ids: list[str],
    mode: str,
    target_job_id: str | None = None,
    language: str = "ko",
) -> dict[str, Any]:
    """크로스 인사이트 생성 — Gemini 호출로 summary + insights + appeal_strategy_summary 생성."""
    from app.services.compare.report import extract_recipe_summary, _extract_script_text

    empty_result: dict[str, Any] = {
        "summary": {"headline": "", "description": ""},
        "insights": {"commonalities": [], "differences": []},
        "appeal_strategy_summary": None,
    }

    if not recipe_jsons or len(recipe_jsons) < 2:
        return empty_result

    lang_name = _LANG_NAMES.get(language, language)

    # 요약본 추출
    video_labels = [chr(65 + i) for i in range(len(recipe_jsons))]
    summaries_parts: list[str] = []
    target_label: str | None = None
    target_name: str | None = None

    for label, rj, jid in zip(video_labels, recipe_jsons, job_ids):
        s = extract_recipe_summary(rj)
        script_text = _extract_script_text(rj)

        part = f"Video {label} (job_id: {jid}):\n{json.dumps(s, ensure_ascii=False, indent=2)}"
        if script_text:
            part += f"\n\n[Script {label}]\n{script_text}"
            logger.info("[CROSS] Script 추가 | video=%s, script_length=%d자", label, len(script_text))
        summaries_parts.append(part)
        if jid == target_job_id:
            target_label = label
            target_name = s.get("identity", {}).get("name") or label

    video_data_text = "\n\n".join(summaries_parts)

    # 모드별 프롬프트 구성
    if mode == "benchmark" and target_job_id:
        prompt = f"""You are a short-form marketing video analysis expert.

Below are analysis results (RecipeJSON summaries) of {len(recipe_jsons)} short-form marketing videos.

{video_data_text}

[INSTRUCTION]
Analyze the **differences** to help improve Video {target_label} ("{target_name}").

Target video (to improve): Video {target_label}
Comparison video(s): the rest

Output the following JSON:
{{
  "summary": {{
    "headline": "One-sentence summary of what [{target_name}] needs to improve (MUST include the product name '{target_name}')",
    "description": "2-3 sentence detailed summary"
  }},
  "insights": {{
    "differences": [
      {{
        "title": "Difference title",
        "finding": "Target video does ___ while comparison video does ___",
        "implication": "To improve, target video should consider ___",
        "evidence": "Specific numerical evidence",
        "category": "hook | structure | appeal | style | rhythm | engagement",
        "related_videos": ["job_id1", "job_id2"]
      }}
    ],
    "commonalities": [
      {{
        "title": "Strength to maintain",
        "finding": "Current state",
        "implication": "Why this is worth keeping",
        "evidence": "Specific numerical evidence",
        "category": "hook | structure | appeal | style | rhythm | engagement",
        "related_videos": ["job_id1", "job_id2"]
      }}
    ]
  }},
  "appeal_strategy_summary": "One-sentence comparison of appeal strategies"
}}

[RULES]
- Output 3-5 differences (improvement opportunities).
- Output 2-3 commonalities (strengths to maintain).
- implication MUST include specific improvement directions.
- headline MUST include the target video's product name '{target_name}'.
- evidence MUST include concrete numbers from the data.
- related_videos MUST use actual job_id values from above.
- ALL output text MUST be in {lang_name}. This includes title, finding, implication, evidence, headline, description, and appeal_strategy_summary.
- Do NOT use raw field names (e.g. product_exposure_pct, hook_strength, claims_summary) in output. Translate them to natural {lang_name} expressions (e.g. "제품 노출 비중 90%", "강한 훅", "소구 비율").
- evidence should describe numbers in natural language, not dump raw JSON paths.
- Each video includes its STT script transcript ([Script A], [Script B], ...). Use the script to verify whether numerical differences in the analysis reflect actual content differences or are artifacts of analysis variance.
- If two videos have very similar scripts but different analysis numbers, prioritize the script content and report them as "similar strategy" rather than highlighting numerical differences as meaningful.
- Output ONLY valid JSON, no explanation."""
    else:
        prompt = f"""You are a short-form marketing video analysis expert.

Below are analysis results (RecipeJSON summaries) of {len(recipe_jsons)} short-form marketing videos.

{video_data_text}

[INSTRUCTION]
Analyze the **common success patterns** across these videos.

Output the following JSON:
{{
  "summary": {{
    "headline": "One-sentence summary of the common success formula",
    "description": "2-3 sentence detailed summary"
  }},
  "insights": {{
    "commonalities": [
      {{
        "title": "Common pattern title",
        "finding": "Current state / discovery",
        "implication": "Why this is effective and how to leverage it",
        "evidence": "Specific numerical evidence",
        "category": "hook | structure | appeal | style | rhythm | engagement",
        "related_videos": ["job_id1", "job_id2"]
      }}
    ],
    "differences": [
      {{
        "title": "Notable difference",
        "finding": "Current state",
        "implication": "Significance of this difference",
        "evidence": "Specific numerical evidence",
        "category": "hook | structure | appeal | style | rhythm | engagement",
        "related_videos": ["job_id1", "job_id2"]
      }}
    ]
  }},
  "appeal_strategy_summary": "One-sentence comparison of appeal strategies"
}}

[RULES]
- Output 3-5 commonalities (key patterns only).
- Output 2-3 differences (notable differences for reference).
- headline MUST be a single sentence.
- evidence MUST include concrete numbers from the data.
- related_videos MUST use actual job_id values from above.
- ALL output text MUST be in {lang_name}. This includes title, finding, implication, evidence, headline, description, and appeal_strategy_summary.
- Do NOT use raw field names (e.g. product_exposure_pct, hook_strength, claims_summary) in output. Translate them to natural {lang_name} expressions (e.g. "제품 노출 비중 90%", "강한 훅", "소구 비율").
- evidence should describe numbers in natural language, not dump raw JSON paths.
- Each video includes its STT script transcript ([Script A], [Script B], ...). Use the script to verify whether numerical differences in the analysis reflect actual content differences or are artifacts of analysis variance.
- If two videos have very similar scripts but different analysis numbers, prioritize the script content and report them as "similar strategy" rather than highlighting numerical differences as meaningful.
- Output ONLY valid JSON, no explanation."""

    try:
        logger.info("[CROSS] Gemini 호출 시작 | mode=%s, target_job_id=%s, video_count=%d", mode, target_job_id, len(recipe_jsons))

        client = _make_gemini_client()
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )
        text = (response.text or "").strip()

        logger.info("[CROSS] Gemini 응답 수신 | length=%d, has_summary=%s, has_insights=%s",
                     len(text), "'summary'" in text[:300], "'insights'" in text[:500])
        logger.debug("[CROSS] Gemini 응답 원문: %s", text[:1000])

        parsed = _parse_gemini_json(text)
        if parsed is None:
            logger.error("[CROSS] JSON 파싱 실패 | response_preview=%s", text[:300])
            return empty_result

        # 구조 검증 + fallback
        summary = parsed.get("summary", {"headline": "", "description": ""})
        insights = parsed.get("insights", {"commonalities": [], "differences": []})

        logger.info("[CROSS] JSON 파싱 성공 | headline=%s, commonalities=%d, differences=%d",
                     (summary.get("headline") or "")[:50],
                     len(insights.get("commonalities", [])),
                     len(insights.get("differences", [])))

        result: dict[str, Any] = {
            "summary": summary,
            "insights": insights,
            "appeal_strategy_summary": parsed.get("appeal_strategy_summary"),
        }

        # token usage 정보 추출 (가능하면)
        usage = getattr(response, "usage_metadata", None)
        if usage:
            result["_token_usage"] = {
                "input": getattr(usage, "prompt_token_count", 0),
                "output": getattr(usage, "candidates_token_count", 0),
            }

        return result

    except Exception as e:
        logger.error("generate_cross_insights failed: %s", e)
        return empty_result
