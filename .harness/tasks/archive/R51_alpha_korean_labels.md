# R51: 프론트 알파 한국어 표시

> 상태: 승인됨
> 대상: 프론트엔드만

---

## 변경 사항

### 1. 알파 라벨 상수 추가 (`frontend/src/lib/recipe-utils.ts`)

```typescript
export const ALPHA_LABELS: Record<string, Record<string, string>> = {
  // emotion
  empathy: { ko: '공감', en: 'Empathy', ja: '共感' },
  fomo: { ko: '놓칠까봐', en: 'FOMO', ja: '見逃す恐れ' },
  anticipation: { ko: '기대감', en: 'Anticipation', ja: '期待感' },
  relief: { ko: '안도', en: 'Relief', ja: '安堵' },
  curiosity: { ko: '호기심', en: 'Curiosity', ja: '好奇心' },
  pride: { ko: '자부심', en: 'Pride', ja: '誇り' },
  nostalgia: { ko: '향수', en: 'Nostalgia', ja: '懐かしさ' },
  frustration: { ko: '답답함', en: 'Frustration', ja: '苛立ち' },
  // structure
  reversal: { ko: '반전', en: 'Reversal', ja: '反転' },
  contrast: { ko: '대비', en: 'Contrast', ja: '対比' },
  repetition: { ko: '반복', en: 'Repetition', ja: '繰り返し' },
  info_density: { ko: '정보 밀도', en: 'Info Density', ja: '情報密度' },
  escalation: { ko: '점층법', en: 'Escalation', ja: '漸層法' },
  before_after: { ko: '전후 비교', en: 'Before/After', ja: 'ビフォーアフター' },
  problem_solution: { ko: '문제→해결', en: 'Problem→Solution', ja: '問題→解決' },
  story_arc: { ko: '서사', en: 'Story Arc', ja: 'ストーリー' },
  // connection
  bridge_sentence: { ko: '연결 문장', en: 'Bridge', ja: '接続文' },
  rhythm_shift: { ko: '리듬 전환', en: 'Rhythm Shift', ja: 'リズム転換' },
  callback: { ko: '앞 내용 재언급', en: 'Callback', ja: 'コールバック' },
  question_answer: { ko: '질문→답변', en: 'Q&A', ja: '質問→回答' },
  pause_emphasis: { ko: '일시정지 강조', en: 'Pause', ja: '一時停止強調' },
};

export function getAlphaLabel(key: string, lang: string = 'ko'): string {
  return ALPHA_LABELS[key]?.[lang] || key;
}
```

### 2. SceneCards 타임라인탭 — 알파 태그 한국어화

현재: `🎭 empathy · 🔄 contrast`
변경: `🎭 공감 · 🔄 대비`

`SceneCards.tsx`에서 alphas 표시하는 부분 찾아서 `getAlphaLabel(key)` 적용.

### 3. ScriptModal 대본 모달 — 알파 태그 한국어화

현재 영문 키가 표시되는 곳이 있으면 한국어화.

### 4. 상세 데이터탭 — AlphaAnalysisCard

영문 키 → 한국어(영문) 형태로 표시.
예: `empathy 3` → `공감 (empathy) 3회`

---

## 완료 기준
- [ ] ALPHA_LABELS 상수 + getAlphaLabel() export
- [ ] SceneCards 알파 태그 한국어
- [ ] ScriptModal 알파 태그 한국어 (있으면)
- [ ] 상세 데이터탭 알파 한국어 (있으면)
- [ ] `npm run build` 에러 없음

## 하지 말 것
- ❌ 백엔드 파일 수정
- ❌ 기존 BLOCK_LABELS 구조 변경
- ❌ i18n JSON 파일에 중복 추가 (recipe-utils.ts에 상수로 관리)
