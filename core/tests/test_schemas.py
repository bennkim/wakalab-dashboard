"""Pydantic 스키마 테스트."""

import pytest
from uuid import uuid4
from datetime import datetime
from typing import Dict, Any

from core.schemas.brands import Brand, BrandCreate, BrandUpdate
from core.schemas.channels import Channel, ChannelCreate, ChannelUpdate
from core.schemas.content_dna import ContentDNA, ContentDNACreate, ContentDNAUpdate


class TestBrandSchemas:
    """Brand 스키마 테스트."""

    def test_brand_create_valid(self):
        """Brand 생성 - 정상 데이터."""
        data = {
            "name": "Nike",
            "aliases": ["나이키", "NIKE"],
            "category_id": "sports",
            "organization_id": uuid4()
        }
        brand = BrandCreate.model_validate(data)
        assert brand.name == "Nike"
        assert len(brand.aliases) == 2
        assert brand.category_id == "sports"

    def test_brand_create_minimal(self):
        """Brand 생성 - 최소 필수 데이터."""
        data = {"name": "Apple"}
        brand = BrandCreate.model_validate(data)
        assert brand.name == "Apple"
        assert brand.aliases == []
        assert brand.category_id is None

    def test_brand_create_invalid_name(self):
        """Brand 생성 - 잘못된 이름."""
        with pytest.raises(ValueError):
            BrandCreate.model_validate({})

    def test_brand_update_partial(self):
        """Brand 업데이트 - 부분 업데이트."""
        data = {"name": "Samsung"}
        update = BrandUpdate.model_validate(data)
        assert update.name == "Samsung"
        assert update.aliases is None

    def test_brand_full_model(self):
        """Brand 전체 모델 테스트."""
        data = {
            "id": uuid4(),
            "name": "LG",
            "aliases": ["엘지"],
            "category_id": "electronics",
            "organization_id": uuid4(),
            "created_at": datetime.now()
        }
        brand = Brand.model_validate(data)
        assert brand.name == "LG"
        assert brand.created_at is not None


class TestChannelSchemas:
    """Channel 스키마 테스트."""

    def test_channel_create_valid(self):
        """Channel 생성 - 정상 데이터."""
        data = {
            "brand_id": uuid4(),
            "platform": "youtube",
            "channel_url": "https://youtube.com/@nike",
            "channel_name": "Nike Official",
            "follower_count": 1000000,
            "is_tracked": True,
            "organization_id": uuid4()
        }
        channel = ChannelCreate.model_validate(data)
        assert channel.platform == "youtube"
        assert channel.follower_count == 1000000
        assert channel.is_tracked is True

    def test_channel_create_minimal(self):
        """Channel 생성 - 최소 필수 데이터."""
        data = {"platform": "tiktok"}
        channel = ChannelCreate.model_validate(data)
        assert channel.platform == "tiktok"
        assert channel.is_tracked is False
        assert channel.follower_count is None

    def test_channel_create_invalid_platform(self):
        """Channel 생성 - 플랫폼 누락."""
        with pytest.raises(ValueError):
            ChannelCreate.model_validate({})

    def test_channel_update_follower_count(self):
        """Channel 업데이트 - 팔로워 수 변경."""
        data = {"follower_count": 2000000}
        update = ChannelUpdate.model_validate(data)
        assert update.follower_count == 2000000
        assert update.platform is None

    def test_channel_full_model(self):
        """Channel 전체 모델 테스트."""
        data = {
            "id": uuid4(),
            "brand_id": uuid4(),
            "platform": "instagram",
            "channel_url": "https://instagram.com/nike",
            "channel_name": "Nike",
            "follower_count": 500000,
            "is_tracked": False,
            "organization_id": uuid4(),
            "created_at": datetime.now()
        }
        channel = Channel.model_validate(data)
        assert channel.platform == "instagram"
        assert channel.created_at is not None


class TestContentDNASchemas:
    """ContentDNA 스키마 테스트."""

    def test_content_dna_create_valid(self):
        """ContentDNA 생성 - 정상 데이터."""
        data = {
            "result_id": uuid4(),
            "job_id": uuid4(),
            "brand_id": uuid4(),
            "channel_id": uuid4(),
            "category": "fashion",
            "platform": "tiktok",
            "duration": 30.5,
            "block_sequence": ["hook", "product", "cta"],
            "block_count": 3,
            "hook_type": "question",
            "hook_strength": "strong",
            "cut_count": 12,
            "has_person": True,
            "views": 100000,
            "likes": 5000
        }
        content_dna = ContentDNACreate.model_validate(data)
        assert content_dna.category == "fashion"
        assert content_dna.duration == 30.5
        assert len(content_dna.block_sequence) == 3
        assert content_dna.views == 100000

    def test_content_dna_create_minimal(self):
        """ContentDNA 생성 - 최소 데이터."""
        data = {}
        content_dna = ContentDNACreate.model_validate(data)
        assert content_dna.block_sequence == []
        assert content_dna.category is None
        assert content_dna.views is None

    def test_content_dna_complex_distributions(self):
        """ContentDNA - 복잡한 분포 데이터."""
        appeal_dist: Dict[str, Any] = {
            "emotion": 0.3,
            "rational": 0.7
        }
        style_dist: Dict[str, Any] = {
            "modern": 0.8,
            "vintage": 0.2
        }
        data = {
            "appeal_distribution": appeal_dist,
            "style_distribution": style_dist,
            "performance_updated_at": datetime.now()
        }
        content_dna = ContentDNACreate.model_validate(data)
        assert content_dna.appeal_distribution["emotion"] == 0.3
        assert content_dna.style_distribution["modern"] == 0.8

    def test_content_dna_update_performance(self):
        """ContentDNA 업데이트 - 성과 데이터."""
        data = {
            "views": 200000,
            "likes": 10000,
            "comments_count": 500,
            "roas": 3.5,
            "ctr": 0.05,
            "performance_source": "youtube_analytics"
        }
        update = ContentDNAUpdate.model_validate(data)
        assert update.views == 200000
        assert update.roas == 3.5
        assert update.performance_source == "youtube_analytics"

    def test_content_dna_full_model(self):
        """ContentDNA 전체 모델 테스트."""
        data = {
            "id": uuid4(),
            "result_id": uuid4(),
            "job_id": uuid4(),
            "organization_id": uuid4(),
            "user_id": uuid4(),
            "brand_id": uuid4(),
            "channel_id": uuid4(),
            "category": "beauty",
            "subcategory": "skincare",
            "platform": "instagram",
            "duration": 45.0,
            "block_sequence": ["hook", "problem", "solution", "cta"],
            "block_count": 4,
            "appeal_distribution": {"emotion": 0.6, "rational": 0.4},
            "style_distribution": {"modern": 1.0},
            "hook_type": "story",
            "hook_strength": "medium",
            "first_3s_dynamics": 0.8,
            "product_first_appear": 15.5,
            "cut_count": 20,
            "cut_avg_duration": 2.25,
            "cut_rhythm": "fast",
            "dynamics_avg": 0.7,
            "dynamics_std": 0.2,
            "has_person": True,
            "person_role": "influencer",
            "face_visible": True,
            "voice_type": "female",
            "bgm_genre": "pop",
            "has_text_overlay": True,
            "channel_followers": 50000,
            "trend_tag": "#skincare2024",
            "views": 75000,
            "likes": 3000,
            "comments_count": 150,
            "roas": 2.8,
            "ctr": 0.04,
            "performance_source": "instagram_insights",
            "performance_updated_at": datetime.now(),
            "created_at": datetime.now()
        }
        content_dna = ContentDNA.model_validate(data)
        assert content_dna.category == "beauty"
        assert content_dna.subcategory == "skincare"
        assert content_dna.block_count == 4
        assert content_dna.hook_strength == "medium"
        assert content_dna.has_person is True
        assert content_dna.roas == 2.8
        assert content_dna.created_at is not None


class TestSchemaValidation:
    """스키마 검증 테스트."""

    def test_invalid_uuid_format(self):
        """잘못된 UUID 형식."""
        with pytest.raises(ValueError):
            Brand.model_validate({
                "id": "not-a-uuid",
                "name": "Test Brand"
            })

    def test_negative_follower_count(self):
        """음수 팔로워 수."""
        # Pydantic은 기본적으로 음수를 허용하므로 비즈니스 로직에서 검증 필요
        data = {"platform": "youtube", "follower_count": -100}
        channel = ChannelCreate.model_validate(data)
        assert channel.follower_count == -100  # 허용됨

    def test_empty_string_values(self):
        """빈 문자열 값 처리."""
        # 빈 문자열도 허용될 수 있음 (비즈니스 로직에서 별도 검증)
        brand = BrandCreate.model_validate({"name": ""})
        assert brand.name == ""
        
        # 또는 None 값 테스트
        with pytest.raises(ValueError):
            BrandCreate.model_validate({})