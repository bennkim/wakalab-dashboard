"""core.orchestrator 모듈 테스트."""

import pytest
from unittest.mock import Mock, patch, AsyncMock
from pathlib import Path

from core.orchestrator import (
    PipelineConfig, 
    run_single_phase,
    get_available_phases,
    PHASE_MAPPING
)


class TestPipelineConfig:
    """PipelineConfig 클래스 테스트."""
    
    def test_pipeline_config_creation_minimal(self, tmp_path):
        """PipelineConfig 생성 - 최소 필수 데이터."""
        config = PipelineConfig(
            video_path=str(tmp_path / "test.mp4"),
            output_dir=str(tmp_path / "output")
        )
        
        assert config.video_path.endswith("test.mp4")
        assert config.output_dir.endswith("output")
        assert config.fps == 1  # default
        assert config.output_language == "ko"  # default
        assert config.job_id is None
        assert config.source_type is None
    
    def test_pipeline_config_creation_full(self, tmp_path):
        """PipelineConfig 생성 - 전체 데이터."""
        config = PipelineConfig(
            video_path=str(tmp_path / "video.mp4"),
            output_dir=str(tmp_path / "out"),
            fps=2,
            gemini_api_key="test_key",
            gemini_api_key_pro="test_pro_key",
            soniox_api_key="test_soniox_key",
            output_language="en",
            job_id="job_123",
            source_type="upload"
        )
        
        assert config.fps == 2
        assert config.gemini_api_key == "test_key"
        assert config.gemini_api_key_pro == "test_pro_key"
        assert config.soniox_api_key == "test_soniox_key"
        assert config.output_language == "en"
        assert config.job_id == "job_123"
        assert config.source_type == "upload"


class TestGetAvailablePhases:
    """get_available_phases 함수 테스트."""
    
    def test_get_available_phases_returns_list(self):
        """사용 가능한 Phase 목록 반환."""
        phases = get_available_phases()
        
        assert isinstance(phases, list)
        assert len(phases) > 0
    
    def test_get_available_phases_content(self):
        """Phase 목록에 예상되는 항목들이 포함되어 있는지 확인."""
        phases = get_available_phases()
        
        expected_phases = [
            "P1_STT", "P2_SCAN", "P3_EXTRACT", 
            "P4_CLASSIFY", "P7_PRODUCT", "P10_SCRIPT",
            "P12_BUILD", "P13_EVALUATE"
        ]
        
        for phase in expected_phases:
            assert phase in phases
    
    def test_phases_match_mapping(self):
        """get_available_phases와 PHASE_MAPPING이 일치하는지 확인."""
        phases = get_available_phases()
        mapping_keys = list(PHASE_MAPPING.keys())
        
        assert set(phases) == set(mapping_keys)


class TestRunSinglePhase:
    """run_single_phase 함수 테스트."""
    
    @pytest.mark.asyncio
    async def test_run_single_phase_invalid_name(self, sample_pipeline_config):
        """잘못된 phase name으로 호출 시 에러."""
        result = await run_single_phase(
            "INVALID_PHASE", 
            sample_pipeline_config, 
            {}
        )
        
        assert result["success"] is False
        assert result["result"] is None
        assert "not found" in result["error"]
        assert "INVALID_PHASE" in result["error"]
        assert result["usage"] == {}
    
    @pytest.mark.asyncio
    async def test_run_single_phase_valid_basic_phase(self, sample_pipeline_config, mock_env_vars):
        """P1_STT 같은 기본 Phase 실행."""
        with patch('core.pipeline.p01_stt.run', new_callable=AsyncMock) as mock_run:
            mock_run.return_value = (
                {"segments": []}, 
                {"model": "soniox", "input_tokens": 0, "output_tokens": 0}
            )
            
            result = await run_single_phase(
                "P1_STT", 
                sample_pipeline_config, 
                {}
            )
            
            assert result["success"] is True
            assert result["result"] == {"segments": []}
            assert result["error"] is None
            assert "model" in result["usage"]
            
            # P1_STT 함수가 올바른 인수로 호출되었는지 확인
            mock_run.assert_called_once()
            args = mock_run.call_args[0]  # positional args
            assert sample_pipeline_config.video_path in args
            assert sample_pipeline_config.output_dir in args
    
    @pytest.mark.asyncio
    async def test_run_single_phase_dependent_phase(self, sample_pipeline_config, mock_env_vars):
        """P4_CLASSIFY 같은 의존성 있는 Phase 실행."""
        input_data = {"timestamps": [0.0, 1.0, 2.0]}
        
        with patch('core.pipeline.p04_classify.run', new_callable=AsyncMock) as mock_run:
            mock_run.return_value = (
                {"classifications": []},
                {"model": "gemini-2.5-flash", "input_tokens": 100, "output_tokens": 50}
            )
            
            result = await run_single_phase(
                "P4_CLASSIFY",
                sample_pipeline_config,
                input_data
            )
            
            assert result["success"] is True
            assert result["result"] == {"classifications": []}
            assert result["error"] is None
            assert result["usage"]["model"] == "gemini-2.5-flash"
            
            # P4_CLASSIFY 함수가 input_data와 함께 호출되었는지 확인
            mock_run.assert_called_once()
    
    @pytest.mark.asyncio 
    async def test_run_single_phase_source_type_upload(self, sample_pipeline_config, mock_env_vars):
        """source_type이 'upload'일 때 P2_SCAN 결과 수정."""
        sample_pipeline_config.source_type = "upload"
        
        mock_result = Mock()
        mock_result.meta = Mock()
        mock_result.meta.platform = "youtube"  # 초기값
        
        with patch('core.pipeline.p02_scan.run', new_callable=AsyncMock) as mock_run:
            mock_run.return_value = (
                mock_result,
                {"model": "gemini-2.5-flash", "input_tokens": 50, "output_tokens": 25}
            )
            
            result = await run_single_phase(
                "P2_SCAN",
                sample_pipeline_config,
                {}
            )
            
            assert result["success"] is True
            # source_type == "upload"이므로 platform이 "upload"로 변경되어야 함
            assert result["result"].meta.platform == "upload"
    
    @pytest.mark.asyncio
    async def test_run_single_phase_exception_handling(self, sample_pipeline_config, mock_env_vars):
        """Phase 실행 중 예외 발생 시 처리."""
        with patch.object(sample_pipeline_config, 'video_path', '/nonexistent/video.mp4'):
            # 존재하지 않는 파일로 실제 에러를 발생시킴
            result = await run_single_phase(
                "P1_STT",
                sample_pipeline_config,
                {}
            )
            
            # P1_STT는 실패해도 빈 STTOutput 객체와 함께 성공 처리
            # 실제 에러가 아니라 실패 상황을 우아하게 처리함
            assert result["success"] is True
            assert result["result"] is not None  # 빈 STTOutput 객체
            assert hasattr(result["result"], 'segments')  # STTOutput 객체
            assert result["result"].segments == []  # 빈 segments
            assert isinstance(result["usage"], dict)
    
    @pytest.mark.asyncio
    async def test_run_single_phase_creates_output_dir(self, tmp_path, mock_env_vars):
        """run_single_phase가 출력 디렉토리를 생성하는지 확인."""
        output_dir = tmp_path / "nonexistent" / "output"
        config = PipelineConfig(
            video_path=str(tmp_path / "test.mp4"),
            output_dir=str(output_dir)
        )
        
        # 파일 생성
        Path(config.video_path).touch()
        
        with patch('core.pipeline.p01_stt.run', new_callable=AsyncMock) as mock_run:
            mock_run.return_value = ({}, {})
            
            await run_single_phase("P1_STT", config, {})
            
            # 출력 디렉토리가 생성되었는지 확인
            assert output_dir.exists()
            assert output_dir.is_dir()


class TestPhaseMapping:
    """PHASE_MAPPING 구조 테스트."""
    
    def test_phase_mapping_has_all_expected_phases(self):
        """PHASE_MAPPING에 모든 예상 Phase가 있는지 확인."""
        expected_phases = [
            "P1_STT", "P2_SCAN", "P3_EXTRACT",
            "P4_CLASSIFY", "P7_PRODUCT", "P10_SCRIPT", 
            "P12_BUILD", "P13_EVALUATE"
        ]
        
        for phase in expected_phases:
            assert phase in PHASE_MAPPING
    
    def test_phase_mapping_functions_are_callable(self):
        """PHASE_MAPPING의 모든 함수가 호출 가능한지 확인."""
        for phase_name, phase_func in PHASE_MAPPING.items():
            assert callable(phase_func), f"{phase_name} function is not callable"