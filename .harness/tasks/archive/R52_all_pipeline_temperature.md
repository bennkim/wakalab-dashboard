# R52: 전 파이프라인 temperature 0 통일

> 상태: 승인됨
> 대상: 백엔드 core/pipeline/*.py

---

## 변경 사항

모든 파이프라인의 Gemini API 호출에서 temperature를 0으로 통일.

### 대상 파일
- `core/pipeline/p02_scan.py`
- `core/pipeline/p04_product.py`
- `core/pipeline/p07_claims.py`
- `core/pipeline/p07_5_subcategory.py`
- `core/pipeline/p08_engagement.py`
- `core/pipeline/p09_visual.py`
- `core/pipeline/p13_evaluate.py`

### 방법
각 파일에서 `temperature` 파라미터를 찾아 0으로 변경.
temperature가 명시되지 않은 경우 `temperature=0`을 추가.

---

## 완료 기준
- [ ] 위 7개 파일 모두 temperature=0 설정
- [ ] P10은 이미 0이므로 건드리지 말 것
- [ ] `python3 -c "import ast; [ast.parse(open(f'core/pipeline/{f}').read()) for f in ['p02_scan.py','p04_product.py','p07_claims.py','p07_5_subcategory.py','p08_engagement.py','p09_visual.py','p13_evaluate.py']]; print('OK')"` 통과

## 하지 말 것
- ❌ p10_script.py 수정 (이미 완료)
- ❌ 프롬프트 내용 변경
- ❌ 프론트엔드 파일 수정
