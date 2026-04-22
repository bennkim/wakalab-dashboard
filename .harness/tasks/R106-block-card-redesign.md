# R106: 블록 카드에 P13 코칭 인사이트 통합

## 목표
블록별 상세 카드에 P13 block_coachings의 assessment/suggestion을 표시해서
LLM이 생성한 자연어 인사이트를 보여준다. 추가 API 호출 없음.

## 파일
`frontend/src/components/Report/BlockCards.tsx`

## 현재 상태
- BlockCards는 `data: RecipeJSON`을 props로 받음
- `data.evaluation.block_coachings`에 블록별 코칭 데이터가 있음:
  ```ts
  { block_index: number, block_type: string, verdict: string, 
    assessment: string, suggestion?: string, attention_avg?: number }
  ```
- 현재 BlockCards에서는 이 데이터를 사용하지 않음

## 수정 내용

### 1. buildBlockDataList에 coaching 데이터 추가
BlockData 인터페이스에 추가:
```ts
coaching?: {
  verdict: string;       // "good" | "warning" | "needs_work"
  assessment: string;    // LLM 생성 평가 문구
  suggestion?: string;   // LLM 생성 개선 제안
};
```

buildBlockDataList에서 매칭:
```ts
const coachings = (data.evaluation as any)?.block_coachings || [];
// block_index로 매칭 (P13이 1-based로 반환, buildBlockDataList의 idx는 0-based)
const coaching = coachings.find((c: any) => c.block_index === idx + 1);
```

### 2. BlockCard 렌더링 변경

현재 구조 (이미 R106 1차에서 리디자인됨):
```
📍 블록 N · 역할  시간  훅
"대표 utterance"
몰입도 N — 기계적 해석
[알파 태그]
💬 claim
```

변경 후:
```
📍 블록 N · 역할  시간  훅          ▶ 재생
"대표 utterance" (인용)

{verdict 아이콘} {assessment}        ← P13 LLM 생성 문구
{suggestion이 있으면}
💡 {suggestion}                      ← 개선 제안

몰입도 {N}  |  [알파 태그들]         ← 한 줄로 합침
```

verdict 아이콘:
- good → ✅
- warning → ⚠️  
- needs_work → 🔴
- 없으면 → 📋

coaching이 없는 경우 (기존 분석 결과):
- 기존 방식(몰입도 + getDynamicsInterpretation) 유지 (fallback)

### 3. 소구(claim) 표시 제거
- 코칭 assessment가 이미 소구를 포함한 평가를 하고 있으므로
- 💬 claim 텍스트 표시 제거 (중복)
- coaching이 없는 fallback 경우에만 claim 표시 유지

## 완료 기준
- [ ] coaching 있으면 verdict 아이콘 + assessment 표시
- [ ] suggestion 있으면 💡로 표시
- [ ] 몰입도 + 알파태그 한 줄 통합
- [ ] coaching 없으면 기존 방식 fallback
- [ ] pnpm build 성공
- [ ] Props 인터페이스 변경 없음

## 주의사항
- block_index 매칭: P13은 1-based(R105), buildBlockDataList의 idx는 0-based → `idx + 1`로 매칭
- 기존 분석 결과(coaching 없는 것)에서도 깨지지 않아야 함
- BlockCards 외부 Props 변경 없음
