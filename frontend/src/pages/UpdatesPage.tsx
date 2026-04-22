import { UPDATES } from '../data/updates';

export default function UpdatesPage() {
  return (
    <div className="max-w-2xl mx-auto px-4 py-8 sm:py-12">
      <div className="mb-10">
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">업데이트 내역</h1>
        <p className="text-sm text-gray-400 mt-1">WakaLab의 새로운 기능과 개선 사항을 확인하세요.</p>
      </div>

      <div className="relative">
        {/* 타임라인 선 */}
        <div className="absolute left-[7px] top-2 bottom-2 w-px bg-gray-200/60" />

        <div className="space-y-10">
          {UPDATES.map((entry, idx) => (
            <article key={entry.version} className="relative pl-8">
              {/* 타임라인 점 */}
              <div className={`absolute left-0 top-1.5 w-[15px] h-[15px] rounded-full border-2 ${
                idx === 0 ? 'border-indigo-500 bg-indigo-500' : 'border-gray-300 bg-white'
              }`} />

              {/* 날짜 + 버전 */}
              <div className="flex items-center gap-2 mb-2">
                <time className="text-xs text-gray-400 font-mono">{entry.date}</time>
                <span className="text-xs font-medium text-gray-400">{entry.version}</span>
              </div>

              {/* 제목 */}
              <h2 className="text-base font-bold text-gray-900 tracking-tight mb-3">{entry.title}</h2>

              {/* 주요 변경 — 강조 카드 */}
              <div className="rounded-xl bg-gray-50/80 border border-gray-100/60 p-4 mb-3">
                <ul className="space-y-2">
                  {entry.highlights.map((h, i) => (
                    <li key={i} className="text-sm text-gray-700 leading-relaxed flex gap-2">
                      <span className="text-indigo-400 shrink-0 mt-1.5 text-[6px]">●</span>
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 세부 사항 */}
              {entry.details && entry.details.length > 0 && (
                <ul className="space-y-1 pl-1">
                  {entry.details.map((d, i) => (
                    <li key={i} className="text-xs text-gray-400 leading-relaxed flex gap-2">
                      <span className="text-gray-300 shrink-0 mt-1 text-[6px]">●</span>
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
