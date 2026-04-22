# R61: 레시피탭 3대 개선 (폰트 통일 + 소구 재편 + 스타일 해설)

## 변경 1: 폰트 일관성 통일

### 규칙
| 요소 | 크기 | 색상 | 굵기 |
|------|------|------|------|
| 섹션 아이콘+제목 | `text-base` (16px) | `text-gray-900` | `font-semibold` |
| 섹션 부제/설명 라벨 | `text-xs` (12px) | `text-gray-500` | `font-medium` |
| 본문 텍스트 | `text-sm` (14px) | `text-gray-700` | `font-normal` |
| 메트릭 값 | `text-sm` (14px) | 색상별 (emerald/red/gray) | `font-bold` |
| 메트릭 라벨 | `text-[10px]` | `text-gray-400` | normal |
| 태그/배지 | `text-xs` (12px) | 배경색별 | `font-medium` |
| 인용문 (핵심공식) | `text-sm` (14px) | `text-gray-800` | `font-medium italic` |

### 적용 대상
- TabRecipe.tsx 전체
- PositioningCard.tsx
- CoreFormulaCard.tsx
- AppealPointsCard.tsx (재작성)
- StyleDistributionBar.tsx
- HookFormulaCard.tsx

모든 섹션의 제목이 동일한 `text-base font-semibold text-gray-900` 패턴인지 확인.
본문은 모두 `text-sm text-gray-700`.

---

## 변경 2: 소구 포인트 재편 → "설득 전략"

### 현재 (삭제)
테이블: 제품 특징 | 소구 방식 | 영상 속 표현

### 새 구조
AppealPointsCard.tsx를 완전 재작성:

```tsx
<div className="bg-white rounded-2xl border border-gray-100 p-4">
  {/* 섹션 제목 */}
  <p className="text-base font-semibold text-gray-900 mb-3">
    🎯 설득 전략
  </p>
  
  {/* 핵심 설득 흐름 (evaluation.core_persuasion 요약 — 이미 위에 있으므로 여기선 생략 가능) */}
  
  {/* 전략 카드 리스트 */}
  {claims.map((claim, i) => (
    <div key={i} className="border-b border-gray-50 last:border-0 py-3">
      {/* 전략 태그 + 설명 */}
      <div className="flex items-start gap-2 mb-1.5">
        <span className="shrink-0 text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600">
          {strategyLabel}
        </span>
        <p className="text-sm text-gray-700">{claim.claim}</p>
      </div>
      
      {/* 대본 인용 */}
      {scriptQuote && (
        <div className="ml-0 mt-1.5 pl-3 border-l-2 border-indigo-100">
          <p className="text-xs text-gray-500 mb-0.5">📝 대본</p>
          <p className="text-sm text-gray-600 italic">"{scriptQuote}"</p>
        </div>
      )}
    </div>
  ))}
</div>
```

### 대본 인용 매칭 로직
각 claim에는 `time_range: [start, end]`가 있고, script.blocks에도 `time_range`와 `text`가 있음.

매칭 방법:
```typescript
function findScriptQuote(claim: ProductClaim, blocks: ScriptBlock[]): string | null {
  // claim.time_range와 겹치는 block의 text를 가져옴
  const [claimStart, claimEnd] = claim.time_range;
  for (const block of blocks) {
    const [blockStart, blockEnd] = block.time_range;
    // 시간 범위 겹침 체크
    if (claimStart < blockEnd && claimEnd > blockStart) {
      // block.utterances가 있으면 더 정확한 매칭
      if (block.utterances?.length) {
        const matched = block.utterances.filter(u => 
          u.time_range[0] < claimEnd && u.time_range[1] > claimStart
        );
        if (matched.length > 0) {
          return matched.map(u => u.text).join(' ');
        }
      }
      return block.text;
    }
  }
  return null;
}
```

- utterances가 있으면 time_range 매칭으로 정확한 문장 추출
- 없으면 block.text 전체 사용
- 매칭 안 되면 대본 인용 부분 숨김 (null)

### i18n 키 변경
- `appealPoints.title` → `appealPoints.title` 값 변경: "소구 포인트" → "설득 전략"
- `appealPoints.feature` → 삭제
- `appealPoints.strategy` → 삭제
- `appealPoints.expression` → 삭제
- 신규: `appealPoints.scriptQuote` → "대본" / "Script" / "台本"

---

## 변경 3: 스타일 구성 해설 추가

### 현재
StyleDistributionBar만 표시 (막대 그래프)

### 추가: 스타일 해설 텍스트
TabRecipe.tsx의 스타일 구성 섹션에 해설 생성 함수 추가:

```typescript
function generateStyleSummary(distribution: Record<string, number>, lang: string): string {
  const sorted = Object.entries(distribution)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);
  
  if (sorted.length === 0) return '';
  
  const top = sorted[0];
  const topLabel = getStyleLabel(top[0], lang);
  const topPct = Math.round(top[1] * 100);
  
  if (lang === 'ko') {
    if (sorted.length === 1) {
      return `이 영상은 ${topLabel} 스타일(${topPct}%)로 구성되어 있습니다.`;
    }
    const second = sorted[1];
    const secondLabel = getStyleLabel(second[0], lang);
    const secondPct = Math.round(second[1] * 100);
    return `이 영상의 ${topPct}%는 ${topLabel}으로 구성되어 있으며, ${secondLabel}(${secondPct}%)을 함께 활용하고 있습니다.`;
  }
  // en/ja도 유사 패턴
  ...
}
```

TabRecipe.tsx에서 StyleDistributionBar 아래에:
```tsx
{/* 스타일 해설 */}
<p className="text-sm text-gray-600 mt-2">
  {generateStyleSummary(data.style.distribution, lang)}
</p>
```

---

## 수정 파일 요약

| 파일 | 변경 내용 |
|------|-----------|
| `AppealPointsCard.tsx` | 완전 재작성 — 전략 카드 + 대본 인용 |
| `TabRecipe.tsx` | 스타일 해설 함수 + 폰트 통일 점검 |
| `StyleDistributionBar.tsx` | 폰트 규칙 점검 |
| `PositioningCard.tsx` | 폰트 규칙 점검 |
| `CoreFormulaCard.tsx` | 폰트 규칙 점검 |
| `HookFormulaCard.tsx` | 폰트 규칙 점검 |
| `frontend/src/locales/ko.json` | appealPoints 키 변경 + styleSummary 추가 |
| `frontend/src/locales/en.json` | 동일 |
| `frontend/src/locales/ja.json` | 동일 |

## 완료 기준
- [ ] 레시피탭 모든 섹션 제목 `text-base font-semibold text-gray-900` 통일
- [ ] 본문 `text-sm text-gray-700` 통일
- [ ] AppealPointsCard: 전략 태그 + 설명 + 대본 인용 구조
- [ ] 대본 인용: claim.time_range ↔ block.time_range/utterances 매칭
- [ ] 스타일 구성 해설 텍스트 (ko/en/ja)
- [ ] npm run build 통과
- [ ] 기존 데이터로 렌더링 정상 확인 (claim 0건일 때 숨김, utterances 없을 때 block.text 폴백)
