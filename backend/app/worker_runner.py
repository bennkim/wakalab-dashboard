"""Detached worker runner — uvicorn --reload와 무관하게 분석 작업 실행.

queue.py의 로컬 fallback에서 `subprocess.Popen(..., start_new_session=True)`로 호출.
부모(uvicorn)가 reload 또는 종료되어도 워커는 끝까지 진행됨.

사용법: python -m app.worker_runner <job_type> <job_id> [payload_json]
"""

from __future__ import annotations

import json
import logging
import sys

logger = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")


def main() -> None:
    if len(sys.argv) < 3:
        print("Usage: python -m app.worker_runner <job_type> <job_id> [payload_json]", file=sys.stderr)
        sys.exit(2)

    job_type = sys.argv[1]
    job_id = sys.argv[2]
    payload: dict = {}
    if len(sys.argv) >= 4:
        try:
            payload = json.loads(sys.argv[3])
        except Exception as e:
            print(f"Invalid payload JSON: {e}", file=sys.stderr)
            sys.exit(2)

    logger.info("worker_runner start: type=%s job_id=%s", job_type, job_id)

    try:
        from app.services.storage import _supabase
        sb = _supabase()
        if job_type == "analyze":
            from app.worker import run_analysis
            res = (
                sb.table("jobs")
                .select("video_url, product_name, product_category, source_url")
                .eq("id", job_id)
                .single()
                .execute()
            )
            if not res.data:
                logger.error("job not found in DB: %s", job_id)
                sys.exit(1)
            data = res.data
            source_type = None if data.get("source_url") else "upload"
            run_analysis(
                job_id=job_id,
                r2_key=data["video_url"],
                product_name=data.get("product_name"),
                product_category=data.get("product_category"),
                source_type=source_type,
            )
        elif job_type == "compare":
            from app.services.compare_worker import run_compare
            run_compare(
                job_id=job_id,
                result_ids=payload.get("result_ids", []),
                scenario=payload.get("scenario", "B"),
                base_result_id=payload.get("base_result_id"),
                user_id=payload.get("user_id", ""),
                language=payload.get("language", "ko"),
                mode=payload.get("mode"),
                target_job_id=payload.get("target_job_id"),
            )
        else:
            logger.error("unknown job_type: %s", job_type)
            sys.exit(1)

        logger.info("worker_runner done: type=%s job_id=%s", job_type, job_id)
    except Exception as e:
        logger.exception("worker_runner failed: type=%s job_id=%s error=%s", job_type, job_id, e)
        # 실패 마킹 — DB에 사유 박아둠 (timeout으로 사라지지 않게)
        try:
            from app.services.storage import _supabase
            from datetime import datetime, timezone
            _supabase().table("jobs").update({
                "status": "failed",
                "error_message": f"worker_runner: {str(e)[:500]}",
                "completed_at": datetime.now(timezone.utc).isoformat(),
            }).eq("id", job_id).execute()
        except Exception:
            pass
        sys.exit(1)


if __name__ == "__main__":
    main()
