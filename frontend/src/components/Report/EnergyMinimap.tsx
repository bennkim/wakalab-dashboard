import { useTranslation } from 'react-i18next';
import type { RecipeJSON } from '../../types/recipe';

interface Props {
  data: RecipeJSON;
  onClickToTimeline?: () => void;
}

export default function EnergyMinimap({ data, onClickToTimeline }: Props) {
  const { t } = useTranslation();
  const points = data.visual?.rhythm?.attention_curve?.points || [];
  const riskZones = data.risk_zones || [];

  if (points.length === 0) return null;

  const maxT = points[points.length - 1]?.t || 1;
  const maxScore = 100;
  const W = 320;
  const H = 60;

  // SVG path
  const pathD = points
    .map((p, i) => {
      const x = (p.t / maxT) * W;
      const y = H - (p.score / maxScore) * H;
      return `${i === 0 ? 'M' : 'L'}${x},${y}`;
    })
    .join(' ');

  return (
    <div
      className="bg-white rounded-2xl border border-gray-100 p-4 cursor-pointer hover:border-indigo-200 transition-colors"
      onClick={onClickToTimeline}
    >
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs text-gray-500">⚡ {t('report.energyMinimap', '에너지 미니맵')}</p>
        <p className="text-[10px] text-indigo-400">{t('report.viewTimeline', '타임라인 탭에서 자세히')} →</p>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[60px]" preserveAspectRatio="none">
        {/* Risk zones */}
        {riskZones.map((rz: any, i: number) => {
          const x1 = ((rz.time_range?.[0] || 0) / maxT) * W;
          const x2 = ((rz.time_range?.[1] || 0) / maxT) * W;
          return (
            <rect key={i} x={x1} y={0} width={x2 - x1} height={H} fill="rgba(239,68,68,0.15)" />
          );
        })}
        {/* Energy line */}
        <path d={pathD} fill="none" stroke="#6366f1" strokeWidth="1.5" />
      </svg>
      {riskZones.length > 0 && (
        <p className="text-[10px] text-red-400 mt-1">⚠️ {riskZones.length}개 리스크 구간 감지</p>
      )}
    </div>
  );
}
