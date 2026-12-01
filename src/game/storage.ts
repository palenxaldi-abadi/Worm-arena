import {
  loadAdminConfig,
  loadAdminVouchers,
  recordSpinLedger,
  recordStockSellLedger,
  recordTopUpLedger,
  recordWithdrawLedger,
  sanitizeBetSpinOdds,
} from './admin';
import { generateDailyMissions, getTodayDateKey } from './missions';
import {
  calculateMatchPlayerXp,
  getLevelUpCoinBonus,
  getPlayerLevelInfo,
} from './playerLevel';
import { calculateMatchRp } from './ranks';
import {
  getSkinById,
  getSpinExclusiveSkins,
  getWeeklyGrandSpinPool,
  isSkinUnlocked,
} from './skins';
import {
  AdminConfig,
  BetSpinOddsConfig,
  BetSpinResult,
  BetSpinSegment,
  BetSpinStake,
  DailyLoginClaimResult,
  DailyLoginState,
  DailyMission,
  DailyMissionsData,
  GameMode,
  HighScores,
  LocalScoreRecord,
  LuckySpinResult,
  LuckySpinSegment,
  LuckySpinState,
  PlayerRankStats,
  PlayerSettings,
  StockSellBreakdown,
  TopUpPackage,
  TopUpPackageId,
  TopUpPaymentMethod,
  TopUpRecord,
  WithdrawMethod,
  WithdrawRecord,
  WormPortfolio,
} from './types';

const SETTINGS_KEY = 'worm_arena_settings_v1';
const HIGH_SCORES_KEY = 'worm_arena_highscores_v1';
const LEADERBOARD_KEY = 'worm_arena_leaderboard_v1';
const WALLET_COINS_KEY = 'worm_arena_wallet_coins_v1';
const UNLOCKED_SKINS_KEY = 'worm_arena_unlocked_skins_v1';
const DAILY_MISSIONS_KEY = 'worm_arena_daily_missions_v1';
const DAILY_LOGIN_KEY = 'worm_arena_daily_login_v1';
const LUCKY_SPIN_KEY = 'worm_arena_lucky_spin_v1';
const PLAYER_RANK_KEY = 'worm_arena_player_rank_v1';
const WORM_PORTFOLIO_KEY = 'worm_arena_worm_portfolio_v1';
const TOPUP_HISTORY_KEY = 'worm_arena_topup_history_v1';
const WITHDRAW_HISTORY_KEY = 'worm_arena_withdraw_history_v1';
const REDEEMED_VOUCHERS_KEY = 'worm_arena_redeemed_vouchers_v1';

export const CASUAL_COIN_EARN_RATE = 0.001; // 0.1% coin earn rate for Battle AI & Single Player
export const WITHDRAW_MIN_COINS = 500;
export const WITHDRAW_COIN_TO_IDR = 10;
export const WITHDRAW_FEE_RATE = 0.1; // Default potongan admin 10% saat penarikan uang
export const WITHDRAW_PRESET_AMOUNTS = [500, 1000, 2500, 5000, 10000] as const;

export function calculateWithdrawBreakdown(coins: number): {
  coins: number;
  grossIdr: number;
  feeCoins: number;
  feeIdr: number;
  netIdr: number;
  feePct: number;
  coinToIdr: number;
} {
  const cfg = loadAdminConfig();
  const cleanCoins = Math.max(0, Math.floor(Number.isFinite(coins) ? coins : 0));
  const coinToIdr = cfg.withdrawCoinToIdr;
  const feePct = cfg.withdrawFeePct;
  const grossIdr = cleanCoins * coinToIdr;
  const feeIdr = Math.round(grossIdr * (feePct / 100));
  const feeCoins = Math.round(cleanCoins * (feePct / 100));
  const netIdr = Math.max(0, grossIdr - feeIdr);
  return { coins: cleanCoins, grossIdr, feeCoins, feeIdr, netIdr, feePct, coinToIdr };
}

export const TOPUP_PACKAGES: TopUpPackage[] = [
  {
    id: 'pack-starter',
    name: 'Paket Pemula',
    baseCoins: 500,
    bonusCoins: 0,
    priceIdr: 5000,
  },
  {
    id: 'pack-arena',
    name: 'Paket Arena',
    baseCoins: 1500,
    bonusCoins: 150,
    priceIdr: 15000,
  },
  {
    id: 'pack-trader',
    name: 'Paket Trader',
    baseCoins: 5000,
    bonusCoins: 750,
    priceIdr: 45000,
    highlight: 'Populer',
  },
  {
    id: 'pack-investor',
    name: 'Paket Investor',
    baseCoins: 12500,
    bonusCoins: 2500,
    priceIdr: 99000,
  },
  {
    id: 'pack-sultan',
    name: 'Paket Imperator',
    baseCoins: 30000,
    bonusCoins: 7500,
    priceIdr: 199000,
    highlight: 'Terhemat',
  },
];

export function getAdminTopUpPackages(config?: AdminConfig): TopUpPackage[] {
  const cfg = config ?? loadAdminConfig();
  return TOPUP_PACKAGES.map((pkg) => {
    const override = cfg.topUpPackages?.[pkg.id as TopUpPackageId];
    if (!override) return pkg;
    return {
      ...pkg,
      baseCoins: override.baseCoins,
      bonusCoins: override.bonusCoins,
      priceIdr: override.priceIdr,
    };
  });
}

const TOPUP_VOUCHER_CODES: Record<string, number> = {
  WORM1000: 1000,
  BURSA5000: 5000,
  APEXVIP: 10000,
};

export const DAILY_LOGIN_REWARDS = [100, 150, 200, 250, 300, 400, 600] as const;
export const LUCKY_SPIN_COST = 100;
export const LUCKY_SPIN_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const LUCKY_SPIN_WEEKLY_GRAND_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export function getLuckySpinCostCoins(): number {
  return loadAdminConfig().luckySpinCostCoins;
}

export const LUCKY_SPIN_SEGMENTS: LuckySpinSegment[] = [
  {
    id: 'coins-150',
    label: '+150 Koin',
    shortLabel: '+150',
    type: 'coins',
    coins: 150,
    color: '#0284C7',
    weight: 22,
  },
  {
    id: 'grand-weekly',
    label: 'Grand Mingguan OP',
    shortLabel: 'GRAND',
    type: 'grand',
    coins: 1500,
    color: '#D97706',
    weight: 14,
  },
  {
    id: 'coins-50',
    label: '+50 Koin',
    shortLabel: '+50',
    type: 'coins',
    coins: 50,
    color: '#334155',
    weight: 16,
  },
  {
    id: 'skin-rare',
    label: 'Skin Eksklusif',
    shortLabel: 'SKIN',
    type: 'skin',
    coins: 400,
    color: '#9333EA',
    weight: 12,
  },
  {
    id: 'coins-250',
    label: '+250 Koin',
    shortLabel: '+250',
    type: 'coins',
    coins: 250,
    color: '#059669',
    weight: 16,
  },
  {
    id: 'coins-100',
    label: '+100 Koin',
    shortLabel: '+100',
    type: 'coins',
    coins: 100,
    color: '#1E293B',
    weight: 14,
  },
  {
    id: 'jackpot-600',
    label: 'Jackpot +600 Koin',
    shortLabel: '+600',
    type: 'coins',
    coins: 600,
    color: '#EA580C',
    weight: 5,
  },
  {
    id: 'skin-mystery',
    label: 'Skin Langka',
    shortLabel: 'LANGKA',
    type: 'skin',
    coins: 350,
    color: '#DB2777',
    weight: 5,
  },
];

export const BET_SPIN_STAKES: readonly BetSpinStake[] = [50, 100];

export const BET_SPIN_SEGMENTS: BetSpinSegment[] = [
  { key: 'p25', baseCoins: 25, color: '#334155' },
  { key: 'p200', baseCoins: 200, color: '#0284C7' },
  { key: 'p50', baseCoins: 50, color: '#1E293B' },
  { key: 'p400', baseCoins: 400, color: '#9333EA' },
  { key: 'p300', baseCoins: 300, color: '#059669' },
  { key: 'p500', baseCoins: 500, color: '#EA580C' },
  { key: 'p1000', baseCoins: 1000, color: '#D97706' },
];

export function executeBetSpin(
  stake: BetSpinStake,
  overrideOdds?: BetSpinOddsConfig
): BetSpinResult | null {
  const cfg = loadAdminConfig();
  if (!cfg.features.luckySpinEnabled) {
    return null;
  }

  const cleanStake: BetSpinStake = stake === 100 ? 100 : 50;
  const spent = spendWalletCoins(cleanStake);
  if (!spent.success) {
    return null;
  }

  const odds = sanitizeBetSpinOdds(overrideOdds ?? cfg.betSpinOdds);
  const weights = BET_SPIN_SEGMENTS.map((seg) => Math.max(0, odds[seg.key] ?? 0));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  let segmentIndex = 0;
  if (totalWeight > 0) {
    let roll = Math.random() * totalWeight;
    for (let i = 0; i < BET_SPIN_SEGMENTS.length; i++) {
      const w = weights[i];
      if (w <= 0) continue;
      roll -= w;
      if (roll <= 0) {
        segmentIndex = i;
        break;
      }
      segmentIndex = i;
    }
  }

  const segment = BET_SPIN_SEGMENTS[segmentIndex];
  const multiplier = cleanStake === 100 ? 2 : 1;
  const coinsWon = segment.baseCoins * multiplier;
  const walletCoins = addWalletCoins(coinsWon);
  recordSpinLedger(cleanStake, coinsWon);
  const isJackpot = segment.key === 'p1000';
  const isGoodPrize = coinsWon >= 300;

  return {
    segmentIndex,
    prizeKey: segment.key,
    stakePaid: cleanStake,
    baseCoins: segment.baseCoins,
    coinsWon,
    multiplier,
    isJackpot,
    isGoodPrize,
    walletCoins,
  };
}

const DEFAULT_SETTINGS: PlayerSettings = {
  playerName: 'Pemain',
  profileTitle: 'Pemburu Arena',
  avatarId: 'worm',
  skinId: 'cyber-viper',
  soundEnabled: true,
  musicEnabled: true,
  controlMode: 'auto',
  showMinimap: true,
  showGrid: true,
};

export const RANKED_COIN_EARN_RATE = 0.005; // Pendapatan koin mode Rank sangat kecil (0.5% dari mode biasa)
export const RANKED_KILL_COIN_RATE = 0.002; // 0.2% koin sangat kecil saat mengeliminasi lawan di Rank Battle Royale AI

export function isRankedMode(mode: GameMode): boolean {
  return mode === 'ranked_battle' || mode === 'ranked_single';
}

export function isBattleLikeMode(mode: GameMode): boolean {
  return mode === 'battle' || mode === 'ranked_battle';
}

const DEFAULT_HIGH_SCORES: HighScores = {
  single: 0,
  battle: 0,
  ranked_battle: 0,
  ranked_single: 0,
  overall: 0,
};

const VALID_AVATARS: readonly PlayerSettings['avatarId'][] = [
  'worm',
  'crown',
  'bolt',
  'sword',
  'diamond',
  'rocket',
];

function isProfileAvatarId(val: unknown): val is PlayerSettings['avatarId'] {
  return typeof val === 'string' && (VALID_AVATARS as readonly string[]).includes(val);
}

export function loadSettings(): PlayerSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<PlayerSettings>;
    return {
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim().length > 0
          ? parsed.playerName.slice(0, 16)
          : DEFAULT_SETTINGS.playerName,
      profileTitle:
        typeof parsed.profileTitle === 'string' && parsed.profileTitle.trim().length > 0
          ? parsed.profileTitle.slice(0, 24)
          : DEFAULT_SETTINGS.profileTitle,
      avatarId: isProfileAvatarId(parsed.avatarId)
        ? parsed.avatarId
        : DEFAULT_SETTINGS.avatarId,
      skinId: typeof parsed.skinId === 'string' ? parsed.skinId : DEFAULT_SETTINGS.skinId,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
      musicEnabled:
        typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : DEFAULT_SETTINGS.musicEnabled,
      controlMode:
        parsed.controlMode === 'auto' ||
        parsed.controlMode === 'mouse' ||
        parsed.controlMode === 'joystick'
          ? parsed.controlMode
          : DEFAULT_SETTINGS.controlMode,
      showMinimap:
        typeof parsed.showMinimap === 'boolean' ? parsed.showMinimap : DEFAULT_SETTINGS.showMinimap,
      showGrid:
        typeof parsed.showGrid === 'boolean' ? parsed.showGrid : DEFAULT_SETTINGS.showGrid,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function resetLocalScores(): { highScores: HighScores; leaderboard: LocalScoreRecord[] } {
  try {
    localStorage.removeItem(HIGH_SCORES_KEY);
    localStorage.removeItem(LEADERBOARD_KEY);
  } catch {
    // Ignore storage errors
  }
  return { highScores: { ...DEFAULT_HIGH_SCORES }, leaderboard: [] };
}

export function saveSettings(settings: PlayerSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadHighScores(): HighScores {
  try {
    const raw = localStorage.getItem(HIGH_SCORES_KEY);
    if (!raw) return { ...DEFAULT_HIGH_SCORES };
    const parsed = JSON.parse(raw) as Partial<HighScores>;
    const single = typeof parsed.single === 'number' ? Math.max(0, Math.floor(parsed.single)) : 0;
    const battle = typeof parsed.battle === 'number' ? Math.max(0, Math.floor(parsed.battle)) : 0;
    const ranked_battle =
      typeof parsed.ranked_battle === 'number' ? Math.max(0, Math.floor(parsed.ranked_battle)) : 0;
    const ranked_single =
      typeof parsed.ranked_single === 'number' ? Math.max(0, Math.floor(parsed.ranked_single)) : 0;
    return {
      single,
      battle,
      ranked_battle,
      ranked_single,
      overall: Math.max(
        single,
        battle,
        ranked_battle,
        ranked_single,
        typeof parsed.overall === 'number' ? Math.floor(parsed.overall) : 0
      ),
    };
  } catch {
    return { ...DEFAULT_HIGH_SCORES };
  }
}

export function loadLocalLeaderboard(): LocalScoreRecord[] {
  try {
    const raw = localStorage.getItem(LEADERBOARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 10);
  } catch {
    return [];
  }
}

export function recordGameResult(
  entry: Omit<LocalScoreRecord, 'id' | 'createdAt'>
): { highScores: HighScores; leaderboard: LocalScoreRecord[]; isNewRecord: boolean } {
  const highScores = loadHighScores();
  const prevModeBest = getModeBestScore(highScores, entry.mode);
  const isNewRecord = entry.score > prevModeBest && entry.score > 0;

  if (entry.score > prevModeBest) {
    highScores[entry.mode] = entry.score;
  }
  highScores.overall = Math.max(
    highScores.overall,
    highScores.single,
    highScores.battle,
    highScores.ranked_battle,
    highScores.ranked_single
  );

  try {
    localStorage.setItem(HIGH_SCORES_KEY, JSON.stringify(highScores));
  } catch {
    // Ignore storage quota errors
  }

  const existing = loadLocalLeaderboard();
  let updated = existing;

  if (entry.score > 0) {
    const newRecord: LocalScoreRecord = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now(),
    };
    updated = [...existing, newRecord]
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
    try {
      localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage quota errors
    }
  }

  return { highScores, leaderboard: updated, isNewRecord };
}

export function getModeBestScore(highScores: HighScores, mode: GameMode): number {
  return highScores[mode] ?? 0;
}

export function loadWalletCoins(): number {
  try {
    const raw = localStorage.getItem(WALLET_COINS_KEY);
    if (!raw) return 0;
    const val = Number(raw);
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

export function addWalletCoins(amount: number): number {
  const delta = Math.max(0, Math.floor(amount));
  const next = loadWalletCoins() + delta;
  try {
    localStorage.setItem(WALLET_COINS_KEY, String(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function spendWalletCoins(amount: number): { success: boolean; balance: number } {
  const cost = Math.max(0, Math.floor(amount));
  const current = loadWalletCoins();
  if (current < cost) {
    return { success: false, balance: current };
  }
  const next = current - cost;
  try {
    localStorage.setItem(WALLET_COINS_KEY, String(next));
  } catch {
    // Ignore storage quota errors
  }
  return { success: true, balance: next };
}

export function loadUnlockedSkins(): string[] {
  try {
    const raw = localStorage.getItem(UNLOCKED_SKINS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export function unlockSkin(skinId: string): string[] {
  const current = loadUnlockedSkins();
  if (current.includes(skinId)) return current;
  const next = [...current, skinId];
  try {
    localStorage.setItem(UNLOCKED_SKINS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function purchaseSkin(
  skinId: string,
  price: number
): { success: boolean; reason?: 'already-unlocked' | 'insufficient-coins'; walletCoins: number; unlockedSkins: string[] } {
  const currentUnlocked = loadUnlockedSkins();
  if (isSkinUnlocked(skinId, currentUnlocked)) {
    return {
      success: false,
      reason: 'already-unlocked',
      walletCoins: loadWalletCoins(),
      unlockedSkins: currentUnlocked,
    };
  }
  const spent = spendWalletCoins(price);
  if (!spent.success) {
    return {
      success: false,
      reason: 'insufficient-coins',
      walletCoins: spent.balance,
      unlockedSkins: currentUnlocked,
    };
  }
  const nextUnlocked = unlockSkin(skinId);
  return {
    success: true,
    walletCoins: spent.balance,
    unlockedSkins: nextUnlocked,
  };
}

export function loadDailyMissions(): DailyMissionsData {
  const todayKey = getTodayDateKey();
  const unlockedSkins = loadUnlockedSkins();

  try {
    const raw = localStorage.getItem(DAILY_MISSIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DailyMissionsData>;
      if (parsed.dateKey === todayKey && Array.isArray(parsed.missions) && parsed.missions.length > 0) {
        const sanitized: DailyMission[] = parsed.missions.map((m) => ({
          ...m,
          progress: m.completed ? m.target : 0,
          bestSessionProgress: typeof m.bestSessionProgress === 'number' ? m.bestSessionProgress : 0,
          completedThisRun: false,
        }));
        return { dateKey: todayKey, missions: sanitized };
      }
    }
  } catch {
    // Fallback to generating fresh daily missions
  }

  const fresh: DailyMissionsData = {
    dateKey: todayKey,
    missions: generateDailyMissions(todayKey, unlockedSkins),
  };
  saveDailyMissions(fresh);
  return fresh;
}

export function saveDailyMissions(data: DailyMissionsData): void {
  try {
    const serializable: DailyMissionsData = {
      dateKey: data.dateKey,
      missions: data.missions.map((m) => ({
        ...m,
        progress: m.completed ? m.target : 0,
        completedThisRun: false,
      })),
    };
    localStorage.setItem(DAILY_MISSIONS_KEY, JSON.stringify(serializable));
  } catch {
    // Ignore storage quota errors
  }
}

function getYesterdayDateKey(): string {
  const now = new Date();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const y = yesterday.getFullYear();
  const m = String(yesterday.getMonth() + 1).padStart(2, '0');
  const d = String(yesterday.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadDailyLoginState(): DailyLoginState {
  try {
    const raw = localStorage.getItem(DAILY_LOGIN_KEY);
    if (!raw) {
      return {
        lastClaimDateKey: null,
        streak: 0,
        totalClaims: 0,
        lastRewardCoins: 0,
      };
    }
    const parsed = JSON.parse(raw) as Partial<DailyLoginState>;
    const streak =
      typeof parsed.streak === 'number' && Number.isFinite(parsed.streak)
        ? Math.max(0, Math.min(DAILY_LOGIN_REWARDS.length, Math.floor(parsed.streak)))
        : 0;
    const totalClaims =
      typeof parsed.totalClaims === 'number' && Number.isFinite(parsed.totalClaims)
        ? Math.max(0, Math.floor(parsed.totalClaims))
        : 0;
    const lastRewardCoins =
      typeof parsed.lastRewardCoins === 'number' && Number.isFinite(parsed.lastRewardCoins)
        ? Math.max(0, Math.floor(parsed.lastRewardCoins))
        : 0;

    return {
      lastClaimDateKey:
        typeof parsed.lastClaimDateKey === 'string' ? parsed.lastClaimDateKey : null,
      streak,
      totalClaims,
      lastRewardCoins,
    };
  } catch {
    return {
      lastClaimDateKey: null,
      streak: 0,
      totalClaims: 0,
      lastRewardCoins: 0,
    };
  }
}

export function claimDailyLoginReward(): DailyLoginClaimResult {
  const todayKey = getTodayDateKey();
  const yesterdayKey = getYesterdayDateKey();
  const prev = loadDailyLoginState();

  if (prev.lastClaimDateKey === todayKey) {
    const streak = Math.max(1, prev.streak);
    const nextIdx = streak % DAILY_LOGIN_REWARDS.length;
    return {
      claimedNow: false,
      rewardCoins: 0,
      streak,
      nextRewardCoins: DAILY_LOGIN_REWARDS[nextIdx],
      totalClaims: prev.totalClaims,
      claimedToday: true,
      dateKey: todayKey,
    };
  }

  const nextStreak =
    prev.lastClaimDateKey === yesterdayKey && prev.streak > 0
      ? (prev.streak % DAILY_LOGIN_REWARDS.length) + 1
      : 1;
  const rewardCoins = DAILY_LOGIN_REWARDS[nextStreak - 1];
  const nextIdx = nextStreak % DAILY_LOGIN_REWARDS.length;
  const totalClaims = prev.totalClaims + 1;

  addWalletCoins(rewardCoins);

  const nextState: DailyLoginState = {
    lastClaimDateKey: todayKey,
    streak: nextStreak,
    totalClaims,
    lastRewardCoins: rewardCoins,
  };

  try {
    localStorage.setItem(DAILY_LOGIN_KEY, JSON.stringify(nextState));
  } catch {
    // Ignore storage quota errors
  }

  return {
    claimedNow: true,
    rewardCoins,
    streak: nextStreak,
    nextRewardCoins: DAILY_LOGIN_REWARDS[nextIdx],
    totalClaims,
    claimedToday: true,
    dateKey: todayKey,
  };
}

export function loadLuckySpinState(): LuckySpinState {
  try {
    const raw = localStorage.getItem(LUCKY_SPIN_KEY);
    if (!raw) {
      return {
        lastSpinAt: null,
        lastGrandWinAt: null,
        lastRewardLabel: null,
        totalSpins: 0,
        totalGrandWins: 0,
      };
    }
    const parsed = JSON.parse(raw) as Partial<LuckySpinState>;
    const lastSpinAt =
      typeof parsed.lastSpinAt === 'number' && Number.isFinite(parsed.lastSpinAt)
        ? parsed.lastSpinAt
        : null;
    const lastGrandWinAt =
      typeof parsed.lastGrandWinAt === 'number' && Number.isFinite(parsed.lastGrandWinAt)
        ? parsed.lastGrandWinAt
        : null;
    const totalSpins =
      typeof parsed.totalSpins === 'number' && Number.isFinite(parsed.totalSpins)
        ? Math.max(0, Math.floor(parsed.totalSpins))
        : 0;
    const totalGrandWins =
      typeof parsed.totalGrandWins === 'number' && Number.isFinite(parsed.totalGrandWins)
        ? Math.max(0, Math.floor(parsed.totalGrandWins))
        : 0;
    return {
      lastSpinAt,
      lastGrandWinAt,
      lastRewardLabel: typeof parsed.lastRewardLabel === 'string' ? parsed.lastRewardLabel : null,
      totalSpins,
      totalGrandWins,
    };
  } catch {
    return {
      lastSpinAt: null,
      lastGrandWinAt: null,
      lastRewardLabel: null,
      totalSpins: 0,
      totalGrandWins: 0,
    };
  }
}

export function getLuckySpinRemainingMs(state: LuckySpinState, now = Date.now()): number {
  if (state.lastSpinAt === null) return 0;
  const elapsed = now - state.lastSpinAt;
  if (elapsed < 0) return 0;
  return Math.max(0, LUCKY_SPIN_COOLDOWN_MS - elapsed);
}

export function getLuckySpinWeeklyGrandRemainingMs(
  state: LuckySpinState,
  now = Date.now()
): number {
  if (state.lastGrandWinAt === null) return 0;
  const elapsed = now - state.lastGrandWinAt;
  if (elapsed < 0) return 0;
  return Math.max(0, LUCKY_SPIN_WEEKLY_GRAND_COOLDOWN_MS - elapsed);
}

export function executeLuckySpin(overrideCostCoins?: number): LuckySpinResult | null {
  const cfg = loadAdminConfig();
  if (!cfg.features.luckySpinEnabled) {
    return null;
  }

  const now = Date.now();
  const prevState = loadLuckySpinState();
  if (getLuckySpinRemainingMs(prevState, now) > 0) {
    return null;
  }

  const spinCost = Math.max(
    10,
    Math.min(
      50000,
      Math.round(
        typeof overrideCostCoins === 'number' && Number.isFinite(overrideCostCoins)
          ? overrideCostCoins
          : cfg.luckySpinCostCoins
      )
    )
  );

  const spent = spendWalletCoins(spinCost);
  if (!spent.success) {
    return null;
  }

  const weeklyGrandReady = getLuckySpinWeeklyGrandRemainingMs(prevState, now) <= 0;
  const grandSegmentIndex = LUCKY_SPIN_SEGMENTS.findIndex((seg) => seg.type === 'grand');

  let segmentIndex = 0;
  if (weeklyGrandReady && grandSegmentIndex >= 0) {
    // 1x per week: eligible players win the exclusive Weekly Grand Prize, then enter 7-day Grand lock
    segmentIndex = grandSegmentIndex;
  } else {
    const eligibleSegments = LUCKY_SPIN_SEGMENTS.map((seg, index) => ({ seg, index })).filter(
      (item) => item.seg.type !== 'grand'
    );
    const totalWeight = eligibleSegments.reduce((sum, item) => sum + item.seg.weight, 0);
    let roll = Math.random() * totalWeight;
    segmentIndex = eligibleSegments[0]?.index ?? 0;
    for (const item of eligibleSegments) {
      roll -= item.seg.weight;
      if (roll <= 0) {
        segmentIndex = item.index;
        break;
      }
    }
  }

  const segment = LUCKY_SPIN_SEGMENTS[segmentIndex];
  let coinsWon = 0;
  let unlockedSkinId: string | null = null;
  let rewardLabel = segment.label;
  let isWeeklyGrand = false;

  if (segment.type === 'grand') {
    isWeeklyGrand = true;
    const unlocked = loadUnlockedSkins();
    const grandPool = getWeeklyGrandSpinPool().filter((s) => !unlocked.includes(s.id));

    if (grandPool.length > 0) {
      const chosen = grandPool[0];
      unlockSkin(chosen.id);
      unlockedSkinId = chosen.id;
      coinsWon = 300;
      addWalletCoins(coinsWon);
      rewardLabel = `Grand Mingguan: ${chosen.name} + 300 Koin`;
    } else {
      coinsWon = segment.coins;
      addWalletCoins(coinsWon);
      rewardLabel = `Grand Jackpot Mingguan +${coinsWon.toLocaleString('id-ID')} Koin`;
    }
  } else if (segment.type === 'skin') {
    const unlocked = loadUnlockedSkins();
    const spinPool = getSpinExclusiveSkins().filter((s) => !unlocked.includes(s.id));
    // Prefer non-mythic spinExclusive skins first before missionExclusive skins
    const preferred = spinPool.filter((s) => s.spinExclusive && s.id !== 'astral-imperator');
    const candidates = preferred.length > 0 ? preferred : spinPool;

    if (candidates.length > 0) {
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      unlockSkin(chosen.id);
      unlockedSkinId = chosen.id;
      rewardLabel = `Skin ${getSkinById(chosen.id).name}`;
    } else {
      coinsWon = segment.coins;
      addWalletCoins(coinsWon);
      rewardLabel = `+${coinsWon} Koin (Pengganti Skin)`;
    }
  } else {
    coinsWon = segment.coins;
    addWalletCoins(coinsWon);
  }

  recordSpinLedger(spinCost, coinsWon);
  const isGoodPrize = isWeeklyGrand || unlockedSkinId !== null || coinsWon >= 250;
  const nextGrandAt = isWeeklyGrand
    ? now + LUCKY_SPIN_WEEKLY_GRAND_COOLDOWN_MS
    : prevState.lastGrandWinAt !== null
      ? prevState.lastGrandWinAt + LUCKY_SPIN_WEEKLY_GRAND_COOLDOWN_MS
      : now;

  const nextState: LuckySpinState = {
    lastSpinAt: now,
    lastGrandWinAt: isWeeklyGrand ? now : prevState.lastGrandWinAt,
    lastRewardLabel: rewardLabel,
    totalSpins: prevState.totalSpins + 1,
    totalGrandWins: prevState.totalGrandWins + (isWeeklyGrand ? 1 : 0),
  };

  try {
    localStorage.setItem(LUCKY_SPIN_KEY, JSON.stringify(nextState));
  } catch {
    // Ignore storage quota errors
  }

  return {
    segmentIndex,
    segment,
    coinsWon,
    unlockedSkinId,
    isWeeklyGrand,
    isGoodPrize,
    costPaid: spinCost,
    walletCoins: loadWalletCoins(),
    nextSpinAt: now + LUCKY_SPIN_COOLDOWN_MS,
    nextGrandAt,
  };
}

function computeLegacySeedExp(params: {
  bestScore: number;
  totalKills: number;
  totalGames: number;
  rp: number;
}): number {
  if (params.totalGames <= 0 && params.bestScore <= 0 && params.rp <= 0) return 0;
  const fromHistory =
    params.totalGames * 40 +
    params.totalKills * 25 +
    Math.floor(params.bestScore / 15) +
    Math.floor(params.rp / 4);
  return Math.max(0, Math.min(50000, fromHistory));
}

export function loadPlayerRankStats(): PlayerRankStats {
  try {
    const raw = localStorage.getItem(PLAYER_RANK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerRankStats>;
      const rp = typeof parsed.rp === 'number' && parsed.rp >= 0 ? Math.floor(parsed.rp) : 0;
      const bestScore =
        typeof parsed.bestScore === 'number' && parsed.bestScore >= 0
          ? Math.floor(parsed.bestScore)
          : 0;
      const totalKills =
        typeof parsed.totalKills === 'number' && parsed.totalKills >= 0
          ? Math.floor(parsed.totalKills)
          : 0;
      const totalGames =
        typeof parsed.totalGames === 'number' && parsed.totalGames >= 0
          ? Math.floor(parsed.totalGames)
          : 0;
      const highestLevel =
        typeof parsed.highestLevel === 'number' && parsed.highestLevel >= 1
          ? Math.floor(parsed.highestLevel)
          : 1;
      const playerExp =
        typeof parsed.playerExp === 'number' && parsed.playerExp >= 0
          ? Math.floor(parsed.playerExp)
          : computeLegacySeedExp({ bestScore, totalKills, totalGames, rp });

      return {
        rp,
        playerExp,
        bestScore,
        totalKills,
        totalGames,
        highestLevel,
      };
    }
  } catch {
    // Fallback to deriving initial rank from existing records
  }

  const highScores = loadHighScores();
  const localRecords = loadLocalLeaderboard();
  const totalKills = localRecords.reduce((sum, r) => sum + Math.max(0, r.kills || 0), 0);
  const highestLevel = Math.max(1, ...localRecords.map((r) => r.level || 1));
  const seedRp =
    highScores.overall > 0
      ? Math.min(25000, Math.floor(highScores.overall / 6) + totalKills * 50)
      : 0;
  const seedExp = computeLegacySeedExp({
    bestScore: highScores.overall,
    totalKills,
    totalGames: localRecords.length,
    rp: seedRp,
  });

  return {
    rp: seedRp,
    playerExp: seedExp,
    bestScore: highScores.overall,
    totalKills,
    totalGames: localRecords.length,
    highestLevel,
  };
}

export function grantBonusPlayerExp(expDelta: number): {
  stats: PlayerRankStats;
  prevLevel: number;
  newLevel: number;
  bonusCoins: number;
} {
  const prev = loadPlayerRankStats();
  const prevLevel = getPlayerLevelInfo(prev.playerExp).level;
  const gained = Math.max(0, Math.min(10000, Math.floor(expDelta)));
  const nextExp = prev.playerExp + gained;
  const newLevel = getPlayerLevelInfo(nextExp).level;

  let bonusCoins = 0;
  for (let lvl = prevLevel + 1; lvl <= newLevel; lvl++) {
    bonusCoins += getLevelUpCoinBonus(lvl);
  }
  if (bonusCoins > 0) {
    addWalletCoins(bonusCoins);
  }

  const next: PlayerRankStats = {
    ...prev,
    playerExp: nextExp,
  };
  try {
    localStorage.setItem(PLAYER_RANK_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return { stats: next, prevLevel, newLevel, bonusCoins };
}

export function recordMatchRankProgress(params: {
  score: number;
  kills: number;
  level: number;
  survivalTime: number;
  mode: GameMode;
  isVictory?: boolean;
}): {
  stats: PlayerRankStats;
  rpEarned: number;
  expEarned: number;
  prevPlayerLevel: number;
  newPlayerLevel: number;
  levelUpCoinsBonus: number;
} {
  const prev = loadPlayerRankStats();
  const prevPlayerLevel = getPlayerLevelInfo(prev.playerExp).level;
  const rpEarned = calculateMatchRp(params);
  const expEarned = calculateMatchPlayerXp(params);
  const nextExp = prev.playerExp + expEarned;
  const newPlayerLevel = getPlayerLevelInfo(nextExp).level;

  let levelUpCoinsBonus = 0;
  for (let lvl = prevPlayerLevel + 1; lvl <= newPlayerLevel; lvl++) {
    levelUpCoinsBonus += getLevelUpCoinBonus(lvl);
  }
  if (levelUpCoinsBonus > 0) {
    if (isRankedMode(params.mode)) {
      const rankedRate = loadAdminConfig().rankedCoinRatePct / 100;
      levelUpCoinsBonus = Math.max(1, Math.min(3, Math.round(levelUpCoinsBonus * rankedRate)));
    } else {
      levelUpCoinsBonus = Math.floor(levelUpCoinsBonus * CASUAL_COIN_EARN_RATE);
    }
  }
  if (levelUpCoinsBonus > 0) {
    addWalletCoins(levelUpCoinsBonus);
  }

  const next: PlayerRankStats = {
    rp: prev.rp + rpEarned,
    playerExp: nextExp,
    bestScore: Math.max(prev.bestScore, Math.max(0, Math.floor(params.score))),
    totalKills: prev.totalKills + Math.max(0, Math.floor(params.kills)),
    totalGames: prev.totalGames + 1,
    highestLevel: Math.max(prev.highestLevel, Math.max(1, Math.floor(params.level))),
  };

  try {
    localStorage.setItem(PLAYER_RANK_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }

  return {
    stats: next,
    rpEarned,
    expEarned,
    prevPlayerLevel,
    newPlayerLevel,
    levelUpCoinsBonus,
  };
}

export function loadWormPortfolio(): WormPortfolio {
  try {
    const raw = localStorage.getItem(WORM_PORTFOLIO_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};

    const clean: WormPortfolio = {};
    for (const [ticker, val] of Object.entries(parsed)) {
      if (!val || typeof val !== 'object') continue;
      const item = val as { shares?: unknown; avgBuyPrice?: unknown; totalCost?: unknown };
      const shares = typeof item.shares === 'number' && item.shares > 0 ? Math.floor(item.shares) : 0;
      if (shares <= 0) continue;
      const avgBuyPrice =
        typeof item.avgBuyPrice === 'number' && item.avgBuyPrice > 0
          ? Math.round(item.avgBuyPrice)
          : 0;
      const totalCost =
        typeof item.totalCost === 'number' && item.totalCost > 0
          ? Math.round(item.totalCost)
          : avgBuyPrice * shares;
      clean[ticker] = {
        ticker,
        shares,
        avgBuyPrice,
        totalCost,
      };
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveWormPortfolio(portfolio: WormPortfolio): void {
  try {
    localStorage.setItem(WORM_PORTFOLIO_KEY, JSON.stringify(portfolio));
  } catch {
    // Ignore storage quota errors
  }
}

export function applyPortfolioBuy(
  ticker: string,
  sharesToBuy: number,
  unitPrice: number
): { portfolio: WormPortfolio; walletCoins: number } {
  const shares = Math.max(1, Math.floor(sharesToBuy));
  const price = Math.max(1, Math.round(unitPrice));
  const totalSpend = shares * price;
  const spent = spendWalletCoins(totalSpend);
  const portfolio = loadWormPortfolio();
  if (!spent.success) {
    return { portfolio, walletCoins: spent.balance };
  }

  const prev = portfolio[ticker];
  const nextShares = (prev?.shares ?? 0) + shares;
  const nextTotalCost = (prev?.totalCost ?? 0) + totalSpend;
  portfolio[ticker] = {
    ticker,
    shares: nextShares,
    avgBuyPrice: Math.round(nextTotalCost / nextShares),
    totalCost: nextTotalCost,
  };
  saveWormPortfolio(portfolio);
  return { portfolio, walletCoins: spent.balance };
}

export const STOCK_SELL_FEE_RATE = 0.1;

export function calculateStockSellBreakdown(
  unitPrice: number,
  shares = 1
): StockSellBreakdown {
  const feeRate = loadAdminConfig().stockSellFeePct / 100;
  const qty = Math.max(1, Math.floor(shares));
  const cleanUnit = Math.max(1, Math.round(unitPrice));
  const grossProceeds = qty * cleanUnit;
  const feeCoins = Math.round(grossProceeds * feeRate);
  const netProceeds = Math.max(1, grossProceeds - feeCoins);
  return { grossProceeds, feeCoins, netProceeds };
}

export function applyPortfolioSell(
  ticker: string,
  sharesToSell: number,
  unitPrice: number
): {
  portfolio: WormPortfolio;
  walletCoins: number;
  grossProceeds: number;
  feeCoins: number;
  coinsReceived: number;
} {
  const portfolio = loadWormPortfolio();
  const prev = portfolio[ticker];
  if (!prev || prev.shares <= 0) {
    return {
      portfolio,
      walletCoins: loadWalletCoins(),
      grossProceeds: 0,
      feeCoins: 0,
      coinsReceived: 0,
    };
  }

  const sellQty = Math.min(prev.shares, Math.max(1, Math.floor(sharesToSell)));
  const breakdown = calculateStockSellBreakdown(unitPrice, sellQty);
  const walletCoins = addWalletCoins(breakdown.netProceeds);
  recordStockSellLedger(breakdown.feeCoins);

  const remainingShares = prev.shares - sellQty;
  if (remainingShares <= 0) {
    delete portfolio[ticker];
  } else {
    const remainingCost = Math.max(0, Math.round((prev.totalCost * remainingShares) / prev.shares));
    portfolio[ticker] = {
      ticker,
      shares: remainingShares,
      avgBuyPrice: Math.round(remainingCost / remainingShares),
      totalCost: remainingCost,
    };
  }
  saveWormPortfolio(portfolio);
  return {
    portfolio,
    walletCoins,
    grossProceeds: breakdown.grossProceeds,
    feeCoins: breakdown.feeCoins,
    coinsReceived: breakdown.netProceeds,
  };
}

export function loadTopUpHistory(): TopUpRecord[] {
  try {
    const raw = localStorage.getItem(TOPUP_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 25).map((item) => ({
      ...item,
      status:
        item?.status === 'pending' || item?.status === 'approved' || item?.status === 'rejected'
          ? item.status
          : 'approved',
    }));
  } catch {
    return [];
  }
}

export function executeTopUpPurchase(
  pkg: TopUpPackage,
  method: TopUpPaymentMethod,
  playerName?: string
): { walletCoins: number; record: TopUpRecord; history: TopUpRecord[] } {
  const totalCoins = pkg.baseCoins + pkg.bonusCoins;
  const record: TopUpRecord = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    packageName: pkg.name,
    coinsAdded: totalCoins,
    priceIdr: pkg.priceIdr,
    method,
    playerName: playerName?.trim() || 'Pemain',
    status: 'pending',
    createdAt: Date.now(),
  };
  const history = [record, ...loadTopUpHistory()].slice(0, 25);
  try {
    localStorage.setItem(TOPUP_HISTORY_KEY, JSON.stringify(history));
  } catch {
    // Ignore storage quota errors
  }
  return { walletCoins: loadWalletCoins(), record, history };
}

export function loadRedeemedVouchers(): string[] {
  try {
    const raw = localStorage.getItem(REDEEMED_VOUCHERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c): c is string => typeof c === 'string');
  } catch {
    return [];
  }
}

export function redeemTopUpVoucher(rawCode: string): {
  success: boolean;
  message: string;
  coinsAdded: number;
  walletCoins: number;
  history: TopUpRecord[];
} {
  const code = rawCode.trim().toUpperCase();
  const activeVouchers = loadAdminVouchers();
  const matched = activeVouchers.find((v) => v.code === code && v.active);
  const bonus = matched ? matched.bonusCoins : TOPUP_VOUCHER_CODES[code];
  if (!matched && !bonus) {
    return {
      success: false,
      message: 'Kode voucher tidak ditemukan atau sedang dinonaktifkan admin.',
      coinsAdded: 0,
      walletCoins: loadWalletCoins(),
      history: loadTopUpHistory(),
    };
  }
  if (matched && !matched.active) {
    return {
      success: false,
      message: 'Kode voucher sedang dinonaktifkan admin.',
      coinsAdded: 0,
      walletCoins: loadWalletCoins(),
      history: loadTopUpHistory(),
    };
  }
  const finalBonus = matched ? matched.bonusCoins : bonus;

  const redeemed = loadRedeemedVouchers();
  if (redeemed.includes(code)) {
    return {
      success: false,
      message: `Kode ${code} sudah pernah diklaim.`,
      coinsAdded: 0,
      walletCoins: loadWalletCoins(),
      history: loadTopUpHistory(),
    };
  }

  const walletCoins = addWalletCoins(finalBonus);
  try {
    localStorage.setItem(REDEEMED_VOUCHERS_KEY, JSON.stringify([...redeemed, code]));
  } catch {
    // Ignore storage quota errors
  }

  const record: TopUpRecord = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    packageName: `Voucher ${code}`,
    coinsAdded: finalBonus,
    priceIdr: 0,
    method: 'voucher',
    status: 'approved',
    createdAt: Date.now(),
    reviewedAt: Date.now(),
  };
  const history = [record, ...loadTopUpHistory()].slice(0, 25);
  try {
    localStorage.setItem(TOPUP_HISTORY_KEY, JSON.stringify(history));
  } catch {
    // Ignore storage quota errors
  }

  return {
    success: true,
    message: `Voucher ${code} berhasil! +${finalBonus.toLocaleString('id-ID')} Koin masuk dompet.`,
    coinsAdded: finalBonus,
    walletCoins,
    history,
  };
}

export function loadWithdrawHistory(): WithdrawRecord[] {
  try {
    const raw = localStorage.getItem(WITHDRAW_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 25).map((item) => ({
      ...item,
      status:
        item?.status === 'pending' || item?.status === 'approved' || item?.status === 'rejected'
          ? item.status
          : 'approved',
    }));
  } catch {
    return [];
  }
}

export function executeWithdrawCoins(params: {
  coins: number;
  method: WithdrawMethod;
  accountNumber: string;
  accountName: string;
}): {
  success: boolean;
  message: string;
  walletCoins: number;
  record?: WithdrawRecord;
  history: WithdrawRecord[];
} {
  const adminCfg = loadAdminConfig();
  if (!adminCfg.features.withdrawEnabled) {
    return {
      success: false,
      message: 'Fitur penarikan sedang dinonaktifkan sementara oleh Admin.',
      walletCoins: loadWalletCoins(),
      history: loadWithdrawHistory(),
    };
  }

  const amount = Math.floor(Number.isFinite(params.coins) ? params.coins : 0);
  const cleanNumber = params.accountNumber.trim().replace(/\s+/g, '');
  const cleanName = params.accountName.trim().replace(/\s+/g, ' ');
  const currentBalance = loadWalletCoins();

  if (amount < adminCfg.withdrawMinCoins) {
    return {
      success: false,
      message: `Minimal penarikan adalah ${adminCfg.withdrawMinCoins.toLocaleString('id-ID')} Koin.`,
      walletCoins: currentBalance,
      history: loadWithdrawHistory(),
    };
  }

  if (amount > currentBalance) {
    return {
      success: false,
      message: 'Saldo koin dompet tidak mencukupi untuk penarikan ini.',
      walletCoins: currentBalance,
      history: loadWithdrawHistory(),
    };
  }

  if (cleanNumber.length < 6) {
    return {
      success: false,
      message: 'Masukkan nomor rekening / e-wallet minimal 6 digit.',
      walletCoins: currentBalance,
      history: loadWithdrawHistory(),
    };
  }

  if (cleanName.length < 2) {
    return {
      success: false,
      message: 'Masukkan nama pemilik akun tujuan.',
      walletCoins: currentBalance,
      history: loadWithdrawHistory(),
    };
  }

  const spent = spendWalletCoins(amount);
  if (!spent.success) {
    return {
      success: false,
      message: 'Saldo koin tidak mencukupi.',
      walletCoins: spent.balance,
      history: loadWithdrawHistory(),
    };
  }

  const breakdown = calculateWithdrawBreakdown(amount);
  const record: WithdrawRecord = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    coinsWithdrawn: amount,
    grossIdr: breakdown.grossIdr,
    feeIdr: breakdown.feeIdr,
    amountIdr: breakdown.netIdr,
    method: params.method,
    accountNumber: cleanNumber.slice(0, 24),
    accountName: cleanName.slice(0, 32),
    status: 'pending',
    createdAt: Date.now(),
  };

  const history = [record, ...loadWithdrawHistory()].slice(0, 25);
  try {
    localStorage.setItem(WITHDRAW_HISTORY_KEY, JSON.stringify(history));
  } catch {
    // Ignore storage quota errors
  }

  return {
    success: true,
    message: `Permintaan tarik ${amount.toLocaleString('id-ID')} Koin (bersih Rp ${breakdown.netIdr.toLocaleString('id-ID')}) dikirim ke Admin untuk dikonfirmasi.`,
    walletCoins: spent.balance,
    record,
    history,
  };
}

export function approveTopUpRequest(id: string): {
  success: boolean;
  walletCoins: number;
  history: TopUpRecord[];
  message: string;
} {
  const history = loadTopUpHistory();
  const target = history.find((item) => item.id === id);
  if (!target || target.status !== 'pending') {
    return {
      success: false,
      walletCoins: loadWalletCoins(),
      history,
      message: 'Permintaan top up sudah diproses atau tidak ditemukan.',
    };
  }

  const walletCoins = addWalletCoins(target.coinsAdded);
  recordTopUpLedger(target.priceIdr, target.coinsAdded);
  const nextHistory = history.map((item) =>
    item.id === id ? { ...item, status: 'approved' as const, reviewedAt: Date.now() } : item
  );
  try {
    localStorage.setItem(TOPUP_HISTORY_KEY, JSON.stringify(nextHistory));
  } catch {
    // Ignore storage quota errors
  }

  return {
    success: true,
    walletCoins,
    history: nextHistory,
    message: `Top Up ${target.packageName} (+${target.coinsAdded.toLocaleString('id-ID')} Koin) disetujui.`,
  };
}

export function rejectTopUpRequest(id: string): {
  success: boolean;
  walletCoins: number;
  history: TopUpRecord[];
  message: string;
} {
  const history = loadTopUpHistory();
  const target = history.find((item) => item.id === id);
  if (!target || target.status !== 'pending') {
    return {
      success: false,
      walletCoins: loadWalletCoins(),
      history,
      message: 'Permintaan top up sudah diproses atau tidak ditemukan.',
    };
  }

  const nextHistory = history.map((item) =>
    item.id === id ? { ...item, status: 'rejected' as const, reviewedAt: Date.now() } : item
  );
  try {
    localStorage.setItem(TOPUP_HISTORY_KEY, JSON.stringify(nextHistory));
  } catch {
    // Ignore storage quota errors
  }

  return {
    success: true,
    walletCoins: loadWalletCoins(),
    history: nextHistory,
    message: `Top Up ${target.packageName} ditolak.`,
  };
}

export function approveWithdrawRequest(id: string): {
  success: boolean;
  walletCoins: number;
  history: WithdrawRecord[];
  message: string;
} {
  const history = loadWithdrawHistory();
  const target = history.find((item) => item.id === id);
  if (!target || target.status !== 'pending') {
    return {
      success: false,
      walletCoins: loadWalletCoins(),
      history,
      message: 'Permintaan penarikan sudah diproses atau tidak ditemukan.',
    };
  }

  recordWithdrawLedger(target.coinsWithdrawn, target.feeIdr ?? 0, target.amountIdr);
  const nextHistory = history.map((item) =>
    item.id === id ? { ...item, status: 'approved' as const, reviewedAt: Date.now() } : item
  );
  try {
    localStorage.setItem(WITHDRAW_HISTORY_KEY, JSON.stringify(nextHistory));
  } catch {
    // Ignore storage quota errors
  }

  return {
    success: true,
    walletCoins: loadWalletCoins(),
    history: nextHistory,
    message: `Penarikan ${target.coinsWithdrawn.toLocaleString('id-ID')} Koin (Rp ${target.amountIdr.toLocaleString('id-ID')}) disetujui.`,
  };
}

export function rejectWithdrawRequest(id: string): {
  success: boolean;
  walletCoins: number;
  history: WithdrawRecord[];
  message: string;
} {
  const history = loadWithdrawHistory();
  const target = history.find((item) => item.id === id);
  if (!target || target.status !== 'pending') {
    return {
      success: false,
      walletCoins: loadWalletCoins(),
      history,
      message: 'Permintaan penarikan sudah diproses atau tidak ditemukan.',
    };
  }

  // Refund coins from escrow back to player wallet
  const walletCoins = addWalletCoins(target.coinsWithdrawn);
  const nextHistory = history.map((item) =>
    item.id === id ? { ...item, status: 'rejected' as const, reviewedAt: Date.now() } : item
  );
  try {
    localStorage.setItem(WITHDRAW_HISTORY_KEY, JSON.stringify(nextHistory));
  } catch {
    // Ignore storage quota errors
  }

  return {
    success: true,
    walletCoins,
    history: nextHistory,
    message: `Penarikan ditolak. ${target.coinsWithdrawn.toLocaleString('id-ID')} Koin dikembalikan ke dompet.`,
  };
}

export function getPendingWalletRequestsCount(): number {
  const pendingTopUps = loadTopUpHistory().filter((item) => item.status === 'pending').length;
  const pendingWithdraws = loadWithdrawHistory().filter((item) => item.status === 'pending').length;
  return pendingTopUps + pendingWithdraws;
}


