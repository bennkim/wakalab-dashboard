"""WakaLab V2 Pipeline modules.

각 Phase 모듈의 run 함수를 re-export.
"""

from core.pipeline import (
    p01_stt,
    p02_scan,
    p03_extract,
    p04_classify,
    p07_product,
    p10_script,
    p12_build,
    p13_evaluate,
    p_scene,
)

__all__ = [
    "p01_stt",
    "p02_scan",
    "p03_extract",
    "p04_classify",
    "p07_product",
    "p10_script",
    "p12_build",
    "p13_evaluate",
    "p_scene",
]
