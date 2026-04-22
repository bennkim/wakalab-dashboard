"""WakaLab V2 Core — 숏폼 마케팅 영상 분석 엔진."""

__version__ = "0.1.0"

# Public API exports
from .orchestrator import PipelineConfig, PipelineResult, run_pipeline
from .gemini_utils import get_gemini_client, upload_video

__all__ = [
    "__version__",
    "PipelineConfig",
    "PipelineResult",
    "run_pipeline",
    "get_gemini_client",
    "upload_video",
]
