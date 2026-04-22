# R50: hook 블록 서브타입 추가

> 상태: Plan 작성 완료 — **승인 대기**
> 작성일: 2026-03-16
> 영향 범위: P10 프롬프트 + 스키마 + 프론트 표시

---

## 0. 문제 정의

### 0.1 현상
hook 블록이 "첫 장면"이라고만 표시되어, **어떤 전략의 훅인지** 알 수 없음.

**실제 사례:**

| 영상 A hook | 영상 B hook |
|-------------|-------------|
| "잠깐만요! 비밀 댓글 떴어요!" | "첫 젓가락 가져가세요! 특가 역대 최저가!" |
| → **호기심 유발형** | → **가격 소구형** |

두 훅은 완전히 다른 전략인데, 둘 다 "첫 장면(hook)"으로만 표시됨.
크로스 분석에서도 "훅 유형" 항목이 비어있거나 의미 없는 값.

### 0.2 해결
benefit에 `benefit_sub` (sensory/functional/emotional/process)가 있는 것처럼,
hook에도 `hook_sub` 서브타입을 추가.

---

## 1. hook_sub 유형 정의

| hook_sub | 설명 | 예시 |
|----------|------|------|
| `curiosity` | 호기심/궁금증 유발 | "이거 모르면 후회해요", "비밀 댓글 떴어요!" |
| `price` | 가격/할인으로 시선 포착 | "8000원대라고?!", "역대 최저가!" |
| `fomo` | 긴급성/한정/놓치면 후회 | "한정 수량!", "지금 아니면 없어요" |
| `question` | 질문으로 시청자 참여 유도 | "이거 써봤어요?", "혹시 아직도?" |
| `shock` | 충격/놀람/반전 | "이게 진짜라고?!", "역대급 사건" |
| `empathy` | 공감/문제 제기로 진입 | "피부 때문에 스트레스죠?", "다이어트 실패?" |
| `trend` | 트렌드/바이럴 언급 | "요즘 틱톡에서 난리 난", "인스타 핫템" |

### 1.1 기존 hook_type과의 관계
P8(ENGAGEMENT)에서 이미 `hook_scan.hook_type`이 있음 (benefit, curiosity 등).
하지만 이건 engagement 분석 관점이고, P10의 `hook_sub`는 **대본/설득 전략 관점**.

- P8 hook_type: "이 훅이 어떤 감정을 자극하는가" (분석적)
- P10 hook_sub: "이 훅이 어떤 설득 전략을 사용하는가" (전략적)

둘은 보완적이므로 별개 필드로 유지.

---

## 2. 변경 사항

### 2.1 P10 프롬프트 (`core/pipeline/p10_script.py`)

Block types 섹션의 hook 설명 변경:
```
기존:
- hook: 첫 3초 시청자 주의 포착

변경:
- hook: 첫 3초 시청자 주의 포착 (sub: curiosity/price/fomo/question/shock/empathy/trend)
```

Output 예시에 `hook_sub` 추가:
```json
{"block": "hook", "hook_sub": "curiosity", "text": "...", ...}
```

### 2.2 스키마 (`core/schemas/pipeline.py`)

ScriptBlock 모델에 `hook_sub` 필드 추가:
```python
hook_sub: str | None = None  # curiosity/price/fomo/question/shock/empathy/trend
```

### 2.3 후처리 (`core/pipeline/p10_script.py`)

`_normalize_response()`에 hook_sub 검증 추가:
```python
_VALID_HOOK_SUBS = {"curiosity", "price", "fomo", "question", "shock", "empathy", "trend"}

# hook이 아닌 블록에 hook_sub이 있으면 삭제
# hook인데 hook_sub이 없거나 유효하지 않으면 null
```

### 2.4 프론트엔드

**대본 모달 (ScriptModal.tsx)**:
- hook 블록 표시 시 `hook_sub`를 서브 태그로 표시
- 예: `[첫 장면] 호기심` 또는 `[첫 장면 · 가격]`

**i18n**:
```json
{
  "hookSub": {
    "curiosity": "호기심",
    "price": "가격",
    "fomo": "긴급성",
    "question": "질문",
    "shock": "충격",
    "empathy": "공감",
    "trend": "트렌드"
  }
}
```

**리포트 타임라인탭**: hook 블록에 서브타입 뱃지 추가

**크로스 분석 구조비교**: "훅 유형" 행에 hook_sub 값 표시

### 2.5 크로스 분석 (`backend/app/services/compare.py`)

`_extract_value()` key=="hook_type" 부분에서:
- 기존: `engagement.retention_analysis.hook_type` (P8)
- 추가: `script.blocks[0].hook_sub` (P10) — 첫 번째 hook 블록의 sub 값
- 둘 다 있으면 hook_sub 우선 표시

---

## 3. 변경 파일

| 파일 | 변경 내용 |
|------|----------|
| `core/pipeline/p10_script.py` | 프롬프트 hook 설명 + hook_sub 후처리 |
| `core/schemas/pipeline.py` | ScriptBlock에 hook_sub 필드 추가 |
| `backend/app/services/compare.py` | _extract_value hook_type에 hook_sub 반영 |
| `frontend/src/components/Report/ScriptModal.tsx` | hook_sub 서브 태그 표시 |
| `frontend/src/locales/ko.json`, `en.json`, `ja.json` | hookSub i18n |

---

## 4. 완료 기준

- [ ] P10 프롬프트에 hook_sub 7종 명시
- [ ] ScriptBlock 스키마에 hook_sub 필드 추가
- [ ] _normalize_response()에서 hook_sub 검증
- [ ] 프론트 대본 모달에 hook_sub 서브 태그 표시
- [ ] 크로스 분석 "훅 유형"에 hook_sub 값 반영
- [ ] i18n ko/en/ja
- [ ] `npm run build` 에러 없음
- [ ] Python syntax OK

---

## 5. 하지 말 것

- ❌ P8 hook_scan.hook_type을 삭제하거나 변경하지 말 것 (별개 분석)
- ❌ benefit_sub 로직을 변경하지 말 것
- ❌ 기존 분석 결과의 recipe_json을 수정하지 말 것

---

*이 작업은 R48(블록 일관성) 위에 얹히는 개선으로, hook 블록의 전략적 의미를 명확히 합니다.*
