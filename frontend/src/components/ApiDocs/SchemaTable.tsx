import { useState } from 'react';
import { ChevronRight } from 'lucide-react';

export interface FieldDef {
  name: string;
  type: string;
  required?: boolean;
  description: string;
  children?: FieldDef[];
}

function FieldRow({ field, depth = 0 }: { field: FieldDef; depth?: number }) {
  const [expanded, setExpanded] = useState(false);
  const hasChildren = field.children && field.children.length > 0;

  return (
    <>
      <tr className="border-b border-gray-100 last:border-b-0 hover:bg-gray-50/50 transition-colors">
        <td className="py-2.5 px-3 text-sm font-mono" style={{ paddingLeft: `${depth * 20 + 12}px` }}>
          <span className="flex items-center gap-1.5">
            {hasChildren && (
              <button
                onClick={() => setExpanded(!expanded)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <ChevronRight className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-90' : ''}`} />
              </button>
            )}
            <span className="text-gray-900 font-medium">{field.name}</span>
            {field.required === false && (
              <span className="text-[10px] text-gray-300 font-sans">optional</span>
            )}
          </span>
        </td>
        <td className="py-2.5 px-3">
          <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-600 border border-indigo-100/60">
            {field.type}
          </span>
        </td>
        <td className="py-2.5 px-3 text-sm text-gray-500">{field.description}</td>
      </tr>
      {hasChildren && expanded && field.children!.map((child) => (
        <FieldRow key={child.name} field={child} depth={depth + 1} />
      ))}
    </>
  );
}

export default function SchemaTable({ fields, title }: { fields: FieldDef[]; title?: string }) {
  return (
    <div className="rounded-xl border border-gray-200/60 overflow-hidden">
      {title && (
        <div className="px-4 py-2.5 bg-gray-50/80 border-b border-gray-200/60">
          <p className="text-xs font-semibold text-gray-500 tracking-wide">{title}</p>
        </div>
      )}
      <table className="w-full text-left">
        <thead>
          <tr className="bg-gray-50/50 border-b border-gray-200/60">
            <th className="py-2 px-3 text-xs font-semibold text-gray-400 w-[200px]">필드</th>
            <th className="py-2 px-3 text-xs font-semibold text-gray-400 w-[120px]">타입</th>
            <th className="py-2 px-3 text-xs font-semibold text-gray-400">설명</th>
          </tr>
        </thead>
        <tbody>
          {fields.map((f) => (
            <FieldRow key={f.name} field={f} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
