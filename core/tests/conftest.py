"""공통 pytest fixtures for core/ 테스트."""

import os
import pytest
from unittest.mock import Mock, MagicMock
from uuid import uuid4
from datetime import datetime
from pathlib import Path
from typing import Any

from core.orchestrator import PipelineConfig
from core.schemas.recipe import RecipeJSON, PipelineInfo, RecipeIdentity, RecipeMeta, RecipeSummary, RecipeProduct, RecipeScript, RecipeVisual, MetaHumanPresence, MetaAudio, MetaMusic, MetaVoice, MetaSfx
from core.schemas.enums import Category, Platform, HumanPresenceType, FaceExposure, VoiceType, EnergyProfile


@pytest.fixture
def mock_gemini_client():
    """Mock Gemini client."""
    client = Mock()
    client.models = Mock()
    client.files = Mock()
    
    # mock generate_content response
    mock_response = Mock()
    mock_response.text = "Mock Gemini response"
    client.models.generate_content.return_value = mock_response
    
    # mock file upload response
    mock_file = Mock()
    mock_file.name = "mock_file_123"
    mock_file.uri = "https://generativelanguage.googleapis.com/v1beta/files/mock_file_123"
    mock_file.state.name = "ACTIVE"
    client.files.upload.return_value = mock_file
    client.files.get.return_value = mock_file
    
    return client


@pytest.fixture
def mock_env_vars(monkeypatch):
    """Mock environment variables."""
    monkeypatch.setenv("GEMINI_API_KEY", "mock_gemini_key")
    monkeypatch.setenv("GEMINI_API_KEY_PRO", "mock_gemini_pro_key")
    monkeypatch.setenv("SONIOX_API_KEY", "mock_soniox_key")
    monkeypatch.setenv("USE_VERTEX_AI", "false")


@pytest.fixture
def sample_pipeline_config(tmp_path):
    """Sample PipelineConfig for testing."""
    video_path = str(tmp_path / "test_video.mp4")
    output_dir = str(tmp_path / "output")
    
    # Create fake video file
    Path(video_path).touch()
    
    return PipelineConfig(
        video_path=video_path,
        output_dir=output_dir,
        fps=1,
        gemini_api_key="mock_key",
        gemini_api_key_pro="mock_pro_key", 
        soniox_api_key="mock_soniox_key",
        output_language="ko",
        job_id=str(uuid4()),
        source_type="youtube"
    )


@pytest.fixture
def sample_recipe_json():
    """Sample RecipeJSON for testing."""
    return RecipeJSON(
        summary=RecipeSummary(strategy="테스트 전략"),
        identity=RecipeIdentity(
            category=Category.FASHION,
            category_ko="패션",
            sub_category="의류",
            sub_category_ko="의류",
            name="테스트 제품",
            brand="테스트 브랜드",
            is_marketing_video=True,
            platform=Platform.YOUTUBE,
            target_audience="20-30대 여성"
        ),
        style={"primary": "modern", "secondary": "casual"},
        product=RecipeProduct(
            category=Category.FASHION,
            category_ko="패션",
            sub_category="의류",
            sub_category_ko="의류"
        ),
        script=RecipeScript(),
        visual=RecipeVisual(),
        engagement=None,
        meta=RecipeMeta(
            platform=Platform.YOUTUBE,
            duration=60.0,
            aspect_ratio="16:9",
            target_audience="20-30대 여성",
            product_exposure_pct=80,
            product_first_appear=5.0,
            human_presence=MetaHumanPresence(
                has_face=True,
                type=HumanPresenceType.INFLUENCER,
                face_exposure=FaceExposure.FULL_FACE,
                face_exposure_pct=80
            ),
            audio=MetaAudio(
                music=MetaMusic(present=True, genre="pop", energy_profile=EnergyProfile.HIGH),
                voice=MetaVoice(type=VoiceType.FEMALE, tone="친근한"),
                sfx=MetaSfx(used=False)
            )
        ),
        evaluation=None
    )


@pytest.fixture
def sample_timestamps():
    """Sample timestamp list for testing."""
    return [0.0, 1.0, 2.0, 3.0, 4.0, 5.0]


@pytest.fixture
def sample_stt_output():
    """Sample STT output for testing."""
    mock_stt = Mock()
    mock_stt.segments = [
        {"text": "안녕하세요", "start": 0.0, "end": 1.0},
        {"text": "테스트입니다", "start": 1.0, "end": 2.5}
    ]
    mock_stt.language = "ko"
    return mock_stt


@pytest.fixture
def sample_scan_output():
    """Sample SCAN output for testing."""
    mock_scan = Mock()
    mock_scan.meta = Mock()
    mock_scan.meta.title = "테스트 영상"
    mock_scan.meta.platform = "youtube"
    mock_scan.meta.duration = 60.0
    return mock_scan


@pytest.fixture
def mock_phase_function():
    """Mock phase function that returns (result, usage) tuple."""
    async def mock_func(*args, **kwargs):
        result = {"status": "success", "data": "mock_data"}
        usage = {
            "model": "gemini-2.5-flash",
            "input_tokens": 100,
            "output_tokens": 50
        }
        return result, usage
    
    return mock_func


@pytest.fixture(autouse=True)
def prevent_external_calls(monkeypatch):
    """Prevent external API calls during tests."""
    # Mock actual API calls
    monkeypatch.setattr("google.genai.Client", Mock)
    
    # Mock supabase client creation
    def mock_get_supabase():
        return None
    
    monkeypatch.setattr("core.orchestrator._get_supabase", mock_get_supabase)