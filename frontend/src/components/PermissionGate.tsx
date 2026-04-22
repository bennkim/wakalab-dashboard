import { usePermission } from '../hooks/usePermission';
import UpgradeBanner from './UpgradeBanner';

interface Props {
  permission: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export default function PermissionGate({ permission, children, fallback }: Props) {
  const { can, plan } = usePermission();

  if (can(permission)) return <>{children}</>;

  if (fallback) return <>{fallback}</>;

  return <UpgradeBanner permission={permission} currentPlan={plan} />;
}
