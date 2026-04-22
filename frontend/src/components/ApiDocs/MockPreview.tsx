import type { ReactNode } from 'react';
import { Eye } from 'lucide-react';

interface Props {
  title: string;
  description: string;
  fieldPath: string;
  children: ReactNode;
}

export default function MockPreview({ title, description, fieldPath, children }: Props) {
  return (
    <div className="rounded-2xl border border-indigo-200/60 bg-gradient-to-br from-indigo-50/30 to-white overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-3 border-b border-indigo-100/60 bg-white/60">
        <div className="flex items-center gap-1.5 text-indigo-600">
          <Eye className="w-4 h-4" />
          <span className="text-xs font-semibold">UI 미리보기</span>
        </div>
        <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-500 border border-indigo-100/60">
          {fieldPath}
        </span>
      </div>

      {/* Title + description */}
      <div className="px-5 pt-4 pb-2">
        <p className="text-sm font-semibold text-gray-900 mb-1">{title}</p>
        <p className="text-xs text-gray-500 leading-relaxed">{description}</p>
      </div>

      {/* Preview content */}
      <div className="px-5 pb-5">
        <div className="rounded-xl border border-gray-200/60 bg-white p-4">
          {children}
        </div>
      </div>

      {/* Footer note */}
      <div className="px-5 py-2 border-t border-indigo-100/40 bg-indigo-50/20">
        <p className="text-[11px] text-gray-400 flex items-center gap-1">
          <span className="inline-block w-1 h-1 rounded-full bg-indigo-300" />
          목업 데이터 기반 미리보기 — 실제 UI와 동일하게 렌더링됩니다
        </p>
      </div>
    </div>
  );
}
