import { useTranslation } from 'react-i18next';
import { useLangPath } from '../hooks/useLangPath';

interface Props {
  permission: string;
  currentPlan: string;
}

function suggestPlan(permission: string): string {
  // Simple heuristic: map permission prefixes to minimum plan
  const prefix = permission.split(':')[0];
  const map: Record<string, string> = {
    guide: 'pro', script: 'pro', export: 'pro', radar: 'pro',
    api: 'max', bulk: 'max',
    team: 'ultra', brand: 'ultra',
    admin: 'enterprise', sso: 'enterprise',
  };
  return map[prefix] ?? 'pro';
}

export default function UpgradeBanner({ permission, currentPlan }: Props) {
  const { t } = useTranslation();
  const langPath = useLangPath();
  const requiredPlan = suggestPlan(permission);

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-gray-200 bg-gray-50 p-8 text-center">
      <div className="mb-2 text-2xl">🔒</div>
      <h3 className="mb-1 text-lg font-semibold text-gray-900">
        {t('upgrade.title')}
      </h3>
      <p className="mb-4 text-sm text-gray-500">
        {t('upgrade.description', {
          currentPlan: currentPlan.toUpperCase(),
          requiredPlan: requiredPlan.toUpperCase(),
        })}
      </p>
      <a
        href={`${langPath('/')}#pricing`}
        className="inline-flex items-center rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
      >
        {t('upgrade.button')}
      </a>
    </div>
  );
}
