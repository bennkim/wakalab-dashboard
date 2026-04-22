"""Pipeline API 서비스 래퍼 — orchestrator 호출을 래핑하는 서비스 계층."""

import json
import logging
from pathlib import Path
from typing import Any, Dict

from core.orchestrator import PipelineConfig, run_pipeline, run_single_phase, get_available_phases

logger = logging.getLogger(__name__)


class PipelineAPIService:
    """Pipeline API 호출을 처리하는 서비스 클래스."""

    @staticmethod
    async def run_full_pipeline(
        video_path: str,
        output_dir: str,
        fps: int = 1,
        gemini_api_key: str = None,
        gemini_api_key_pro: str = None,
        soniox_api_key: str = None,
        output_language: str = "ko",
        job_id: str = None,
        source_type: str = None,
    ) -> Dict[str, Any]:
        """전체 파이프라인 실행.
        
        Returns:
            dict: {"success": bool, "recipe": dict, "error": str | None}
        """
        try:
            config = PipelineConfig(
                video_path=video_path,
                output_dir=output_dir,
                fps=fps,
                gemini_api_key=gemini_api_key,
                gemini_api_key_pro=gemini_api_key_pro,
                soniox_api_key=soniox_api_key,
                output_language=output_language,
                job_id=job_id,
                source_type=source_type,
            )
            
            result = await run_pipeline(config)
            
            return {
                "success": True,
                "recipe": result.recipe.model_dump() if result.recipe else None,
                "phase_results": {k: v.model_dump() if hasattr(v, 'model_dump') else v 
                                for k, v in result.phase_results.items()},
                "phase_times": result.phase_times,
                "total_time": result.total_time,
                "error": None
            }
            
        except Exception as e:
            logger.exception("Full pipeline 실행 중 오류")
            return {
                "success": False,
                "recipe": None,
                "phase_results": {},
                "phase_times": {},
                "total_time": 0.0,
                "error": str(e)
            }

    @staticmethod
    async def run_phase(
        phase_name: str,
        video_path: str,
        output_dir: str,
        input_data: Dict[str, Any] = None,
        fps: int = 1,
        gemini_api_key: str = None,
        gemini_api_key_pro: str = None,
        soniox_api_key: str = None,
        output_language: str = "ko",
        job_id: str = None,
        source_type: str = None,
    ) -> Dict[str, Any]:
        """개별 Phase 실행.
        
        Args:
            phase_name: 실행할 Phase 이름
            video_path: 비디오 파일 경로
            output_dir: 출력 디렉토리
            input_data: Phase에 필요한 입력 데이터
            (나머지는 PipelineConfig 파라미터들)
            
        Returns:
            dict: {"success": bool, "result": dict, "error": str | None, "usage": dict}
        """
        try:
            config = PipelineConfig(
                video_path=video_path,
                output_dir=output_dir,
                fps=fps,
                gemini_api_key=gemini_api_key,
                gemini_api_key_pro=gemini_api_key_pro,
                soniox_api_key=soniox_api_key,
                output_language=output_language,
                job_id=job_id,
                source_type=source_type,
            )
            
            result = await run_single_phase(phase_name, config, input_data or {})
            
            # result가 Pydantic 객체인 경우 dict로 변환
            if result["success"] and result["result"] is not None:
                if hasattr(result["result"], 'model_dump'):
                    result["result"] = result["result"].model_dump()
            
            return result
            
        except Exception as e:
            logger.exception("Phase %s 실행 중 오류", phase_name)
            return {
                "success": False,
                "result": None,
                "error": str(e),
                "usage": {}
            }

    @staticmethod
    def get_phases() -> Dict[str, Any]:
        """사용 가능한 Phase 목록 반환.
        
        Returns:
            dict: {"phases": list[str]}
        """
        try:
            phases = get_available_phases()
            return {"phases": phases}
        except Exception as e:
            logger.exception("Phase 목록 조회 중 오류")
            return {"phases": []}

    @staticmethod
    def validate_phase_input(phase_name: str, input_data: Dict[str, Any]) -> Dict[str, Any]:
        """Phase 입력 데이터 유효성 검사.
        
        Args:
            phase_name: Phase 이름
            input_data: 입력 데이터
            
        Returns:
            dict: {"valid": bool, "error": str | None, "required_fields": list[str]}
        """
        # Phase별 필수 입력 데이터 정의
        phase_requirements = {
            "P1_STT": [],  # video_path만 필요
            "P2_SCAN": [],  # video_path만 필요
            "P3_EXTRACT": [],  # video_path만 필요
            "P4_CLASSIFY": ["timestamps"],  # P3_EXTRACT의 결과 필요
            "P7_PRODUCT": ["stt_output", "scan_output", "script_output"],  # P1, P2, P10 결과 필요
            "P10_SCRIPT": ["stt_output"],  # P1 결과 필요
            "P12_BUILD": ["p3_output", "p4_output", "p1_output", "p2_output", "p7_output", "p10_output"],
            "P13_EVALUATE": ["recipe"],  # P12 결과 필요
        }
        
        required_fields = phase_requirements.get(phase_name, [])
        
        # 기본 Phase는 입력 검사 생략
        if not required_fields:
            return {"valid": True, "error": None, "required_fields": []}
        
        # 필수 필드 검사
        missing_fields = [field for field in required_fields if field not in input_data]
        
        if missing_fields:
            return {
                "valid": False,
                "error": f"Missing required fields: {missing_fields}",
                "required_fields": required_fields
            }
        
        return {"valid": True, "error": None, "required_fields": required_fields}