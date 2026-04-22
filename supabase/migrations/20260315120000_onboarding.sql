-- 온보딩 인센티브 + 6등급 시스템 마이그레이션

-- user_profiles 테이블에 온보딩/추가정보 컬럼 추가
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS onboarding_completed_at timestamptz;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS company_name text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS monthly_video_count text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS team_size text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS interested_features text[];
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS extra_info_completed boolean DEFAULT false;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS extra_info_completed_at timestamptz;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS extra_info_shown_count integer DEFAULT 0;

-- user_quotas: search 피처 추가 (기존 row의 quotas JSONB에 search가 없는 경우 대비)
-- 새 row는 백엔드 코드에서 search 포함하여 생성됨
-- 기존 row는 백엔드의 _migrate_legacy_quota()에서 자동 변환
