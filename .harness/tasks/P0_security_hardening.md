# Phase 0: 긴급 보안 하드닝

## 담당: 브릿지 직접

## 0-1. .env 보안 ✅
- 리포 private 확인 → 외부 노출 아님
- .gitignore에 이미 포함
- Git history에 커밋 기록 없음
- **추가 조치**: .env.example 생성 (키 값 없이 변수명만)

## 0-2. Rate Limiting
- slowapi 패키지 사용
- /api/analyze, /api/analyze-url: 분당 10회
- /api/upload-url: 분당 10회  
- 기타: 분당 60회

## 0-3. CORS 도메인 제한
- ALLOWED_ORIGINS 환경변수로 이미 제어 가능
- Cloud Run 환경변수에 명시적 도메인 설정 필요
- 로컬 .env: `ALLOWED_ORIGINS=http://localhost:5173,http://localhost:5174`

## 0-4. 파일 업로드 MIME 검증 강화
- python-magic으로 실제 파일 헤더 검증
- 허용: video/mp4, video/quicktime, video/webm

## 수용 기준
- [ ] Rate Limiting 동작 확인
- [ ] CORS에 * 없음
- [ ] 업로드 시 MIME 검증 동작
- [ ] .env.example 존재
