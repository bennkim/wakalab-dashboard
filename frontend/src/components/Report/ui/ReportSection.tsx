import { type ReactNode } from 'react';
import { cn } from '../../../lib/utils';

export interface ReportSectionProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  unframed?: boolean;
  dashed?: boolean;
  className?: string;
  contentClassName?: string;
}

export function ReportSection({
  title,
  subtitle,
  action,
  children,
  unframed,
  dashed,
  className,
  contentClassName,
}: ReportSectionProps) {
  const hasHeader = !!(title || subtitle || action);

  if (unframed) {
    return (
      <section className={cn('space-y-3', className)}>
        {hasHeader && <ReportSectionHeader title={title} subtitle={subtitle} action={action} />}
        <div className={cn(contentClassName)}>{children}</div>
      </section>
    );
  }

  return (
    <section
      className={cn(
        'rounded-2xl border border-gray-200/60 bg-white/70 backdrop-blur-sm p-5 sm:p-6',
        dashed && 'border-dashed border-gray-300/50',
        className,
      )}
    >
      {hasHeader && <ReportSectionHeader title={title} subtitle={subtitle} action={action} className="mb-5" />}
      <div className={cn(contentClassName)}>{children}</div>
    </section>
  );
}

export function ReportSectionHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-start justify-between gap-3', className)}>
      <div className="flex-1 min-w-0">
        {title && (
          <h3 className="text-base font-bold text-gray-900 tracking-tight leading-snug">
            {title}
          </h3>
        )}
        {subtitle && (
          <p className="text-xs text-gray-400 mt-1 tracking-normal">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0 mt-0.5">{action}</div>}
    </div>
  );
}

export function ReportSectionEmpty({ message = '분석 데이터 준비 중' }: { message?: string }) {
  return <p className="text-xs text-gray-400 py-2">{message}</p>;
}

export default ReportSection;
