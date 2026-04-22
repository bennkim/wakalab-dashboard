import type { ReactNode } from 'react';
import { Dialog, DialogContent, DialogTitle } from './dialog';
import { cn } from '../../lib/utils';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: string;
}

/**
 * 기존 Modal API 호환 — 내부적으로 shadcn Dialog 사용.
 */
export function Modal({ open, onClose, title, children, footer, maxWidth = 'max-w-md' }: ModalProps) {
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className={cn('p-0 max-h-[85vh] flex flex-col gap-0', maxWidth)}>
        {title && (
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
            <DialogTitle className="text-lg font-bold">{title}</DialogTitle>
          </div>
        )}
        <div className="flex-1 overflow-y-auto px-6 py-4">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-gray-100">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
}

export default Modal;
