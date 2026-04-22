# R74-T1c: recipe_builder.py 분리

## 대상
`analyzer/src/recipe_builder.py` (981줄)

## 분리 구조
```
analyzer/src/
├── recipe_builder.py         → 레시피 조합 로직 (~500줄)
└── recipe_templates.py       → 템플릿/상수 정의 (~480줄)
```

## 작업 순서
1. `recipe_builder.py`를 읽고 상수/템플릿과 로직 구분
2. `recipe_templates.py`에 분배:
   - 상수 딕셔너리 (전략, 패턴, 템플릿 텍스트 등)
   - 데이터 매핑 테이블
3. `recipe_builder.py`는 로직만 남기고 `from .recipe_templates import ...`

## 규칙
- 기존 public API 유지
- `from analyzer.src.recipe_builder import X` 호환 유지
- 각 파일 최대 500줄
- 코드 동작 변경 없음

## 수용 기준
- [ ] `python -c "from analyzer.src.recipe_builder import *"` 정상
- [ ] 각 파일 500줄 이내
- [ ] git commit 하지 말 것
