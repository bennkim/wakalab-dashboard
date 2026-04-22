"""Pipeline API 라우터 — orchestrator Phase별 독립 호출 API."""

import logging
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.services.pipeline_api import PipelineAPIService

logger = logging.getLogger(__name__)

router = APIRouter()


# ── Request/Response 모델 ──────────────────────────────────────────────────

class PipelineRunRequest(BaseModel):
    """전체 파이프라인 실행 요청."""
    video_path: str = Field(description="비디오 파일 경로")
    output_dir: str = Field(description="출력 디렉토리")
    fps: int = Field(default=1, description="프레임 추출 FPS")
    gemini_api_key: Optional[str] = Field(default=None, description="Gemini API 키")
    gemini_api_key_pro: Optional[str] = Field(default=None, description="Gemini Pro API 키")
    soniox_api_key: Optional[str] = Field(default=None, description="Soniox API 키")
    output_language: str = Field(default="ko", description="출력 언어")
    job_id: Optional[str] = Field(default=None, description="작업 ID")
    source_type: Optional[str] = Field(default=None, description="소스 타입")


class PhaseRunRequest(BaseModel):
    """개별 Phase 실행 요청."""
    video_path: str = Field(description="비디오 파일 경로")
    output_dir: str = Field(description="출력 디렉토리")
    input_data: Dict[str, Any] = Field(default_factory=dict, description="Phase 입력 데이터")
    fps: int = Field(default=1, description="프레임 추출 FPS")
    gemini_api_key: Optional[str] = Field(default=None, description="Gemini API 키")
    gemini_api_key_pro: Optional[str] = Field(default=None, description="Gemini Pro API 키")
    soniox_api_key: Optional[str] = Field(default=None, description="Soniox API 키")
    output_language: str = Field(default="ko", description="출력 언어")
    job_id: Optional[str] = Field(default=None, description="작업 ID")
    source_type: Optional[str] = Field(default=None, description="소스 타입")


class PipelineRunResponse(BaseModel):
    """파이프라인 실행 응답."""
    success: bool = Field(description="실행 성공 여부")
    recipe: Optional[Dict[str, Any]] = Field(default=None, description="Recipe JSON")
    phase_results: Dict[str, Any] = Field(default_factory=dict, description="Phase별 실행 결과")
    phase_times: Dict[str, float] = Field(default_factory=dict, description="Phase별 실행 시간")
    total_time: float = Field(default=0.0, description="총 실행 시간")
    error: Optional[str] = Field(default=None, description="에러 메시지")


class PhaseRunResponse(BaseModel):
    """Phase 실행 응답."""
    success: bool = Field(description="실행 성공 여부")
    result: Optional[Dict[str, Any]] = Field(default=None, description="Phase 실행 결과")
    error: Optional[str] = Field(default=None, description="에러 메시지")
    usage: Dict[str, Any] = Field(default_factory=dict, description="토큰 사용량")


class PhasesListResponse(BaseModel):
    """사용 가능한 Phase 목록 응답."""
    phases: list[str] = Field(description="사용 가능한 Phase 목록")


# ── API 엔드포인트 ────────────────────────────────────────────────────────

@router.post("/pipeline/run", response_model=PipelineRunResponse)
async def run_pipeline(
    request: PipelineRunRequest,
    user: dict = Depends(get_current_user),
) -> PipelineRunResponse:
    """전체 파이프라인 실행."""
    logger.info("사용자 %s가 전체 파이프라인 실행 요청: %s", user["id"], request.video_path)
    
    try:
        result = await PipelineAPIService.run_full_pipeline(
            video_path=request.video_path,
            output_dir=request.output_dir,
            fps=request.fps,
            gemini_api_key=request.gemini_api_key,
            gemini_api_key_pro=request.gemini_api_key_pro,
            soniox_api_key=request.soniox_api_key,
            output_language=request.output_language,
            job_id=request.job_id,
            source_type=request.source_type,
        )
        
        return PipelineRunResponse(**result)
        
    except Exception as e:
        logger.exception("전체 파이프라인 실행 중 오류")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/pipeline/phase/{phase_name}", response_model=PhaseRunResponse)
async def run_phase(
    phase_name: str,
    request: PhaseRunRequest,
    user: dict = Depends(get_current_user),
) -> PhaseRunResponse:
    """개별 Phase 실행."""
    logger.info("사용자 %s가 Phase %s 실행 요청: %s", user["id"], phase_name, request.video_path)
    
    try:
        # Phase 입력 데이터 유효성 검사
        validation = PipelineAPIService.validate_phase_input(phase_name, request.input_data)
        if not validation["valid"]:
            raise HTTPException(
                status_code=400, 
                detail=f"Invalid input data for phase {phase_name}: {validation['error']}"
            )
        
        result = await PipelineAPIService.run_phase(
            phase_name=phase_name,
            video_path=request.video_path,
            output_dir=request.output_dir,
            input_data=request.input_data,
            fps=request.fps,
            gemini_api_key=request.gemini_api_key,
            gemini_api_key_pro=request.gemini_api_key_pro,
            soniox_api_key=request.soniox_api_key,
            output_language=request.output_language,
            job_id=request.job_id,
            source_type=request.source_type,
        )
        
        return PhaseRunResponse(**result)
        
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Phase %s 실행 중 오류", phase_name)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/pipeline/phases", response_model=PhasesListResponse)
async def get_phases(
    user: dict = Depends(get_current_user),
) -> PhasesListResponse:
    """사용 가능한 Phase 목록 조회."""
    logger.info("사용자 %s가 Phase 목록 조회", user["id"])
    
    try:
        result = PipelineAPIService.get_phases()
        return PhasesListResponse(**result)
        
    except Exception as e:
        logger.exception("Phase 목록 조회 중 오류")
        raise HTTPException(status_code=500, detail=str(e))