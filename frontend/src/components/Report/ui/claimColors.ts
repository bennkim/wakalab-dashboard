export interface ClaimColorDef {
  bg: string;
  text: string;
  dot: string;
  barBg: string;
}

const CLAIM_COLORS: Record<string, ClaimColorDef> = {
  '가격/가치': { bg: 'bg-red-100', text: 'text-red-700', dot: '🔴', barBg: 'bg-red-400' },
  'value': { bg: 'bg-red-100', text: 'text-red-700', dot: '🔴', barBg: 'bg-red-400' },
  '체험/경험': { bg: 'bg-green-100', text: 'text-green-700', dot: '🟢', barBg: 'bg-green-400' },
  'experience': { bg: 'bg-green-100', text: 'text-green-700', dot: '🟢', barBg: 'bg-green-400' },
  '신뢰/권위': { bg: 'bg-yellow-100', text: 'text-yellow-700', dot: '🟡', barBg: 'bg-yellow-400' },
  'trust': { bg: 'bg-yellow-100', text: 'text-yellow-700', dot: '🟡', barBg: 'bg-yellow-400' },
  '기능/효과': { bg: 'bg-blue-100', text: 'text-blue-700', dot: '🔵', barBg: 'bg-blue-400' },
  'function': { bg: 'bg-blue-100', text: 'text-blue-700', dot: '🔵', barBg: 'bg-blue-400' },
  '구성/원료': { bg: 'bg-purple-100', text: 'text-purple-700', dot: '🟣', barBg: 'bg-purple-400' },
  'composition': { bg: 'bg-purple-100', text: 'text-purple-700', dot: '🟣', barBg: 'bg-purple-400' },
  '감성': { bg: 'bg-pink-100', text: 'text-pink-700', dot: '💗', barBg: 'bg-pink-400' },
  'emotion': { bg: 'bg-pink-100', text: 'text-pink-700', dot: '💗', barBg: 'bg-pink-400' },
  '비교/차별': { bg: 'bg-orange-100', text: 'text-orange-700', dot: '🟠', barBg: 'bg-orange-400' },
  'comparison': { bg: 'bg-orange-100', text: 'text-orange-700', dot: '🟠', barBg: 'bg-orange-400' },
  // Japanese aliases
  '価格/価値': { bg: 'bg-red-100', text: 'text-red-700', dot: '🔴', barBg: 'bg-red-400' },
  '体験/レビュー': { bg: 'bg-green-100', text: 'text-green-700', dot: '🟢', barBg: 'bg-green-400' },
  '信頼/権威': { bg: 'bg-yellow-100', text: 'text-yellow-700', dot: '🟡', barBg: 'bg-yellow-400' },
  '機能/効果': { bg: 'bg-blue-100', text: 'text-blue-700', dot: '🔵', barBg: 'bg-blue-400' },
  '成分/原料': { bg: 'bg-purple-100', text: 'text-purple-700', dot: '🟣', barBg: 'bg-purple-400' },
  '比較/差別化': { bg: 'bg-orange-100', text: 'text-orange-700', dot: '🟠', barBg: 'bg-orange-400' },
  // English label aliases
  'Ingredients': { bg: 'bg-purple-100', text: 'text-purple-700', dot: '🟣', barBg: 'bg-purple-400' },
  'Function/Effect': { bg: 'bg-blue-100', text: 'text-blue-700', dot: '🔵', barBg: 'bg-blue-400' },
  'Experience/Review': { bg: 'bg-green-100', text: 'text-green-700', dot: '🟢', barBg: 'bg-green-400' },
  'Trust/Authority': { bg: 'bg-yellow-100', text: 'text-yellow-700', dot: '🟡', barBg: 'bg-yellow-400' },
  'Price/Value': { bg: 'bg-red-100', text: 'text-red-700', dot: '🔴', barBg: 'bg-red-400' },
  'Comparison': { bg: 'bg-orange-100', text: 'text-orange-700', dot: '🟠', barBg: 'bg-orange-400' },
};

const DEFAULT_COLOR: ClaimColorDef = {
  bg: 'bg-gray-100',
  text: 'text-gray-700',
  dot: '⚪',
  barBg: 'bg-gray-400',
};

export function getClaimColor(type: string): ClaimColorDef {
  return CLAIM_COLORS[type] || DEFAULT_COLOR;
}

export default CLAIM_COLORS;
