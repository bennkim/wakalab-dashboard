-- 정식 출시 알림 수신 동의 플래그
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS launch_notify boolean DEFAULT false;
