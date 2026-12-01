import { loadAdminConfig } from './admin';
import { GameMode, RankTier } from './types';

export const RANK_TIERS: RankTier[] = [
  {
    id: 'bronze',
    name: 'Perunggu',
    minRp: 0,
    color: '#D97706',
    bgClass: 'bg-amber-900/25',
    borderClass: 'border-amber-700/50',
    textClass: 'text-amber-400',
  },
  {
    id: 'silver',
    name: 'Perak',
    minRp: 1000,
    color: '#94A3B8',
    bgClass: 'bg-slate-700/30',
    borderClass: 'border-slate-500/50',
    textClass: 'text-slate-200',
  },
  {
    id: 'gold',
    name: 'Emas',
    minRp: 3000,
    color: '#FACC15',
    bgClass: 'bg-yellow-500/15',
    borderClass: 'border-yellow-400/55',
    textClass: 'text-yellow-300',
  },
  {
    id: 'platinum',
    name: 'Platinum',
    minRp: 7000,
    color: '#22D3EE',
    bgClass: 'bg-cyan-500/15',
    borderClass: 'border-cyan-400/55',
    textClass: 'text-cyan-300',
  },
  {
    id: 'diamond',
    name: 'Berlian',
    minRp: 14000,
    color: '#60A5FA',
    bgClass: 'bg-blue-500/15',
    borderClass: 'border-blue-400/60',
    textClass: 'text-blue-300',
  },
  {
    id: 'master',
    name: 'Master',
    minRp: 25000,
    color: '#C084FC',
    bgClass: 'bg-purple-500/18',
    borderClass: 'border-purple-400/60',
    textClass: 'text-purple-300',
  },
  {
    id: 'grandmaster',
    name: 'Grandmaster',
    minRp: 45000,
    color: '#FB7185',
    bgClass: 'bg-rose-500/18',
    borderClass: 'border-rose-400/65',
    textClass: 'text-rose-300',
  },
  {
    id: 'legend',
    name: 'Legenda Arena',
    minRp: 80000,
    color: '#34D399',
    bgClass: 'bg-emerald-500/18',
    borderClass: 'border-emerald-400/70',
    textClass: 'text-emerald-300',
  },
];

export interface RankProgressInfo {
  tier: RankTier;
  nextTier: RankTier | null;
  division: string;
  fullTitle: string;
  progress: number;
  rpToNext: number;
}

export function getRankForRp(rawRp: number): RankProgressInfo {
  const rp = Math.max(0, Math.floor(rawRp));
  let tierIndex = 0;
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    if (rp >= RANK_TIERS[i].minRp) {
      tierIndex = i;
      break;
    }
  }

  const tier = RANK_TIERS[tierIndex];
  const nextTier = tierIndex < RANK_TIERS.length - 1 ? RANK_TIERS[tierIndex + 1] : null;

  if (!nextTier) {
    return {
      tier,
      nextTier: null,
      division: '',
      fullTitle: tier.name,
      progress: 1,
      rpToNext: 0,
    };
  }

  const span = Math.max(1, nextTier.minRp - tier.minRp);
  const offset = Math.max(0, rp - tier.minRp);
  const progress = Math.max(0, Math.min(1, offset / span));
  const division = progress >= 0.66 ? 'I' : progress >= 0.33 ? 'II' : 'III';

  return {
    tier,
    nextTier,
    division,
    fullTitle: `${tier.name} ${division}`,
    progress,
    rpToNext: Math.max(0, nextTier.minRp - rp),
  };
}

export function calculateMatchRp(params: {
  score: number;
  kills: number;
  level: number;
  mode: GameMode;
  isVictory?: boolean;
}): number {
  if (params.score <= 0) return 0;
  const scoreRp = Math.floor(params.score / 8);
  const killRp = Math.max(0, params.kills) * 65;
  const levelRp = Math.max(1, params.level) * 25;
  const isBattle = params.mode === 'battle' || params.mode === 'ranked_battle';
  const isRanked = params.mode === 'ranked_battle' || params.mode === 'ranked_single';
  const modeBonus = isBattle ? (isRanked ? 50 : 20) : isRanked ? 35 : 10;
  const rawTotal = scoreRp + killRp + levelRp + modeBonus;
  const rpMult = 1 + loadAdminConfig().rankedRpBonusPct / 100;
  const rankedTotal = isRanked ? Math.round(rawTotal * rpMult) : rawTotal;
  const victoryBonus = params.isVictory ? 250 : 0;
  return Math.max(15, Math.min(25000, rankedTotal + victoryBonus));
}
