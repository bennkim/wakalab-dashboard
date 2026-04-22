# R70: 조립 정리 — P6/P11→P12 흡수 + 미사용 코드 정리

## 목적
P6(씬 분할)과 P11(병합)을 P12에 흡수하고, 삭제된 Phase 관련 미사용 코드를 정리한다.

## 설계

### P6 → P12 흡수
- P6의 씬 분할 로직을 P12 안의 함수로 이동
- P3의 scene_boundaries + P4의 프레임 분류 → P12에서 직접 씬 생성
- `core/pipeline/p06_scene.py` 삭제

### P11 → P12 흡수
- P11의 시간축 매핑 로직을 P12 안의 함수로 이동
- 블록↔씬 시간 겹침 매핑
- `core/pipeline/p11_merge.py` 삭제

### RecipeJSON schema v3.0
- schema_version: "3.0"
- 삭제된 필드 정리 (flow_order, alpha_summary, hook 관련 등)

### 미사용 코드 정리
- enums.py에서 BlockType enum 삭제 (더 이상 사용 안 함)
- 사용되지 않는 import 정리
- __init__.py에서 삭제된 모듈 제거

## 파일 목록

| 파일 | 작업 |
|------|------|
| `core/pipeline/p06_scene.py` | 삭제 |
| `core/pipeline/p11_merge.py` | 삭제 |
| `core/pipeline/p12_build.py` | P6/P11 로직 흡수 |
| `core/orchestrator.py` | P6/P11 호출 제거 |
| `core/schemas/enums.py` | BlockType 삭제 |
| `core/schemas/recipe.py` | schema_version 3.0 |
| `core/pipeline/__init__.py` | 삭제된 모듈 제거 |

## 수용 기준
- [ ] 모든 Python 파일 컴파일 통과
- [ ] p06_scene.py, p11_merge.py 삭제됨
- [ ] orchestrator에서 P6, P11 호출 없음
- [ ] P12에서 씬 분할 + 시간축 매핑 수행
- [ ] schema_version "3.0"
