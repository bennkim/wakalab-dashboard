# R34: Cloud Tasks 큐 시스템

> 상태: Plan → **주인님 검토 대기**
> 생성일: 2026-03-15

## 목적
동시접속 대응. 분석/비교/가이드 요청을 Cloud Tasks 큐로 비동기 처리.

## 현재 문제
- concurrency=1→4로 올렸지만 근본 해결 아님
- 비교(30초)/가이드(20초) 동기 처리 → 요청 중 다른 사용자 차단
- 분석은 BackgroundTasks(인프로세스) → 프로세스 크래시 시 유실

## 변경 사항

### 백엔드
1. **Cloud Tasks 큐 디스패처** (`services/queue.py`) — 작업 큐 등록
2. **내부 워커 엔드포인트** (`routes/internal.py`) — Cloud Tasks에서 호출
3. **분석**: `BackgroundTasks.add_task()` → `enqueue_job("analyze")` 교체
4. **비교**: 동기 → `compare_jobs` 테이블 + 큐 + 폴링
5. **가이드**: 동기 → `guide_jobs` 테이블 + 큐 + 폴링
6. **비교/가이드 워커** (`compare_worker.py`, `guide_worker.py`)

### 프론트엔드
7. 비교 페이지: 동기 응답 → job_id 폴링 UI
8. 가이드 페이지: 동기 응답 → job_id 폴링 UI

### DB
9. `compare_jobs` 테이블 생성 (status/result/error)
10. `guide_jobs` 테이블 생성 (status/result/error)

### 인프라
- Cloud Tasks 큐 `wakain-jobs` 이미 생성 완료 (asia-northeast3)
- Cloud Run 환경변수 추가: GCP_PROJECT, CLOUD_TASKS_QUEUE, CLOUD_RUN_URL
- `google-cloud-tasks` 패키지 추가

## 완료 기준
- [ ] 분석 요청 → Cloud Tasks 큐잉 → 정상 완료
- [ ] 비교 요청 → 즉시 job_id 반환 → 폴링 → 결과 표시
- [ ] 가이드 요청 → 즉시 job_id 반환 → 폴링 → 결과 표시
- [ ] Cloud Tasks 실패 시 자동 재시도 (3회)
- [ ] 기존 기능 정상 동작 (분석 결과 조회, 라이브러리 등)
- [ ] `npm run build` 통과

## 비용 영향
- Cloud Tasks: **무료** (월 100만 호출)
- Cloud Run: 변경 없음

## 리스크
- Cloud Tasks OIDC 인증 설정 필요 (서비스 계정 권한)
- 비교/가이드 프론트 UX 변경 (동기→폴링)
- 기존 비교 결과와의 호환성
