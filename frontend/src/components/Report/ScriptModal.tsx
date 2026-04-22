import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Check } from 'lucide-react';
import { formatTime } from '../../lib/recipe-utils';
import { BLOCK_BORDER_COLORS, getBlockLabel } from '../../lib/recipe-utils';
import type { ScriptBlock } from '../../types/recipe';
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog';

interface ScriptModalProps {
  blocks: ScriptBlock[];
  onClose: () => void;
  onSeek: (sec: number) => void;
}

export default function ScriptModal({ blocks, onClose, onSeek }: ScriptModalProps) {
  const { t, i18n } = useTranslation();
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    const text = blocks
      .map((b) => `[${formatTime(b.time_range[0])}] ${b.text}`)
      .join('\n');
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [blocks]);

  const lang = i18n.language?.slice(0, 2) || 'ko';

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="p-0 flex flex-col gap-0 max-h-[80vh] max-w-none" style={{ width: '95vw', maxWidth: 1200 }}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <DialogTitle className="text-base font-semibold">{t('reportPage.scriptTitle')}</DialogTitle>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-1.5">
          {blocks.length === 0 ? (
            <p className="text-sm text-gray-400 py-8 text-center">{t('reportPage.noScript')}</p>
          ) : (
            blocks.map((block, i) => {
              const color = BLOCK_BORDER_COLORS[(block as any).block] || '#9CA3AF';
              return (
                <div key={i} className="flex items-start gap-2 text-sm py-1.5">
                  <button
                    onClick={() => onSeek(block.time_range[0])}
                    className="shrink-0 font-mono text-xs text-blue-500 hover:text-blue-700 cursor-pointer pt-0.5"
                  >
                    [{formatTime(block.time_range[0])}]
                  </button>
                  <span
                    className="shrink-0 text-xs font-medium px-1.5 py-0.5 rounded"
                    style={{ backgroundColor: `${color}15`, color }}
                  >
                    {getBlockLabel((block as any).block || block.summary, lang)}
                    {(block as any)?.block === 'hook' && (block as any)?.hook_sub && (
                      <span className="ml-0.5 opacity-75">{' · '}{String((block as any)?.hook_sub || '')}</span>
                    )}
                  </span>
                  <span className="text-gray-700 leading-relaxed">{block.text}</span>
                </div>
              );
            })
          )}
        </div>
        <div className="px-5 py-3 border-t border-gray-100">
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-green-500" />
                {t('reportPage.copied')}
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                {t('reportPage.copyScript')}
              </>
            )}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
