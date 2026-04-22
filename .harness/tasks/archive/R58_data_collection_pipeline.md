# R58: 데이터 수집 파이프라인 + 사용자 행동 추적

## 배경
PMF 확인 전부터 데이터를 모아야 한다. 나중에 하면 이미 지나간 사용자 데이터 복구 불가.
사용자가 어디서 왔는지, 어떤 메뉴를 보는지, 어디서 이탈하는지, 분석 결과에서 어떤 패턴이 나오는지 — 전부 추적.

## 목표
1. 모든 페이지에서 사용자 행동 수집
2. session_id(traceID)로 방문~이탈 전체 여정 추적
3. 분석 결과 메타데이터 정규화 저장
4. 향후 온톨로지 구축을 위한 데이터 기반 마련

---

## Phase 1: DB 스키마 (Supabase)

### 테이블 1: `visitor_sessions`
```sql
CREATE TABLE visitor_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- 사용자 식별
  visitor_id TEXT NOT NULL,           -- 익명: 브라우저 fingerprint, 로그인: user_id
  user_id UUID REFERENCES auth.users, -- 로그인 시 연결 (nullable)
  
  -- 환경 정보
  country TEXT,                       -- Cloudflare CF-IPCountry 헤더
  city TEXT,                          -- CF-IPCity (있으면)
  device_type TEXT,                   -- desktop / mobile / tablet
  os TEXT,                            -- macOS / Windows / Android / iOS
  browser TEXT,                       -- Chrome / Safari / Firefox
  screen_width INT,
  screen_height INT,
  language TEXT,                      -- navigator.language (ko, en, ja)
  
  -- 유입 정보
  referrer TEXT,                      -- document.referrer
  utm_source TEXT,                    -- ?utm_source=
  utm_medium TEXT,                    -- ?utm_medium=
  utm_campaign TEXT,                  -- ?utm_campaign=
  landing_page TEXT,                  -- 최초 진입 페이지
  
  -- 세션 시간
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,              -- 마지막 이벤트 시점으로 업데이트
  duration_sec INT,                  -- ended_at - started_at
  
  -- 요약 (세션 종료 시 계산)
  page_count INT DEFAULT 0,          -- 방문한 페이지 수
  event_count INT DEFAULT 0,         -- 총 이벤트 수
  analyzed BOOLEAN DEFAULT FALSE,    -- 분석을 실행했는가
  compared BOOLEAN DEFAULT FALSE     -- 비교를 실행했는가
);

-- 인덱스
CREATE INDEX idx_vs_started ON visitor_sessions(started_at);
CREATE INDEX idx_vs_visitor ON visitor_sessions(visitor_id);
CREATE INDEX idx_vs_user ON visitor_sessions(user_id);
```

### 테이블 2: `visitor_events`
```sql
CREATE TABLE visitor_events (
  id BIGSERIAL PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES visitor_sessions(id),
  
  -- 이벤트 정보
  event_type TEXT NOT NULL,           -- 아래 이벤트 목록 참조
  page TEXT,                          -- /app/analyze, /app/compare, ...
  element TEXT,                       -- 클릭한 요소 (btn_analyze, tab_recipe, ...)
  
  -- 메타데이터 (이벤트별 추가 정보)
  metadata JSONB DEFAULT '{}',
  
  -- 페이지 체류
  scroll_depth INT,                   -- 스크롤 깊이 (0~100%)
  time_on_page_sec INT,               -- 해당 페이지 체류 시간
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 인덱스
CREATE INDEX idx_ve_session ON visitor_events(session_id);
CREATE INDEX idx_ve_type ON visitor_events(event_type);
CREATE INDEX idx_ve_created ON visitor_events(created_at);
CREATE INDEX idx_ve_page ON visitor_events(page);
```

### 이벤트 타입 목록
```
-- 페이지 이동
page_view              — 페이지 진입
page_leave             — 페이지 이탈 (체류시간 포함)

-- 분석
analyze_start          — 분석 시작 (업로드/URL)
analyze_upload         — 파일 업로드
analyze_url            — URL 입력
analyze_waiting        — 대기 화면 진입
analyze_complete       — 분석 완료
analyze_abandon        — 대기 중 이탈

-- 결과 탭
tab_click              — 탭 전환 {tab_name: recipe/timeline/diagnosis/detail}
tab_stay               — 탭 체류 {tab_name, duration_sec}

-- 비교
compare_start          — 비교 시작
compare_select_a       — 영상 A 선택
compare_select_b       — 영상 B 선택
compare_complete       — 비교 완료

-- 히스토리
history_view           — 히스토리 목록 조회
history_reopen         — 과거 결과 재열람
history_delete         — 결과 삭제

-- 가이드
guide_view             — 가이드 페이지 진입
guide_section          — 가이드 특정 섹션 조회

-- 인증
login_start            — 로그인 시도
login_complete         — 로그인 성공
signup_complete        — 회원가입 완료

-- 공통
button_click           — 주요 버튼 클릭 {button_id}
scroll                 — 스크롤 이벤트 (25/50/75/100% 기준)
session_end            — 세션 종료 (beforeunload)
```

---

## Phase 2: 프론트엔드 트래커

### 2-1: SessionManager (신규)
```
frontend/src/lib/tracker/SessionManager.ts

역할:
- 페이지 로드 시 session_id 생성 (또는 기존 세션 재사용 — 30분 이내)
- visitor_id 생성/관리 (localStorage, 익명 UUID)
- 로그인 시 user_id 연결
- 환경 정보 수집 (device, os, browser, screen, language)
- UTM 파라미터 파싱
- 국가: Cloudflare Workers에서 CF-IPCountry → 응답 헤더로 전달

세션 규칙:
- 새 세션: 30분 이상 비활성 또는 새 탭
- 같은 세션: 30분 이내 활동
- session_id를 sessionStorage에 저장
- visitor_id를 localStorage에 저장
```

### 2-2: EventTracker (신규)
```
frontend/src/lib/tracker/EventTracker.ts

역할:
- track(eventType, metadata) 메서드
- 이벤트를 메모리 큐에 쌓고, 5초마다 배치 전송
- beforeunload 시 남은 큐 flush (navigator.sendBeacon)
- 실패 시 로컬 큐 유지 → 다음 전송 시 재시도

배치 전송:
- POST /api/track → 백엔드 엔드포인트
- 또는 Supabase 직접 insert (RLS 설정 필요)
- 5초 간격 debounce
- 최대 큐: 100개 (초과 시 오래된 것부터 drop)
```

### 2-3: usePageTracker() 훅 (신규)
```
frontend/src/hooks/usePageTracker.ts

역할:
- React Router의 location 변경 감지
- page_view 자동 전송
- page_leave 시 체류시간 계산 + 전송
- 스크롤 깊이 추적 (25/50/75/100% 기준점)
- App.tsx 또는 Layout.tsx에 한 번만 배치
```

### 2-4: 페이지별 이벤트 삽입
```
AnalyzePage.tsx   — analyze_start, analyze_upload, analyze_url, analyze_waiting, analyze_complete
ComparePage.tsx   — compare_start, compare_select_a/b, compare_complete
HistoryPage.tsx   — history_view, history_reopen, history_delete
GuidePage.tsx     — guide_view, guide_section
ReportPage.tsx    — tab_click, tab_stay
LoginPage.tsx     — login_start, login_complete, signup_complete
```

각 페이지에 `tracker.track('event_name', {metadata})` 1줄씩 추가.

---

## Phase 3: 백엔드 수집 엔드포인트

### 3-1: /api/track 엔드포인트 (신규)
```
backend/app/routes/track.py

POST /api/track
Body: {
  session_id: UUID,
  visitor_id: string,
  user_id?: UUID,
  session_info?: { device, os, browser, ... },  // 첫 이벤트에만
  events: [
    { event_type, page, element, metadata, scroll_depth, time_on_page_sec, timestamp }
  ]
}

처리:
1. session_id로 visitor_sessions 조회/생성 (upsert)
2. events를 visitor_events에 bulk insert
3. visitor_sessions.ended_at, event_count 업데이트
4. 응답: 200 OK (빈 body — 속도 우선)

Rate limit: IP당 60req/min
```

### 3-2: 국가 정보 전달
```
Cloudflare Workers (또는 Pages Functions)에서:
- 요청 헤더 CF-IPCountry 읽기
- 응답 헤더 X-Country로 전달
- 프론트에서 fetch 응답 헤더로 국가 확인

또는 /api/track 엔드포인트에서 직접:
- Cloud Run은 CF 프록시 뒤에 있으므로 X-Forwarded-For + 별도 GeoIP 필요
- 더 간단한 방법: Cloudflare Pages Functions middleware에서 country 주입
```

---

## Phase 4: 분석 결과 정규화

### 기존 results 테이블의 recipe_json에서 추출 → 별도 집계 테이블

### 테이블: `analysis_summary` (신규)
```sql
CREATE TABLE analysis_summary (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  result_id UUID REFERENCES results(id),
  job_id UUID REFERENCES jobs(id),
  user_id UUID,
  
  -- 영상 메타
  category TEXT,              -- identity.category_ko
  sub_category TEXT,          -- identity.sub_category_ko
  platform TEXT,              -- identity.platform
  duration_sec FLOAT,
  
  -- 제품 정보
  product_name TEXT,
  product_brand TEXT,
  
  -- 구조 패턴
  block_count INT,
  block_pattern TEXT,         -- "hook→diff→promo→promo→cta"
  hook_sub TEXT,              -- hook_sub 타입
  hook_strength TEXT,         -- strong/moderate/weak
  
  -- 소구 전략
  primary_appeal TEXT,        -- 가장 많은 appeal_type
  claim_count INT,
  strategy_types TEXT[],      -- 사용된 strategy 배열
  
  -- 스타일
  dominant_style TEXT,        -- 가장 높은 비율의 style
  style_distribution JSONB,
  
  -- 점수
  core_persuasion TEXT,
  
  -- 인물/제품
  has_face BOOLEAN,
  face_exposure_pct INT,
  product_exposure_pct INT,
  
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_as_category ON analysis_summary(category);
CREATE INDEX idx_as_platform ON analysis_summary(platform);
CREATE INDEX idx_as_appeal ON analysis_summary(primary_appeal);
```

### 저장 시점
- p12_build.py에서 recipe_json 저장할 때, 동시에 analysis_summary도 insert
- 또는 results 저장 후 트리거로 추출

---

## Phase 5: 온톨로지 기반 설계 (향후)

### 엔티티
```
User        — 사용자 (visitor_id / user_id)
Session     — 방문 세션
Video       — 분석된 영상
Category    — 상품 카테고리
Strategy    — 소구 전략 (experience_shift, price_anchor, ...)
BlockType   — 블록 타입 (hook, diff, promo, cta, ...)
AppealType  — 소구 유형 (composition, function, value, ...)
Style       — 영상 스타일 (demo, story, promotion, ...)
```

### 관계
```
User → HAS_SESSION → Session
Session → VIEWED → Page
Session → ANALYZED → Video
Video → BELONGS_TO → Category
Video → USES_STRATEGY → Strategy
Video → HAS_BLOCK_PATTERN → [BlockType sequence]
Video → APPEALS_BY → AppealType
Strategy → EFFECTIVE_FOR → Category (데이터 축적 후 계산)
```

→ Supabase의 관계형 DB로 먼저 구현, 충분히 쌓이면 그래프 DB 검토

---

## 작업 분할

| Phase | 내용 | 범위 | 예상 |
|-------|------|------|------|
| P1 | DB 스키마 (visitor_sessions + visitor_events + analysis_summary) | Supabase | 30분 |
| P2 | SessionManager + EventTracker + usePageTracker | 프론트 | 2시간 |
| P3 | /api/track 엔드포인트 | 백엔드 | 1시간 |
| P4 | 페이지별 이벤트 삽입 (6페이지) | 프론트 | 1시간 |
| P5 | analysis_summary 저장 로직 | 백엔드 p12_build | 30분 |
| P6 | 국가 정보 전달 (CF Pages Function) | 인프라 | 30분 |

## 완료 기준
- [ ] visitor_sessions 테이블에 세션 기록
- [ ] visitor_events 테이블에 이벤트 기록
- [ ] 모든 페이지에서 page_view/page_leave 자동 추적
- [ ] 분석/비교 실행 이벤트 추적
- [ ] 탭 전환 + 체류시간 추적
- [ ] analysis_summary에 분석 결과 정규화 저장
- [ ] 국가/디바이스/OS/브라우저 수집
- [ ] UTM 파라미터 수집
- [ ] npm run build 통과
- [ ] 백엔드 컴파일 통과

## 프라이버시/보안
- 개인 식별 정보(PII) 수집하지 않음 — IP 저장 안 함
- visitor_id는 랜덤 UUID (쿠키 아닌 localStorage)
- GDPR 고려: 추후 쿠키 배너 추가 검토
- RLS: visitor_events는 insert만 허용, select는 서비스 롤만
