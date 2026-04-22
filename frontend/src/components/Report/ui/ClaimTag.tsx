import { useTranslation } from 'react-i18next';
import { getClaimColor } from './claimColors';
import { getClaimTypeInfo } from '../../../lib/recipe-utils';

interface ClaimTagProps {
  type: string;
  className?: string;
}

export default function ClaimTag({ type, className = '' }: ClaimTagProps) {
  const { i18n } = useTranslation();
  const color = getClaimColor(type);
  const info = getClaimTypeInfo(type, i18n.language);

  return (
    <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ${color.bg} ${color.text} ${className}`}>
      {info.label}
    </span>
  );
}
