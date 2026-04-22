# AGENTS.md — WakaLab Analyzer

> 영상 분석 파이프라인 엔진. 14단계 분석으로 숏폼 마케팅 영상을 해부한다.

## 실행

```bash
cd analyzer
pip install -r requirements.txt
python main.py
```

## 디렉토리 구조

```
analyzer/
├── main.py                    # 엔트리포인트
├── src/
│   ├── video_analyzer.py      # 메인 분석 오케스트레이터
│   ├── integrated_analyzer.py # 통합 분석기
│   │
│   ├── # --- 전처리 (Track A) ---
│   ├── stt_extractor.py       # Phase 0: 음성→텍스트 (Soniox)
│   ├── product_scanner.py     # Phase 0.1: 제품/브랜드 자동 감지
│   ├── scene_detect.py        # Phase 0.5: 장면 전환 감지
│   ├── frame_extractor.py     # Phase 0+1: 프레임 추출
│   ├── frame_quant.py         # 프레임 수치 분석 (밝기/채도/대비)
│   ├── frame_qual.py          # 프레임 품질 분석
│   │
│   ├── # --- 프레임/영상 분석 (Track B) ---
│   ├── gemini_client.py       # Gemini API 클라이언트
│   ├── scene_aggregator.py    # 장면 집계
│   ├── scene_merger.py        # 장면 병합
│   ├── temporal_analyzer.py   # 시간축 분석
│   │
│   ├── # --- 판단/생성 (Track C) ---
│   ├── appeal_clusterer.py    # 소구점 클러스터링
│   ├── appeal_labels.py       # 소구점 라벨링
│   ├── caption_mapper.py      # 자막 매핑
│   ├── diagnosis_engine.py    # 진단 엔진
│   ├── prescription_engine.py # 처방 엔진
│   ├── persuasion_lens.py     # 설득 기법 분석
│   ├── marketer_judge.py      # 마케터 관점 평가
│   ├── dropoff_predictor.py   # 이탈 구간 예측
│   ├── style_classifier.py    # 스타일 분류
│   ├── comparator.py          # 비교 분석
│   ├── recipe_builder.py      # 레시피 빌더
│   ├── report_generator.py    # 리포트 생성
│   │
│   ├── schemas.py             # 데이터 스키마
│   └── style_profiles/        # 스타일 프로파일 데이터
├── requirements.txt
├── SPEC.md                    # 분석기 스펙
└── ROADMAP_v2.md              # v2 로드맵
```

## 코드 규칙

- Pydantic 모델로 입출력 타입 정의
- Gemini API 호출은 `gemini_client.py` 통해서만
- 비용 주의: Flash Lite vs Flash 구분해서 사용 (가벼운 분석은 Lite)
- `asyncio.gather`로 병렬 가능한 단계는 병렬 실행

## 파이프라인 구조

14단계가 Track A(전처리) → Track B(AI 분석) → Track C(로컬 판단) 순서로 실행.
**반드시 `ARCHITECTURE.md` (루트)를 읽고 수정할 것.** 단계 간 의존성이 복잡하다.

## 주의사항

- Gemini API 호출 비용: 불필요한 반복 호출 절대 금지
- Soniox API: STT 추출 시 API 키 필요
- OpenCV: `headless` 버전 사용 (GUI 불필요)
- `core/` 모듈과 공유 스키마 사용 — 양쪽 일관성 유지
