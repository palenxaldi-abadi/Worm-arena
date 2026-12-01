import { getRankForRp } from '../game/ranks';
import { RankTierId } from '../game/types';

interface RankInsigniaProps {
  tierId: RankTierId;
  color: string;
  size?: number;
}

export function RankInsignia({ tierId, color, size = 24 }: RankInsigniaProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Outer shield frame */}
      <path
        d="M14 2.5L23.5 6.5V14.2C23.5 19.6 19.3 24 14 25.5C8.7 24 4.5 19.6 4.5 14.2V6.5L14 2.5Z"
        fill="#0F172A"
        stroke={color}
        strokeWidth="2"
      />
      {/* Tier-specific inner emblem */}
      {tierId === 'bronze' && <circle cx="14" cy="14" r="3.5" fill={color} />}
      {tierId === 'silver' && (
        <path d="M14 8.5L18.5 14L14 19.5L9.5 14L14 8.5Z" fill={color} />
      )}
      {tierId === 'gold' && (
        <path d="M14 7.5L16 12H20.5L16.8 14.8L18.2 19.5L14 16.7L9.8 19.5L11.2 14.8L7.5 12H12L14 7.5Z" fill={color} />
      )}
      {tierId === 'platinum' && (
        <>
          <path d="M14 7.5L19.5 14L14 20.5L8.5 14L14 7.5Z" stroke={color} strokeWidth="2" />
          <circle cx="14" cy="14" r="2.2" fill={color} />
        </>
      )}
      {tierId === 'diamond' && (
        <path d="M9.5 10.5H18.5L21 14L14 20.5L7 14L9.5 10.5Z" fill={color} />
      )}
      {tierId === 'master' && (
        <path d="M8 17.5L9.5 10L14 13.5L18.5 10L20 17.5H8Z" fill={color} />
      )}
      {tierId === 'grandmaster' && (
        <>
          <path d="M8 18L9.2 9.5L14 13.2L18.8 9.5L20 18H8Z" fill={color} />
          <circle cx="14" cy="8" r="1.6" fill="#FFFFFF" />
        </>
      )}
      {tierId === 'legend' && (
        <>
          <path d="M7.5 18.5L9 9.5L14 13L19 9.5L20.5 18.5H7.5Z" fill={color} />
          <path d="M14 6L15.4 8.5H12.6L14 6Z" fill="#FEF08A" />
        </>
      )}
    </svg>
  );
}

interface RankSummaryProps {
  rp: number;
  compact?: boolean;
}

export function RankSummary({ rp, compact = false }: RankSummaryProps) {
  const info = getRankForRp(rp);
  return (
    <span className="inline-flex items-center gap-1.5 min-w-0">
      <RankInsignia tierId={info.tier.id} color={info.tier.color} size={compact ? 16 : 20} />
      <span className={`font-bold truncate ${info.tier.textClass}`}>
        {compact ? info.tier.name : info.fullTitle}
      </span>
    </span>
  );
}
