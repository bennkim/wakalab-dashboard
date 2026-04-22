interface WakaLabLogoProps {
  className?: string;
  showText?: boolean;
  textClassName?: string;
}

export function WakaLabLogo({ className = 'w-8 h-8', showText = false, textClassName = 'text-sm font-semibold text-gray-900' }: WakaLabLogoProps) {
  return (
    <span className="inline-flex items-center gap-2">
      <img src="/wakalab-logo.svg?v=2" alt="WakaLab" className={className} />
      {showText && <span className={textClassName}>WakaLab</span>}
    </span>
  );
}
