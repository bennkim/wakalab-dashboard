/**
 * WakaLab 이벤트 레지스트리 + 트리거 시스템.
 *
 * 네이밍 규칙: {Depth1}_{Depth2}_{Depth3?}_{ComponentType}_{UserAction}
 * - Depth: 페이지 > 영역 > 세부위치
 * - ComponentType: Page, Btn, Modal, Input, Link, Tab, Card
 * - UserAction: View, Click, Submit, Complete, Error, Open, Close, Send
 *
 * 사용: trigger('Report_Tab_Btn_Click', { tab_name: 'formula' })
 */

export interface EventDef {
  /** 이벤트 키 (Amplitude 스타일) */
  key: string;
  /** 트리거 조건 설명 */
  trigger: string;
  /** 카테고리 */
  category: 'landing' | 'auth' | 'analyze' | 'report' | 'compare' | 'guide' | 'radar' | 'chat' | 'settings' | 'system';
  /** 프로퍼티 스키마 */
  properties?: Record<string, string>;
  /** 상태: active / deprecated */
  status: 'active' | 'deprecated';
}

export const EVENT_REGISTRY: EventDef[] = [
  // ━━ Landing ━━
  { key: 'Landing_Hero_CTA_Btn_Click', trigger: '히어로 CTA 버튼 클릭', category: 'landing', status: 'active' },
  { key: 'Landing_Bottom_CTA_Btn_Click', trigger: '하단 CTA 버튼 클릭', category: 'landing', status: 'active' },
  { key: 'Landing_Pricing_Plan_Btn_Click', trigger: '프라이싱 플랜 버튼 클릭', category: 'landing', properties: { plan: 'free|pro|enterprise|api' }, status: 'active' },
  { key: 'Landing_Demo_Tab_Click', trigger: '데모 섹션 탭 전환', category: 'landing', properties: { tab_index: 'number' }, status: 'active' },
  { key: 'Landing_Contact_Form_Submit', trigger: '랜딩 문의폼 제출', category: 'landing', status: 'active' },

  // ━━ Auth ━━
  { key: 'Auth_Login_Page_View', trigger: '로그인 페이지 진입', category: 'auth', status: 'active' },
  { key: 'Auth_Login_Btn_Click', trigger: '로그인 버튼 클릭', category: 'auth', properties: { method: 'google' }, status: 'active' },
  { key: 'Auth_Login_Complete', trigger: '로그인/가입 완료', category: 'auth', properties: { method: 'google', is_new: 'boolean' }, status: 'active' },
  { key: 'Auth_Signup_Complete', trigger: '신규 가입 완료', category: 'auth', properties: { method: 'google', channel: 'string' }, status: 'active' },

  // ━━ Analyze (홈) ━━
  { key: 'Analyze_Page_View', trigger: '분석 홈 페이지 진입', category: 'analyze', status: 'active' },
  { key: 'Analyze_Upload_Btn_Click', trigger: '파일 업로드 시작', category: 'analyze', properties: { file_size: 'number', file_type: 'string' }, status: 'active' },
  { key: 'Analyze_URL_Input_Submit', trigger: 'URL 분석 제출', category: 'analyze', properties: { url: 'string', platform: 'string' }, status: 'active' },
  { key: 'Analyze_Job_Start', trigger: '분석 작업 시작됨', category: 'analyze', properties: { method: 'upload|url' }, status: 'active' },
  { key: 'Analyze_Job_Waiting_Page_View', trigger: '분석 대기 페이지 진입', category: 'analyze', properties: { job_id: 'string' }, status: 'active' },
  { key: 'Analyze_Job_Complete', trigger: '분석 완료', category: 'analyze', properties: { job_id: 'string' }, status: 'active' },
  { key: 'Analyze_Job_Error', trigger: '분석 실패', category: 'analyze', properties: { job_id: 'string' }, status: 'active' },
  { key: 'Analyze_History_Card_Click', trigger: '히스토리 카드 클릭', category: 'analyze', properties: { result_id: 'string' }, status: 'active' },

  // ━━ Report (결과 페이지) ━━
  { key: 'Report_Page_View', trigger: '리포트 페이지 진입', category: 'report', properties: { result_id: 'string' }, status: 'active' },
  { key: 'Report_Tab_Btn_Click', trigger: '리포트 탭 전환', category: 'report', properties: { tab_name: 'analysis|formula|unified' }, status: 'active' },
  { key: 'Report_Block_Link_Click', trigger: '블록 하이퍼링크 클릭', category: 'report', properties: { block_index: 'number' }, status: 'active' },
  { key: 'Report_Timeline_Scrub_Start', trigger: '타임라인 스크럽 모드 진입', category: 'report', status: 'active' },
  { key: 'Report_Script_Modal_Open', trigger: '대본 모달 열기', category: 'report', status: 'active' },
  { key: 'Report_Video_Play', trigger: '영상 재생', category: 'report', status: 'active' },

  // ━━ Compare ━━
  { key: 'Compare_Start_Btn_Click', trigger: '비교 분석 시작', category: 'compare', status: 'active' },
  { key: 'Compare_Complete', trigger: '비교 분석 완료', category: 'compare', properties: { compare_job_id: 'string' }, status: 'active' },

  // ━━ Guide ━━
  { key: 'Guide_Start_Btn_Click', trigger: '제작가이드 시작', category: 'guide', properties: { result_id: 'string' }, status: 'active' },
  { key: 'Guide_Complete', trigger: '제작가이드 완료', category: 'guide', status: 'active' },

  // ━━ Radar ━━
  { key: 'Radar_Page_View', trigger: '레이더 페이지 진입', category: 'radar', status: 'active' },
  { key: 'Radar_Channel_Add_Btn_Click', trigger: '채널 추가', category: 'radar', status: 'active' },
  { key: 'Radar_Video_Analyze_Btn_Click', trigger: '레이더 영상 분석 클릭', category: 'radar', status: 'active' },

  // ━━ Chat ━━
  { key: 'Chat_Open', trigger: '실시간 채팅 열기', category: 'chat', status: 'active' },
  { key: 'Chat_Message_Send', trigger: '채팅 메시지 전송', category: 'chat', properties: { room_id: 'string' }, status: 'active' },
  { key: 'Chat_Close', trigger: '채팅 닫기', category: 'chat', status: 'active' },

  // ━━ Settings / Engagement ━━
  { key: 'Contact_Form_Submit', trigger: '문의하기 폼 제출', category: 'settings', status: 'active' },
  { key: 'Survey_Bonus_Complete', trigger: '설문/보너스 완료', category: 'settings', status: 'active' },
  { key: 'Pro_Interest_Btn_Click', trigger: 'Pro 관심 표시', category: 'settings', status: 'active' },
  { key: 'Updates_Page_View', trigger: '업데이트 페이지 진입', category: 'settings', status: 'active' },

  // ━━ System (자동 수집) ━━
  { key: 'System_Page_View', trigger: '모든 페이지 진입 (자동)', category: 'system', properties: { page: 'string' }, status: 'active' },
  { key: 'System_Page_Leave', trigger: '페이지 이탈 (자동)', category: 'system', properties: { page: 'string', time_on_page_sec: 'number' }, status: 'active' },
  { key: 'System_Scroll', trigger: '스크롤 마일스톤 (자동)', category: 'system', properties: { page: 'string', depth: 'number' }, status: 'active' },
];

/** 이벤트 키 목록 */
export const EVENT_KEYS = EVENT_REGISTRY.filter(e => e.status === 'active').map(e => e.key);

/** 카테고리별 이벤트 */
export const EVENT_BY_CATEGORY = EVENT_REGISTRY.reduce((acc, e) => {
  (acc[e.category] ||= []).push(e);
  return acc;
}, {} as Record<string, EventDef[]>);

/** 제외할 어드민 ID 목록 */
const ADMIN_IDS: Set<string> = new Set(
  (import.meta.env.VITE_ADMIN_IDS || '').split(',').map((id: string) => id.trim()).filter(Boolean)
);

export function isAdminUser(userId: string | undefined): boolean {
  if (!userId) return false;
  return ADMIN_IDS.has(userId);
}
