# R91 상세 구현 명세서

> 포지(Coder Agent) 작업 지침. Phase별 수정 파일, 변경 내용, 검증 방법 포함.

---

## Phase A: 공식 탭 (TabFormula)

### A1. TabFormula.tsx 생성

**파일**: `frontend/src/components/Report/tabs/TabFormula.tsx`

**기반**: TabRecipe.tsx (361줄) 복사 후 수정

**변경 사항**:

**① 메트릭 카드 재구성** — 현재 5개에서 수정:

| 현재 | 변경 후 |
|------|---------|
| 훅 강도 (hookStrength) | **제거** — 변별력 없음 |
| 다이나믹스 (dynamicsAvg) | **제거** — 숫자 단독 무의미 |
| 블록 수 (blockCount) | **유지** |
| 제품 노출율 (exposurePct) | **유지** |
| 인물 노출 (humanLabel) | **유지** |
| — | **추가**: 컷 수 (`visual.rhythm.total_cuts`) |
| — | **추가**: 평균 컷 길이 (`visual.rhythm.avg_cut_duration`) |
| — | **추가**: 제품 첫 등장 (`meta.product_first_appear`) |

메트릭 카드 코드 (MetricCard 컴포넌트 그대로 재활용):
```tsx
// 신규 메트릭 데이터
const totalCuts = data.visual?.rhythm?.total_cuts ?? 0;
const avgCutDuration = data.visual?.rhythm?.avg_cut_duration ?? 0;
const productFirstAppear = data.meta?.product_first_appear ?? 0;

// 렌더링 순서
<MetricCard label="컷 수" value={`${totalCuts}컷`} color="gray" ... />
<MetricCard label="평균 컷 길이" value={`${avgCutDuration}초`} color="gray" ... />
<MetricCard label="제품 노출율" value={`${exposurePct}%`} color={exposureColor} ... />
<MetricCard label="제품 첫 등장" value={`${productFirstAppear.toFixed(1)}초`} color="gray" ... />
<MetricCard label="인물 노출" value={humanLabel} sub={humanSub} color={humanColor} ... />
<MetricCard label="블록 수" value={`${blockCount}개`} color="gray" ... />
```

**② 에너지 미니맵 추가** (메트릭 카드 바로 아래)

신규 컴포넌트 `EnergyMinimap.tsx` (별도 파일, A2 참조)

**③ 훅 요약 섹션 추가** (에너지 미니맵 아래)

HookAnalysisV3.tsx를 import하여 사용:
```tsx
import HookAnalysisV3 from '../HookAnalysisV3';
// ...
<HookAnalysisV3 data={data} />
```

**④ 소구 포인트 재구성**

현재 `<AppealPointsCard data={data} />` 위에 핵심 셀링 포인트 강조 추가:
```tsx
{/* 핵심 셀링 포인트 */}
{data.product?.core_selling_point && (
  <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4">
    <p className="text-xs text-indigo-500 mb-1">💎 핵심 셀링 포인트</p>
    <p className="text-sm font-semibold text-indigo-900">{data.product.core_selling_point}</p>
  </div>
)}

{/* 주요 소구 (claim_groups mention_count 상위 3개) */}
{data.product?.claim_groups?.length > 0 && (
  <div className="bg-white rounded-2xl border border-gray-100 p-4">
    <p className="text-sm font-semibold text-gray-500 mb-2">🎯 주요 소구</p>
    <div className="space-y-2">
      {[...data.product.claim_groups]
        .sort((a, b) => (b.mention_count ?? 0) - (a.mention_count ?? 0))
        .slice(0, 3)
        .map((cg, i) => (
          <div key={i} className="flex items-start gap-2">
            <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{cg.type}</span>
            <div>
              <p className="text-sm text-gray-800">{cg.core_message || cg.theme}</p>
              {cg.mention_count && <p className="text-xs text-gray-400">{cg.mention_count}회 언급</p>}
            </div>
          </div>
        ))}
    </div>
  </div>
)}

{/* 전체 소구 (펼치기) */}
<AppealPointsCard data={data} />
```

**⑤ 설득 공식** (구조 플로우 아래)
```tsx
{evaluation?.core_persuasion && (
  <div className="text-sm text-gray-700 bg-gray-50 rounded-xl p-4">
    🧩 {evaluation.core_persuasion}
  </div>
)}
```

**⑥ 제거 항목**:
- PositioningCard import/렌더링 제거
- 훅 강도/다이나믹스 MetricCard 제거

**탭 순서 (위→아래)**:
1. 영상 헤더 (제품명, 브랜드, 카테고리, 플랫폼, 길이, 타겟)
2. 메트릭 카드 6개
3. 에너지 미니맵 (클릭 → 타임라인 탭)
4. 훅 요약 (HookAnalysisV3)
5. 구조 플로우 (flow_order 시각화)
6. 설득 공식 (core_persuasion)
7. 핵심 셀링 포인트
8. 주요 소구 (claim_groups 상위 3개)
9. 전체 소구 (AppealPointsCard, 펼치기)
10. 스타일 구성비

### A2. EnergyMinimap.tsx 신규 생성

**파일**: `frontend/src/components/Report/EnergyMinimap.tsx`

**기능**: 어텐션 커브를 작은 크기(높이 60px)로 그리되, risk_zones 구간에 빨간 오버레이 표시

**데이터 소스**:
- `data.visual?.rhythm?.attention_curve?.points` (어텐션 포인트 배열)
- `data.risk_zones` (급감 구간 배열)

**구현**:
```tsx
import type { RecipeJSON } from '../../types/recipe';

interface Props {
  data: RecipeJSON;
  onClickToTimeline?: () => void;
}

export default function EnergyMinimap({ data, onClickToTimeline }: Props) {
  const points = data.visual?.rhythm?.attention_curve?.points || [];
  const riskZones = data.risk_zones || [];
  
  if (points.length === 0) return null;

  const maxT = points[points.length - 1]?.t || 1;
  const maxScore = 100;
  const W = 320;
  const H = 60;

  // SVG path 생성
  const pathD = points
    .map((p, i) => {
      const x = (p.t / maxT) * W;
      const y = H - (p.score / maxScore) * H;
      return `${i === 0 ? 'M' : 'L'}${x},${y}`;
    })
    .join(' ');

  return (
    <div 
      className="bg-white rounded-2xl border border-gray-100 p-4 cursor-pointer hover:border-indigo-200 transition-colors"
      onClick={onClickToTimeline}
    >
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs text-gray-500">⚡ 에너지 미니맵</p>
        <p className="text-[10px] text-indigo-400">타임라인 탭에서 자세히 →</p>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[60px]" preserveAspectRatio="none">
        {/* Risk zones (빨간 영역) */}
        {riskZones.map((rz: any, i: number) => {
          const x1 = ((rz.time_range?.[0] || 0) / maxT) * W;
          const x2 = ((rz.time_range?.[1] || 0) / maxT) * W;
          return (
            <rect key={i} x={x1} y={0} width={x2 - x1} height={H} fill="rgba(239,68,68,0.15)" />
          );
        })}
        {/* 에너지 라인 */}
        <path d={pathD} fill="none" stroke="#6366f1" strokeWidth="1.5" />
      </svg>
      {riskZones.length > 0 && (
        <p className="text-[10px] text-red-400 mt-1">⚠️ {riskZones.length}개 리스크 구간 감지</p>
      )}
    </div>
  );
}
```

**주의**: 
- `onClickToTimeline` prop은 ReportPage에서 탭 전환 함수 전달
- points 없으면 렌더링 안 함
- risk_zones 타입이 `list[dict]`라 `any` 사용 (기존 코드와 동일 패턴)

---

## Phase B: 타임라인 탭 정리

### B1. TabTimeline.tsx 수정

**파일**: `frontend/src/components/Report/tabs/TabTimeline.tsx`

**제거할 import + 렌더링**:
```tsx
// 제거
import VideoSummaryCard from '../VideoSummaryCard';
import PositioningCard from '../PositioningCard';
import HookAnalysisV3 from '../HookAnalysisV3';

// 제거 (return 내부)
<VideoSummaryCard data={data} />
<PositioningCard data={data} />
<HookAnalysisV3 data={data} />
```

**수정 후 return**:
```tsx
return (
  <div className="space-y-3">
    <UnifiedTimeline
      data={data}
      seekTo={seekTo}
      thumbnails={thumbnails}
      highlightRange={highlightRange}
      onSceneClick={handleTimelineSceneClick}
    />
    <BlockCards
      data={data}
      seekTo={seekTo}
      thumbnails={thumbnails}
      activeBlockIndex={activeBlockIndex}
      onBlockTimeClick={handleBlockTimeClick}
    />
    <EditingRhythmCard data={data} />
  </div>
);
```

---

## Phase C: 코칭 탭 리팩토링

### C1. TabCoaching.tsx 대폭 리팩토링

**파일**: `frontend/src/components/Report/tabs/TabCoaching.tsx`

**현재**: CoachingCard wrapper 32줄
**변경**: TabDiagnosis + CoachingCard + EvaluationSection 통합

**구조 (위→아래)**:
1. 잘한 점 (strengths) — TabDiagnosis의 ❸ 코드 이동
2. 핵심 개선 포인트 (improvements) — TabDiagnosis의 ❹ 코드 이동
3. 구조 개선안 (recipe_eval) — TabDiagnosis의 ❷ 코드 이동
4. 구간별 코칭 (structure: hook/body/cta) — TabDiagnosis의 ❺ 코드 이동
5. 블록별 평가 (block_evaluations) — 신규 섹션
6. 리스크 존 처방 — 신규 섹션
7. 스타일 언급 — 한 줄
8. 제작가이드 버튼

**블록 참조 형식 변경** (개선점/잘한점에서):
- 현재: `s.fact` 텍스트에 "블록 0, 1" 형태 (P13이 생성)
- 변경: 시간 클릭 가능하게 렌더링
```tsx
// strengths/improvements의 block_refs가 있는 경우
// blocks 배열에서 해당 인덱스의 time_range와 text 첫 20자를 표시
// P13 응답에 block_refs가 없으면 기존 텍스트 그대로 표시
```

**블록별 평가 섹션** (evaluation.block_evaluations):
```tsx
{/* ❺ 블록별 평가 */}
{evalAny.block_evaluations && Array.isArray(evalAny.block_evaluations) && (
  <div className="bg-white rounded-2xl border border-gray-100 p-4">
    <p className="text-sm font-semibold text-gray-500 mb-2">📋 블록별 평가</p>
    <div className="space-y-2">
      {(evalAny.block_evaluations as any[]).map((be: any, i: number) => {
        const block = data.script?.blocks?.[be.block_index];
        const timeLabel = block ? `${formatTime(block.time_range[0])}~${formatTime(block.time_range[1])}` : '';
        return (
          <div key={i} className="border border-gray-100 rounded-lg p-3">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                {block?.block_type || `블록 ${be.block_index}`}
              </span>
              {timeLabel && (
                <button 
                  className="text-xs text-indigo-500 hover:underline"
                  onClick={() => {/* seekTo 연동 — props로 전달 */}}
                >
                  {timeLabel}
                </button>
              )}
            </div>
            <p className="text-sm text-gray-700">{be.assessment}</p>
            {be.suggestion && (
              <p className="text-xs text-blue-600 mt-1">💡 {be.suggestion}</p>
            )}
          </div>
        );
      })}
    </div>
  </div>
)}
```

**리스크 존 처방 섹션** (risk_zones + 룰 기반 처방):
```tsx
// 리스크 존 처방 매핑 (프론트엔드 룰 기반)
const RISK_PRESCRIPTIONS: Record<string, { script: string; visual: string }> = {
  benefit: { script: '구체적 숫자나 경험담 추가', visual: '제품 클로즈업 또는 사용 장면 삽입' },
  proof: { script: '후기나 인증 데이터 인용', visual: '실제 결과 이미지 또는 비포/애프터' },
  cta: { script: '한정 수량/기간 언급으로 긴급성 부여', visual: '구매 버튼 또는 가격 텍스트 강조' },
  demo: { script: '사용 전후 차이를 대사로 설명', visual: '컷 추가로 시각 자극 보충' },
  default: { script: '질문형 전환 또는 감정 호소 삽입', visual: '씬 전환 또는 텍스트 오버레이 추가' },
};

{/* ❻ 리스크 존 처방 */}
{data.risk_zones?.length > 0 && (
  <div className="bg-white rounded-2xl border border-gray-100 p-4">
    <p className="text-sm font-semibold text-gray-500 mb-2">⚠️ 리스크 구간 처방</p>
    <div className="space-y-2">
      {data.risk_zones.map((rz: any, i: number) => {
        const prescription = RISK_PRESCRIPTIONS[rz.block_type] || RISK_PRESCRIPTIONS.default;
        return (
          <div key={i} className="border border-yellow-200 bg-yellow-50 rounded-lg p-3">
            <p className="text-xs text-yellow-700 font-medium mb-1">
              {formatTime(rz.time_range[0])}~{formatTime(rz.time_range[1])} — 에너지 {rz.drop_pct}% 급감
            </p>
            <p className="text-xs text-gray-600">📝 대본: {prescription.script}</p>
            <p className="text-xs text-gray-600">🎬 비주얼: {prescription.visual}</p>
          </div>
        );
      })}
    </div>
  </div>
)}
```

### C2. TabCoaching props 변경

seekTo 함수를 props로 받아야 시간 클릭 → 영상 이동 가능:
```tsx
interface Props {
  data: RecipeJSON;
  seekTo?: (sec: number) => void;
}
```

ReportPage.tsx에서도 TabCoaching에 seekTo 전달 필요.

---

## Phase D: 정리 + i18n

### D1. ReportPage.tsx 탭 구조 변경

**파일**: `frontend/src/pages/ReportPage.tsx`

**import 변경**:
```tsx
// 제거
import TabDiagnosis from '../components/Report/tabs/TabDiagnosis';
import TabDetail from '../components/Report/tabs/TabDetail';

// 추가
import TabFormula from '../components/Report/tabs/TabFormula';
import TabReport from '../components/Report/tabs/TabReport';
```

**탭 배열 변경**:
```tsx
const TABS = [
  { key: 'formula', label: t('tab.formula') },
  { key: 'timeline', label: t('tab.timeline') },
  { key: 'coaching', label: t('tab.coaching') },
  { key: 'report', label: t('tab.report') },
];
```

**렌더링 변경**:
```tsx
{activeTab === 'formula' && <TabFormula data={recipe} onSwitchToTimeline={() => setActiveTab('timeline')} />}
{activeTab === 'timeline' && <TabTimeline data={recipe} seekTo={seekTo} thumbnails={thumbnails} />}
{activeTab === 'coaching' && <TabCoaching data={recipe} seekTo={seekTo} />}
{activeTab === 'report' && <TabReport />}
```

### D2. TabReport.tsx (준비 중 페이지)

**파일**: `frontend/src/components/Report/tabs/TabReport.tsx`

```tsx
import { useTranslation } from 'react-i18next';
import { FileText } from 'lucide-react';

export default function TabReport() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <FileText className="w-12 h-12 text-gray-300 mb-4" />
      <p className="text-lg font-semibold text-gray-400">{t('tab.report_coming_soon')}</p>
      <p className="text-sm text-gray-300 mt-1">{t('tab.report_coming_soon_desc')}</p>
    </div>
  );
}
```

### D3. i18n 키 추가

**파일**: `frontend/src/locales/ko.json`, `en.json`, `ja.json`

```json
{
  "tab.formula": "공식",
  "tab.timeline": "타임라인",
  "tab.coaching": "코칭",
  "tab.report": "리포트",
  "tab.report_coming_soon": "준비 중",
  "tab.report_coming_soon_desc": "분석 결과를 전문 보고서로 정리하는 기능을 준비하고 있습니다.",
  "formula.energy_minimap": "에너지 미니맵",
  "formula.energy_minimap_detail": "타임라인 탭에서 자세히",
  "formula.risk_count": "개 리스크 구간 감지",
  "formula.core_selling_point": "핵심 셀링 포인트",
  "formula.main_claims": "주요 소구",
  "formula.mention_count": "회 언급",
  "formula.total_cuts": "컷 수",
  "formula.avg_cut_duration": "평균 컷 길이",
  "formula.product_first_appear": "제품 첫 등장",
  "coaching.block_eval": "블록별 평가",
  "coaching.risk_prescription": "리스크 구간 처방",
  "coaching.risk_drop": "에너지 급감",
  "coaching.rx_script": "대본",
  "coaching.rx_visual": "비주얼",
  "coaching.style_mention": "이 영상은 {style}형으로 분류됩니다."
}
```

en.json, ja.json도 동일 키에 번역 추가.

### D4. 삭제 대상

**삭제하지 않을 파일** (다른 곳에서 사용될 수 있으므로):
- TabDiagnosis.tsx — 코드 이동 확인 후 삭제
- TabDetail.tsx — import 참조 0건 확인 후 삭제
- CoachingCard.tsx — import 참조 0건 확인 후 삭제

**삭제 전 반드시 검증**:
```bash
grep -rn "TabDiagnosis\|TabDetail\|CoachingCard" frontend/src/ --include="*.tsx" --include="*.ts"
```

### D5. 이벤트 트래킹

기존 tab_click 이벤트의 메타데이터 업데이트:
```tsx
// 기존: tab: 'diagnosis' | 'timeline' | 'coaching' | 'detail'
// 변경: tab: 'formula' | 'timeline' | 'coaching' | 'report'
```

---

## 검증

### Phase A 검증
```bash
cd frontend && npx tsc --noEmit 2>&1 | head -20
npm run build 2>&1 | tail -5
```

### Phase B 검증
- 타임라인 탭에서 VideoSummaryCard, PositioningCard, HookAnalysisV3가 안 보이는지 확인
- 에너지 그래프 + 블록 카드 + 편집 리듬만 남는지 확인

### Phase C 검증
- 코칭 탭에서 잘한점 → 개선점 → 구조개선 → 구간별 → 블록별 → 리스크 처방 순서 확인
- 블록별 평가(block_evaluations)가 렌더링되는지 확인

### Phase D 검증
```bash
# 삭제 대상 참조 확인
grep -rn "TabDiagnosis\|TabDetail\|CoachingCard" frontend/src/ --include="*.tsx" --include="*.ts"
# 빌드
cd frontend && npm run build
```

### 최종 통합 검증
- 실제 분석 결과 1건으로 4탭 모두 렌더링 확인
- 에너지 미니맵 클릭 → 타임라인 탭 이동 확인
- 코칭 탭 시간 클릭 → seekTo 동작 확인

---

## 커밋 전략
```
R91-A: formula tab — metrics, energy minimap, hook summary, claims
R91-B: timeline tab cleanup — remove VideoSummary, Positioning, HookAnalysis
R91-C: coaching tab refactor — merge diagnosis + evaluation + risk prescription
R91-D: cleanup — tab rename, i18n, remove dead components
```
