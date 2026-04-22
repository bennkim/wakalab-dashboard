"""core.gemini_utils 모듈 테스트."""

import os
import pytest
from unittest.mock import Mock, patch, MagicMock
from pathlib import Path

from core.gemini_utils import (
    get_gemini_client,
    make_client,
    upload_video,
    clear_cache,
    _is_vertex_ai,
    _upload_cache
)


class TestIsVertexAI:
    """_is_vertex_ai 함수 테스트."""
    
    def test_vertex_ai_true_explicit(self, monkeypatch):
        """USE_VERTEX_AI=true일 때."""
        monkeypatch.setenv("USE_VERTEX_AI", "true")
        monkeypatch.delenv("K_SERVICE", raising=False)
        
        assert _is_vertex_ai() is True
    
    def test_vertex_ai_false_explicit(self, monkeypatch):
        """USE_VERTEX_AI=false일 때."""
        monkeypatch.setenv("USE_VERTEX_AI", "false")
        monkeypatch.setenv("K_SERVICE", "test-service")  # Cloud Run 환경이라도
        
        assert _is_vertex_ai() is False
    
    def test_vertex_ai_cloud_run_detection(self, monkeypatch):
        """Cloud Run 환경 자동 감지 (K_SERVICE 존재)."""
        monkeypatch.delenv("USE_VERTEX_AI", raising=False)
        monkeypatch.setenv("K_SERVICE", "my-service")
        
        assert _is_vertex_ai() is True
    
    def test_vertex_ai_local_environment(self, monkeypatch):
        """로컬 환경 (K_SERVICE 없음)."""
        monkeypatch.delenv("USE_VERTEX_AI", raising=False)
        monkeypatch.delenv("K_SERVICE", raising=False)
        
        assert _is_vertex_ai() is False


class TestGetGeminiClient:
    """get_gemini_client 함수 테스트."""
    
    @patch('core.gemini_utils.genai.Client')
    def test_get_gemini_client_vertex_ai(self, mock_client_class, monkeypatch):
        """Vertex AI 모드로 클라이언트 생성."""
        monkeypatch.setenv("USE_VERTEX_AI", "true")
        monkeypatch.setenv("GCP_PROJECT", "test-project")
        monkeypatch.setenv("GCP_LOCATION", "us-central1")
        
        mock_client = Mock()
        mock_client_class.return_value = mock_client
        
        result = get_gemini_client()
        
        # Vertex AI 모드로 클라이언트가 생성되었는지 확인
        mock_client_class.assert_called_once_with(
            vertexai=True,
            project="test-project",
            location="us-central1"
        )
        assert result == mock_client
    
    @patch('core.gemini_utils.genai.Client')
    def test_get_gemini_client_ai_studio(self, mock_client_class, monkeypatch):
        """AI Studio 모드로 클라이언트 생성."""
        monkeypatch.setenv("USE_VERTEX_AI", "false")
        monkeypatch.setenv("GEMINI_API_KEY", "test_api_key")
        
        mock_client = Mock()
        mock_client_class.return_value = mock_client
        
        result = get_gemini_client()
        
        # AI Studio 모드로 클라이언트가 생성되었는지 확인
        mock_client_class.assert_called_once_with(api_key="test_api_key")
        assert result == mock_client
    
    @patch('core.gemini_utils.genai.Client')
    def test_get_gemini_client_pro_key_priority(self, mock_client_class, monkeypatch):
        """GEMINI_API_KEY_PRO가 우선순위를 갖는지 확인."""
        monkeypatch.setenv("USE_VERTEX_AI", "false")
        monkeypatch.setenv("GEMINI_API_KEY", "regular_key")
        monkeypatch.setenv("GEMINI_API_KEY_PRO", "pro_key")
        
        mock_client = Mock()
        mock_client_class.return_value = mock_client
        
        get_gemini_client()
        
        # PRO 키가 우선 사용되었는지 확인
        mock_client_class.assert_called_once_with(api_key="pro_key")
    
    def test_get_gemini_client_no_api_key(self, monkeypatch):
        """API 키가 없을 때 에러."""
        monkeypatch.setenv("USE_VERTEX_AI", "false")
        monkeypatch.delenv("GEMINI_API_KEY", raising=False)
        monkeypatch.delenv("GEMINI_API_KEY_PRO", raising=False)
        
        with pytest.raises(RuntimeError) as exc_info:
            get_gemini_client()
        
        assert "GEMINI_API_KEY" in str(exc_info.value)
        assert "Set USE_VERTEX_AI=true" in str(exc_info.value)


class TestMakeClient:
    """make_client 함수 테스트."""
    
    @patch('core.gemini_utils.genai.Client')
    def test_make_client_with_api_key(self, mock_client_class):
        """API 키로 클라이언트 생성."""
        mock_client = Mock()
        mock_client_class.return_value = mock_client
        
        result = make_client("test_api_key")
        
        mock_client_class.assert_called_once_with(api_key="test_api_key")
        assert result == mock_client
    
    @patch('core.gemini_utils.genai.Client')
    def test_make_client_from_env(self, mock_client_class, monkeypatch):
        """환경변수에서 API 키로 클라이언트 생성."""
        monkeypatch.setenv("GEMINI_API_KEY_PRO", "env_pro_key")
        monkeypatch.setenv("GEMINI_API_KEY", "env_key")
        
        mock_client = Mock()
        mock_client_class.return_value = mock_client
        
        result = make_client()
        
        # PRO 키가 우선 사용
        mock_client_class.assert_called_once_with(api_key="env_pro_key")
        assert result == mock_client
    
    def test_make_client_no_api_key(self, monkeypatch):
        """API 키가 없을 때 에러."""
        monkeypatch.delenv("GEMINI_API_KEY", raising=False)
        monkeypatch.delenv("GEMINI_API_KEY_PRO", raising=False)
        
        with pytest.raises(RuntimeError) as exc_info:
            make_client()
        
        assert "GEMINI_API_KEY not set" in str(exc_info.value)


class TestUploadVideo:
    """upload_video 함수 테스트."""
    
    def setup_method(self):
        """각 테스트 전에 캐시 초기화."""
        clear_cache()
    
    @patch('core.gemini_utils.make_client')
    def test_upload_video_success(self, mock_make_client, tmp_path):
        """비디오 업로드 성공."""
        # 테스트 파일 생성
        video_file = tmp_path / "test_video.mp4"
        video_file.write_bytes(b"fake video content")
        
        # Mock 클라이언트 설정
        mock_client = Mock()
        mock_make_client.return_value = mock_client
        
        # Mock 업로드 응답
        mock_uploaded_file = Mock()
        mock_uploaded_file.name = "uploaded_file_123"
        mock_uploaded_file.state.name = "ACTIVE"
        mock_client.files.upload.return_value = mock_uploaded_file
        mock_client.files.get.return_value = mock_uploaded_file
        
        result = upload_video(str(video_file))
        
        assert result == mock_uploaded_file
        mock_client.files.upload.assert_called_once_with(file=str(video_file.resolve()))
    
    @patch('core.gemini_utils.make_client')
    def test_upload_video_cache_hit(self, mock_make_client, tmp_path):
        """캐시된 파일 재사용."""
        video_file = tmp_path / "cached_video.mp4"
        video_file.write_bytes(b"fake content")
        
        # 캐시에 미리 저장
        cached_file = Mock()
        cached_file.name = "cached_file_456"
        _upload_cache[str(video_file.resolve())] = cached_file
        
        result = upload_video(str(video_file))
        
        # 캐시에서 반환되고 새로 업로드하지 않음
        assert result == cached_file
        mock_make_client.assert_not_called()
    
    @patch('core.gemini_utils.make_client')
    @patch('time.sleep')
    def test_upload_video_processing_wait(self, mock_sleep, mock_make_client, tmp_path):
        """파일 처리 대기."""
        video_file = tmp_path / "processing_video.mp4"
        video_file.write_bytes(b"content")
        
        mock_client = Mock()
        mock_make_client.return_value = mock_client
        
        # 처음엔 PROCESSING, 두 번째엔 ACTIVE
        processing_file = Mock()
        processing_file.state.name = "PROCESSING"
        processing_file.name = "processing_file"
        
        active_file = Mock()
        active_file.state.name = "ACTIVE" 
        active_file.name = "processing_file"
        
        mock_client.files.upload.return_value = processing_file
        mock_client.files.get.side_effect = [processing_file, active_file]
        
        result = upload_video(str(video_file), poll_interval=0.1)
        
        assert result == active_file
        assert mock_client.files.get.call_count == 2
        # 처리 대기 중에는 여러 번 sleep할 수 있음
        assert mock_sleep.call_count >= 1
    
    @patch('core.gemini_utils.make_client')
    def test_upload_video_failed_state(self, mock_make_client, tmp_path):
        """파일 업로드 실패 상태."""
        video_file = tmp_path / "failed_video.mp4"
        video_file.write_bytes(b"content")
        
        mock_client = Mock()
        mock_make_client.return_value = mock_client
        
        # 실패 상태
        failed_file = Mock()
        failed_file.state.name = "FAILED"
        mock_client.files.upload.return_value = failed_file
        
        with pytest.raises(RuntimeError) as exc_info:
            upload_video(str(video_file))
        
        assert "파일 업로드 실패" in str(exc_info.value)


class TestClearCache:
    """clear_cache 함수 테스트."""
    
    def test_clear_cache(self, tmp_path):
        """캐시 초기화."""
        # 캐시에 데이터 추가
        _upload_cache["file1"] = Mock()
        _upload_cache["file2"] = Mock()
        
        assert len(_upload_cache) == 2
        
        clear_cache()
        
        assert len(_upload_cache) == 0