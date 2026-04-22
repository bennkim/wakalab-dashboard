# R74-T1a: integrated_analyzer.py 분리

## 대상
`analyzer/src/integrated_analyzer.py` (1,548줄)

## 분리 구조
```
analyzer/src/
├── integrated_analyzer.py    → 오케스트레이터 + re-export (~200줄)
├── classifier.py             → 분류 로직
├── content_analyzer.py       → 콘텐츠 분석
└── diagnosis.py              → 진단 엔진
```

## 작업 순서
1. `integrated_analyzer.py`를 읽고 클래스/함수 목록 파악
2. 역할별로 3개 파일에 분배:
   - `classifier.py`: 카테고리/장르 분류 관련 함수
   - `content_analyzer.py`: 영상 콘텐츠 분석(어필, 구조, 스타일 등)
   - `diagnosis.py`: 진단/점수 산정 로직
3. `integrated_analyzer.py`는 오케스트레이터만 남기고, 나머지는 re-export:
   ```python
   from analyzer.src.classifier import *
   from analyzer.src.content_analyzer import *
   from analyzer.src.diagnosis import *
   ```
4. 파일 내부 import 정리 (순환 의존 금지)

## 규칙
- 기존 public API 유지 (함수명, 클래스명, 파라미터 변경 금지)
- 외부에서 `from analyzer.src.integrated_analyzer import X` 하던 코드 깨지면 안 됨
- 각 파일 최대 500줄
- 코드 동작 변경 없음

## 수용 기준
- [ ] `python -c "from analyzer.src.integrated_analyzer import *"` 정상
- [ ] 각 파일 500줄 이내
- [ ] git commit 하지 말 것
