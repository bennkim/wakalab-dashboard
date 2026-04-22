import { useState, useCallback } from 'react';
import { Check, Copy } from 'lucide-react';

interface Props {
  code: string;
  language?: 'json' | 'bash' | 'typescript';
  title?: string;
}

/** JSON 값에 간단한 구문 하이라이팅 적용 */
function highlightJson(raw: string): string {
  // 1. HTML escape
  const escaped = raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // 2. 토큰 단위로 치환 (한 번의 패스로 처리하여 이중 치환 방지)
  return escaped.replace(
    /"(?:[^"\\]|\\.)*"|(?:^|(?<=[\s,:\[{]))-?\d+\.?\d*(?=[\s,\]\}]|$)|\b(true|false|null)\b/gm,
    (match) => {
      if (match.startsWith('"')) {
        return `<span class="hl-str">${match}</span>`;
      }
      if (match === 'true' || match === 'false' || match === 'null') {
        return `<span class="hl-bool">${match}</span>`;
      }
      return `<span class="hl-num">${match}</span>`;
    },
  );
}

export default function CodeBlock({ code, language = 'json', title }: Props) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [code]);

  const highlighted = language === 'json' ? highlightJson(code) : code;

  return (
    <div className="rounded-xl overflow-hidden bg-gray-900 border border-gray-800">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 bg-gray-800/60 border-b border-gray-700/50">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono font-medium uppercase tracking-wider text-gray-400">
            {language}
          </span>
          {title && (
            <>
              <span className="text-gray-600">|</span>
              <span className="text-xs text-gray-400">{title}</span>
            </>
          )}
        </div>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-200 transition-colors px-2 py-1 rounded-md hover:bg-gray-700/50"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      {/* Code */}
      <style>{`.hl-str{color:#6ee7b7}.hl-num{color:#7dd3fc}.hl-bool{color:#fbbf24}`}</style>
      <pre className="p-4 overflow-x-auto text-sm leading-relaxed">
        <code
          className="text-gray-300 font-mono"
          dangerouslySetInnerHTML={{ __html: highlighted }}
        />
      </pre>
    </div>
  );
}
