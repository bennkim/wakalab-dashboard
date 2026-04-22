# AGENTS.md — WakaLab Core

> 공유 모듈. backend + analyzer 양쪽에서 import하는 핵심 코드.

## 구조

```
core/
├── __init__.py
├── gemini_utils.py      # Gemini API 유틸리티 (공통 호출 래퍼)
├── orchestrator.py      # 파이프라인 오케스트레이터
├── pipeline/            # 14단계 파이프라인 모듈
│   ├── p01_stt.py       # STT 추출
│   ├── p02_scan.py      # 제품 스캔
│   ├── p03_extract.py   # 프레임 추출
│   ├── p04_classify.py  # 분류
│   ├── p05_temporal.py  # 시간축 분석
│   ├── p06_scene.py     # 장면 분석
│   ├── p07_product.py   # 제품 분석
│   ├── p08_visual.py    # 시각 분석
│   ├── p09_engage.py    # 몰입도 분석
│   ├── p10_script.py    # 스크립트 분석
│   ├── p11_merge.py     # 병합
│   ├── p12_build.py     # 빌드
│   └── p13_evaluate.py  # 평가
└── schemas/             # Pydantic 스키마
    ├── enums.py         # 열거형 정의
    ├── evaluation.py    # 평가 스키마
    ├── pipeline.py      # 파이프라인 데이터 스키마
    └── recipe.py        # 레시피 스키마
```

## 규칙

- **이 모듈을 수정하면 backend + analyzer 양쪽 영향을 반드시 확인**
- 스키마 변경 시 하위 호환성 유지 (Optional 필드 추가, 기존 필드 삭제 금지)
- `pipeline/` 파일명의 번호(p01~p13)는 실행 순서와 대응
- Gemini 호출 로직은 `gemini_utils.py`에 집중 — 직접 API 호출 금지
- `orchestrator.py`가 파이프라인 실행 순서를 제어 — 단계 추가/삭제 시 여기도 수정
