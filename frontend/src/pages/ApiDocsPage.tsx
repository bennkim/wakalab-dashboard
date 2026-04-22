import { useState, useEffect, useRef, useCallback } from 'react';
import ApiDocsSidebar, { type SidebarGroup } from '../components/ApiDocs/ApiDocsSidebar';
import EndpointSection from '../components/ApiDocs/EndpointSection';
import CodeBlock from '../components/ApiDocs/CodeBlock';
import SchemaTable, { type FieldDef } from '../components/ApiDocs/SchemaTable';
import MockPreview from '../components/ApiDocs/MockPreview';
import { MOCK_RECIPE, MOCK_THUMBNAILS } from '../components/ApiDocs/mockData';

import HookAnalysisV3 from '../components/Report/HookAnalysisV3';
import BlockCards from '../components/Report/BlockCards';
import UnifiedTimeline from '../components/Report/UnifiedTimeline';
import ClaimFlowSection from '../components/Report/ClaimFlowSection';
import { InfoCard, KV, Stat, Highlight } from '../components/Report/ui/Primitives';

/* ── noop helpers ────────────────────────── */
const noop = () => {};
const noopNum = (_n: number) => {};

/* ── Sidebar navigation ─────────────────── */
const SIDEBAR_GROUPS: SidebarGroup[] = [
  {
    title: '시작하기',
    items: [
      { id: 'overview', label: '개요' },
      { id: 'auth', label: '인증' },
    ],
  },
  {
    title: '분석 플로우',
    items: [
      { id: 'upload-url', label: '업로드 URL 발급' },
      { id: 'analyze', label: '분석 시작' },
      { id: 'analyze-url', label: 'URL로 분석' },
      { id: 'job-status', label: '작업 상태 조회' },
      { id: 'job-progress', label: '실시간 진행 (SSE)' },
    ],
  },
  {
    title: '응답 구조 (UI 순서)',
    items: [
      { id: 'results', label: '분석 결과 조회' },
      { id: 'recipe-identity', label: '헤더 — identity', indent: true },
      { id: 'recipe-evaluation', label: '종합 평가 — evaluation', indent: true },
      { id: 'recipe-visual', label: '타임라인 — visual', indent: true },
      { id: 'recipe-product', label: '소구 흐름 — product', indent: true },
      { id: 'recipe-script', label: '블록 카드 — script', indent: true },
      { id: 'recipe-hook', label: '훅 분석 — hook', indent: true },
      { id: 'recipe-audience', label: '타겟 — audience', indent: true },
      { id: 'recipe-meta', label: '지표 — meta', indent: true },
    ],
  },
  {
    title: '계정',
    items: [{ id: 'quota', label: '사용량 조회' }],
  },
];

const ALL_IDS = SIDEBAR_GROUPS.flatMap((g) => g.items.map((i) => i.id));

/* ── Field definitions ───────────────────── */

const IDENTITY_FIELDS: FieldDef[] = [
  { name: 'category', type: 'string', description: '제품 카테고리 (예: "beauty", "food", "electronics")' },
  { name: 'category_ko', type: 'string', description: '한국어 카테고리명' },
  { name: 'name', type: 'string | null', description: '감지된 제품명' },
  { name: 'brand', type: 'string | null', description: '감지된 브랜드명' },
  { name: 'platform', type: 'Platform', description: '"tiktok" | "reels" | "shorts" | "ad" | "upload"' },
  { name: 'is_marketing_video', type: 'boolean', description: '마케팅/광고 영상 여부' },
  { name: 'target_audience', type: 'string', description: '식별된 타겟 오디언스 설명' },
];

const HOOK_FIELDS: FieldDef[] = [
  { name: 'script_hook_type', type: 'string | null', description: '대본 훅 전략 유형 (예: "pain_trigger", "curiosity_gap")' },
  { name: 'visual_hook_type', type: 'string | null', description: '영상 훅 유형 (예: "face_closeup", "text_first")' },
  { name: 'hook_end_sec', type: 'number | null', description: '훅 구간 종료 시간 (초)' },
  { name: 'hook_summary', type: 'string', description: 'AI가 생성한 훅 전략 요약' },
  { name: 'hook_promise', type: 'string', description: '훅이 시청자에게 전달하는 약속' },
  { name: 'weakness', type: 'string | null', description: '훅의 약점 분석' },
  { name: 'has_person_at_0s', type: 'boolean', description: '0초 시점에 인물이 보이는지 여부' },
  { name: 'has_product_at_0s', type: 'boolean', description: '0초 시점에 제품이 보이는지 여부' },
  { name: 'first_3s_visual_energy_avg', type: 'number', description: '첫 3초 평균 시각 에너지 (0-1)' },
  { name: 'first_3s_vs_overall_ratio', type: 'number', description: '첫 3초 에너지 대 전체 평균 비율' },
];

const BLOCK_FIELDS: FieldDef[] = [
  { name: 'text', type: 'string', description: '해당 블록의 자막 텍스트' },
  { name: 'time_range', type: '[number, number]', description: '시작/종료 시간 (초)' },
  { name: 'summary', type: 'string', description: 'AI가 생성한 블록 요약' },
  { name: 'block_type', type: 'string', description: '블록 역할: "hook" | "proof" | "demo" | "benefit" | "cta" 등' },
  { name: 'persuasion_role', type: 'string', description: '블록에서 사용된 설득 전략' },
  { name: 'technique', type: 'string', description: '구체적 설득 기법' },
  { name: 'alpha_emotion', type: 'string | null', description: '알파 기법: 감정 차원' },
  { name: 'alpha_structure', type: 'string | null', description: '알파 기법: 구조 차원' },
  { name: 'hook_zone', type: 'boolean', description: '해당 블록이 훅 구간에 포함되는지 여부' },
];

const VISUAL_FIELDS: FieldDef[] = [
  { name: 'scenes', type: 'RecipeScene[]', description: '시간 범위, 스타일, 역할이 포함된 영상 씬 목록' },
  {
    name: 'rhythm', type: 'RecipeRhythm', description: '편집 리듬 분석',
    children: [
      { name: 'total_cuts', type: 'number', description: '영상 내 총 컷 수' },
      { name: 'avg_cut_duration', type: 'number', description: '평균 컷 길이 (초)' },
      { name: 'cut_rhythm', type: 'CutRhythm', description: '"regular" | "irregular" | "accelerating" | "decelerating"' },
      { name: 'tempo_level', type: 'TempoLevel', description: '"high" | "medium" | "low"' },
      { name: 'attention_curve', type: 'object', description: '시간대별 어텐션 점수 (points: [{t, score}], avg, peak_timestamps)' },
    ],
  },
  { name: 'style_distribution', type: 'Record<string, number>', description: '스타일별 비율 분포' },
];

const PRODUCT_FIELDS: FieldDef[] = [
  { name: 'core_selling_point', type: 'string', description: '제품의 핵심 가치 제안' },
  { name: 'purchase_reasons', type: 'string[]', description: '시청자가 구매할 이유 목록' },
  {
    name: 'claim_groups', type: 'ClaimGroup[]', description: '유형별로 그룹화된 제품 소구',
    children: [
      { name: 'type', type: 'string', description: '소구 유형: "functional" | "emotional" | "authority" | "promotion"' },
      { name: 'claims', type: 'ProductClaim[]', description: '그룹 내 개별 소구 항목' },
      { name: 'weight', type: 'number', description: '소구 그룹의 상대적 비중 (0-1)' },
      { name: 'core_message', type: 'string', description: '소구 그룹의 핵심 메시지' },
    ],
  },
  {
    name: 'block_analyses', type: 'RecipeBlockAnalysis[]', description: '블록별 제품 소구 분석',
    children: [
      { name: 'block_index', type: 'number', description: '블록 인덱스 (1-based)' },
      { name: 'visual_emphasis', type: 'string', description: '영상이 소구를 어떻게 뒷받침하는지' },
      { name: 'claims', type: 'ProductClaim[]', description: '해당 블록에서 발견된 제품 소구' },
    ],
  },
];

const EVAL_FIELDS: FieldDef[] = [
  { name: 'summary', type: 'string', description: '종합 평가 요약 텍스트' },
  { name: 'strengths', type: 'Array<{fact, comment}>', description: '영상의 잘된 점 목록' },
  { name: 'improvements', type: 'Array<{fact, comment, suggestion}>', description: '개선이 필요한 부분 목록' },
  { name: 'core_persuasion', type: 'string', description: '핵심 설득 전략 요약' },
  { name: 'block_coachings', type: 'Array<{block_index, verdict, assessment, suggestion}>', description: '블록별 코칭: verdict는 "good" | "warning" | "needs_work"' },
];

const AUDIENCE_FIELDS: FieldDef[] = [
  { name: 'primary_target', type: 'string', description: '주요 타겟 오디언스 설명' },
  { name: 'age_range', type: '[number, number]', description: '타겟 연령 범위 (최소, 최대)' },
  { name: 'gender', type: 'string', description: '"all" | "female" | "male"' },
  { name: 'interests', type: 'string[]', description: '타겟 오디언스의 관심사' },
  { name: 'pain_points', type: 'string[]', description: '이 영상이 다루는 고충/고민' },
  { name: 'purchase_triggers', type: 'string[]', description: '구매 의향을 유발하는 요인' },
  { name: 'effective_keywords', type: 'string[]', description: '타겟에게 효과적인 키워드' },
  { name: 'bounce_factors', type: 'string[]', description: '시청자 이탈을 유발할 수 있는 요인' },
];

const META_FIELDS: FieldDef[] = [
  { name: 'platform', type: 'Platform', description: '영상 소스 플랫폼' },
  { name: 'duration', type: 'number', description: '영상 길이 (초)' },
  { name: 'aspect_ratio', type: 'string', description: '영상 비율 (예: "9:16")' },
  { name: 'product_exposure_pct', type: 'number', description: '제품이 보이는 시간 비율 (0-100)' },
  { name: 'product_first_appear', type: 'number', description: '제품이 처음 등장하는 시간 (초)' },
  {
    name: 'human_presence', type: 'MetaHumanPresence', description: '인물/얼굴 등장 분석',
    children: [
      { name: 'has_face', type: 'boolean', description: '얼굴 등장 여부' },
      { name: 'type', type: 'string', description: '"presenter" | "model" | "narrator" | "none"' },
      { name: 'face_exposure_pct', type: 'number', description: '얼굴 노출 시간 비율' },
    ],
  },
  {
    name: 'audio', type: 'MetaAudio', description: '오디오 분석',
    children: [
      { name: 'music', type: 'MetaMusic', description: '배경 음악 분석 (유무, 장르, 에너지)' },
      { name: 'voice', type: 'MetaVoice', description: '음성 분석 (유형, 톤)' },
    ],
  },
];

/* ── Main Page ───────────────────────────── */

export default function ApiDocsPage() {
  const [activeId, setActiveId] = useState('overview');
  const mainRef = useRef<HTMLDivElement>(null);

  // Scroll spy via IntersectionObserver
  useEffect(() => {
    const observers: IntersectionObserver[] = [];
    ALL_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) setActiveId(id);
        },
        { rootMargin: '-20% 0px -75% 0px' },
      );
      observer.observe(el);
      observers.push(observer);
    });
    return () => observers.forEach((o) => o.disconnect());
  }, []);

  // Mobile ToC
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const handleMobileNav = useCallback((id: string) => {
    setMobileNavOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const audience = MOCK_RECIPE.audience;
  const meta = MOCK_RECIPE.meta;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 lg:py-12">
      {/* 모바일 네비게이션 토글 */}
      <div className="lg:hidden mb-6">
        <button
          onClick={() => setMobileNavOpen(!mobileNavOpen)}
          className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 border border-gray-200/60 rounded-xl text-sm font-medium text-gray-700"
        >
          <span>목차</span>
          <span className="text-gray-400">{mobileNavOpen ? '−' : '+'}</span>
        </button>
        {mobileNavOpen && (
          <div className="mt-2 p-3 bg-white border border-gray-200/60 rounded-xl shadow-lg max-h-80 overflow-y-auto">
            {SIDEBAR_GROUPS.map((g) => (
              <div key={g.title} className="mb-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1 px-2">{g.title}</p>
                {g.items.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => handleMobileNav(item.id)}
                    className={`block w-full text-left text-sm py-1.5 px-2 rounded-md ${
                      item.indent ? 'pl-6' : ''
                    } ${activeId === item.id ? 'bg-gray-100 text-gray-900 font-medium' : 'text-gray-500'}`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="lg:flex lg:gap-10">
        {/* Sidebar */}
        <ApiDocsSidebar groups={SIDEBAR_GROUPS} activeId={activeId} />

        {/* Main content */}
        <main ref={mainRef} className="flex-1 min-w-0 space-y-16">
          {/* ━━━━━━ 개요 ━━━━━━ */}
          <section id="overview" className="scroll-mt-24">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">WakaLab API 가이드</h1>
            <p className="text-lg text-gray-500 mb-6">
              숏폼 마케팅 영상을 AI로 분석하고 구조화된 인사이트를 얻으세요.
            </p>

            <div className="rounded-2xl border border-gray-200/60 bg-gray-50/50 p-6 space-y-4">
              <div>
                <p className="text-xs font-semibold text-gray-400 mb-1">Base URL</p>
                <code className="text-sm font-mono text-gray-800 bg-white px-3 py-1.5 rounded-lg border border-gray-200/60">
                  https://api.wakalab.io
                </code>
              </div>

              <div>
                <p className="text-xs font-semibold text-gray-400 mb-2">분석 플로우</p>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  {['1. 영상 업로드', '2. 분석 시작', '3. 상태 폴링', '4. 결과 조회'].map((step, i) => (
                    <span key={i} className="flex items-center gap-2">
                      {i > 0 && <span className="text-gray-300">→</span>}
                      <span className="px-3 py-1.5 bg-white border border-gray-200/60 rounded-lg text-gray-700 font-medium">
                        {step}
                      </span>
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-gray-400 mb-1">응답 형식</p>
                <p className="text-sm text-gray-600">
                  모든 응답은 JSON 형식입니다. 핵심 분석 결과는 <code className="text-indigo-600 bg-indigo-50 px-1 rounded">RecipeJSON</code> 객체
                  (schema v3.0)로 반환되며, 제품·대본·영상·평가 4개 축의 구조화된 인사이트를 포함합니다.
                </p>
              </div>
            </div>
          </section>

          {/* ━━━━━━ 인증 ━━━━━━ */}
          <section id="auth" className="scroll-mt-24">
            <h2 className="text-xl font-bold text-gray-900 mb-3">인증</h2>
            <p className="text-sm text-gray-600 leading-relaxed mb-4">
              WakaLab은 Supabase JWT 토큰을 사용합니다. <code className="text-indigo-600 bg-indigo-50 px-1 rounded">Authorization</code> 헤더에 토큰을 포함하세요.
            </p>
            <CodeBlock
              language="bash"
              title="인증 헤더"
              code={`curl -H "Authorization: Bearer YOUR_SUPABASE_JWT_TOKEN" \\
  https://api.wakalab.io/api/jobs`}
            />
          </section>

          {/* ━━━━━━ 업로드 URL ━━━━━━ */}
          <EndpointSection
            id="upload-url"
            method="POST"
            path="/api/upload-url"
            title="업로드 URL 발급"
            description="R2 스토리지에 영상 파일을 업로드하기 위한 Presigned URL을 생성합니다. 반환된 r2_key는 이후 분석 요청에 사용됩니다."
            requestFields={[
              { name: 'filename', type: 'string', description: '영상 파일의 원본 파일명' },
              { name: 'content_type', type: 'string', description: 'MIME 타입 (예: "video/mp4")' },
            ]}
            responseFields={[
              { name: 'upload_url', type: 'string', description: 'R2에 직접 업로드할 수 있는 Presigned URL' },
              { name: 'r2_key', type: 'string', description: '/api/analyze에서 참조할 스토리지 키' },
            ]}
            curlExample={`curl -X POST https://api.wakalab.io/api/upload-url \\
  -H "Authorization: Bearer TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"filename": "ad_video.mp4", "content_type": "video/mp4"}'`}
            responseExample={JSON.stringify({ upload_url: 'https://r2.wakalab.io/presigned/...', r2_key: 'uploads/abc123/ad_video.mp4' }, null, 2)}
          />

          {/* ━━━━━━ 분석 시작 ━━━━━━ */}
          <EndpointSection
            id="analyze"
            method="POST"
            path="/api/analyze"
            title="분석 시작"
            description="영상을 AI 분석에 제출합니다. 영상은 업로드 URL 엔드포인트를 통해 R2에 미리 업로드되어 있어야 합니다. 추적용 job_id가 반환됩니다."
            requestFields={[
              { name: 'r2_key', type: 'string', description: '/api/upload-url에서 받은 R2 스토리지 키' },
              { name: 'filename', type: 'string', description: '원본 파일명' },
              { name: 'file_size_mb', type: 'number', description: '파일 크기 (MB)' },
              { name: 'product_name', type: 'string', required: false, description: '제품명 힌트 (선택)' },
              { name: 'product_category', type: 'string', required: false, description: '제품 카테고리 힌트 (선택)' },
              { name: 'language', type: 'string', required: false, description: '언어 코드: "ko" | "en" | "ja" (기본값: "ko")' },
            ]}
            responseExample={JSON.stringify({ job_id: 'job_7f3a2b1c-xxxx' }, null, 2)}
          />

          {/* ━━━━━━ URL로 분석 ━━━━━━ */}
          <EndpointSection
            id="analyze-url"
            method="POST"
            path="/api/analyze-url"
            title="URL로 분석"
            description="소셜 미디어 URL에서 영상을 직접 분석합니다. YouTube, Instagram Reels, TikTok을 지원합니다. 영상 다운로드와 처리가 자동으로 수행됩니다."
            requestFields={[
              { name: 'video_url', type: 'string', description: '영상 URL (YouTube, Instagram, TikTok)' },
              { name: 'product_name', type: 'string', required: false, description: '제품명 힌트 (선택)' },
              { name: 'language', type: 'string', required: false, description: '언어 코드 (기본값: "ko")' },
            ]}
            curlExample={`curl -X POST https://api.wakalab.io/api/analyze-url \\
  -H "Authorization: Bearer TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"video_url": "https://www.instagram.com/reel/xxx/"}'`}
            responseExample={JSON.stringify({ job_id: 'job_9e4c8d2a-xxxx' }, null, 2)}
          />

          {/* ━━━━━━ 작업 상태 조회 ━━━━━━ */}
          <EndpointSection
            id="job-status"
            method="GET"
            path="/api/jobs/{job_id}"
            title="작업 상태 조회"
            description="분석 작업의 현재 상태를 확인합니다. status가 'completed' 또는 'failed'가 될 때까지 이 엔드포인트를 폴링하세요."
            responseFields={[
              { name: 'id', type: 'string', description: '작업 ID' },
              { name: 'status', type: 'string', description: '"pending" | "processing" | "completed" | "failed"' },
              { name: 'video_name', type: 'string', description: '원본 영상 파일명' },
              { name: 'created_at', type: 'string', description: '작업 생성 시각 (ISO 타임스탬프)' },
              { name: 'completed_at', type: 'string | null', description: '완료 시각 (ISO 타임스탬프)' },
              { name: 'error_message', type: 'string | null', description: '실패 시 에러 상세' },
            ]}
            responseExample={JSON.stringify({
              id: 'job_7f3a2b1c-xxxx',
              status: 'completed',
              video_name: 'ad_video.mp4',
              video_size_mb: 8.5,
              created_at: '2025-01-15T09:28:00Z',
              completed_at: '2025-01-15T09:30:00Z',
              error_message: null,
            }, null, 2)}
          />

          {/* ━━━━━━ 실시간 진행 (SSE) ━━━━━━ */}
          <section id="job-progress" className="scroll-mt-24">
            <h3 className="text-lg font-bold text-gray-900 mb-2">실시간 진행 상황 (SSE)</h3>
            <div className="flex items-center gap-2 mb-3">
              <span className="text-xs font-bold px-2 py-1 rounded-md bg-emerald-50 text-emerald-700">GET</span>
              <code className="text-sm font-mono text-gray-700 bg-gray-100 px-2.5 py-1 rounded-md">/api/jobs/{'{job_id}'}/progress</code>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-violet-50 text-violet-600 border border-violet-200/60">SSE</span>
            </div>
            <p className="text-sm text-gray-600 leading-relaxed mb-4">
              Server-Sent Events 엔드포인트로 파이프라인 페이즈별 실시간 진행 상황을 추적합니다.
              14단계 파이프라인이 병렬 트랙으로 처리되므로 페이즈가 순서와 무관하게 완료될 수 있습니다.
            </p>
            <CodeBlock
              language="json"
              title="SSE 이벤트: 페이즈 업데이트"
              code={JSON.stringify({
                type: 'phase',
                phase_name: 'p07_product',
                status: 'success',
                duration_ms: 12500,
              }, null, 2)}
            />
            <div className="mt-3">
              <CodeBlock
                language="json"
                title="SSE 이벤트: 완료"
                code={JSON.stringify({ type: 'done', status: 'completed' }, null, 2)}
              />
            </div>
          </section>

          {/* ━━━━━━ 분석 결과 조회 ━━━━━━ */}
          <section id="results" className="scroll-mt-24">
            <h2 className="text-xl font-bold text-gray-900 mb-3">분석 결과 조회</h2>
            <div className="flex items-center gap-2 mb-3">
              <span className="text-xs font-bold px-2 py-1 rounded-md bg-emerald-50 text-emerald-700">GET</span>
              <code className="text-sm font-mono text-gray-700 bg-gray-100 px-2.5 py-1 rounded-md">/api/results/{'{job_id}'}</code>
            </div>
            <p className="text-sm text-gray-600 leading-relaxed mb-4">
              전체 분석 결과를 반환합니다. <code className="text-indigo-600 bg-indigo-50 px-1 rounded">recipe_json</code> 필드에
              제품·대본·영상·평가 데이터가 포함된 RecipeJSON (v3.0) 구조가 담깁니다.
              아래 각 섹션에서 RecipeJSON의 주요 필드와 해당 필드가 WakaLab UI에서 어떻게 렌더링되는지 확인할 수 있습니다.
            </p>
            <SchemaTable
              title="응답"
              fields={[
                { name: 'recipe_json', type: 'RecipeJSON', description: '전체 분석 결과 (아래 섹션 참조)' },
                { name: 'video_url', type: 'string | null', description: 'Presigned 영상 URL (1시간 유효)' },
                { name: 'thumbnails', type: 'Record<string, string>', description: '씬 썸네일: {scene_id: presigned_url}' },
              ]}
            />
          </section>

          {/* ━━━━━━ RECIPE: IDENTITY ━━━━━━ */}
          <section id="recipe-identity" className="scroll-mt-24 space-y-4">
            <h3 className="text-lg font-bold text-gray-900">recipe_json.identity</h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              P02 SCAN 페이즈에서 추출된 제품 및 영상 식별 정보입니다. 리포트 헤더에 제품 컨텍스트를 표시하는 데 사용됩니다.
            </p>
            <SchemaTable fields={IDENTITY_FIELDS} />
            <CodeBlock
              language="json"
              title="예시"
              code={JSON.stringify(MOCK_RECIPE.identity, null, 2)}
            />
            <MockPreview
              title="리포트 헤더"
              description="identity 필드는 리포트 상단에 제품명, 브랜드, 카테고리, 플랫폼 뱃지로 렌더링됩니다."
              fieldPath="recipe_json.identity"
            >
              <div className="bg-white rounded-2xl border border-gray-100 p-4">
                <div className="mb-1 flex items-center gap-1.5">
                  <span className="text-base font-semibold text-gray-900">{MOCK_RECIPE.identity.name}</span>
                  {MOCK_RECIPE.identity.brand && <span className="text-sm text-gray-400">{MOCK_RECIPE.identity.brand}</span>}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
                  <span>{MOCK_RECIPE.identity.category_ko} &gt; {MOCK_RECIPE.identity.sub_category_ko}</span>
                  <span className="text-gray-300">·</span>
                  <span>{MOCK_RECIPE.identity.platform}</span>
                  <span className="text-gray-300">·</span>
                  <span>{MOCK_RECIPE.meta.duration}초</span>
                </div>
                {MOCK_RECIPE.evaluation?.summary && (
                  <p className="mt-3 pt-3 border-t border-gray-100 text-xs text-gray-500 leading-relaxed">
                    {MOCK_RECIPE.evaluation.summary}
                  </p>
                )}
              </div>
            </MockPreview>
          </section>

          {/* ━━━━━━ RECIPE: EVALUATION (UI 2번째: 헤더 아래 종합 평가) ━━━━━━ */}
          <section id="recipe-evaluation" className="scroll-mt-24 space-y-4">
            <h3 className="text-lg font-bold text-gray-900">recipe_json.evaluation</h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              AI 코칭 결과입니다. 종합 평가, 잘된 점, 개선 영역, 블록별 코칭을 포함합니다.
              종합 점수는 어텐션 다이나믹스, 블록 코칭 판정, 제품 노출률 등을 기반으로 산출됩니다.
            </p>
            <SchemaTable fields={EVAL_FIELDS} />
            <CodeBlock
              language="json"
              title="예시"
              code={JSON.stringify({
                summary: MOCK_RECIPE.evaluation?.summary,
                strengths: MOCK_RECIPE.evaluation?.strengths,
                improvements: MOCK_RECIPE.evaluation?.improvements?.map(({ fact, suggestion }) => ({ fact, suggestion })),
                core_persuasion: MOCK_RECIPE.evaluation?.core_persuasion,
              }, null, 2)}
            />
            <MockPreview
              title="종합 평가 카드"
              description="평가 요약이 점수 기반 그라디언트 카드로 렌더링됩니다. 잘된 점은 초록 점, 개선점은 주황 점으로 표시됩니다."
              fieldPath="recipe_json.evaluation"
            >
              <div className="space-y-4">
                {/* 종합 평가 카드 */}
                <div className="relative overflow-hidden rounded-2xl border border-emerald-200/60 bg-gradient-to-br from-emerald-500/10 to-emerald-500/5 p-5">
                  <div className="relative">
                    <p className="text-xs font-semibold text-gray-400 mb-3">종합 평가</p>
                    <p className="text-sm text-emerald-700 leading-[1.8] font-medium">
                      {MOCK_RECIPE.evaluation?.summary}
                    </p>
                  </div>
                </div>

                {/* 잘된 점 & 개선 포인트 */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <InfoCard>
                    <p className="text-xs font-semibold text-gray-500 mb-2">잘된 점</p>
                    <ul className="space-y-2">
                      {MOCK_RECIPE.evaluation?.strengths.map((s, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="text-emerald-400 shrink-0 mt-1.5 text-[6px]">●</span>
                          <div>
                            <p className="text-sm font-semibold text-gray-900">{s.fact}</p>
                            <p className="text-xs text-gray-400 mt-0.5">{s.comment}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </InfoCard>
                  <InfoCard>
                    <p className="text-xs font-semibold text-gray-500 mb-2">개선 포인트</p>
                    <ul className="space-y-2">
                      {MOCK_RECIPE.evaluation?.improvements.map((imp, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="text-amber-400 shrink-0 mt-1.5 text-[6px]">●</span>
                          <div>
                            <p className="text-sm font-semibold text-gray-900">{imp.fact}</p>
                            {imp.suggestion && <p className="text-xs text-gray-500 mt-0.5">→ {imp.suggestion}</p>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </InfoCard>
                </div>
              </div>
            </MockPreview>
          </section>

          {/* ━━━━━━ RECIPE: VISUAL RHYTHM (UI 3번째: 분석 탭 타임라인) ━━━━━━ */}
          <section id="recipe-visual" className="scroll-mt-24 space-y-4">
            <h3 className="text-lg font-bold text-gray-900">recipe_json.visual</h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              씬, 스타일 분포, 편집 리듬을 포함한 영상 축 분석입니다.
              어텐션 커브는 시간대별 몰입도 점수를 플롯하여 피크와 위험 구간을 시각화합니다.
            </p>
            <SchemaTable fields={VISUAL_FIELDS} />
            <CodeBlock
              language="json"
              title="예시 (rhythm)"
              code={JSON.stringify(MOCK_RECIPE.visual.rhythm, null, 2)}
            />
            <MockPreview
              title="통합 타임라인"
              description="어텐션 커브, 블록 설득 바, 씬 스트립이 인터랙티브 타임라인으로 통합 렌더링됩니다. 블록 호버로 포커스, 클릭으로 영상 시킹이 가능합니다."
              fieldPath="recipe_json.visual.rhythm + script.blocks"
            >
              <div style={{ minHeight: 200 }}>
                <UnifiedTimeline
                  data={MOCK_RECIPE}
                  seekTo={noopNum}
                  scrubTo={noopNum}
                  thumbnails={MOCK_THUMBNAILS}
                  currentTime={0}
                  onHoverBlock={noop}
                  focusedBlockIndex={null}
                />
              </div>
            </MockPreview>
          </section>

          {/* ━━━━━━ RECIPE: PRODUCT (UI 4번째: 분석 탭 소구 흐름) ━━━━━━ */}
          <section id="recipe-product" className="scroll-mt-24 space-y-4">
            <h3 className="text-lg font-bold text-gray-900">recipe_json.product</h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              제품 축 분석입니다. 핵심 셀링 포인트, 구매 이유, 블록별 소구 분석,
              설득 유형별(기능적, 감정적, 권위, 프로모션) 그룹화된 소구를 포함합니다.
            </p>
            <SchemaTable fields={PRODUCT_FIELDS} />
            <CodeBlock
              language="json"
              title="예시 (claim_groups)"
              code={JSON.stringify(MOCK_RECIPE.product.claim_groups, null, 2)}
            />
            <MockPreview
              title="소구 흐름 섹션"
              description="제품 소구가 유형별로 그룹화되어 블록 참조와 함께 표시됩니다. 설득 전략이 영상 타임라인을 따라 어떻게 흐르는지 보여줍니다."
              fieldPath="recipe_json.product.claim_groups + block_analyses"
            >
              <ClaimFlowSection
                data={MOCK_RECIPE}
                lang="ko"
                onHighlightBlocks={noop}
                playRange={noop}
              />
            </MockPreview>
          </section>

          {/* ━━━━━━ RECIPE: SCRIPT BLOCKS (UI 5번째: 분석 탭 블록 카드) ━━━━━━ */}
          <section id="recipe-script" className="scroll-mt-24 space-y-4">
            <h3 className="text-lg font-bold text-gray-900">recipe_json.script.blocks</h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              영상 자막을 설득 블록 단위로 분할한 결과입니다. 각 블록에는 시간 범위, 블록 유형(hook, proof, demo, benefit, cta),
              설득 기법, 알파 차원(감정, 구조, 연결)이 포함됩니다.
              <code className="text-indigo-600 bg-indigo-50 px-1 rounded">evaluation.block_coachings</code>와 결합하여 블록별 코칭을 제공합니다.
            </p>
            <SchemaTable fields={BLOCK_FIELDS} />
            <CodeBlock
              language="json"
              title="예시 (첫 번째 블록)"
              code={JSON.stringify(MOCK_RECIPE.script.blocks[0], null, 2)}
            />
            <MockPreview
              title="블록 코칭 카드"
              description="각 대본 블록이 역할 뱃지, 자막, 코칭 판정(good/warning/needs_work), 잘된 점, 개선점, 소구 포인트가 포함된 카드로 렌더링됩니다."
              fieldPath="recipe_json.script.blocks + evaluation.block_coachings"
            >
              <BlockCards
                data={MOCK_RECIPE}
                seekTo={noopNum}
                thumbnails={MOCK_THUMBNAILS}
                activeBlockIndex={null}
                onBlockTimeClick={noop}
                focusedBlockIndex={null}
                isPlaying={false}
                pauseVideo={noop}
                playRange={noop}
              />
            </MockPreview>
          </section>

          {/* ━━━━━━ RECIPE: HOOK ANALYSIS (UI 6번째: 공식 탭 훅 분석) ━━━━━━ */}
          <section id="recipe-hook" className="scroll-mt-24 space-y-4">
            <h3 className="text-lg font-bold text-gray-900">recipe_json.hook_analysis</h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              첫 3초(훅) 구간의 상세 분석입니다. 대본 전략, 영상 요소, 에너지 지표, 본문과의 일관성 등을 다룹니다.
              인식 가능한 훅이 없는 영상에서는 null이 됩니다.
            </p>
            <SchemaTable fields={HOOK_FIELDS} />
            <CodeBlock
              language="json"
              title="예시"
              code={JSON.stringify(MOCK_RECIPE.hook_analysis, null, 2)}
            />
            <MockPreview
              title="훅 분석 카드"
              description="훅 유형 뱃지, 요약 텍스트, 첫 3초 팩트 그리드(인물/제품/자막 유무, 에너지 지표)로 렌더링됩니다."
              fieldPath="recipe_json.hook_analysis"
            >
              <HookAnalysisV3 data={MOCK_RECIPE} />
            </MockPreview>
          </section>

          {/* ━━━━━━ RECIPE: AUDIENCE (UI 7번째: 공식 탭 타겟) ━━━━━━ */}
          <section id="recipe-audience" className="scroll-mt-24 space-y-4">
            <h3 className="text-lg font-bold text-gray-900">recipe_json.audience</h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              타겟 오디언스 분석입니다. 인구통계, 관심사, 고충, 구매 결정 요인 등을 포함합니다.
              시청자 이탈을 유발할 수 있는 요인도 식별합니다.
            </p>
            <SchemaTable fields={AUDIENCE_FIELDS} />
            <CodeBlock
              language="json"
              title="예시"
              code={JSON.stringify(MOCK_RECIPE.audience, null, 2)}
            />
            {audience && (
              <MockPreview
                title="타겟 오디언스 프로필"
                description="오디언스 데이터가 인구통계 프로필 카드로 렌더링됩니다. 관심사, 고충, 구매 결정 요인, 효과적 키워드를 포함합니다."
                fieldPath="recipe_json.audience"
              >
                <div className="space-y-3">
                  <Highlight accent="violet" text={audience.primary_target} />
                  <InfoCard className="space-y-1.5">
                    <KV label="연령/성별">
                      {audience.age_range[0]}~{audience.age_range[1]}세
                      {audience.gender !== 'all' && ` · ${audience.gender === 'female' ? '여성' : '남성'}`}
                    </KV>
                    {audience.pain_points.length > 0 && (
                      <KV label="고충/고민">{audience.pain_points.join(', ')}</KV>
                    )}
                  </InfoCard>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <InfoCard>
                      <p className="text-xs font-semibold text-indigo-600 mb-1.5">주요 관심사</p>
                      <p className="text-sm text-gray-700">{audience.interests.join(', ')}</p>
                    </InfoCard>
                    <InfoCard>
                      <p className="text-xs font-semibold text-indigo-600 mb-1.5">구매 결정 요인</p>
                      <p className="text-sm text-gray-700">{audience.purchase_triggers.join(', ')}</p>
                    </InfoCard>
                    <InfoCard>
                      <p className="text-xs font-semibold text-indigo-600 mb-1.5">효과적 키워드</p>
                      <p className="text-sm text-gray-700">{audience.effective_keywords.join(', ')}</p>
                    </InfoCard>
                    <InfoCard>
                      <p className="text-xs font-semibold text-indigo-600 mb-1.5">이탈 요인</p>
                      <p className="text-sm text-gray-700">{audience.bounce_factors.join(', ')}</p>
                    </InfoCard>
                  </div>
                </div>
              </MockPreview>
            )}
          </section>

          {/* ━━━━━━ RECIPE: META ━━━━━━ */}
          <section id="recipe-meta" className="scroll-mt-24 space-y-4">
            <h3 className="text-lg font-bold text-gray-900">recipe_json.meta</h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              플랫폼, 길이, 비율, 제품 노출 지표, 인물 등장, 오디오 분석 등 영상 메타데이터입니다.
            </p>
            <SchemaTable fields={META_FIELDS} />
            <CodeBlock
              language="json"
              title="예시"
              code={JSON.stringify(MOCK_RECIPE.meta, null, 2)}
            />
            <MockPreview
              title="영상 메트릭"
              description="메타 필드가 지표 뱃지와 브랜딩 효율 통계로 렌더링됩니다."
              fieldPath="recipe_json.meta"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-around py-3 rounded-xl bg-gray-50/80 border border-gray-100/60">
                  <Stat label="길이" value={`${meta.duration}초`} />
                  <div className="w-px h-8 bg-gray-200/60" />
                  <Stat label="비율" value={meta.aspect_ratio} />
                  <div className="w-px h-8 bg-gray-200/60" />
                  <Stat label="플랫폼" value={meta.platform} />
                </div>
                <div className="flex gap-2">
                  <InfoCard className="flex-1">
                    <p className="text-xs text-gray-400 mb-0.5">제품 첫 등장</p>
                    <p className="text-lg font-semibold text-gray-900">{meta.product_first_appear}초</p>
                  </InfoCard>
                  <InfoCard className="flex-1">
                    <p className="text-xs text-gray-400 mb-0.5">제품 노출률</p>
                    <p className={`text-lg font-semibold ${meta.product_exposure_pct >= 80 ? 'text-emerald-600' : meta.product_exposure_pct < 50 ? 'text-red-500' : 'text-gray-900'}`}>
                      {meta.product_exposure_pct}%
                    </p>
                  </InfoCard>
                  <InfoCard className="flex-1">
                    <p className="text-xs text-gray-400 mb-0.5">인물 등장</p>
                    <p className="text-lg font-semibold text-gray-900">
                      {meta.human_presence.has_face ? `${meta.human_presence.face_exposure_pct}%` : '없음'}
                    </p>
                  </InfoCard>
                </div>
              </div>
            </MockPreview>
          </section>

          {/* ━━━━━━ 사용량 조회 ━━━━━━ */}
          <EndpointSection
            id="quota"
            method="GET"
            path="/api/quota"
            title="사용량 조회"
            description="현재 플랜과 사용량 한도를 확인합니다. 무료 플랜은 월별 분석 횟수가 제한됩니다."
            responseFields={[
              { name: 'plan', type: 'string', description: '현재 플랜: "free" | "pro"' },
              { name: 'quotas', type: 'Record<string, QuotaFeature>', description: '기능별 사용량 한도 (base, bonus, used)' },
              { name: 'reset_at', type: 'string', required: false, description: '다음 사용량 초기화 시각 (ISO 타임스탬프)' },
            ]}
            responseExample={JSON.stringify({
              plan: 'free',
              quotas: {
                analyze: { base: 5, bonus: 0, used: 2 },
                compare: { base: 0, bonus: 0, used: 0 },
              },
              reset_at: '2025-02-01T00:00:00Z',
            }, null, 2)}
          />

          {/* 하단 여백 */}
          <div className="h-20" />
        </main>
      </div>
    </div>
  );
}
