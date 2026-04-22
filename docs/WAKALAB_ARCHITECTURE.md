# WakaLab 전체 설계 문서

> 최종 업데이트: 2026-03-15

---

## 1. 서비스 개요

### 1.1 컨셉
**WakaLab** — "숏폼 마케팅 영상 AI 분석 플랫폼"

영상을 넣으면 → **왜 잘되는지** + **어떻게 복제하는지** 알려주는 서비스.

### 1.2 핵심 가치
- 숏폼 영상의 **구조·소구·시각 연출·화법**을 AI가 정량/정성 분석
- "감"이 아닌 **데이터 기반** 영상 마케팅 의사결정
- 브라우저에서 바로 사용 (설치 없음, 프라이버시 보장)

### 1.3 서비스명 변천
SpicyView → WakaCut → WantView → **WakaLab** (현재)

### 1.4 도메인 & URL
- **도메인**: `wakalab.io` (가비아, Cloudflare NS)
- **프론트**: `wakain.pages.dev` → `wakalab.io` (Cloudflare Pages)
- **백엔드**: `wakain-api-*.asia-northeast3.run.app` (Cloud Run)
- **GitHub**: `github.com/ipsmartkim-wakawaka/wakain`

---

## 2. 시스템 아키텍처

```
┌─────────────┐     ┌──────────────┐     ┌──────────────┐
│   Browser   │────▶│  Cloudflare  │     │   Cloud Run  │
│ React + Vite│     │    Pages     │     │   FastAPI    │
│  Tailwind   │     │  (Frontend)  │     │  (Backend)   │
└─────────────┘     └──────────────┘     └──────┬───────┘
                                                │
                    ┌───────────────────────────┼──────────────────┐
                    │                           │                  │
              ┌─────▼──────┐   ┌────────────────▼───┐   ┌────────▼────────┐
              │  Supabase   │   │  Google Cloud      │   │  Cloudflare R2  │
              │  Auth + DB  │   │  Tasks Queue       │   │  (영상 저장)     │
              │  (Postgres) │   │  (비동기 작업 큐)    │   │                 │
              └─────────────┘   └────────────────────┘   └─────────────────┘
                                         │
                                ┌────────▼────────┐
                                │  Core Pipeline   │
                                │  (P1~P13)        │
                                │  Gemini 2.5 Flash│
                                │  + Soniox STT   │
                                └─────────────────┘
```

### 2.1 기술 스택

| 구분 | 기술 |
|------|------|
| **프론트엔드** | React + Vite + TypeScript + Tailwind CSS + shadcn/ui |
| **백엔드** | FastAPI (Python 3.14) + uvicorn |
| **DB** | Supabase (PostgreSQL) |
| **인증** | Supabase Auth (Google OAuth) |
| **영상 저장** | Cloudflare R2 (S3 호환) |
| **작업 큐** | Google Cloud Tasks (`wakain-jobs`, asia-northeast3) |
| **AI 분석** | Gemini 2.5 Flash (google-genai) |
| **STT** | Soniox API |
| **프론트 배포** | Cloudflare Pages |
| **백엔드 배포** | Google Cloud Run (asia-northeast3, memory 2Gi, concurrency 4) |
| **i18n** | react-i18next, path-based (`/en/`, `/ja/`, 한국어는 prefix 없음) |
| **폰트** | Pretendard Variable + Space Grotesk |
| **알림** | Slack Incoming Webhook (문의 접수 + 회원가입 알림) |

### 2.2 배포 파이프라인
```
코드 수정 → git commit → git push
                              ↓
프론트: npx wrangler pages deploy dist → Cloudflare Pages
백엔드: gcloud run deploy --source . → Cloud Run (Docker 빌드)
```
- CI/CD 자동화 없음 (수동 배포)
- GitHub Actions 시도 후 롤백 (peer dep + auth 이슈)

---

## 3. 핵심 기능

### 3.1 영상 분석 (Analyze)
- 영상 업로드 또는 URL 입력 → 13단계 AI 파이프라인 → 종합 리포트
- 지원 소스: 파일 업로드, YouTube/TikTok/Instagram URL
- 분석 시간: 약 1~3분 (영상 길이에 따라)

### 3.2 비교 분석 (Compare)
- 2~4개 분석 결과를 나란히 비교
- 소구 분포, 훅 강도, 구조 흐름 등 병렬 비교 UI
- 비동기 처리 (Cloud Tasks)

### 3.3 제작 가이드 (Guide)
- 분석 결과 기반 → 영상 제작 가이드 생성
- 씬별 구성, 소구 배치, 화법 추천
- 비동기 처리 (Cloud Tasks)

### 3.4 레이더 (Radar)
- 경쟁사 채널 모니터링 (Instagram 기반)
- 채널 등록 → 릴스 자동 수집 → 개별 분석

### 3.5 라이브러리 (Library)
- 분석 완료된 영상들의 목록 관리
- 즐겨찾기, 검색, 필터

### 3.6 인사이트 (Insights)
- 분석 데이터 집계 → 트렌드/패턴 시각화 (개발 중)

---

## 4. 분석 파이프라인 (Core: P1~P13)

### 4.1 파이프라인 개요

| 단계 | 이름 | 역할 | API 호출 | 줄 수 |
|------|------|------|----------|-------|
| **P1** | STT | Soniox 음성인식 | Soniox | 319 |
| **P2** | SCAN | 제품 식별 + 메타 + 오디오 분석 | Gemini | 133 |
| **P3** | EXTRACT | 프레임 추출 + 정량 분석 + SceneDetect | 로컬 | 233 |
| **P4** | CLASSIFY | 프레임 정성 분류 | Gemini | 248 |
| **P5** | TEMPORAL | 시간축·에너지 곡선 분석 | 로컬 | 224 |
| **P6** | SCENE | 씬별 집계 | 로컬 | 124 |
| **P7** | PRODUCT | 제품 특징(claims) 추출 | Gemini | 184 |
| **P7.5** | CLAIM GROUPING | 소구 그룹핑 + 구매이유 도출 | Gemini | 127 |
| **P8** | VISUAL | 씬별 영상 분석 (시각 표현) | Gemini | 192 |
| **P9** | ENGAGE | 리텐션 + 이탈 위험 분석 | Gemini | 181 |
| **P10** | SCRIPT | 대본 블록(11종) + 화법(α기법 21종) | Gemini | 264 |
| **P11** | MERGE | 씬 병합 + 스타일 산출 | 로컬 | 163 |
| **P12** | BUILD | RecipeJSON 조립 | 로컬 | 687 |
| **P13** | EVALUATE | 종합 평가 + 코칭 생성 | Gemini | 708 |

**총 core 코드: 5,591줄**

### 4.2 파이프라인 실행 흐름

```
영상 파일
  ↓
P1 (STT) ──────────────────────────────┐
P2 (SCAN) ─────────────────────────────┤
P3 (EXTRACT) → P4 (CLASSIFY) ─────────┤
                 ↓                     │
P5 (TEMPORAL)    P6 (SCENE)            │
                 ↓                     │
P7 (PRODUCT) → P7.5 (CLAIM GROUP) ────┤
P8 (VISUAL) ───────────────────────────┤
P9 (ENGAGE) ───────────────────────────┤
P10 (SCRIPT) ──────────────────────────┤
                                       ↓
                              P11 (MERGE)
                                       ↓
                              P12 (BUILD) → RecipeJSON
                                       ↓
                              P13 (EVALUATE) → 최종 RecipeJSON
```

### 4.3 각 단계 상세

#### P1: STT (음성인식)
- **입력**: 영상 파일
- **출력**: `STTOutput` (segments: [{start, end, text}], language)
- **API**: Soniox
- **특이사항**: 음성 없는 영상도 처리 가능 (빈 segments)

#### P2: SCAN (제품 식별)
- **입력**: 영상 파일 + P1 결과
- **출력**: `ScanOutput`
  - identity: name, brand, category, sub_category, platform, target_audience, is_marketing_video
  - meta: duration, aspect_ratio, audio(voice/music/sfx), human_presence, product_exposure_pct, product_first_appear
- **API**: Gemini (영상 + STT 컨텍스트)

#### P3: EXTRACT (프레임 추출)
- **입력**: 영상 파일
- **출력**: 프레임 이미지 + 정량 데이터 (해상도, 프레임레이트 등)
- **API**: 없음 (OpenCV + SceneDetect)
- **역할**: 씬 경계 감지, 프레임별 밝기/움직임 측정

#### P4: CLASSIFY (프레임 분류)
- **입력**: 추출된 프레임들
- **출력**: 각 프레임의 시각적 분류 결과
- **API**: Gemini

#### P5: TEMPORAL (시간축 분석)
- **입력**: P3 정량 데이터
- **출력**: 에너지 곡선, 시각 변화량 시계열
- **API**: 없음 (로컬 계산)

#### P6: SCENE (씬 집계)
- **입력**: P3 씬 경계 + P4 분류
- **출력**: 씬별 통합 정보 (duration, role, style)
- **API**: 없음

#### P7: PRODUCT (제품 소구 추출)
- **입력**: 영상 + P1 STT + P2 제품 정보
- **출력**: `ProductOutput`
  - claims[]: {type, claim, layer, source, strategy, time_range, verifiable, translation}
- **API**: Gemini
- **소구 타입**: composition(구성), function(기능), experience(경험), trust(신뢰), value(가치)
- **전략 태그**: experience_shift, loss_aversion, info_preempt, social_evidence, price_anchor

#### P7.5: CLAIM GROUPING (소구 그룹핑)
- **입력**: P7의 claims 리스트
- **출력**: claim_groups[], purchase_reasons[], core_selling_point
- **API**: Gemini
- **역할**: 중복 소구 통합, 핵심 구매 이유 도출

#### P8: VISUAL (시각 분석)
- **입력**: 영상 + P6 씬 목록
- **출력**: 씬별 visual_forms[], production 정보
  - visual_forms: [{form, method, target}]
    - form: product_shot, in_use, text_overlay, comparison, reaction, explanation, lifestyle, transition 등
    - method: hero_shot, close_up, self_use, text_overlay 등
  - production: {text_usage, dominant_shot_type, dominant_color_tone}
- **API**: Gemini

#### P9: ENGAGE (참여도 분석)
- **입력**: 영상 + P1 STT + P2 메타
- **출력**: `EngageOutput`
  - hook_strength, hook_type, hook_reason
  - retention_analysis: hook_scan(first_3s, first_8s), share/comment/rewatch_triggers
  - dropoff_analysis: risk_zones[], safe_zones[]
- **API**: Gemini

#### P10: SCRIPT (대본 구조 분석)
- **입력**: P1 STT + P2 메타 + P7 소구
- **출력**: `ScriptOutput`
  - blocks[]: {block, text, time_range, benefit_sub, product_claim_ref, other_reason, alpha, utterances}
  - flow_order: 블록 배치 순서
  - alpha_summary: 화법 기법 빈도 집계
- **API**: Gemini

##### 블록 타입 (11종)
| 블록 | 한국어 | 설명 |
|------|--------|------|
| hook | 첫 장면 | 시선 포착 |
| pain_point | 문제/공감 | 고민 제기 |
| differentiation | 차별점 | 경쟁 대비 차별화 |
| benefit | 장점 소개 | 핵심 베네핏 (sub: sensory/functional/emotional/process) |
| demo | 시연/사용법 | 제품 사용 장면 |
| proof | 증거/근거 | 입증 장면 |
| authority | 전문가/신뢰 | 권위 부여 |
| social_proof | 후기/반응 | 사회적 증거 |
| promotion | 할인/혜택 | 가격/프로모션 |
| cta | 행동 유도 | 구매/클릭 유도 |
| other | 기타 | 위 10개에 해당 없음 (other_reason 필수) |

##### 화법 α기법 (21종, 3카테고리)
- **emotion (9)**: empathy, fomo, anticipation, relief, curiosity, pride, nostalgia, frustration, null
- **structure (9)**: reversal, contrast, repetition, info_density, escalation, before_after, problem_solution, story_arc, null
- **connection (6)**: bridge_sentence, rhythm_shift, callback, question_answer, pause_emphasis, null

#### P11: MERGE (씬 병합)
- **입력**: P6 + P8 + P10
- **출력**: 씬-블록 매칭, 스타일 분포 산출
- **API**: 없음

#### P12: BUILD (RecipeJSON 조립)
- **입력**: 전 단계 결과
- **출력**: 완성된 `RecipeJSON` (strategy 한 줄 요약 포함)
- **API**: 없음 (로컬 조립)
- **역할**: 모든 분석 결과를 하나의 구조화된 JSON으로 통합

#### P13: EVALUATE (종합 평가)
- **입력**: RecipeJSON
- **출력**: evaluation 블록 추가
  - summary, checklist[10], strengths[], improvements[]
  - structure: {hook, body, cta} 각각에 strengths/improvements
  - positioning: {unique_angle, storytelling_format, why_it_works, contrast}
  - hook_analysis: {strength, reason, first_3s_energy, product_appear_sec, title_hook_alignment}
  - core_persuasion (핵심 설득 논리 한 문장)
  - recipe_eval: {current, suggestion, reason} (구조 흐름 개선안)
  - scene_evaluations: 씬별 한 줄 평가
- **API**: Gemini

---

## 5. 데이터 구조

### 5.1 RecipeJSON (v2.0) — 핵심 분석 결과

```
RecipeJSON
├── schema_version: "2.0"
├── identity                    ← P2
│   ├── name, brand
│   ├── category, category_ko
│   ├── sub_category, sub_category_ko
│   ├── platform, target_audience
│   └── is_marketing_video
├── meta                        ← P2
│   ├── duration, aspect_ratio, platform
│   ├── audio: {voice, music, sfx}
│   ├── human_presence: {type, has_face, face_exposure}
│   ├── target_audience
│   ├── product_exposure_pct, product_first_appear
│   ├── video_language, output_language
│   └── (없음: 원본 제목/조회수/좋아요 — recipe에 미포함)
├── summary                     ← P12
│   └── strategy: "한 줄 전략 요약"
├── style                       ← P11
│   ├── primary, secondary
│   └── distribution: {demo: 0.26, promotion: 0.52, ...}
├── script                      ← P10
│   ├── blocks[]: {block, text, time_range, benefit_sub, alpha, utterances, other_reason, ...}
│   ├── flow_order: ["hook", "pain_point", "differentiation", ...]
│   └── alpha_summary: {emotion: {...}, structure: {...}, connection: {...}}
├── scenes[]                    ← P8 + P11
│   ├── scene_id, role, style, style_sub, duration, time_range
│   ├── description
│   ├── visual_forms[]: {form, method, target}
│   ├── production: {text_usage, dominant_shot_type, dominant_color_tone}
│   ├── dropoff_risk
│   └── matched_blocks[]
├── visual                      ← P11
│   ├── rhythm: {total_cuts, avg_cut_duration, cut_rhythm, tempo_level, attention_arc}
│   │   └── attention_curve: {avg, points[], peak_timestamps[]}
│   ├── scenes[]: (= scenes 배열 동일)
│   ├── style_primary, style_secondary
│   └── style_distribution
├── product                     ← P7 + P7.5
│   ├── name, brand, category, sub_category
│   ├── is_marketing_video, multi_product
│   ├── claims[]: {type, claim, layer, source, strategy, time_range, verifiable, translation}
│   ├── claim_groups[]: {group_id, type, theme, core_message, mention_count, claim_indices}
│   ├── purchase_reasons[]: "핵심 메시지 (유형)"
│   └── core_selling_point: "한 문장 핵심 셀링포인트"
├── engagement                  ← P9
│   ├── retention_analysis
│   │   ├── hook_strength, hook_type, hook_reason
│   │   ├── hook_scan: {summary, first_3s, first_8s}
│   │   ├── share_triggers[], comment_triggers[], rewatch_triggers[]
│   └── dropoff_analysis
│       ├── risk_zones[]: {time_range, risk_level, reason}
│       └── safe_zones[]: {time_range, reason}
├── evaluation                  ← P13
│   ├── summary: "종합 평가 요약"
│   ├── core_persuasion: "핵심 설득 논리 한 문장"
│   ├── checklist[10]: {item, passed, category, evidence}
│   ├── strengths[]: {fact, comment, related_scenes[]}
│   ├── improvements[]: {fact, comment, suggestion, related_scenes[]}
│   ├── structure: {hook, body, cta} 각각에:
│   │   ├── scene_ids[], time_range, block_types[]
│   │   ├── strengths[]: {fact, comment, related_scenes[]}
│   │   └── improvements[]: {fact, comment, suggestion, related_scenes[]}
│   ├── positioning:
│   │   ├── unique_angle, storytelling_format, why_it_works
│   │   └── contrast: {common_belief, contrarian_reality}
│   ├── hook_analysis:
│   │   ├── strength (strong/moderate/weak), reason
│   │   ├── first_3s_energy, product_appear_sec, title_hook_alignment
│   ├── recipe_eval: {current[], suggestion, reason}
│   └── scene_evaluations: {"0": "설명", "1": "설명", ...}
└── pipeline                    ← P12
    ├── schema_version, analyzed_at
    ├── model_versions
    └── token_usage: {stages, total_input, total_output, estimated_cost_usd}
```

### 5.2 DB 스키마 (Supabase)

#### jobs (분석 작업)
| 컬럼 | 타입 | 설명 |
|------|------|------|
| id | uuid | PK |
| user_id | uuid | FK → auth.users |
| status | text | pending / processing / completed / failed |
| video_url | text | R2 key |
| video_name | text | 원본 파일명 |
| video_size_mb | float | 파일 크기 |
| duration_sec | float | 영상 길이 |
| product_name | text | 사용자 입력 제품명 (선택) |
| product_category | text | 사용자 입력 카테고리 (선택) |
| title | text | 원본 제목 (URL 분석 시) |
| thumbnail_url | text | 썸네일 URL |
| channel_name | text | 채널명 |
| source_url | text | 원본 URL |
| posted_at | timestamp | 게시일 |
| language | text | 분석 결과 언어 (ko/en/ja) |
| deleted_at | timestamp | 소프트 삭제 |
| created_at | timestamp | 생성일 |
| started_at | timestamp | 분석 시작 |
| completed_at | timestamp | 분석 완료 |
| error_message | text | 에러 메시지 |

#### results (분석 결과)
| 컬럼 | 타입 | 설명 |
|------|------|------|
| id | uuid | PK |
| job_id | uuid | FK → jobs |
| recipe_json | jsonb | **핵심: RecipeJSON v2.0** |
| summary_json | jsonb | 요약 (빠른 로딩용) |
| stt_json | jsonb | STT 원문 |
| style_json | jsonb | 스타일 정보 |
| product_json | jsonb | 제품 정보 |
| appeal_structure_json | jsonb | 소구 구조 |
| thumbnails_json | jsonb | 씬별 썸네일 URL |
| temporal_json | jsonb | 시간축 데이터 |
| persuasion_lens_json | jsonb | 설득 렌즈 |
| diagnosis_json | jsonb | 진단 (레거시) |
| prescriptions_json | jsonb | 처방 (레거시) |
| verdict_json | jsonb | 평결 (레거시) |
| caption_map_json | jsonb | 캡션 맵 (레거시) |
| campaign_id | uuid | 캠페인 ID |
| creative_group_id | uuid | 크리에이티브 그룹 |
| ownership | text | 소유권 |
| competitor_brand | text | 경쟁 브랜드 |
| product_id | uuid | FK → products |

#### user_profiles (사용자 프로필)
| 컬럼 | 타입 | 설명 |
|------|------|------|
| user_id | uuid | PK, FK → auth.users |
| name | text | 이름 |
| job_role | text | 직무 (온보딩) |
| company_type | text | 회사 유형 (온보딩) |
| categories | text[] | 관심 카테고리 (온보딩) |
| acquisition_channel | text | 유입 경로 (온보딩) |
| onboarding_completed | boolean | 온보딩 완료 여부 |
| company_name | text | 회사명 (추가정보) |
| monthly_video_count | text | 월 제작량 (추가정보) |
| team_size | text | 팀 규모 (추가정보) |
| interested_features | text[] | 관심 기능 (추가정보) |
| extra_info_completed | boolean | 추가정보 완료 |
| preferred_language | text | 선호 언어 |

#### user_quotas (사용량 관리)
| 컬럼 | 타입 | 설명 |
|------|------|------|
| user_id | uuid | FK → auth.users |
| plan | text | free/pro/max/ultra/enterprise/god |
| quotas | jsonb | {feature: {base, bonus, used}} |
| reset_at | timestamp | 다음 리셋 시점 |

#### analysis_scenes (정규화된 씬 데이터)
| 컬럼 | 타입 | 설명 |
|------|------|------|
| id | uuid | PK |
| result_id | uuid | FK → results |
| category_id | uuid | FK → categories |
| scene_order | int | 씬 순서 |
| time_start / time_end | float | 시간 범위 |
| style, style_sub | text | 스타일 |
| role | text | 역할 |
| visual_forms | jsonb | 시각 표현 |
| block_refs | text[] | 연결된 블록 |
| description | text | 설명 |

#### content_dna (콘텐츠 DNA — 교차 분석용)
| 컬럼 | 타입 | 설명 |
|------|------|------|
| result_id, job_id | uuid | FK |
| brand_id, channel_id | uuid | FK |
| category, subcategory, platform | text | 분류 |
| block_sequence | text[] | 블록 배치 순서 |
| block_count | int | 블록 수 |
| appeal_distribution | jsonb | 소구 분포 |
| style_distribution | jsonb | 스타일 분포 |
| hook_type, hook_strength | text | 훅 정보 |
| cut_count, cut_avg_duration, cut_rhythm | 편집 리듬 |
| dynamics_avg, dynamics_std | float | 시각 변화량 |
| views, likes, comments_count | int | 성과 지표 (외부) |
| roas, ctr | float | 광고 성과 (외부) |

#### 기타 테이블
- **categories**: 카테고리 마스터 (label_ko, label_en)
- **brands**: 브랜드 마스터 (name, aliases, category_id)
- **products**: 제품 마스터
- **channels**: 레이더 채널
- **compare_jobs**: 비교 분석 작업
- **guide_jobs**: 가이드 생성 작업
- **user_activity_logs**: 사용자 활동 로그

---

## 6. 요금제 & 온보딩

### 6.1 플랜 (6등급)

| 플랜 | 분석 | 비교 | 라이브러리 | 레이더 | 가이드 | 스크립트 | 검색 |
|------|------|------|-----------|--------|--------|---------|------|
| free | 5 | 2 | 20 | 1 | 3 | 1 | 10 |
| pro | 50 | 20 | 200 | 5 | 30 | 10 | 100 |
| max | 150 | 60 | 500 | 15 | 100 | 30 | 300 |
| ultra | 500 | 200 | 2000 | 50 | 300 | 100 | 1000 |
| enterprise | 2000 | 500 | 10000 | 200 | 1000 | 500 | 5000 |
| god | ∞ | ∞ | ∞ | ∞ | ∞ | ∞ | ∞ |

### 6.2 온보딩 인센티브
- **가입 시**: base quota (5/2/3)
- **온보딩 설문 완료**: +5 분석, +3 비교, +3 가이드
- **추가 정보 입력**: +10 분석, +5 비교, +5 가이드
- **최대 (free)**: 20 분석, 10 비교, 11 가이드

---

## 7. UI 구조 (프론트엔드)

### 7.1 페이지 목록

| 페이지 | 경로 | 설명 |
|--------|------|------|
| LandingPage | `/` | 랜딩 (비로그인) |
| LoginPage | `/login` | 로그인 |
| AnalyzePage | `/app/analyze` | 영상 업로드/URL 분석 |
| JobStatusPage | `/app/jobs/:id` | 분석 진행 상태 |
| ReportPage | `/app/report/:id` | **v2 분석 리포트** |
| ComparePage | `/app/compare` | 비교 분석 |
| LibraryPage | `/app/library` | 분석 결과 목록 |
| GuidePage | `/app/guide` | 가이드 시작 |
| GuideReportPage | `/app/guide/:id` | 가이드 결과 |
| RadarPage | `/app/radar` | 레이더 |
| InsightsPage | `/app/insights` | 인사이트 (개발 중) |
| ContactPage | `/app/contact`, `/contact` | 문의 |
| DemoReportPage | `/demo` | 비로그인 데모 리포트 |
| DashboardPage | `/dashboard` | 대시보드 (개발 중) |
| Admin pages | `/ctrl-8k3x7/*` | 어드민 |

### 7.2 리포트 UI 구조 (ReportPage)

리포트는 **4개 탭**으로 구성:

#### 탭 1: 요약 (TabSummary)
- `VideoSummaryCard` — 훅 강도, 시각 변화량, 소구 분포, 블록 수, 제품 노출률
- `SummarySection` — 전략 한 줄 요약
- `EvaluationSection` — 체크리스트, 강점, 개선점

#### 탭 2: 타임라인 (TabTimeline)
- `UnifiedTimeline` — 4층 레이어 통합 타임라인
  - Layer 1: 씬 막대 (색상 = 스타일)
  - Layer 2: 블록 막대 (색상 = 블록 타입)
  - Layer 3: 블록 라벨
  - Layer 4: 소구 태그
- `VideoPlayer` — 영상 재생 (시간 동기화)
- `TimelineDetail` — 선택 블록 상세

#### 탭 3: 코칭 (TabCoaching)
- `CoachingCard` — AI 코칭
  - 개선 제안 (improvements)
  - 구조별 평가 (hook/body/cta)
  - 강점
  - 씬별 평가
- 제작가이드 링크

#### 탭 4: 구조 분석 (TabStructure)
- `PositioningCard` — 포지셔닝 (앵글, 포맷, 효과 분석, 대비 구조)
- `HookAnalysisCard` — 훅 분석 (강도, 이유, 3초 에너지, 제품 등장 시점)
- `ProductClaimsCard` — 제품 소구 분석 (유형별 비율, 대표 소구, 전체 상세)

### 7.3 리포트에서 보여주지 않는 데이터 (recipe에 있으나 미표시)

| 데이터 | 위치 | 비고 |
|--------|------|------|
| identity (제품/브랜드/카테고리) | recipe.identity | 영상 기본 정보 카드 없음 |
| purchase_reasons | recipe.product | 구매 이유 리스트 |
| core_selling_point | recipe.product | 핵심 셀링포인트 |
| visual_forms (씬별 시각 표현) | recipe.scenes[].visual_forms | 소구 표현 방식 |
| core_persuasion | recipe.evaluation | 핵심 설득 논리 |
| recipe_eval (구조 개선안) | recipe.evaluation | 현재→추천 구조 |
| token_usage / estimated_cost | recipe.pipeline | 분석 비용 정보 |

---

## 8. 스타일 분류 체계

### 8.1 영상 스타일 (11종)
| 스타일 | 한국어 | 설명 |
|--------|--------|------|
| demo | 데모 | 사용법/시연 |
| review | 리뷰 | 후기/평가 |
| problem_solution | 문제해결 | 문제→해결 구조 |
| before_after | 전후비교 | 사용 전후 |
| story | 스토리 | 내러티브 |
| listicle | 리스트 | 나열형 |
| trend_ride | 트렌드 | 트렌드 활용 |
| promotion | 프로모션 | 할인/이벤트 |
| sensory | 감성 | 감각적 연출 |
| explanation | 설명 | 정보 전달 |
| visual | 시각적 | 비주얼 중심 |

### 8.2 소구 유형 (6종)
| 유형 | 한국어 | 설명 |
|------|--------|------|
| composition | 성분/원료 | 재료, 구성 |
| function | 기능/효과 | 제품 기능 |
| experience | 체험/후기 | 사용 경험 |
| trust | 신뢰/권위 | 인증, 전문가 |
| value | 가격/가치 | 가격 혜택 |
| comparison | 비교/차별 | 경쟁 비교 |

---

## 9. 인프라 상세

### 9.1 Cloud Run 설정
- **서비스**: `wakain-api`
- **리전**: `asia-northeast3` (서울)
- **프로젝트**: `bridge-487513`
- **메모리**: 2Gi
- **동시성**: 4 (분석 1건당 ~400MB 메모리)
- **최대 인스턴스**: 10
- **환경변수**: GEMINI_API_KEY, SONIOX_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_KEY, R2_*, GCP_PROJECT, CLOUD_TASKS_QUEUE, CLOUD_RUN_URL, SLACK_WEBHOOK_URL

### 9.2 Cloud Tasks
- **큐**: `wakain-jobs`
- **리전**: `asia-northeast3`
- **동시 실행**: max 8
- **디스패치**: 2/s
- **최대 재시도**: 3

### 9.3 Supabase
- **URL**: `btektycyknkqetmfmywc.supabase.co`
- **리전**: Asia-Pacific
- **플랜**: Free (Pro 업그레이드 예정)

### 9.4 Cloudflare
- **Pages 프로젝트**: `wakain`
- **R2 버킷**: 영상 업로드 저장
- **NS**: rachel.ns.cloudflare.com, shane.ns.cloudflare.com

---

## 10. 코드베이스 규모

| 구분 | 파일 수 | 줄 수 |
|------|---------|-------|
| 프론트엔드 | ~80 컴포넌트, 17 페이지 | ~18,500줄 |
| 백엔드 | 13 routes, 10 services | ~4,800줄 |
| Core 파이프라인 | 15 파이프라인, 4 스키마 | ~5,600줄 |
| **총합** | ~120 파일 | ~29,000줄 |

---

## 11. 현재 상태 & 남은 과제

### 11.1 완료된 기능
- ✅ 영상 분석 (파일 업로드 + URL)
- ✅ 13단계 AI 파이프라인 (v2.0)
- ✅ 4탭 리포트 UI
- ✅ 비교 분석 (비동기)
- ✅ 제작 가이드 (비동기)
- ✅ Google OAuth 로그인
- ✅ 6등급 요금제 + 온보딩 인센티브
- ✅ 다국어 지원 (ko/en/ja)
- ✅ 레이더 (Instagram 모니터링)
- ✅ 문의 폼 + Slack 알림
- ✅ SEO/OG 메타 + sitemap
- ✅ 디자인 시스템 Phase 1

### 11.2 미완료 / 계획 중
- [ ] 리포트에 영상 기본 정보 + 소구 데이터 표시 보강
- [ ] 인사이트 페이지 (데이터 집계/시각화)
- [ ] Report_v1 삭제 (DemoReportPage 마이그레이션 필요)
- [ ] 큰 파일 리팩토링 (radar.py 1,010줄, ReportPage_v2 764줄)
- [ ] 핵심 테스트 5~10개 + CI
- [ ] content_dna 활용 (교차 분석, 트렌드)
- [ ] 성과 지표 연동 (views/likes/ctr 외부 데이터)
- [ ] Google Search Console 등록
- [ ] Supabase Pro 업그레이드

---

## 12. 비용 구조

### 12.1 분석 1건당 비용
- **Gemini API**: ~$0.06 (P2+P4+P7+P7.5+P8+P9+P10+P13)
- **Soniox STT**: 별도 과금
- **Cloud Run**: 분석 시간 1~3분 (메모리 2Gi)
- **R2 저장**: 영상 크기만큼

### 12.2 월 고정 비용
- Supabase Free → Pro ($25/월 예정)
- 도메인 wakalab.io (연간)
- Cloudflare: Free 플랜
- Cloud Run: 사용량 비례

---

*이 문서는 WakaLab의 전체 설계를 기술한 것으로, 전략 논의 및 개발 방향 결정의 기초 자료로 활용됩니다.*
