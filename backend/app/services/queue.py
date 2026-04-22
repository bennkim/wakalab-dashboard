"""Cloud Tasks 큐 디스패처."""

import json
import os
import logging

from google.cloud import tasks_v2

logger = logging.getLogger(__name__)

GCP_PROJECT = os.getenv("GCP_PROJECT", "bridge-487513")
GCP_LOCATION = os.getenv("GCP_LOCATION", "asia-northeast3")
QUEUE_NAME = os.getenv("CLOUD_TASKS_QUEUE", "wakain-jobs")
SERVICE_URL = os.getenv(
    "CLOUD_RUN_URL",
    "https://wakain-api-191739349431.asia-northeast3.run.app",
)
SERVICE_ACCOUNT = os.getenv(
    "CLOUD_TASKS_SA",
    "191739349431-compute@developer.gserviceaccount.com",
)


def enqueue_job(job_type: str, job_id: str, payload: dict | None = None) -> str:
    """Cloud Tasks에 작업 등록. 로컬 환경에서는 프로덕션 Cloud Run에 직접 HTTP 호출."""
    import httpx

    body_dict = {
        "job_type": job_type,
        "job_id": job_id,
        **(payload or {}),
    }

    # 로컬 환경: GCP 인증 없이 프로덕션 Cloud Run에 직접 호출
    try:
        client = tasks_v2.CloudTasksClient()
        parent = client.queue_path(GCP_PROJECT, GCP_LOCATION, QUEUE_NAME)

        task = {
            "http_request": {
                "http_method": tasks_v2.HttpMethod.POST,
                "url": f"{SERVICE_URL}/api/internal/process",
                "headers": {"Content-Type": "application/json"},
                "body": json.dumps(body_dict).encode(),
                "oidc_token": {
                    "service_account_email": SERVICE_ACCOUNT,
                },
            },
        }

        response = client.create_task(parent=parent, task=task)
        logger.info(
            "enqueued task: type=%s job_id=%s task=%s",
            job_type, job_id, response.name,
        )
        return response.name
    except Exception as e:
        # Cloud Tasks 사용 불가 (로컬 dev 등) → detached subprocess로 worker_runner 실행
        # uvicorn --reload로 부모가 죽어도 워커는 살아남음 (start_new_session으로 세션 분리)
        logger.warning("Cloud Tasks unavailable (%s), running worker as detached subprocess", e)
        import subprocess
        import sys
        from pathlib import Path

        backend_root = Path(__file__).resolve().parent.parent.parent  # backend/
        repo_root = backend_root.parent  # Wakain/

        env_overlay = {
            **os.environ,
            "PYTHONPATH": f"{repo_root}{os.pathsep}{backend_root}{os.pathsep}{os.environ.get('PYTHONPATH', '')}",
            "PYTHONUNBUFFERED": "1",
        }

        log_dir = Path("/tmp/wakalab-worker-logs")
        log_dir.mkdir(exist_ok=True)
        log_file = log_dir / f"{job_type}_{job_id[:8]}.log"

        cmd = [
            sys.executable, "-m", "app.worker_runner",
            job_type, job_id, json.dumps(payload or {}),
        ]
        try:
            log_fp = open(log_file, "w")
            proc = subprocess.Popen(
                cmd,
                cwd=str(backend_root),
                env=env_overlay,
                stdout=log_fp,
                stderr=subprocess.STDOUT,
                start_new_session=True,
            )
            logger.info(
                "detached worker spawned: type=%s job_id=%s pid=%d log=%s",
                job_type, job_id, proc.pid, log_file,
            )
            return f"local-pid-{proc.pid}"
        except Exception as spawn_err:
            logger.error("failed to spawn detached worker: %s", spawn_err)
            return f"local-failed-{job_id}"
