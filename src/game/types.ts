export type GameMode = 'single' | 'battle' | 'ranked_battle' | 'ranked_single';

export type GameStatus = 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type ControlMode = 'auto' | 'mouse' | 'joystick';

export type AiPersonality = 'hunter' | 'scavenger' | 'interceptor' | 'cautious';

export type SkinPattern = 'solid' | 'striped' | 'cyber' | 'scales' | 'plasma';

export type PowerUpType =
  | 'magnet'
  | 'speed_boost'
  | 'super_speed'
  | 'shield'
  | 'double_coin'
  | 'rainbow_food'
  | 'mega_growth'
  | 'invisibility'
  | 'recovery'
  | 'fire_trail'
  | 'freeze';

export interface ActivePowerUpStatus {
  type: PowerUpType;
  label: string;
  color: string;
  remaining: number;
  duration: number;
}

export interface PowerUpItem {
  id: number;
  type: PowerUpType;
  x: number;
  y: number;
  radius: number;
  pulsePhase: number;
}

export interface Vec2 {
  x: number;
  y: number;
}

export type WormTier = 'common' | 'uncommon' | 'rare' | 'epic' | 'mythic';

export interface WormAbility {
  powerRank: number; // 1 to 100
  title: string;
  summary: string;
  speedMult: number; // e.g. 1.04 = +4% speed
  turnMult: number; // e.g. 1.15 = +15% sharper turn
  boostDrainMult: number; // e.g. 0.5 = 50% slower boost drain
  boostRegenMult: number; // e.g. 1.8 = +80% faster boost recovery
  magnetRadius: number; // extra permanent orb pull radius in px
  scoreMult: number; // score gain multiplier
  coinMult: number; // coin gain multiplier (subject to ranked rate in Ranked modes)
  startMassBonus: number; // extra starting body mass
  powerUpDurationMult: number; // multiplier for picked power-up duration
  spawnShieldSec: number; // initial spawn protection duration
  autoShieldCooldownSec: number; // 0 = none; > 0 = automatic crash-save shield cooldown
  startBuffs?: PowerUpType[]; // optional buffs granted at match start
}

export interface WormSkin {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  glow: string;
  pattern: SkinPattern;
  tier?: WormTier;
  exclusive?: boolean;
  missionExclusive?: boolean;
  spinExclusive?: boolean;
  tradable?: boolean;
  ticker?: string;
  price?: number;
  description?: string;
  unlockHint?: string;
  ability: WormAbility;
}

export type RankTierId =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'master'
  | 'grandmaster'
  | 'legend';

export interface RankTier {
  id: RankTierId;
  name: string;
  minRp: number;
  color: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
}

export interface PlayerRankStats {
  rp: number;
  playerExp: number;
  bestScore: number;
  totalKills: number;
  totalGames: number;
  highestLevel: number;
}

export interface GlobalRankRecord {
  userId: string;
  playerName: string;
  rp: number;
  playerExp: number;
  bestScore: number;
  totalKills: number;
  totalGames: number;
  highestLevel: number;
  skinId: string;
  updatedAtMs: number;
}

export interface MatchProgressionSummary {
  expEarned: number;
  rpEarned: number;
  prevPlayerLevel: number;
  newPlayerLevel: number;
  levelUpCoinsBonus: number;
  playerExpAfter: number;
}

export interface StockSellBreakdown {
  grossProceeds: number;
  feeCoins: number;
  netProceeds: number;
}

export type MarketAction = 'init' | 'buy' | 'sell';

export interface WormMarketStock {
  ticker: string;
  skinId: string;
  basePrice: number;
  currentPrice: number;
  prevPrice: number;
  dayHigh: number;
  dayLow: number;
  totalShares: number;
  volume: number;
  priceHistory: number[];
  lastTraderUid: string;
  lastTraderName: string;
  lastAction: MarketAction;
  updatedAtMs: number;
}

export interface WormMarketTrade {
  id: string;
  ticker: string;
  skinId: string;
  action: 'buy' | 'sell';
  shares: number;
  unitPrice: number;
  totalCoins: number;
  feeCoins: number;
  netCoins: number;
  nextPrice: number;
  traderUid: string;
  traderName: string;
  createdAtMs: number;
}

export interface LobbyChatMessage {
  id: string;
  userId: string;
  playerName: string;
  avatarId: ProfileAvatarId;
  skinId: string;
  rankTitle: string;
  playerLevel: number;
  text: string;
  createdAtMs: number;
}

export interface WormStockHolding {
  ticker: string;
  shares: number;
  avgBuyPrice: number;
  totalCost: number;
}

export type WormPortfolio = Record<string, WormStockHolding>;

export type MissionMetric =
  | 'kills'
  | 'level'
  | 'score'
  | 'length'
  | 'powerups'
  | 'coins'
  | 'survival';

export interface DailyMissionReward {
  bonusCoins: number;
  skinId?: string;
}

export interface DailyMission {
  id: string;
  title: string;
  description: string;
  metric: MissionMetric;
  target: number;
  progress: number;
  bestSessionProgress: number;
  modeHint: 'battle' | 'any';
  reward: DailyMissionReward;
  completed: boolean;
  completedThisRun?: boolean;
}

export interface DailyMissionsData {
  dateKey: string;
  missions: DailyMission[];
}

export interface MissionCompletionBanner {
  id: string;
  title: string;
  rewardText: string;
  skinName?: string;
}

export interface DailyLoginState {
  lastClaimDateKey: string | null;
  streak: number;
  totalClaims: number;
  lastRewardCoins: number;
}

export interface DailyLoginClaimResult {
  claimedNow: boolean;
  rewardCoins: number;
  streak: number;
  nextRewardCoins: number;
  totalClaims: number;
  claimedToday: boolean;
  dateKey: string;
}

export type LuckySpinRewardType = 'coins' | 'skin' | 'grand';

export interface LuckySpinSegment {
  id: string;
  label: string;
  shortLabel: string;
  type: LuckySpinRewardType;
  coins: number;
  color: string;
  weight: number;
}

export interface LuckySpinState {
  lastSpinAt: number | null;
  lastGrandWinAt: number | null;
  lastRewardLabel: string | null;
  totalSpins: number;
  totalGrandWins: number;
}

export interface LuckySpinResult {
  segmentIndex: number;
  segment: LuckySpinSegment;
  coinsWon: number;
  unlockedSkinId: string | null;
  isWeeklyGrand: boolean;
  isGoodPrize: boolean;
  costPaid: number;
  walletCoins: number;
  nextSpinAt: number;
  nextGrandAt: number;
}

export type BetSpinPrizeKey = 'p25' | 'p50' | 'p200' | 'p300' | 'p400' | 'p500' | 'p1000';

export type BetSpinOddsConfig = Record<BetSpinPrizeKey, number>;

export type BetSpinStake = 50 | 100;

export interface BetSpinSegment {
  key: BetSpinPrizeKey;
  baseCoins: number;
  color: string;
}

export interface BetSpinResult {
  segmentIndex: number;
  prizeKey: BetSpinPrizeKey;
  stakePaid: BetSpinStake;
  baseCoins: number;
  coinsWon: number;
  multiplier: number;
  isJackpot: boolean;
  isGoodPrize: boolean;
  walletCoins: number;
}

export type LuckySpinWinnerRewardType =
  | 'grand_skin'
  | 'exclusive_skin'
  | 'grand_coins'
  | 'jackpot_coins';

export interface LuckySpinWinnerRecord {
  id: string;
  userId: string;
  playerName: string;
  avatarId: ProfileAvatarId;
  skinId: string;
  rewardType: LuckySpinWinnerRewardType;
  rewardTitle: string;
  rewardCoins: number;
  wonSkinId: string;
  isWeeklyGrand: boolean;
  createdAtMs: number;
}

export type TopUpPaymentMethod = 'qris';

export type TransactionApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface TopUpPackage {
  id: string;
  name: string;
  baseCoins: number;
  bonusCoins: number;
  priceIdr: number;
  highlight?: string;
}

export interface TopUpRecord {
  id: string;
  packageName: string;
  coinsAdded: number;
  priceIdr: number;
  method: TopUpPaymentMethod | 'voucher' | 'ewallet' | 'bank' | 'pulsa';
  playerName?: string;
  status: TransactionApprovalStatus;
  createdAt: number;
  reviewedAt?: number;
}

export type WithdrawMethod = 'bank' | 'dana' | 'ovo' | 'gopay';

export interface WithdrawRecord {
  id: string;
  coinsWithdrawn: number;
  grossIdr?: number;
  feeIdr?: number;
  amountIdr: number;
  method: WithdrawMethod;
  accountNumber: string;
  accountName: string;
  status: TransactionApprovalStatus;
  createdAt: number;
  reviewedAt?: number;
}

export interface Orb {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  value: number;
  color: string;
  isSuper: boolean;
  isLoot: boolean;
  pulsePhase: number;
  ttl?: number;
}

export interface Hazard {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  warmupTimer: number; // > 0 means warning telegraph before active
  pulsePhase: number;
}

export interface WormEntity {
  id: string;
  name: string;
  isPlayer: boolean;
  aiPersonality?: AiPersonality;
  skinId: string;
  segments: Vec2[];
  angle: number;
  targetAngle: number;
  speed: number;
  radius: number;
  score: number;
  coins: number;
  mass: number;
  kills: number;
  boostEnergy: number; // 0 to 100
  isBoosting: boolean;
  boostCooldown: number;
  alive: boolean;
  spawnProtection: number; // seconds remaining
  activePowerUps: Partial<Record<PowerUpType, number>>;
  passiveShieldCooldown: number;
  aiTimer: number;
  aiWanderAngle: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  length: number;
  isPlayer: boolean;
  skinColor: string;
  rank: number;
}

export interface LocalScoreRecord {
  id: string;
  playerName: string;
  mode: GameMode;
  score: number;
  length: number;
  level: number;
  kills: number;
  skinId: string;
  createdAt: number;
}

export interface GlobalLeaderboardRecord {
  id: string;
  userId: string;
  playerName: string;
  mode: GameMode;
  score: number;
  length: number;
  level: number;
  kills: number;
  skinId: string;
  updatedAtMs: number;
}

export type ProfileAvatarId = 'worm' | 'crown' | 'bolt' | 'sword' | 'diamond' | 'rocket';

export interface PlayerSettings {
  playerName: string;
  profileTitle: string;
  avatarId: ProfileAvatarId;
  skinId: string;
  soundEnabled: boolean;
  musicEnabled: boolean;
  controlMode: ControlMode;
  showMinimap: boolean;
  showGrid: boolean;
}

export interface HighScores {
  single: number;
  battle: number;
  ranked_battle: number;
  ranked_single: number;
  overall: number;
}

export interface HudSnapshot {
  status: GameStatus;
  mode: GameMode;
  score: number;
  coins: number;
  walletCoins: number;
  highScore: number;
  length: number;
  level: number;
  levelProgress: number; // 0 to 1
  kills: number;
  boostEnergy: number; // 0 to 100
  isBoosting: boolean;
  rank: number;
  totalWorms: number;
  leaderboard: LeaderboardEntry[];
  activePowerUps: ActivePowerUpStatus[];
  missions: DailyMission[];
  missionBanner: MissionCompletionBanner | null;
  isNewRecord: boolean;
  isVictory?: boolean;
  zoneRadius?: number;
  wormAbilityTitle?: string;
  passiveShieldCooldown?: number;
  passiveShieldMax?: number;
  deathReason: string;
  survivalTime: number;
  levelBanner: number | null;
}

// Clean input packet designed for future online multiplayer sync
export interface PlayerInputState {
  targetAngle: number | null;
  hasPointerDirection: boolean;
  boostHeld: boolean;
  keyVector: Vec2;
}

export interface AdminFeatureFlags {
  topUpEnabled: boolean;
  withdrawEnabled: boolean;
  marketEnabled: boolean;
  rankedModesEnabled: boolean;
  luckySpinEnabled: boolean;
}

export type TopUpPackageId =
  | 'pack-starter'
  | 'pack-arena'
  | 'pack-trader'
  | 'pack-investor'
  | 'pack-sultan';

export interface TopUpPackageConfig {
  baseCoins: number;
  bonusCoins: number;
  priceIdr: number;
}

export type TopUpPackagesConfig = Record<TopUpPackageId, TopUpPackageConfig>;

export interface AdminConfig {
  rankedCoinRatePct: number;
  rankedKillCoinRatePct: number;
  rankedRpBonusPct: number;
  stockSellFeePct: number;
  withdrawFeePct: number;
  withdrawMinCoins: number;
  withdrawCoinToIdr: number;
  luckySpinCostCoins: number;
  betSpinOdds: BetSpinOddsConfig;
  topUpPackages: TopUpPackagesConfig;
  topUpQrisLabel: string;
  topUpQrisImage: string;
  topUpQrisNote: string;
  features: AdminFeatureFlags;
  announcement: string;
}

export interface AdminVoucher {
  code: string;
  bonusCoins: number;
  active: boolean;
  createdAt: number;
}

export interface CompanyLedgerStats {
  topUpRevenueIdr: number;
  topUpCoinsIssued: number;
  withdrawFeeIdr: number;
  withdrawNetPaidIdr: number;
  withdrawCoinsProcessed: number;
  stockFeeCoins: number;
  stockTradesCount: number;
  spinCoinsIn: number;
  spinCoinsOut: number;
  updatedAt: number;
}
