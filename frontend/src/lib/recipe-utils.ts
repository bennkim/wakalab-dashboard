import React from 'react';

// ─── V3 Recipe utility functions & color constants ───

export function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function formatTimeRange(range: [number, number]): string {
  return `${formatTime(range[0])}-${formatTime(range[1])}`;
}

// ─── Index-based block colors (no more block-type colors) ───

const BLOCK_PALETTE = [
  '#6366f1', // indigo
  '#3B82F6', // blue
  '#10B981', // emerald
  '#F59E0B', // amber
  '#EF4444', // red
  '#8B5CF6', // violet
  '#EC4899', // pink
  '#059669', // green
  '#D97706', // yellow
  '#0EA5E9', // sky
];

export function getBlockColor(index: number): string {
  return BLOCK_PALETTE[index % BLOCK_PALETTE.length];
}

// ─── Style colors ───

export const STYLE_BAR_COLORS: Record<string, string> = {
  demo: '#2383E2',
  review: '#0F7B6C',
  problem_solution: '#9065E0',
  before_after: '#E03E3E',
  story: '#D9730D',
  listicle: '#DFAB01',
  trend_ride: '#6940A5',
  promotion: '#CB912F',
  sensory: '#448361',
};

export const STYLE_COLORS: Record<string, { bg: string; text: string }> = {
  demo: { bg: 'bg-blue-50', text: 'text-blue-700' },
  review: { bg: 'bg-teal-50', text: 'text-teal-700' },
  problem_solution: { bg: 'bg-purple-50', text: 'text-purple-700' },
  before_after: { bg: 'bg-red-50', text: 'text-red-700' },
  story: { bg: 'bg-orange-50', text: 'text-orange-700' },
  listicle: { bg: 'bg-yellow-50', text: 'text-yellow-700' },
  trend_ride: { bg: 'bg-violet-50', text: 'text-violet-700' },
  promotion: { bg: 'bg-amber-50', text: 'text-amber-700' },
  sensory: { bg: 'bg-emerald-50', text: 'text-emerald-700' },
};

// ─── Claim type info ───

const CLAIM_TYPE_INFO_I18N: Record<string, Record<string, { label: string; icon: string }>> = {
  ko: {
    composition: { label: '성분/원료', icon: '🧬' },
    function: { label: '기능/효능', icon: '⚡' },
    experience: { label: '사용 경험', icon: '💬' },
    trust: { label: '신뢰/인증', icon: '🏅' },
    value: { label: '가격/가치', icon: '💰' },
    comparison: { label: '비교/차별', icon: '🔄' },
    emotion: { label: '감성', icon: '💕' },
  },
  en: {
    composition: { label: 'Ingredients', icon: '🧬' },
    function: { label: 'Function/Effect', icon: '⚡' },
    experience: { label: 'Experience/Review', icon: '💬' },
    trust: { label: 'Trust/Authority', icon: '🏅' },
    value: { label: 'Price/Value', icon: '💰' },
    comparison: { label: 'Comparison', icon: '🔄' },
    emotion: { label: 'Emotion', icon: '💕' },
  },
  ja: {
    composition: { label: '成分/原料', icon: '🧬' },
    function: { label: '機能/効果', icon: '⚡' },
    experience: { label: '体験/レビュー', icon: '💬' },
    trust: { label: '信頼/権威', icon: '🏅' },
    value: { label: '価格/価値', icon: '💰' },
    comparison: { label: '比較/差別化', icon: '🔄' },
    emotion: { label: '感性', icon: '💕' },
  },
};

export const CLAIM_TYPE_INFO: Record<string, { label: string; icon: string }> = CLAIM_TYPE_INFO_I18N.ko;

export function getClaimTypeInfo(key: string, lang: string = 'ko'): { label: string; icon: string } {
  return CLAIM_TYPE_INFO_I18N[lang]?.[key] ?? CLAIM_TYPE_INFO_I18N.en?.[key] ?? { label: key, icon: '' };
}

// ─── Label mappings (i18n) ───

const STYLE_LABELS_I18N: Record<string, Record<string, string>> = {
  ko: { demo: '시연', review: '리뷰', problem_solution: '문제해결', before_after: '전후비교', story: '스토리', listicle: '리스트', trend_ride: '트렌드', promotion: '프로모션', sensory: '감성', explanation: '설명', visual: '비주얼' },
  en: { demo: 'Demo', review: 'Review', problem_solution: 'Problem-Solution', before_after: 'Before/After', story: 'Story', listicle: 'Listicle', trend_ride: 'Trend', promotion: 'Promotion', sensory: 'Sensory', explanation: 'Explanation', visual: 'Visual' },
  ja: { demo: 'デモ', review: 'レビュー', problem_solution: '問題解決', before_after: 'ビフォーアフター', story: 'ストーリー', listicle: 'リスト', trend_ride: 'トレンド', promotion: 'プロモーション', sensory: '感性', explanation: '説明', visual: 'ビジュアル' },
};

export const STYLE_LABELS: Record<string, string> = STYLE_LABELS_I18N.ko;

export function getStyleLabel(key: string, lang: string = 'ko'): string {
  return STYLE_LABELS_I18N[lang]?.[key] ?? STYLE_LABELS_I18N.en?.[key] ?? key.replace(/_/g, ' ');
}

const ENERGY_LABELS_I18N: Record<string, Record<string, string>> = {
  ko: { decelerating: '감속형', building: '상승형', peak: '정점형', fade: '페이드', sustain: '유지형', accelerating: '가속형', climax: '클라이맥스', flat: '평탄형', wave: '파동형',
    regular: '규칙적', irregular: '불규칙적', fast: '빠른', slow: '느린', mixed: '혼합',
    high: '빠름', medium: '보통', low: '느림',
  },
  en: { decelerating: 'Decelerating', building: 'Building', peak: 'Peak', fade: 'Fade', sustain: 'Sustain', accelerating: 'Accelerating', climax: 'Climax', flat: 'Flat', wave: 'Wave',
    regular: 'Regular', irregular: 'Irregular', fast: 'Fast', slow: 'Slow', mixed: 'Mixed',
    high: 'High', medium: 'Medium', low: 'Low',
  },
  ja: { decelerating: '減速型', building: '上昇型', peak: 'ピーク型', fade: 'フェード', sustain: '維持型', accelerating: '加速型', climax: 'クライマックス', flat: '平坦型', wave: '波動型',
    regular: '規則的', irregular: '不規則', fast: '速い', slow: '遅い', mixed: 'ミックス',
    high: '速い', medium: '普通', low: '遅い',
  },
};

export const ENERGY_LABELS: Record<string, string> = ENERGY_LABELS_I18N.ko;

// ─── Dynamics interpretation ───

const DYNAMICS_INTERP_I18N: Record<string, { high: string; mid: string; low: string }> = {
  ko: { high: '이 구간은 화면 전환이 빠르고 시각 자극이 강합니다', mid: '이 구간은 적절한 시각 변화가 있습니다', low: '이 구간은 정적인 화면이 이어지고 있습니다' },
  en: { high: 'Fast transitions and strong visual stimulation', mid: 'Moderate visual changes', low: 'Static visuals continue' },
  ja: { high: '画面転換が速く視覚的刺激が強い区間です', mid: '適度な視覚変化がある区間です', low: '静的な画面が続いている区間です' },
};

const DYNAMICS_LEVEL_I18N: Record<string, { high: string; mid: string; low: string }> = {
  ko: { high: '역동적', mid: '보통', low: '정적' },
  en: { high: 'Dynamic', mid: 'Moderate', low: 'Static' },
  ja: { high: 'ダイナミック', mid: '普通', low: '静的' },
};

export function getDynamicsInterpretation(score: number, lang: string = 'ko'): string {
  if (score === 0) return '';
  const t = DYNAMICS_INTERP_I18N[lang] ?? DYNAMICS_INTERP_I18N.en;
  if (score >= 50) return t.high;
  if (score >= 30) return t.mid;
  return t.low;
}

export function getDynamicsLevel(score: number, lang: string = 'ko'): { label: string; color: string } {
  const t = DYNAMICS_LEVEL_I18N[lang] ?? DYNAMICS_LEVEL_I18N.en;
  if (score >= 50) return { label: t.high, color: 'text-emerald-600' };
  if (score >= 30) return { label: t.mid, color: 'text-gray-500' };
  return { label: t.low, color: 'text-red-500' };
}

// ─── Visual form labels ───
const VISUAL_FORM_LABELS_I18N: Record<string, Record<string, string>> = {
  ko: {
    talking_head: '토킹헤드', product_showcase: '제품 쇼케이스', text_overlay: '텍스트 오버레이',
    split_screen: '분할 화면', before_after: '전후 비교', montage: '몽타주', slideshow: '슬라이드쇼',
    screen_recording: '화면 녹화', animation: '애니메이션', vlog: '브이로그', interview: '인터뷰',
    unboxing: '언박싱', tutorial: '튜토리얼', reaction: '리액션', demonstration: '시연',
    lifestyle: '라이프스타일', behind_the_scenes: '비하인드', testimonial: '후기',
    close_up: '클로즈업', wide_shot: '와이드샷', aerial: '항공샷', pov: '1인칭',
    b_roll: 'B롤', cinematic: '시네마틱', handheld: '핸드헬드', static: '고정',
    zoom_in: '줌인', zoom_out: '줌아웃', pan: '패닝', tilt: '틸트', tracking: '트래킹',
    dolly: '달리', cut: '컷', dissolve: '디졸브', fade_in: '페이드인', fade_out: '페이드아웃',
    whip_pan: '휩팬', jump_cut: '점프컷', match_cut: '매치컷', time_lapse: '타임랩스',
    slow_motion: '슬로우모션', fast_motion: '패스트모션', stop_motion: '스톱모션',
    transition: '전환', overlay: '오버레이', picture_in_picture: 'PIP',
  },
  en: {
    talking_head: 'Talking Head', product_showcase: 'Product Showcase', text_overlay: 'Text Overlay',
    split_screen: 'Split Screen', before_after: 'Before/After', montage: 'Montage', slideshow: 'Slideshow',
    screen_recording: 'Screen Recording', animation: 'Animation', vlog: 'Vlog', interview: 'Interview',
    unboxing: 'Unboxing', tutorial: 'Tutorial', reaction: 'Reaction', demonstration: 'Demo',
    lifestyle: 'Lifestyle', behind_the_scenes: 'Behind the Scenes', testimonial: 'Testimonial',
    close_up: 'Close-up', wide_shot: 'Wide Shot', aerial: 'Aerial', pov: 'POV',
    b_roll: 'B-roll', cinematic: 'Cinematic', handheld: 'Handheld', static: 'Static',
    zoom_in: 'Zoom In', zoom_out: 'Zoom Out', pan: 'Pan', tilt: 'Tilt', tracking: 'Tracking',
    dolly: 'Dolly', cut: 'Cut', dissolve: 'Dissolve', fade_in: 'Fade In', fade_out: 'Fade Out',
    whip_pan: 'Whip Pan', jump_cut: 'Jump Cut', match_cut: 'Match Cut', time_lapse: 'Time-lapse',
    slow_motion: 'Slow Motion', fast_motion: 'Fast Motion', stop_motion: 'Stop Motion',
    transition: 'Transition', overlay: 'Overlay', picture_in_picture: 'PIP',
  },
  ja: {
    talking_head: 'トーキングヘッド', product_showcase: '商品紹介', text_overlay: 'テキストオーバーレイ',
    split_screen: '分割画面', before_after: '前後比較', montage: 'モンタージュ', slideshow: 'スライドショー',
    screen_recording: '画面録画', animation: 'アニメーション', vlog: 'Vlog', interview: 'インタビュー',
    unboxing: '開封', tutorial: 'チュートリアル', reaction: 'リアクション', demonstration: 'デモ',
    lifestyle: 'ライフスタイル', behind_the_scenes: '舞台裏', testimonial: 'レビュー',
    close_up: 'クローズアップ', wide_shot: 'ワイドショット', aerial: '空撮', pov: '一人称',
    b_roll: 'Bロール', cinematic: 'シネマティック', handheld: '手持ち', static: '固定',
    zoom_in: 'ズームイン', zoom_out: 'ズームアウト', pan: 'パン', tilt: 'ティルト', tracking: 'トラッキング',
    dolly: 'ドリー', cut: 'カット', dissolve: 'ディゾルブ', fade_in: 'フェードイン', fade_out: 'フェードアウト',
    whip_pan: 'ホイップパン', jump_cut: 'ジャンプカット', match_cut: 'マッチカット', time_lapse: 'タイムラプス',
    slow_motion: 'スローモーション', fast_motion: '早送り', stop_motion: 'ストップモーション',
    transition: '遷移', overlay: 'オーバーレイ', picture_in_picture: 'PIP',
  },
};

// ─── Field name translations (coaching text) ───

const FIELD_NAME_I18N: Record<string, Record<string, string>> = {
  ko: {
    product_exposure_pct: '제품 노출 비중',
    hook_strength: '훅 강도',
    retention_analysis: '시청 유지 분석', attention_curve: '시각 변화량 곡선',
    style_distribution: '스타일 분포',
    cut_rhythm: '컷 리듬', benefit: '기대 효과', proof: '입증/근거',
    authority: '전문가/권위', social_proof: '후기/반응', differentiation: '차별점',
    pain_point: '고민/문제 제기', promotion: '할인/혜택', demo: '시연/사용법',
    cta: '행동 유도', hook: '훅', experience: '경험', trust: '신뢰',
    spec: '성분/원료', price: '가격/가성비', value: '가격/가성비', emotion: '감성 어필',
    sensory: '감성 어필', explanation: '설명형', experience_shift: '경험 전환',
    price_anchor: '가격 앵커링', social_evidence: '후기/반응',
    info_preempt: '정보 선점', fomo: 'FOMO(놓칠까 봐 두려운 심리)',
  },
  en: {
    product_exposure_pct: 'Product Exposure',
    hook_strength: 'Hook Strength',
    retention_analysis: 'Retention Analysis', attention_curve: 'Visual Dynamics Curve',
    style_distribution: 'Style Distribution',
    cut_rhythm: 'Cut Rhythm', benefit: 'Benefit', proof: 'Proof',
    authority: 'Authority', social_proof: 'Social Proof', differentiation: 'Differentiation',
    pain_point: 'Pain Point', promotion: 'Promotion', demo: 'Demo',
    cta: 'CTA', hook: 'Hook', experience: 'Experience', trust: 'Trust',
    spec: 'Ingredients', price: 'Price/Value', value: 'Value', emotion: 'Emotion',
    sensory: 'Sensory', explanation: 'Explainer', experience_shift: 'Experience Shift',
    price_anchor: 'Price Anchoring', social_evidence: 'Social Evidence',
    info_preempt: 'Info Preemption', fomo: 'FOMO',
  },
  ja: {
    product_exposure_pct: '商品露出率',
    hook_strength: 'フック強度',
    retention_analysis: '視聴維持分析', attention_curve: '視覚変化量曲線',
    style_distribution: 'スタイル分布',
    cut_rhythm: 'カットリズム', benefit: 'ベネフィット', proof: '証拠',
    authority: '権威', social_proof: '社会的証拠', differentiation: '差別化',
    pain_point: '問題提起', promotion: 'プロモーション', demo: 'デモ',
    cta: 'CTA', hook: 'フック', experience: '経験', trust: '信頼',
    spec: '成分/原料', price: '価格/価値', value: '価値', emotion: '感性',
    sensory: '感覚的', explanation: '説明型', experience_shift: '経験転換',
    price_anchor: '価格アンカリング', social_evidence: '社会的証拠',
    info_preempt: '情報先取り', fomo: 'FOMO',
  },
};

/** 코드/필드 참조성 enum 값 → 사용자 친화 라벨 */
const ENUM_VALUE_I18N: Record<string, Record<string, string>> = {
  ko: {
    effective: '효과적', weak: '약함', strong: '강함', moderate: '보통',
    needs_work: '보완 필요', warning: '주의', good: '좋음',
    high: '높음', low: '낮음', medium: '중간',
    pass: '통과', fail: '미흡',
  },
  en: {
    effective: 'effective', weak: 'weak', strong: 'strong', moderate: 'moderate',
    needs_work: 'needs work', warning: 'warning', good: 'good',
    high: 'high', low: 'low', medium: 'medium',
  },
  ja: {
    effective: '効果的', weak: '弱い', strong: '強い', moderate: '中程度',
    needs_work: '改善必要', warning: '注意', good: '良好',
    high: '高い', low: '低い', medium: '中',
  },
};

/**
 * LLM이 가끔 본문에 박는 코드 참조(필드명/dotted path/enum)를 사용자 친화 텍스트로 정리.
 *
 * 처리 순서:
 * 1) 괄호로 감싼 코드 참조 패턴 `(xxx.yyy: zzz)` / `(xxx_yyy: zzz)` 제거
 * 2) dotted path `hook_analysis.hook_verdict` → "훅 강도" (마지막 segment 기준)
 * 3) 단독 enum 값 (`effective`, `needs_work` 등) → 친화적 라벨
 * 4) 필드명 단어 치환 (기존 동작)
 * 5) 남아있는 snake_case 토큰 → 공백 단어로 정리
 */
const _sortedEntriesCache = new WeakMap<Record<string, string>, [string, string][]>();
function _getSortedEntries(map: Record<string, string>): [string, string][] {
  let cached = _sortedEntriesCache.get(map);
  if (!cached) {
    cached = Object.entries(map).sort((a, b) => b[0].length - a[0].length);
    _sortedEntriesCache.set(map, cached);
  }
  return cached;
}

export function translateFieldNames(text: string, lang: string = 'ko'): string {
  if (!text) return text;
  const fieldMap = FIELD_NAME_I18N[lang] ?? FIELD_NAME_I18N.en;
  const enumMap = ENUM_VALUE_I18N[lang] ?? ENUM_VALUE_I18N.en;
  let result = text;

  // 1) 괄호로 감싼 코드 참조 통째로 제거: ( xxx.yyy: zzz ) / (xxx_yyy: zzz)
  //    e.g. "(hook_analysis.hook_verdict: effective)" → ""
  result = result.replace(/\s*\([\w.]*[._][\w.]*\s*:\s*[\w]+\)\s*/g, ' ');

  // 2) dotted path를 마지막 segment 기준 라벨로 변환
  //    e.g. "hook_analysis.hook_verdict" → "훅 강도"
  result = result.replace(/\b([a-z][a-z0-9_]*\.)+([a-z][a-z0-9_]*)\b/g, (_m, _p1, last) => {
    return fieldMap[last] || last.replace(/_/g, ' ');
  });

  // 3) 따옴표로 감싼 필드명 치환
  const sortedFields = _getSortedEntries(fieldMap);
  for (const [en, localized] of sortedFields) {
    result = result.replace(new RegExp(`'${en}'`, 'g'), `'${localized}'`);
    result = result.replace(new RegExp(`"${en}"`, 'g'), `"${localized}"`);
    result = result.replace(new RegExp(`\\b${en}\\b`, 'g'), localized);
  }

  // 4) enum 값 (effective, needs_work 등) 단독 등장 시 친화 라벨로
  for (const [en, localized] of _getSortedEntries(enumMap)) {
    result = result.replace(new RegExp(`\\b${en}\\b`, 'gi'), localized);
  }

  // 5) 남은 snake_case → 공백 (단, 한글 사이엔 무시)
  result = result.replace(/\b([a-z]+)(_[a-z]+)+\b/g, (m) => m.replace(/_/g, ' '));

  // 6) 중복 공백/공백+구두점 정리
  result = result.replace(/\s+([,.!?])/g, '$1').replace(/\s{2,}/g, ' ').trim();

  return result;
}

/**
 * 마크다운-라이트 인라인 강조 → React 노드.
 *  - **text** → <strong>
 *  - __text__ → <u>
 *  - 숫자/퍼센트(예: 30%, 2.5초, 41점)는 자동으로 약하게 강조
 * 보안: 일반 텍스트만 처리, HTML 직접 삽입 안 함.
 */
export function renderRichText(text: string | undefined | null): React.ReactNode[] {
  if (!text) return [];
  // 1) 먼저 변수명 정리
  const cleaned = translateFieldNames(text);
  // 2) **/__ + 자동 숫자 + 블록 참조 매칭
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|블록\s*\d+(?:\s*[,·과]\s*\d+)*|\b\d+(?:\.\d+)?(?:%|초|점|컷|회)?\b)/g;
  const parts = cleaned.split(pattern);
  return parts.map((p, i) => {
    if (!p) return null;
    if (p.startsWith('**') && p.endsWith('**')) {
      return React.createElement('strong', { key: i, className: 'font-semibold text-gray-900' }, p.slice(2, -2));
    }
    if (p.startsWith('__') && p.endsWith('__')) {
      const inner = p.slice(2, -2);
      // 밑줄 안에 **볼드** 중첩 지원
      const innerParts = inner.split(/(\*\*[^*]+\*\*)/g);
      const children = innerParts.map((ip, j) => {
        if (ip.startsWith('**') && ip.endsWith('**')) {
          return React.createElement('strong', { key: `${i}-${j}`, className: 'font-semibold' }, ip.slice(2, -2));
        }
        return ip || null;
      }).filter(Boolean);
      return React.createElement('span', { key: i, className: 'underline decoration-[1.5px] decoration-indigo-300/60 underline-offset-2 text-gray-800' }, ...children);
    }
    // 블록 참조 → 각 번호를 개별 클릭 링크로 분리
    if (/^블록\s*\d+/.test(p)) {
      const nums = p.match(/\d+/g) || [];
      if (nums.length === 1) {
        return React.createElement('span', {
          key: i,
          'data-block-ref': nums[0],
          className: 'text-indigo-500 font-medium cursor-pointer hover:text-indigo-700 hover:underline transition-colors',
        }, `블록 ${nums[0]}`);
      }
      if (nums.length > 1) {
        return React.createElement(React.Fragment, { key: i },
          ...nums.map((n, j) => [
            j > 0 && ', ',
            React.createElement('span', {
              key: `${i}-${j}`,
              'data-block-ref': n,
              className: 'text-indigo-500 font-medium cursor-pointer hover:text-indigo-700 hover:underline transition-colors',
            }, `블록 ${n}`),
          ]).flat().filter(Boolean),
        );
      }
    }
    // 숫자/퍼센트/단위 자동 강조 (약하게)
    if (/^\d+(\.\d+)?(%|초|점|컷|회)?$/.test(p)) {
      return React.createElement('span', { key: i, className: 'font-semibold text-gray-800' }, p);
    }
    return p;
  }).filter(Boolean);
}

/** Generic label lookup across i18n maps */
export function getLabel(key: string, lang: string = 'ko', map?: Record<string, Record<string, string>>): string {
  if (map) {
    return map[lang]?.[key] ?? map.en?.[key] ?? key.replace(/_/g, ' ');
  }
  // Handle compound keys like "building→peak→fade"
  if (key.includes('→')) {
    return key.split('→').map((part) => getLabel(part.trim(), lang)).join('→');
  }
  // Search all i18n maps
  const allMaps = [
    STYLE_LABELS_I18N, ENERGY_LABELS_I18N, VISUAL_FORM_LABELS_I18N,
  ];
  for (const m of allMaps) {
    if (m[lang]?.[key]) return m[lang][key];
  }
  for (const m of allMaps) {
    if (m.en?.[key]) return m.en[key];
  }
  return key.replace(/_/g, ' ');
}

/** Label lookup helper */
export function labelKo(key: string | undefined | null, map: Record<string, string>): string {
  if (!key) return '';
  return map[key] || key;
}

/** Block type colors (9 types, restored R72) */
export const BLOCK_EVAL_COLORS: Record<string, string> = {
  benefit: '#10B981',
  differentiation: '#3B82F6',
  social_proof: '#8B5CF6',
  pain_point: '#EF4444',
  authority: '#F59E0B',
  proof: '#06B6D4',
  demo: '#6366F1',
  promotion: '#EC4899',
  cta: '#F97316',
};

const BLOCK_LABELS_I18N: Record<string, Record<string, string>> = {
  ko: {
    benefit: '혜택/장점', differentiation: '차별화', social_proof: '반응/입소문',
    pain_point: '고민 공감', authority: '전문가 신뢰', proof: '입증/후기',
    demo: '제품 시연', promotion: '할인/혜택', cta: '행동 유도',
  },
  en: {
    benefit: 'Benefit', differentiation: 'Differentiation', social_proof: 'Social Proof',
    pain_point: 'Pain Point', authority: 'Authority', proof: 'Proof',
    demo: 'Demo', promotion: 'Deals/Offers', cta: 'CTA',
  },
  ja: {
    benefit: 'ベネフィット', differentiation: '差別化', social_proof: '反応/口コミ',
    pain_point: '悩み共感', authority: '専門家の信頼', proof: '実証/レビュー',
    demo: '製品デモ', promotion: 'プロモーション', cta: 'CTA',
  },
};

export const BLOCK_LABELS: Record<string, string> = BLOCK_LABELS_I18N.ko;

export function getBlockLabel(block: string, lang: string = 'ko'): string {
  return BLOCK_LABELS_I18N[lang]?.[block] ?? BLOCK_LABELS_I18N.en?.[block] ?? block.replace(/_/g, ' ');
}

export const BLOCK_HEX: Record<string, string> = BLOCK_EVAL_COLORS;
export const BLOCK_BORDER_COLORS: Record<string, string> = BLOCK_EVAL_COLORS;
export const BLOCK_SUBTYPE_LABELS: Record<string, string> = {};
export const BLOCK_TYPE_KO: Record<string, string> = BLOCK_LABELS_I18N.ko;

export function getHookStrengthLabel(s: string, _lang?: string): string { return s || ''; }
export const HOOK_STRENGTH_LABELS: Record<string, string> = { strong: '강력', moderate: '보통', weak: '약함' };

/** Alpha labels (21 techniques, restored R72) */
const ALPHA_LABELS_I18N: Record<string, Record<string, string>> = {
  ko: {
    empathy: '공감', fomo: 'FOMO', anticipation: '기대감', relief: '안도감',
    curiosity: '호기심', pride: '자부심', nostalgia: '향수', frustration: '불만',
    reversal: '반전', contrast: '대비', repetition: '반복', info_density: '정보밀도',
    escalation: '고조', before_after: '전후비교', problem_solution: '문제해결', story_arc: '스토리아크',
    bridge_sentence: '연결문장', rhythm_shift: '리듬전환', callback: '콜백',
    question_answer: '질의응답', pause_emphasis: '강조멈춤',
  },
  en: {
    empathy: 'Empathy', fomo: 'FOMO', anticipation: 'Anticipation', relief: 'Relief',
    curiosity: 'Curiosity', pride: 'Pride', nostalgia: 'Nostalgia', frustration: 'Frustration',
    reversal: 'Reversal', contrast: 'Contrast', repetition: 'Repetition', info_density: 'Info Density',
    escalation: 'Escalation', before_after: 'Before/After', problem_solution: 'Problem-Solution', story_arc: 'Story Arc',
    bridge_sentence: 'Bridge', rhythm_shift: 'Rhythm Shift', callback: 'Callback',
    question_answer: 'Q&A', pause_emphasis: 'Pause',
  },
  ja: {
    empathy: '共感', fomo: 'FOMO', anticipation: '期待感', relief: '安堵',
    curiosity: '好奇心', pride: '自負心', nostalgia: '郷愁', frustration: '不満',
    reversal: '反転', contrast: '対比', repetition: '反復', info_density: '情報密度',
    escalation: '高潮', before_after: '前後比較', problem_solution: '問題解決', story_arc: 'ストーリーアーク',
    bridge_sentence: '接続文', rhythm_shift: 'リズム転換', callback: 'コールバック',
    question_answer: '質疑応答', pause_emphasis: '強調停止',
  },
};

export const ALPHA_EMOTION_LABELS: Record<string, string> = ALPHA_LABELS_I18N.ko;
export const ALPHA_STRUCTURE_LABELS: Record<string, string> = ALPHA_LABELS_I18N.ko;
export const ALPHA_CONNECTION_LABELS: Record<string, string> = ALPHA_LABELS_I18N.ko;

export function getAlphaLabel(key: string, lang: string = 'ko'): string {
  return ALPHA_LABELS_I18N[lang]?.[key] ?? ALPHA_LABELS_I18N.en?.[key] ?? key.replace(/_/g, ' ');
}

/* ── 소구 포인트 라벨 ─────────────────────── */

export const APPEAL_TYPE_KO: Record<string, string> = {
  composition: '성분/원료',
  ingredient: '성분/원료',
  efficacy: '효능/효과',
  function: '효능/효과',
  experience: '사용 경험',
  convenience: '편의성',
  differentiation: '차별점',
  social_proof: '사회적 증거',
  authority: '전문가/권위',
  proof: '입증/근거',
  price: '가격/가성비',
  value: '가격/가성비',
  comparison: '비교',
  urgency: '긴급/희소성',
  promotion: '할인/혜택',
  offer: '할인/혜택',
  sensory: '감성 어필',
  emotion: '감성 어필',
  trust: '신뢰',
  pain: '문제 제기',
  pain_point: '문제 제기',
  benefit: '기대 효과',
  spec: '스펙',
  cta: '행동 유도',
  brand: '브랜드',
};

export function formatAppealType(t: string): string {
  if (!t) return '기타';
  return APPEAL_TYPE_KO[t] || APPEAL_TYPE_KO[t.toLowerCase()] || t.replace(/_/g, ' ');
}

export const ALPHA_COLORS: Record<string, { bg: string; text: string; icon: string }> = {
  emotion: { bg: 'bg-rose-50', text: 'text-rose-600', icon: '🎭' },
  structure: { bg: 'bg-sky-50', text: 'text-sky-600', icon: '🔄' },
  connection: { bg: 'bg-amber-50', text: 'text-amber-600', icon: '🔗' },
};
