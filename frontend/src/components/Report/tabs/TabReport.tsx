import { useTranslation } from 'react-i18next';
import { FileText } from 'lucide-react';

export default function TabReport() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <FileText className="w-12 h-12 text-gray-300 mb-4" />
      <p className="text-lg font-semibold text-gray-400">{t('tab.report_coming_soon')}</p>
      <p className="text-sm text-gray-300 mt-1">{t('tab.report_coming_soon_desc')}</p>
    </div>
  );
}
