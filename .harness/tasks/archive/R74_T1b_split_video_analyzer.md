# R74-T1b: video_analyzer.py 분리

## 대상
`analyzer/src/video_analyzer.py` (1,283줄)

## 분리 구조
```
analyzer/src/
├── video_analyzer.py         → 메인 분석 오케스트레이터 (~300줄)
├── frame_extractor.py        → 프레임 추출/처리
└── video_metrics.py          → 메트릭 계산 로직
```

## 작업 순서
1. `video_analyzer.py`를 읽고 클래스/함수 목록 파악
2. 역할별로 2개 파일에 분배:
   - `frame_extractor.py`: 프레임 추출, 이미지 처리, 썸네일 관련
   - `video_metrics.py`: 시각 변화량, 씬 감지 점수, 메트릭 계산
3. `video_analyzer.py`는 오케스트레이터만 남기고 re-export
4. 파일 내부 import 정리

## 규칙
- 기존 public API 유지
- `from analyzer.src.video_analyzer import X` 호환 유지
- 각 파일 최대 500줄
- 코드 동작 변경 없음

## 수용 기준
- [ ] `python -c "from analyzer.src.video_analyzer import *"` 정상
- [ ] 각 파일 500줄 이내
- [ ] git commit 하지 말 것
