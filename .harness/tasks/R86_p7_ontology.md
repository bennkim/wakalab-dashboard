# R86: P7 확장 (ClaimLevel + AppealDirection) + P2 ProductCategory

## 목적
온톨로지 Tier 1 필드를 P7과 P2에 추가한다.
Gemini 추가 호출 0건 — 기존 프롬프트 확장만.

---

## Task 1: Enum 추가 (`core/schemas/enums.py`)

```python
class ClaimLevel(str, Enum):
    CATEGORY = "category"
    PRODUCT = "product"
    PROOF = "proof"
    OFFER = "offer"
    URGENCY = "urgency"

class AppealDirection(str, Enum):
    ADVANTAGE = "advantage"
    DIFFERENTIATION = "differentiation"
    RISK_REMOVAL = "risk_removal"
    AUTHORITY = "authority"
    SPECIFIC_RESULT = "specific_result"
    EXPERIENCE = "experience"
    URGENCY_TRIGGER = "urgency_trigger"
    VALUE_DEAL = "value_deal"
    SPEC = "spec"
    SOCIAL_VALIDATION = "social_validation"

class ProductCategoryEnum(str, Enum):
    HEALTH_SUPPLEMENT = "health_supplement"
    SKINCARE = "skincare"
    COSMETICS = "cosmetics"
    FOOD_DELIVERY = "food_delivery"
    FASHION = "fashion"
    ELECTRONICS = "electronics"
    EDUCATION = "education"
    FINANCE = "finance"
    FITNESS = "fitness"
    PET = "pet"
    HOME = "home"
    FOOD_PRODUCT = "food_product"
    BEVERAGE = "beverage"
    BABY_KIDS = "baby_kids"
    TRAVEL = "travel"
    APP_SERVICE = "app_service"
    OTHER = "other"
```

---

## Task 2: P2 프롬프트에 ProductCategory 추가 (`core/pipeline/p02_scan.py`)

기존 product.category 출력에 ProductCategoryEnum 선택지 추가:

```
현재: category (food/beauty/fashion/electronics/home/health/kids/pet/fnb/travel/education/finance/other)
변경: category (health_supplement/skincare/cosmetics/food_delivery/fashion/electronics/education/finance/fitness/pet/home/food_product/beverage/baby_kids/travel/app_service/other)
```

ScanOutput의 product.category 타입은 문자열 유지 (enum 강제 아님, 하위 호환).

---

## Task 3: P7 프롬프트에 claim 필드 확장 (`core/pipeline/p07_product.py`)

### claim 출력 구조 변경

```
현재:
  { "type": "function", "claim": "...", "evidence": "...", "objectivity": "fact", "strategy": "..." }

변경:
  { "type": "function", "level": "product", "appeal_direction": "advantage", "claim": "...", "evidence": "...", "objectivity": "fact", "strategy": "..." }
```

### 프롬프트에 정의 추가

```
## Claim Level (소구 구체성):
- category: 카테고리 레벨 — 누구나 할 수 있는 말 ("다이어트 힘들다")
- product: 제품 차별화 — 이 제품만의 것 ("자세 교정으로 라인 생성")
- proof: 증거/권위 ("130만 유튜버 추천")
- offer: 오퍼/프로모션 ("실패 시 100% 환급")
- urgency: 긴급성/FOMO ("내년 봄 마지막 기회")

## Appeal Direction (소구 프레이밍):
- advantage: 장점 강조
- differentiation: 차별화
- risk_removal: 위험 제거
- authority: 전문가/인증
- specific_result: 구체적 결과
- experience: 사용 경험/감각
- urgency_trigger: 긴급성 유발
- value_deal: 가성비/혜택
- spec: 스펙/수치
- social_validation: 다른 사람도 선택
```

### ProductClaim 스키마 확장 (`core/schemas/pipeline.py`)

```python
class ProductClaim(BaseModel):
    type: str = ""
    claim: str = ""
    evidence: str = ""
    objectivity: str = ""
    strategy: str | None = None
    level: str | None = None           # ClaimLevel — 신규
    appeal_direction: str | None = None  # AppealDirection — 신규
```

---

## 수정 금지
- `core/pipeline/p01_stt.py`, `p03_extract.py`, `p04_classify.py`
- `core/pipeline/p10_script.py`, `p_hook.py`, `p_scene.py`
- `core/pipeline/p12_build.py`, `p13_evaluate.py`
- `core/orchestrator.py`
- `frontend/`, `backend/app/`

## 수용 기준
- [ ] ClaimLevel, AppealDirection, ProductCategoryEnum enum 정의
- [ ] P2 프롬프트에 ProductCategory 선택지 반영
- [ ] P7 프롬프트에 level + appeal_direction 추가
- [ ] ProductClaim에 level + appeal_direction 필드 추가
- [ ] 전체 Python 컴파일 통과
- [ ] git commit

## 예상 공수: 1시간
