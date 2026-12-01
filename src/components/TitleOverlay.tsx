import { User } from 'firebase/auth';
import {
  ArrowUpRight,
  Award,
  CalendarCheck,
  CheckCircle2,
  Coins,
  Crown,
  Disc3,
  Flame,
  Globe,
  Grid,
  Lock,
  LogIn,
  LogOut,
  Megaphone,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Swords,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatMissionProgressValue, formatMissionRewardText } from '../game/missions';
import { getPlayerLevelInfo } from '../game/playerLevel';
import { getRankForRp } from '../game/ranks';
import { getSkinById, isSkinUnlocked, WORM_SKINS } from '../game/skins';
import {
  DAILY_LOGIN_REWARDS,
  getLuckySpinRemainingMs,
  getLuckySpinWeeklyGrandRemainingMs,
  isBattleLikeMode,
} from '../game/storage';
import {
  AdminConfig,
  ControlMode,
  DailyLoginClaimResult,
  DailyMission,
  GameMode,
  GlobalLeaderboardRecord,
  GlobalRankRecord,
  HighScores,
  LobbyChatMessage,
  LocalScoreRecord,
  LuckySpinState,
  LuckySpinWinnerRecord,
  PlayerRankStats,
  ProfileAvatarId,
  WormMarketStock,
  WormMarketTrade,
  WormPortfolio,
  WormSkin,
} from '../game/types';
import { LobbyChatTab } from './LobbyChatTab';
import { ProfileAvatar } from './ProfileAvatar';
import { RankInsignia } from './RankBadge';
import { RankTab } from './RankTab';
import { SettingsSection } from './SettingsModal';
import { WormPreview } from './WormPreview';
import { WormShopTab } from './WormShopTab';
import { WormStockMarketTab } from './WormStockMarketTab';

interface TitleOverlayProps {
  playerName: string;
  profileTitle: string;
  avatarId: ProfileAvatarId;
  skinId: string;
  unlockedSkins: string[];
  portfolio: WormPortfolio;
  walletCoins: number;
  dailyLogin: DailyLoginClaimResult | null;
  luckySpinState: LuckySpinState;
  dailyMissions: DailyMission[];
  rankStats: PlayerRankStats;
  mode: GameMode;
  controlMode: ControlMode;
  highScores: HighScores;
  localLeaderboard: LocalScoreRecord[];
  authReady: boolean;
  currentUser: User | null;
  globalLeaderboard: GlobalLeaderboardRecord[];
  globalRanks: GlobalRankRecord[];
  marketStocks: WormMarketStock[];
  marketTrades: WormMarketTrade[];
  lobbyMessages: LobbyChatMessage[];
  luckySpinWinners: LuckySpinWinnerRecord[];
  isSyncingGlobal: boolean;
  isSyncingRank: boolean;
  globalSyncMessage: string | null;
  globalError: string | null;
  rankError: string | null;
  marketError: string | null;
  chatError: string | null;
  adminConfig: AdminConfig;
  isAdminLoggedIn: boolean;
  pendingAdminCount?: number;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onSyncGlobal: () => void;
  onSyncRank: () => void;
  onSendChatMessage: (text: string) => Promise<void>;
  onDeleteChatMessage: (messageId: string) => Promise<void>;
  onSkinChange: (skinId: string) => void;
  onBuySkin: (skin: WormSkin) => void;
  onBuyStock: (stock: WormMarketStock, shares: number) => Promise<void>;
  onSellStock: (
    stock: WormMarketStock,
    shares: number
  ) => Promise<{ coinsReceived: number; feeCoins: number; sharesSold: number }>;
  onOpenLuckySpin: (tab?: 'daily' | 'bet') => void;
  onOpenTopUp: () => void;
  onOpenWithdraw: () => void;
  onOpenSettings: (section?: SettingsSection) => void;
  onOpenAdmin: () => void;
  onModeChange: (mode: GameMode) => void;
  onStartGame: () => void;
}

type SideTabId = 'rank' | 'chat' | 'shop' | 'market' | 'missions' | 'scores';

const CONTROL_MODE_LABEL: Record<ControlMode, string> = {
  auto: 'Otomatis',
  mouse: 'Mouse & Keyboard',
  joystick: 'Joystick Sentuh',
};

const MODE_SHORT_LABEL: Record<GameMode, string> = {
  battle: 'Battle AI',
  single: 'Single',
  ranked_battle: 'Rank Royale',
  ranked_single: 'Rank Single',
};

export function TitleOverlay({
  playerName,
  profileTitle,
  avatarId,
  skinId,
  unlockedSkins,
  portfolio,
  walletCoins,
  dailyLogin,
  luckySpinState,
  dailyMissions,
  rankStats,
  mode,
  controlMode,
  highScores,
  localLeaderboard,
  authReady,
  currentUser,
  globalLeaderboard,
  globalRanks,
  marketStocks,
  marketTrades,
  lobbyMessages,
  luckySpinWinners,
  isSyncingGlobal,
  isSyncingRank,
  globalSyncMessage,
  globalError,
  rankError,
  marketError,
  chatError,
  adminConfig,
  isAdminLoggedIn,
  pendingAdminCount = 0,
  onSignInGoogle,
  onSignOutGoogle,
  onSyncGlobal,
  onSyncRank,
  onSendChatMessage,
  onDeleteChatMessage,
  onSkinChange,
  onBuySkin,
  onBuyStock,
  onSellStock,
  onOpenLuckySpin,
  onOpenTopUp,
  onOpenWithdraw,
  onOpenSettings,
  onOpenAdmin,
  onModeChange,
  onStartGame,
}: TitleOverlayProps) {
  const [sideTab, setSideTab] = useState<SideTabId>('rank');
  const [lastSeenChatId, setLastSeenChatId] = useState<string | null>(null);
  const [scoreSubTab, setScoreSubTab] = useState<'global' | 'local'>('global');
  const [globalModeFilter, setGlobalModeFilter] = useState<GameMode>(mode);
  const [spinCooldownMs, setSpinCooldownMs] = useState(() =>
    getLuckySpinRemainingMs(luckySpinState)
  );
  const [weeklyGrandMs, setWeeklyGrandMs] = useState(() =>
    getLuckySpinWeeklyGrandRemainingMs(luckySpinState)
  );

  useEffect(() => {
    if (sideTab === 'chat' && lobbyMessages.length > 0) {
      setLastSeenChatId(lobbyMessages[lobbyMessages.length - 1].id);
    }
  }, [sideTab, lobbyMessages]);

  const unreadChatCount = (() => {
    if (sideTab === 'chat' || lobbyMessages.length === 0) return 0;
    if (!lastSeenChatId) return Math.min(9, lobbyMessages.length);
    const idx = lobbyMessages.findIndex((m) => m.id === lastSeenChatId);
    if (idx === -1) return Math.min(9, lobbyMessages.length);
    return Math.max(0, lobbyMessages.length - 1 - idx);
  })();

  useEffect(() => {
    setSpinCooldownMs(getLuckySpinRemainingMs(luckySpinState));
    setWeeklyGrandMs(getLuckySpinWeeklyGrandRemainingMs(luckySpinState));
    const timer = window.setInterval(() => {
      setSpinCooldownMs(getLuckySpinRemainingMs(luckySpinState));
      setWeeklyGrandMs(getLuckySpinWeeklyGrandRemainingMs(luckySpinState));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [luckySpinState]);

  const activeSkin = getSkinById(skinId);
  const rankInfo = getRankForRp(rankStats.rp);
  const levelInfo = getPlayerLevelInfo(rankStats.playerExp);

  // Unified quick-select skins: prioritize unlocked worms (including active), then top shop picks, up to 7
  const quickSkins = [
    ...WORM_SKINS.filter((s) => isSkinUnlocked(s.id, unlockedSkins, portfolio)),
    ...WORM_SKINS.filter((s) => !isSkinUnlocked(s.id, unlockedSkins, portfolio)),
  ]
    .filter((skin, index, arr) => arr.findIndex((s) => s.id === skin.id) === index)
    .slice(0, 7);

  const unlockedTotal = WORM_SKINS.filter((s) =>
    isSkinUnlocked(s.id, unlockedSkins, portfolio)
  ).length;
  const completedMissionsCount = dailyMissions.filter((m) => m.completed).length;
  const spinReady = spinCooldownMs <= 0;
  const weeklyGrandReady = weeklyGrandMs <= 0;

  const filteredGlobal = globalLeaderboard
    .filter((entry) => entry.mode === globalModeFilter)
    .slice(0, 12);

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-[#050811]/82 flex items-start lg:items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-6xl my-auto flex flex-col gap-3.5">
        {/* Unified Top Navigation Bar */}
        <header className="bg-[#0B1120]/95 border border-slate-700/70 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Brand + Pangkat Shortcut */}
          <div className="flex items-center gap-3">
            <svg
              viewBox="0 0 340 48"
              className="h-8 sm:h-9 w-auto shrink-0"
              role="img"
              aria-label="WORM ARENA"
            >
              <defs>
                <linearGradient id="wormTitleGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#10B981" />
                  <stop offset="55%" stopColor="#38BDF8" />
                  <stop offset="100%" stopColor="#FACC15" />
                </linearGradient>
              </defs>
              <path
                d="M6 34 C 14 14, 24 14, 30 28 C 35 38, 42 36, 46 22"
                fill="none"
                stroke="url(#wormTitleGrad)"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <circle cx="47" cy="20" r="4.5" fill="#10B981" />
              <circle cx="48.5" cy="19" r="1.4" fill="#FFFFFF" />
              <text
                x="62"
                y="34"
                fill="#F8FAFC"
                fontFamily="Outfit, sans-serif"
                fontWeight="800"
                fontSize="31"
                letterSpacing="1.2"
              >
                WORM ARENA
              </text>
            </svg>

            <button
              type="button"
              onClick={() => setSideTab('rank')}
              title="Lihat Pangkat & Global Rank"
              className={`hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${rankInfo.tier.bgClass} ${rankInfo.tier.borderClass} ${rankInfo.tier.textClass}`}
            >
              <RankInsignia tierId={rankInfo.tier.id} color={rankInfo.tier.color} size={16} />
              <span>{rankInfo.fullTitle}</span>
            </button>
          </div>

          {/* Right Toolbar: Unified Wallet + Utility Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Unified Wallet Control */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/95 border border-slate-800">
              <div className="flex items-center gap-1.5 px-2.5 h-8 text-xs font-bold text-amber-300 whitespace-nowrap">
                <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="font-mono-num">{walletCoins.toLocaleString('id-ID')}</span>
              </div>
              <button
                type="button"
                onClick={onOpenTopUp}
                aria-label="Top Up Koin Arena"
                className="flex items-center gap-1 h-8 px-2.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-xs font-bold text-amber-200 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Top Up</span>
              </button>
              <button
                type="button"
                onClick={onOpenWithdraw}
                aria-label="Tarik Koin Arena"
                className="flex items-center gap-1 h-8 px-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-bold text-emerald-200 transition-colors whitespace-nowrap cursor-pointer"
              >
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                <span>Tarik</span>
              </button>
            </div>

            <div className="hidden md:block h-6 w-px bg-slate-800" aria-hidden="true" />

            {/* Utility Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={!adminConfig.features.luckySpinEnabled}
                onClick={() => onOpenLuckySpin('daily')}
                title={
                  adminConfig.features.luckySpinEnabled
                    ? `Spin 1 Utama (${adminConfig.luckySpinCostCoins.toLocaleString('id-ID')} Koin · Grand Mingguan 1x/Minggu)`
                    : 'Lucky Spin dinonaktifkan Admin'
                }
                className={`flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  !adminConfig.features.luckySpinEnabled
                    ? 'bg-slate-950/60 border-slate-800 text-slate-500 cursor-not-allowed'
                    : spinReady
                      ? 'bg-amber-400/15 border-amber-400/65 text-amber-200 hover:bg-amber-400/25 cursor-pointer'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 cursor-pointer'
                }`}
              >
                <Disc3
                  className={`w-3.5 h-3.5 ${
                    !adminConfig.features.luckySpinEnabled
                      ? 'text-slate-600'
                      : spinReady
                        ? 'text-amber-400'
                        : 'text-slate-400'
                  }`}
                />
                <span>Spin 1 · {adminConfig.luckySpinCostCoins.toLocaleString('id-ID')}</span>
                {adminConfig.features.luckySpinEnabled && weeklyGrandReady && spinReady && (
                  <span className="font-mono-num text-[10px] font-extrabold text-amber-300">
                    · 1M
                  </span>
                )}
              </button>

              <button
                type="button"
                disabled={!adminConfig.features.luckySpinEnabled}
                onClick={() => onOpenLuckySpin('bet')}
                title={
                  adminConfig.features.luckySpinEnabled
                    ? 'Spin 2 Taruhan 50 / 100 Koin · Putar Berkali-kali Hadiah s.d 1.000+ Koin'
                    : 'Lucky Spin dinonaktifkan Admin'
                }
                className={`flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  !adminConfig.features.luckySpinEnabled
                    ? 'bg-slate-950/60 border-slate-800 text-slate-500 cursor-not-allowed'
                    : 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/25 cursor-pointer'
                }`}
              >
                <Flame
                  className={`w-3.5 h-3.5 ${
                    !adminConfig.features.luckySpinEnabled ? 'text-slate-600' : 'text-emerald-400'
                  }`}
                />
                <span>Spin 2 · 50/100</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenSettings('profile')}
                aria-label="Profil dan Pengaturan"
                className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-slate-300" />
                <span>Pengaturan</span>
              </button>

              <button
                type="button"
                onClick={onOpenAdmin}
                aria-label="Menu Admin Perusahaan"
                className={`flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isAdminLoggedIn
                    ? 'bg-emerald-500/18 hover:bg-emerald-500/28 border-emerald-400/65 text-emerald-200'
                    : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-400/50 text-sky-200'
                }`}
              >
                <ShieldCheck
                  className={`w-3.5 h-3.5 ${isAdminLoggedIn ? 'text-emerald-400' : 'text-sky-300'}`}
                />
                <span>
                  {isAdminLoggedIn
                    ? pendingAdminCount > 0
                      ? `Admin (${pendingAdminCount})`
                      : 'Admin Aktif'
                    : pendingAdminCount > 0
                      ? `Admin (${pendingAdminCount})`
                      : 'Admin'}
                </span>
              </button>
            </div>
          </div>
        </header>

        {/* Admin Announcement Strip */}
        {adminConfig.announcement.trim() && (
          <div className="rounded-xl border border-amber-400/40 bg-amber-500/12 px-4 py-2 flex items-center gap-2 text-xs text-amber-100">
            <Megaphone className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="font-medium leading-snug">{adminConfig.announcement}</span>
          </div>
        )}

        {/* Public Lucky Spin Winners Strip */}
        {adminConfig.features.luckySpinEnabled && (
          <div className="rounded-xl border border-slate-700/75 bg-[#0B1120]/95 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Crown className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-bold text-amber-200 shrink-0">Pemenang Spin Publik:</span>
              {luckySpinWinners.length === 0 ? (
                <span className="text-slate-400 truncate">
                  Putar Lucky Spin ({adminConfig.luckySpinCostCoins.toLocaleString('id-ID')} Koin) &amp; raih Hadiah Terbesar 1x/Minggu agar tampil di sini!
                </span>
              ) : (
                <div className="flex items-center gap-3 overflow-x-auto min-w-0">
                  {luckySpinWinners.slice(0, 3).map((win) => {
                    const skin = getSkinById(win.skinId);
                    return (
                      <span
                        key={win.id}
                        className="inline-flex items-center gap-1.5 text-slate-200 whitespace-nowrap shrink-0"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: skin.primary }}
                          aria-hidden="true"
                        />
                        <strong className="text-white">{win.playerName}</strong>
                        <span className={win.isWeeklyGrand ? 'text-amber-300 font-semibold' : 'text-emerald-300'}>
                          · {win.rewardTitle}
                        </span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onOpenLuckySpin('daily')}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-[11px] font-bold text-amber-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Disc3 className="w-3 h-3" />
                <span>Spin 1</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenLuckySpin('bet')}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/45 text-[11px] font-bold text-emerald-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Flame className="w-3 h-3" />
                <span>Spin 2</span>
              </button>
            </div>
          </div>
        )}

        {/* Main 2-Column Balanced Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* LEFT COLUMN: Play Setup */}
          <section className="lg:col-span-6 bg-[#0B1120]/95 border border-slate-700/70 rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              {/* 1. Player Identity Strip */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProfileAvatar
                      avatarId={avatarId}
                      primaryColor={activeSkin.primary}
                      secondaryColor={activeSkin.secondary}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-sm font-bold text-white truncate">
                          {playerName.trim() || 'Pemain'}
                        </span>
                        <span className={`font-mono-num text-xs font-extrabold shrink-0 ${levelInfo.tier.textClass}`}>
                          Lv.{levelInfo.level}
                        </span>
                        <span className="text-[11px] text-slate-400 truncate">· {profileTitle}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {CONTROL_MODE_LABEL[controlMode]} ·{' '}
                        {currentUser ? 'Google Tersambung' : 'Mode Offline'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenSettings('profile')}
                    className="h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Ubah Profil
                  </button>
                </div>

                {/* Slim EXP Progress */}
                <div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                    <span>{levelInfo.tier.title}</span>
                    <span className="font-mono-num text-slate-300">
                      EXP {levelInfo.expIntoLevel.toLocaleString('id-ID')} /{' '}
                      {levelInfo.expForNextLevel.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-transform duration-200 origin-left ${levelInfo.tier.barClass}`}
                      style={{ transform: `scaleX(${Math.max(0.03, levelInfo.progress)})` }}
                    />
                  </div>
                </div>
              </div>

              {/* 2. Arena Mode Selection (2x2 Grid) */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-slate-300">Mode Permainan</span>
                  <span className="text-[11px] text-amber-300/90 font-mono-num">
                    {adminConfig.features.rankedModesEnabled
                      ? `Rank: Koin ${adminConfig.rankedCoinRatePct}% · RP +${adminConfig.rankedRpBonusPct}%`
                      : 'Mode Rank Nonaktif'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onModeChange('battle');
                      setGlobalModeFilter('battle');
                    }}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      mode === 'battle'
                        ? 'bg-emerald-500/12 border-emerald-400/70 text-white'
                        : 'bg-slate-900/65 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <Swords
                      className={`w-4 h-4 shrink-0 ${
                        mode === 'battle' ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">Battle AI</div>
                      <div className="text-[11px] text-slate-400 truncate">16 AI · Skill AI · Koin 0.1%</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onModeChange('single');
                      setGlobalModeFilter('single');
                    }}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      mode === 'single'
                        ? 'bg-sky-500/12 border-sky-400/70 text-white'
                        : 'bg-slate-900/65 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <Shield
                      className={`w-4 h-4 shrink-0 ${
                        mode === 'single' ? 'text-sky-400' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">Single Player</div>
                      <div className="text-[11px] text-slate-400 truncate">Ranjau · Koin 0.1%</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={!adminConfig.features.rankedModesEnabled}
                    onClick={() => {
                      onModeChange('ranked_battle');
                      setGlobalModeFilter('ranked_battle');
                    }}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-colors ${
                      !adminConfig.features.rankedModesEnabled
                        ? 'bg-slate-950/60 border-slate-800/70 text-slate-500 opacity-60 cursor-not-allowed'
                        : mode === 'ranked_battle'
                          ? 'bg-amber-500/12 border-amber-400/75 text-white cursor-pointer'
                          : 'bg-slate-900/65 border-slate-800 text-slate-300 hover:border-slate-700 cursor-pointer'
                    }`}
                  >
                    <Flame
                      className={`w-4 h-4 shrink-0 ${
                        mode === 'ranked_battle' && adminConfig.features.rankedModesEnabled
                          ? 'text-amber-400'
                          : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">Rank Battle Royale</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {adminConfig.features.rankedModesEnabled
                          ? `20 AI + Zona · Koin ${adminConfig.rankedCoinRatePct}% · Kill ${adminConfig.rankedKillCoinRatePct}%`
                          : 'Nonaktif oleh Admin'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={!adminConfig.features.rankedModesEnabled}
                    onClick={() => {
                      onModeChange('ranked_single');
                      setGlobalModeFilter('ranked_single');
                    }}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-colors ${
                      !adminConfig.features.rankedModesEnabled
                        ? 'bg-slate-950/60 border-slate-800/70 text-slate-500 opacity-60 cursor-not-allowed'
                        : mode === 'ranked_single'
                          ? 'bg-rose-500/12 border-rose-400/75 text-white cursor-pointer'
                          : 'bg-slate-900/65 border-slate-800 text-slate-300 hover:border-slate-700 cursor-pointer'
                    }`}
                  >
                    <Zap
                      className={`w-4 h-4 shrink-0 ${
                        mode === 'ranked_single' && adminConfig.features.rankedModesEnabled
                          ? 'text-rose-400'
                          : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">Rank Single Player</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {adminConfig.features.rankedModesEnabled
                          ? `Ranjau Cepat · Koin ${adminConfig.rankedCoinRatePct}%`
                          : 'Nonaktif oleh Admin'}
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {/* 3. Active Worm Preview & Unified Quick-Select Row */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-300">
                    Cacing Aktif: <strong className="text-emerald-400">{activeSkin.name}</strong>
                  </span>
                  <span className="font-mono-num font-bold text-amber-300">
                    Power {activeSkin.ability.powerRank}/100
                  </span>
                </div>

                <WormPreview skinId={skinId} />

                <div className="flex items-center justify-between gap-2 text-[11px] px-1">
                  <span className="text-slate-300 truncate">
                    <strong className="text-amber-300">{activeSkin.ability.title}</strong> ·{' '}
                    {activeSkin.ability.summary}
                  </span>
                </div>

                {/* Single Unified Quick-Select Strip */}
                <div className="grid grid-cols-8 gap-1.5 pt-0.5">
                  {quickSkins.map((skin) => {
                    const unlocked = isSkinUnlocked(skin.id, unlockedSkins, portfolio);
                    const selected = skin.id === skinId;
                    return (
                      <button
                        key={skin.id}
                        type="button"
                        onClick={() => {
                          if (unlocked) {
                            onSkinChange(skin.id);
                          } else if (skin.tradable) {
                            setSideTab('market');
                          } else {
                            setSideTab('shop');
                          }
                        }}
                        title={
                          unlocked
                            ? `${skin.name} (Power ${skin.ability.powerRank})`
                            : `${skin.name} — Buka di Toko/Bursa`
                        }
                        aria-label={`Pilih cacing ${skin.name}`}
                        className={`flex items-center justify-center h-10 rounded-xl border transition-all cursor-pointer ${
                          selected
                            ? 'bg-slate-800 border-emerald-400 scale-[1.03]'
                            : unlocked
                              ? 'bg-slate-900/80 border-slate-700 hover:border-slate-500'
                              : 'bg-slate-950/60 border-slate-800 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <span
                          className="w-5.5 h-5.5 rounded-full border border-white/20 flex items-center justify-center"
                          style={{
                            background: `linear-gradient(135deg, ${skin.primary} 0%, ${skin.secondary} 100%)`,
                          }}
                        >
                          {!unlocked && <Lock className="w-2.5 h-2.5 text-white drop-shadow" />}
                        </span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setSideTab('shop')}
                    title={`Lihat semua ${WORM_SKINS.length} cacing di Toko`}
                    className="flex flex-col items-center justify-center h-10 rounded-xl border border-slate-700/80 bg-slate-900 hover:bg-slate-800 text-[10px] font-bold text-amber-300 transition-colors cursor-pointer"
                  >
                    <Grid className="w-3.5 h-3.5 mb-0.5" />
                    <span className="font-mono-num leading-none">
                      {unlockedTotal}/{WORM_SKINS.length}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* 4. Primary Play CTA */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={onStartGame}
                className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-display font-bold text-base tracking-wide flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
              >
                <Play className="w-5 h-5 fill-slate-950" />
                <span>Mulai Bermain</span>
              </button>
              <div className="text-center text-[11px] text-slate-400">
                Arah: Mouse / Joystick · Boost: Spasi / Klik · Jeda: Esc
              </div>
            </div>
          </section>

          {/* RIGHT COLUMN: Feature Hub (Rank, Chat, Toko, Bursa, Misi, Skor) */}
          <section className="lg:col-span-6 bg-[#0B1120]/95 border border-slate-700/70 rounded-2xl p-5 flex flex-col gap-3.5 min-h-[520px]">
            {/* Clean 6-Tab Switcher */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 p-1 bg-slate-900/90 border border-slate-800 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setSideTab('rank')}
                className={`flex items-center justify-center gap-1 h-9 px-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  sideTab === 'rank'
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Award className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>Rank</span>
              </button>

              <button
                type="button"
                onClick={() => setSideTab('chat')}
                className={`flex items-center justify-center gap-1 h-9 px-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  sideTab === 'chat'
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Chat</span>
                {unreadChatCount > 0 && (
                  <span className="font-mono-num text-[10px] text-emerald-300">
                    ({unreadChatCount})
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setSideTab('shop')}
                className={`flex items-center justify-center gap-1 h-9 px-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  sideTab === 'shop'
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Toko</span>
              </button>

              <button
                type="button"
                onClick={() => setSideTab('market')}
                className={`flex items-center justify-center gap-1 h-9 px-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  sideTab === 'market'
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Bursa</span>
              </button>

              <button
                type="button"
                onClick={() => setSideTab('missions')}
                className={`flex items-center justify-center gap-1 h-9 px-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  sideTab === 'missions'
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Target className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>Misi</span>
                <span className="font-mono-num text-[10px] text-emerald-400">
                  {completedMissionsCount}/{dailyMissions.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSideTab('scores')}
                className={`flex items-center justify-center gap-1 h-9 px-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  sideTab === 'scores'
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Skor</span>
              </button>
            </div>

            {/* Active Tab Content */}
            <div className="flex-1 flex flex-col min-h-0">
              {sideTab === 'rank' && (
                <RankTab
                  playerName={playerName}
                  rankStats={rankStats}
                  authReady={authReady}
                  currentUser={currentUser}
                  globalRanks={globalRanks}
                  isSyncingRank={isSyncingRank}
                  rankError={rankError}
                  onSignInGoogle={onSignInGoogle}
                  onSyncRank={onSyncRank}
                />
              )}

              {sideTab === 'chat' && (
                <LobbyChatTab
                  messages={lobbyMessages}
                  authReady={authReady}
                  currentUser={currentUser}
                  chatError={chatError}
                  onSignInGoogle={onSignInGoogle}
                  onSendMessage={onSendChatMessage}
                  onDeleteMessage={onDeleteChatMessage}
                />
              )}

              {sideTab === 'shop' && (
                <WormShopTab
                  walletCoins={walletCoins}
                  activeSkinId={skinId}
                  unlockedSkins={unlockedSkins}
                  portfolio={portfolio}
                  onBuySkin={onBuySkin}
                  onEquipSkin={onSkinChange}
                  onOpenMissions={() => setSideTab('missions')}
                  onOpenLuckySpin={onOpenLuckySpin}
                  onOpenMarket={() => setSideTab('market')}
                  onOpenTopUp={onOpenTopUp}
                />
              )}

              {sideTab === 'market' && (
                <WormStockMarketTab
                  walletCoins={walletCoins}
                  activeSkinId={skinId}
                  portfolio={portfolio}
                  marketStocks={marketStocks}
                  marketTrades={marketTrades}
                  authReady={authReady}
                  currentUser={currentUser}
                  marketError={marketError}
                  adminConfig={adminConfig}
                  onSignInGoogle={onSignInGoogle}
                  onBuyStock={onBuyStock}
                  onSellStock={onSellStock}
                  onEquipSkin={onSkinChange}
                  onOpenTopUp={onOpenTopUp}
                  onOpenWithdraw={onOpenWithdraw}
                />
              )}

              {sideTab === 'missions' && (
                <div className="flex-1 flex flex-col gap-3 min-h-0">
                  {dailyLogin && (
                    <div className="rounded-xl border border-amber-500/30 bg-slate-900/80 p-3">
                      <div className="flex items-center justify-between gap-2 text-xs mb-2">
                        <span className="flex items-center gap-1.5 font-bold text-amber-300">
                          <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>Login Harian</span>
                        </span>
                        <span className="font-mono-num text-[11px] text-slate-300">
                          Hari ke-{dailyLogin.streak}/7 · Terklaim
                        </span>
                      </div>
                      <div className="grid grid-cols-7 gap-1">
                        {DAILY_LOGIN_REWARDS.map((coinsAmount, idx) => {
                          const dayNum = idx + 1;
                          const isClaimedDay = dayNum <= dailyLogin.streak;
                          const isToday = dayNum === dailyLogin.streak;
                          return (
                            <div
                              key={dayNum}
                              className={`rounded-lg border px-1 py-1.5 text-center ${
                                isToday
                                  ? 'bg-amber-500/18 border-amber-400/70 text-amber-200'
                                  : isClaimedDay
                                    ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-300'
                                    : 'bg-slate-950/60 border-slate-800 text-slate-400'
                              }`}
                            >
                              <div className="text-[10px] font-semibold">H{dayNum}</div>
                              <div className="font-mono-num text-[10px] font-bold mt-0.5">
                                +{coinsAmount}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Selesaikan target dalam 1 sesi main</span>
                    <span className="text-emerald-400 font-semibold">Reset Harian</span>
                  </div>

                  <div className="flex-1 max-h-[300px] overflow-y-auto divide-y divide-slate-800/80 border border-slate-800 rounded-xl bg-slate-900/60">
                    {dailyMissions.map((mission) => {
                      const bestProgress = mission.completed
                        ? mission.target
                        : Math.min(mission.target, mission.bestSessionProgress);
                      const pct = Math.max(0.03, Math.min(1, bestProgress / mission.target));
                      const rewardSkin = mission.reward.skinId
                        ? getSkinById(mission.reward.skinId)
                        : null;

                      return (
                        <div
                          key={mission.id}
                          className={`p-3.5 transition-colors ${
                            mission.completed ? 'bg-emerald-500/8' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                {mission.completed ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                ) : (
                                  <Target className="w-4 h-4 text-sky-400 shrink-0" />
                                )}
                                <span className="text-sm font-bold text-white truncate">
                                  {mission.title}
                                </span>
                              </div>
                              <p className="text-xs text-slate-300 mt-0.5">{mission.description}</p>
                            </div>
                            <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                              {mission.modeHint === 'battle' ? 'Battle / Royale' : 'Semua Mode'}
                            </span>
                          </div>

                          <div className="mt-2.5">
                            <div className="flex items-center justify-between text-[11px] mb-1">
                              <span className="text-slate-400">
                                {mission.completed ? 'Selesai · Hadiah Diterima' : 'Terbaik sesi ini'}
                              </span>
                              <span
                                className={`font-mono-num font-bold ${
                                  mission.completed ? 'text-emerald-400' : 'text-slate-200'
                                }`}
                              >
                                {formatMissionProgressValue(mission.metric, bestProgress)} /{' '}
                                {formatMissionProgressValue(mission.metric, mission.target)}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full transition-transform duration-200 origin-left ${
                                  mission.completed ? 'bg-emerald-400' : 'bg-sky-400'
                                }`}
                                style={{ transform: `scaleX(${mission.completed ? 1 : pct})` }}
                              />
                            </div>
                          </div>

                          <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-slate-400">Hadiah</span>
                            <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                              {rewardSkin && (
                                <span
                                  className="w-3 h-3 rounded-full border border-white/30 shrink-0"
                                  style={{
                                    background: `linear-gradient(135deg, ${rewardSkin.primary} 0%, ${rewardSkin.secondary} 100%)`,
                                  }}
                                  aria-hidden="true"
                                />
                              )}
                              <span>{formatMissionRewardText(mission)}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {sideTab === 'scores' && (
                <div className="flex-1 flex flex-col gap-3 min-h-0">
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setScoreSubTab('global')}
                      className={`h-8 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        scoreSubTab === 'global'
                          ? 'bg-slate-700 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5 text-sky-400" />
                      <span>Skor Global</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScoreSubTab('local')}
                      className={`h-8 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        scoreSubTab === 'local'
                          ? 'bg-slate-700 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Trophy className="w-3.5 h-3.5 text-amber-400" />
                      <span>Catatan Lokal</span>
                    </button>
                  </div>

                  {scoreSubTab === 'global' ? (
                    <div className="flex-1 flex flex-col gap-2.5 min-h-0">
                      <div className="grid grid-cols-4 gap-1 p-1 bg-slate-900/80 border border-slate-800 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setGlobalModeFilter('battle')}
                          className={`h-8 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            globalModeFilter === 'battle'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Battle AI
                        </button>
                        <button
                          type="button"
                          onClick={() => setGlobalModeFilter('single')}
                          className={`h-8 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            globalModeFilter === 'single'
                              ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Single
                        </button>
                        <button
                          type="button"
                          onClick={() => setGlobalModeFilter('ranked_battle')}
                          className={`h-8 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            globalModeFilter === 'ranked_battle'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Rank Royale
                        </button>
                        <button
                          type="button"
                          onClick={() => setGlobalModeFilter('ranked_single')}
                          className={`h-8 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            globalModeFilter === 'ranked_single'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Rank Single
                        </button>
                      </div>

                      {!authReady ? (
                        <div className="flex-1 flex items-center justify-center bg-slate-900/60 border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
                          Menghubungkan ke server peringkat global...
                        </div>
                      ) : (
                        <div className="flex-1 flex flex-col gap-2 min-h-0">
                          {!currentUser ? (
                            <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 px-3 py-2 flex items-center justify-between gap-2.5">
                              <p className="text-[11px] text-slate-200 leading-snug">
                                Masuk Google untuk menyinkronkan rekor skormu ke papan global.
                              </p>
                              <button
                                type="button"
                                onClick={onSignInGoogle}
                                className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs shrink-0 whitespace-nowrap cursor-pointer"
                              >
                                <LogIn className="w-3.5 h-3.5" />
                                <span>Masuk</span>
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2 bg-slate-900/80 border border-slate-800 rounded-xl px-3 py-2">
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate">
                                  {currentUser.displayName || playerName}
                                </div>
                                <div className="text-[10px] text-emerald-400">Tersinkron Real-Time</div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={onSyncGlobal}
                                  disabled={isSyncingGlobal}
                                  title="Sinkronkan skor lokal ke global"
                                  className="flex items-center gap-1 h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 disabled:opacity-60 cursor-pointer"
                                >
                                  <RefreshCw
                                    className={`w-3.5 h-3.5 text-sky-400 ${
                                      isSyncingGlobal ? 'animate-spin' : ''
                                    }`}
                                  />
                                  <span>Sinkron</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={onSignOutGoogle}
                                  title="Keluar akun Google"
                                  aria-label="Keluar akun Google"
                                  className="flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 cursor-pointer"
                                >
                                  <LogOut className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}

                          {globalSyncMessage && !globalError && (
                            <div className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-1.5">
                              {globalSyncMessage}
                            </div>
                          )}
                          {globalError && (
                            <div className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-1.5">
                              {globalError}
                            </div>
                          )}

                          {filteredGlobal.length === 0 ? (
                            <div className="flex-1 flex items-center justify-center bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 text-center text-xs text-slate-400">
                              Belum ada skor di mode ini. Mainkan satu pertandingan atau masuk untuk menyinkronkan!
                            </div>
                          ) : (
                            <div className="flex-1 max-h-[270px] overflow-y-auto divide-y divide-slate-800/80 border border-slate-800/80 rounded-xl bg-slate-900/50">
                              {filteredGlobal.map((item, idx) => {
                                const skin = getSkinById(item.skinId);
                                const isMe = Boolean(currentUser && item.userId === currentUser.uid);
                                return (
                                  <div
                                    key={item.id}
                                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs ${
                                      isMe ? 'bg-emerald-500/12' : ''
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <span className="font-mono-num w-5 text-slate-400 font-semibold shrink-0">
                                        {idx === 0 ? (
                                          <Crown className="w-3.5 h-3.5 text-amber-400 inline" />
                                        ) : (
                                          `${idx + 1}.`
                                        )}
                                      </span>
                                      <span
                                        className="w-2.5 h-2.5 rounded-full shrink-0"
                                        style={{ backgroundColor: skin.primary }}
                                        aria-hidden="true"
                                      />
                                      <div className="min-w-0">
                                        <div
                                          className={`font-semibold truncate ${
                                            isMe ? 'text-emerald-300' : 'text-slate-100'
                                          }`}
                                        >
                                          {item.playerName}
                                          {isMe ? ' (Kamu)' : ''}
                                        </div>
                                        <div className="text-[11px] text-slate-400">
                                          Lv.{item.level} · Pjg {item.length}
                                          {isBattleLikeMode(item.mode) ? ` · ${item.kills} Elim` : ''}
                                        </div>
                                      </div>
                                    </div>
                                    <div className="font-mono-num font-bold text-slate-100 shrink-0">
                                      {item.score.toLocaleString('id-ID')}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col gap-3 min-h-0">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5">
                          <div className="text-[10px] font-medium text-slate-400">Battle AI</div>
                          <div className="font-mono-num text-sm font-bold text-emerald-400 mt-0.5">
                            {highScores.battle.toLocaleString('id-ID')}
                          </div>
                        </div>
                        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5">
                          <div className="text-[10px] font-medium text-slate-400">Single</div>
                          <div className="font-mono-num text-sm font-bold text-sky-400 mt-0.5">
                            {highScores.single.toLocaleString('id-ID')}
                          </div>
                        </div>
                        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5">
                          <div className="text-[10px] font-medium text-slate-400">Rank Royale</div>
                          <div className="font-mono-num text-sm font-bold text-amber-400 mt-0.5">
                            {highScores.ranked_battle.toLocaleString('id-ID')}
                          </div>
                        </div>
                        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5">
                          <div className="text-[10px] font-medium text-slate-400">Rank Single</div>
                          <div className="font-mono-num text-sm font-bold text-rose-400 mt-0.5">
                            {highScores.ranked_single.toLocaleString('id-ID')}
                          </div>
                        </div>
                      </div>

                      <div className="flex-1 flex flex-col min-h-0">
                        <div className="text-xs font-semibold text-slate-300 mb-2">
                          Riwayat Skor Lokal (Top 6)
                        </div>

                        {localLeaderboard.length === 0 ? (
                          <div className="flex-1 flex items-center justify-center bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 text-center text-xs text-slate-400">
                            Belum ada catatan skor. Selesaikan satu pertandingan untuk mencatat peringkatmu.
                          </div>
                        ) : (
                          <div className="flex-1 max-h-[250px] overflow-y-auto divide-y divide-slate-800/80 border border-slate-800/80 rounded-xl bg-slate-900/50">
                            {localLeaderboard.slice(0, 6).map((item, idx) => {
                              const skin = getSkinById(item.skinId);
                              return (
                                <div
                                  key={item.id}
                                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="font-mono-num w-4 text-slate-400 font-semibold shrink-0">
                                      {idx === 0 ? (
                                        <Crown className="w-3.5 h-3.5 text-amber-400 inline" />
                                      ) : (
                                        `${idx + 1}.`
                                      )}
                                    </span>
                                    <span
                                      className="w-2.5 h-2.5 rounded-full shrink-0"
                                      style={{ backgroundColor: skin.primary }}
                                      aria-hidden="true"
                                    />
                                    <div className="min-w-0">
                                      <div className="font-semibold text-slate-100 truncate">
                                        {item.playerName}
                                      </div>
                                      <div className="text-[11px] text-slate-400">
                                        {MODE_SHORT_LABEL[item.mode]} · Lv.{item.level} · Pjg{' '}
                                        {item.length}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="font-mono-num font-bold text-slate-100 shrink-0">
                                    {item.score.toLocaleString('id-ID')}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
