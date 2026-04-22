# R81-A: 탭 구조 변경 (6탭 → 4탭)

## 목적
리포트 페이지의 탭을 재설계한다. 기존 컴포넌트 최대 재활용.

## 현재 구조
```
탭 1: 타임라인/레시피 (TabTimeline)
탭 2: 진단 (TabDiagnosis)
탭 3: 상세데이터 (TabDetail)
```

## 새 구조
```
탭 1: 진단          — 첫 번째 탭 (사용자가 처음 보는 화면)
탭 2: 타임라인       — 킬러 뷰 (에너지 그래프 + 블록 카드)
탭 3: 코칭          — 액션 카드
탭 4: 상세          — 심층 데이터
```

---

## 수정 파일

### 1. `frontend/src/pages/ReportPage.tsx`
TABS 배열을 변경:
```typescript
const TABS = [
  { key: 'diagnosis', label: '진단' },
  { key: 'timeline', label: '타임라인' },
  { key: 'coaching', label: '코칭' },
  { key: 'detail', label: '상세' },
] as const;
```

기본 활성 탭:
```typescript
const [activeTab, setActiveTab] = useState<TabKey>('diagnosis');
```

탭 렌더링 분기에 coaching 추가:
```typescript
{activeTab === 'coaching' && <TabCoaching ... />}
```

### 2. `frontend/src/components/Report/tabs/TabCoaching.tsx` (신규)
- 기존 TabDiagnosis 또는 TabTimeline에서 코칭 관련 컴포넌트 분리
- evaluation.improvements → 액션 카드
- evaluation.risk_zones → 이탈 위험 구간
- evaluation.engagement_triggers → 인게이지먼트 트리거
- 각 카드에 time_range 표시 (타임라인 탭으로 점프는 향후)

기본 구조:
```tsx
export default function TabCoaching({ data }: { data: RecipeJSON }) {
  const evaluation = data.evaluation;
  if (!evaluation) return <p>코칭 데이터가 없습니다.</p>;
  
  return (
    <div className="space-y-4">
      {/* 훅 코칭 */}
      <section>
        <h3>🎣 훅 분석</h3>
        {/* evaluation.hook_analysis.summary */}
        {/* evaluation.hook_analysis.improvements */}
      </section>
      
      {/* 개선 액션 */}
      <section>
        <h3>🔧 개선 포인트</h3>
        {/* evaluation.improvements → 카드 */}
      </section>
      
      {/* 이탈 위험 */}
      <section>
        <h3>⚠️ 이탈 위험 구간</h3>
        {/* evaluation.risk_zones */}
      </section>
      
      {/* 인게이지먼트 트리거 */}
      <section>
        <h3>🎯 인게이지먼트 트리거</h3>
        {/* evaluation.engagement_triggers */}
      </section>
    </div>
  );
}
```

### 3. `frontend/src/components/Report/tabs/TabDiagnosis.tsx` (수정)
- 코칭 관련 섹션 제거 (TabCoaching로 이동)
- 진단 탭에 남길 것: 종합 판정, 강점/개선 요약, 포지셔닝, 4축 상태
- hook_analysis 데이터 표시 추가 (있으면)

### 4. `frontend/src/components/Report/tabs/TabTimeline.tsx` (수정)
- 코칭 관련 중복 제거 (있으면)
- 나머지 유지

---

## 수정 금지
- `frontend/src/components/Report/BlockCards.tsx` — 건드리지 않음
- `frontend/src/components/Report/UnifiedTimeline.tsx` — 건드리지 않음
- `backend/` — 백엔드 수정 없음
- `core/` — 코어 수정 없음

## 수용 기준
- [ ] `npm run build` 통과
- [ ] 4개 탭이 정상 렌더링
- [ ] 진단 탭이 첫 번째 (기본 활성)
- [ ] 코칭 탭에 evaluation 데이터 표시
- [ ] 기존 타임라인/상세 탭 동작 변화 없음
- [ ] git commit (배포 안 함)

## 예상 공수
30분~1시간
