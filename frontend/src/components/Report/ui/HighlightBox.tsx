const VARIANT_STYLES = {
  positive: 'bg-emerald-50 border-l-emerald-500',
  warning: 'bg-amber-50 border-l-amber-500',
  danger: 'bg-red-50 border-l-red-500',
  info: 'bg-gray-50 border-l-gray-500',
} as const;

interface HighlightBoxProps {
  children: React.ReactNode;
  variant: 'positive' | 'warning' | 'danger' | 'info';
  className?: string;
}

export default function HighlightBox({ children, variant, className = '' }: HighlightBoxProps) {
  return (
    <div className={`border-l-[3px] py-3 px-4 rounded-r-lg ${VARIANT_STYLES[variant]} ${className}`}>
      {children}
    </div>
  );
}
