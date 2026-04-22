-- R35: i18n language columns
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS preferred_language text DEFAULT 'ko';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS language text DEFAULT 'ko';
ALTER TABLE compare_jobs ADD COLUMN IF NOT EXISTS language text DEFAULT 'ko';
ALTER TABLE guide_jobs ADD COLUMN IF NOT EXISTS language text DEFAULT 'ko';
