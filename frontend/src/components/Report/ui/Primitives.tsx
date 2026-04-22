/**
 * Report 디자인 시스템 공유 프리미티브.
 * Glass UI: InfoCard / KV / Stat / Highlight / Divider
 */

/** 정보 그루핑 카드 */
export function InfoCard({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl bg-gray-50/80 border border-gray-100/60 p-4 ${className}`}>
      {children}
    </div>
  );
}

/** 키-밸류 한 줄 */
export function KV({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-2 text-sm">
      <span className="text-gray-400 text-xs font-medium shrink-0 w-20">{label}</span>
      <span className="text-gray-700 flex-1">{children}</span>
    </div>
  );
}

/** 수치 배지 */
export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="text-center">
      <p className="text-lg font-bold text-gray-900 tabular-nums">{value}</p>
      <p className="text-xs text-gray-400">{label}</p>
      {sub && <p className="text-[10px] text-gray-300">{sub}</p>}
    </div>
  );
}

/** 하이라이트 박스 */
export function Highlight({ text, accent = 'indigo' }: { text: string; accent?: 'indigo' | 'violet' }) {
  const styles = {
    indigo: 'bg-indigo-50/80 border-indigo-100/60 text-indigo-900',
    violet: 'bg-violet-50/80 border-violet-100/60 text-violet-900',
  };
  return (
    <div className={`rounded-xl border p-3.5 ${styles[accent]}`}>
      <p className="text-sm font-semibold leading-relaxed">{text}</p>
    </div>
  );
}

/** 구분선 */
export function Divider() {
  return <div className="border-t border-gray-100/80" />;
}

/** 서브 라벨 */
export function Label({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-semibold text-gray-500 tracking-wide mb-2">{children}</p>;
}

/** 서술 본문 */
export function Prose({ children }: { children: React.ReactNode }) {
  return <div className="text-sm text-gray-700 leading-[1.8] space-y-2.5">{children}</div>;
}
