interface InfoCardProps {
  children: React.ReactNode;
  variant?: 'default' | 'positive';
  className?: string;
}

export default function InfoCard({ children, variant = 'default', className = '' }: InfoCardProps) {
  const bg = variant === 'positive' ? 'bg-green-50' : 'bg-slate-50';
  return (
    <div className={`${bg} border border-slate-200 rounded-lg p-4 ${className}`}>
      {children}
    </div>
  );
}
