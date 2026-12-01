import { GameMode } from './types';

export interface PlayerLevelTierMeta {
  minLevel: number;
  title: string;
  color: string;
  textClass: string;
  barClass: string;
}

export interface PlayerLevelInfo {
  level: number;
  totalExp: number;
  expIntoLevel: number;
  expForNextLevel: number;
  expRemaining: number;
  progress: number;
  tier: PlayerLevelTierMeta;
}

const PLAYER_LEVEL_TIERS: PlayerLevelTierMeta[] = [
  {
    minLevel: 50,
    title: 'Kaisar Arena',
    color: '#FB7185',
    textClass: 'text-rose-300',
    barClass: 'bg-rose-400',
  },
  {
    minLevel: 35,
    title: 'Komandan Cacing',
    color: '#FBBF24',
    textClass: 'text-amber-300',
    barClass: 'bg-amber-400',
  },
  {
    minLevel: 20,
    title: 'Veteran Bursa',
    color: '#C084FC',
    textClass: 'text-purple-300',
    barClass: 'bg-purple-400',
  },
  {
    minLevel: 10,
    title: 'Pemburu Elit',
    color: '#38BDF8',
    textClass: 'text-sky-300',
    barClass: 'bg-sky-400',
  },
  {
    minLevel: 5,
    title: 'Petarung Arena',
    color: '#34D399',
    textClass: 'text-emerald-300',
    barClass: 'bg-emerald-400',
  },
  {
    minLevel: 1,
    title: 'Pendatang Baru',
    color: '#94A3B8',
    textClass: 'text-slate-200',
    barClass: 'bg-emerald-400',
  },
];

export const MAX_PLAYER_LEVEL = 200;

export function getXpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.min(MAX_PLAYER_LEVEL, Math.floor(level)));
  return 150 + (safeLevel - 1) * 75 + Math.floor(Math.pow(safeLevel - 1, 1.35) * 20);
}

export function getPlayerLevelTier(level: number): PlayerLevelTierMeta {
  for (const tier of PLAYER_LEVEL_TIERS) {
    if (level >= tier.minLevel) {
      return tier;
    }
  }
  return PLAYER_LEVEL_TIERS[PLAYER_LEVEL_TIERS.length - 1];
}

export function getPlayerLevelInfo(rawExp: number): PlayerLevelInfo {
  const totalExp = Math.max(0, Math.floor(Number.isFinite(rawExp) ? rawExp : 0));
  let level = 1;
  let remaining = totalExp;

  while (level < MAX_PLAYER_LEVEL) {
    const req = getXpRequiredForLevel(level);
    if (remaining < req) {
      const progress = Math.max(0, Math.min(1, remaining / req));
      return {
        level,
        totalExp,
        expIntoLevel: remaining,
        expForNextLevel: req,
        expRemaining: Math.max(0, req - remaining),
        progress,
        tier: getPlayerLevelTier(level),
      };
    }
    remaining -= req;
    level += 1;
  }

  const maxReq = getXpRequiredForLevel(MAX_PLAYER_LEVEL);
  return {
    level: MAX_PLAYER_LEVEL,
    totalExp,
    expIntoLevel: maxReq,
    expForNextLevel: maxReq,
    expRemaining: 0,
    progress: 1,
    tier: getPlayerLevelTier(MAX_PLAYER_LEVEL),
  };
}

export function calculateMatchPlayerXp(params: {
  score: number;
  kills: number;
  level: number;
  survivalTime: number;
  mode: GameMode;
  isVictory?: boolean;
}): number {
  const baseXp = 25;
  const scoreXp = Math.floor(Math.max(0, params.score) / 12);
  const killXp = Math.max(0, Math.floor(params.kills)) * 30;
  const arenaLevelXp = Math.max(0, Math.floor(params.level) - 1) * 18;
  const survivalXp = Math.floor(Math.max(0, params.survivalTime) / 10) * 4;
  const isBattle = params.mode === 'battle' || params.mode === 'ranked_battle';
  const isRanked = params.mode === 'ranked_battle' || params.mode === 'ranked_single';
  const modeBonus = isBattle ? (isRanked ? 35 : 20) : isRanked ? 25 : 10;
  const rawTotal = baseXp + scoreXp + killXp + arenaLevelXp + survivalXp + modeBonus;
  const withRanked = isRanked ? Math.round(rawTotal * 1.25) : rawTotal;
  const victoryBonus = params.isVictory ? 120 : 0;

  return Math.max(25, Math.min(15000, withRanked + victoryBonus));
}

export function getLevelUpCoinBonus(newLevel: number): number {
  return Math.min(500, 50 + Math.max(2, Math.floor(newLevel)) * 25);
}
