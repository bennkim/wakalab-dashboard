/** 랜딩 목업용 데모 데이터 — 실제 RecipeJSON 구조 반영 */
export const MOCK = {
  product: '딸기 푸딩',
  brand: '베리굿',
  category: '푸드 > 디저트',
  platform: 'TikTok',
  duration: 32,
  totalCuts: 18,
  avgCutDuration: 1.8,
  exposurePct: 85,
  productFirstAppear: 1.2,

  blocks: [
    { block_type: 'hook', label: '훅', time_range: [0, 3], color: '#EF4444' },
    { block_type: 'pain_point', label: '고민공감', time_range: [3, 8], color: '#F97316' },
    { block_type: 'differentiation', label: '차별화', time_range: [8, 15], color: '#3B82F6' },
    { block_type: 'demo', label: '시연', time_range: [15, 25], color: '#10B981' },
    { block_type: 'cta', label: 'CTA', time_range: [25, 32], color: '#EC4899' },
  ],

  dynamics: [
    { t: 0, score: 45 }, { t: 3, score: 62 }, { t: 6, score: 58 },
    { t: 10, score: 72 }, { t: 14, score: 65 }, { t: 18, score: 78 },
    { t: 22, score: 56 }, { t: 26, score: 42 }, { t: 30, score: 35 },
  ],

  strengths: [
    { fact: '초반 훅에서 가격 메리트를 강력하게 어필', comment: '스크립트와 텍스트 오버레이가 효과적' },
    { fact: '제품 시연이 구체적이고 시각적', comment: '몰입도 78로 높게 유지' },
  ],
  improvements: [
    { fact: '중후반부 몰입도가 전반적으로 하락', suggestion: '블록 길이를 줄이거나 전환 효과 삽입' },
    { fact: 'CTA의 몰입도가 35로 매우 낮음', suggestion: '시각적 강조와 긴급성 요소 추가' },
  ],

  appealSummary: [
    { label: '효능/효과', count: 5 },
    { label: '성분/원료', count: 3 },
    { label: '할인/혜택', count: 2 },
  ],

  audience: {
    primary_target: '20대 후반~30대 초반 여성, 디저트에 관심 있는 직장인',
    pain_points: ['건강한 간식 찾기 어려움', '가격 대비 품질 불만'],
  },

  scripts: [
    { block_type: 'hook', time_range: [0, 3], text: '딸기 푸딩 단면 슬로모션' },
    { block_type: 'pain_point', time_range: [3, 8], text: '"평범한 디저트에 지쳤다면?"' },
    { block_type: 'differentiation', time_range: [8, 15], text: '딸기 푸딩 제작 과정 타임랩스' },
    { block_type: 'demo', time_range: [15, 25], text: '한 입 먹는 리액션 클로즈업' },
    { block_type: 'cta', time_range: [25, 32], text: '"프로필 링크에서 주문하세요"' },
  ],

  compare: {
    a: { name: '딸기 푸딩 A', hookScore: 87, dynamicsAvg: 65, blocks: 5, exposurePct: 85 },
    b: { name: '딸기 푸딩 B', hookScore: 72, dynamicsAvg: 54, blocks: 7, exposurePct: 68 },
  },
};
