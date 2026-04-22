# R100: 코칭탭 폴리시 — 환각 방지 + UI 보강

> 작성: 브릿지
> 선행: R96-D (코칭탭 재설계) ✅

---

## 변경 사항 (3가지)

### 1. P13 환각 방지 — 없는 데이터 생성 금지

**파일**: `core/pipeline/p13_evaluate.py`

프롬프트 `## Output Rules` 섹션에 추가:
```
- 데이터에 없는 수치를 절대 만들지 마라 (시청 지속률, 전환율, 조회수 등 — 우리 파이프라인에 없는 외부 지표)
- 사용 가능한 정량 데이터: attention_avg (비주얼 에너지), block_type, time_range, hook_verdict만
- "평균 시청 지속률 51%" 같은 표현 금지 — 우리에게 이 데이터가 없다
```

### 2. 블록 번호 + seekTo 보강

**파일**: `frontend/src/components/Report/tabs/TabCoaching.tsx`

블록별 코칭 카드에:
- 블록 인덱스 번호 추가: `#1`, `#2`, `#3` ...
- 시간 범위 클릭 시 seekTo 동작 확인 (이미 있으면 OK)

변경 전:
```
⚠️ [프로모션] 0:00~0:02  avg 59
```

변경 후:
```
⚠️ #1 [프로모션] ▶ 0:00~0:02  에너지 59
```

- `#1` — 블록 순서 번호
- `▶` 아이콘 — 클릭하면 해당 시간으로 seekTo
- `에너지 59` — "avg" 대신 명확한 라벨

### 3. 어텐션 → 비주얼 에너지 라벨 변경

코칭탭에서 `avg {숫자}` 표시를 `에너지 {숫자}`로 변경.

**파일**: `frontend/src/components/Report/tabs/TabCoaching.tsx`

변경 전:
```tsx
<span className="text-xs text-gray-400">avg {c.attention_avg}</span>
```

변경 후:
```tsx
<span className="text-xs text-gray-400">⚡ {t('report.visualEnergy', '에너지')} {c.attention_avg}</span>
```

locales 키 추가:
- ko: "에너지"
- en: "Energy"
- ja: "エネルギー"

---

## 수용 기준

### 자동 검증
```bash
python3 -c "import ast, pathlib; [ast.parse(p.read_text()) for p in pathlib.Path('core').rglob('*.py') if '__pycache__' not in str(p)]; print('OK')"
cd frontend && npm run build
```

### 기능 검증
1. P13 프롬프트에 "시청 지속률" 같은 외부 지표 생성 금지 규칙 포함 확인
2. 코칭탭 블록 카드에 `#1`, `#2` 번호 표시
3. 시간 범위 클릭 시 seekTo 동작
4. "avg" 대신 "에너지" 라벨 표시

### 수정 금지 파일
- `core/pipeline/p12_build.py`
- `core/pipeline/p04_classify.py`
- `core/pipeline/p_hook.py`
- `backend/app/config.py`
