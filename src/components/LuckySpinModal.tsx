import { User } from 'firebase/auth';
import {
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Disc3,
  Flame,
  LogIn,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import { getSkinById } from '../game/skins';
import {
  BET_SPIN_SEGMENTS,
  BET_SPIN_STAKES,
  executeBetSpin,
  executeLuckySpin,
  getLuckySpinRemainingMs,
  getLuckySpinWeeklyGrandRemainingMs,
  LUCKY_SPIN_SEGMENTS,
} from '../game/storage';
import {
  BetSpinOddsConfig,
  BetSpinResult,
  BetSpinStake,
  LuckySpinResult,
  LuckySpinState,
  LuckySpinWinnerRecord,
} from '../game/types';
import { ProfileAvatar } from './ProfileAvatar';

export type LuckySpinTabId = 'daily' | 'bet';

interface LuckySpinModalProps {
  initialTab?: LuckySpinTabId;
  walletCoins: number;
  luckySpinState: LuckySpinState;
  spinCostCoins: number;
  betSpinOdds: BetSpinOddsConfig;
  currentUser: User | null;
  luckySpinWinners: LuckySpinWinnerRecord[];
  onSignInGoogle: () => void;
  onSpinStarted: (coinsAfterSpend: number) => void;
  onSpinSettled: (result?: LuckySpinResult) => void;
  onBetSpinSettled: (result: BetSpinResult) => void;
  onEquipSkin: (skinId: string) => void;
  onClose: () => void;
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatWeeklyCountdown(ms: number): string {
  const totalHours = Math.max(1, Math.ceil(ms / (60 * 60 * 1000)));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}h ${hours}j`;
  return `${hours}j`;
}

function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 45) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}j lalu`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay}h lalu`;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDegFromTop: number) {
  const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSlicePath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export function LuckySpinModal({
  initialTab = 'daily',
  walletCoins,
  luckySpinState,
  spinCostCoins,
  betSpinOdds,
  currentUser,
  luckySpinWinners,
  onSignInGoogle,
  onSpinStarted,
  onSpinSettled,
  onBetSpinSettled,
  onEquipSkin,
  onClose,
}: LuckySpinModalProps) {
  const [activeTab, setActiveTab] = useState<LuckySpinTabId>(initialTab);
  const [remainingMs, setRemainingMs] = useState(() =>
    getLuckySpinRemainingMs(luckySpinState)
  );
  const [weeklyGrandMs, setWeeklyGrandMs] = useState(() =>
    getLuckySpinWeeklyGrandRemainingMs(luckySpinState)
  );

  // Spin 1 state
  const [rotationDeg, setRotationDeg] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [result, setResult] = useState<LuckySpinResult | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const pendingResultRef = useRef<LuckySpinResult | null>(null);

  // Spin 2 (Bet 50 / 100 Coins, repeatable) state
  const [betStake, setBetStake] = useState<BetSpinStake>(50);
  const [betRotationDeg, setBetRotationDeg] = useState(0);
  const [isBetSpinning, setIsBetSpinning] = useState(false);
  const [betResult, setBetResult] = useState<BetSpinResult | null>(null);
  const [betTotalSpins, setBetTotalSpins] = useState(0);
  const betSettleTimerRef = useRef<number | null>(null);
  const pendingBetResultRef = useRef<BetSpinResult | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setRemainingMs(getLuckySpinRemainingMs(luckySpinState));
    setWeeklyGrandMs(getLuckySpinWeeklyGrandRemainingMs(luckySpinState));
    const timer = window.setInterval(() => {
      setRemainingMs(getLuckySpinRemainingMs(luckySpinState));
      setWeeklyGrandMs(getLuckySpinWeeklyGrandRemainingMs(luckySpinState));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [luckySpinState]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      if (pendingResultRef.current) {
        const pending = pendingResultRef.current;
        pendingResultRef.current = null;
        onSpinSettled(pending);
      }
      if (betSettleTimerRef.current !== null) {
        window.clearTimeout(betSettleTimerRef.current);
      }
      if (pendingBetResultRef.current) {
        const pendingBet = pendingBetResultRef.current;
        pendingBetResultRef.current = null;
        onBetSpinSettled(pendingBet);
      }
    };
  }, [onBetSpinSettled, onSpinSettled]);

  const anySpinning = isSpinning || isBetSpinning;

  // Spin 1 logic
  const sliceAngle = 360 / LUCKY_SPIN_SEGMENTS.length;
  const onCooldown = remainingMs > 0;
  const weeklyGrandReady = weeklyGrandMs <= 0;
  const canAfford = walletCoins >= spinCostCoins;
  const canSpin = !anySpinning && !onCooldown && canAfford;

  const handleSpin = () => {
    if (!canSpin) return;
    soundEngine.unlock();
    soundEngine.playBoostStart();

    const spinResult = executeLuckySpin(spinCostCoins);
    if (!spinResult) return;

    pendingResultRef.current = spinResult;
    setIsSpinning(true);
    setResult(null);
    onSpinStarted(Math.max(0, walletCoins - spinResult.costPaid));

    const jitter = (Math.random() - 0.5) * (sliceAngle * 0.45);
    const targetMod = (360 - spinResult.segmentIndex * sliceAngle + jitter + 360) % 360;
    const baseFullSpins = Math.ceil(rotationDeg / 360) * 360 + 360 * 6;
    setRotationDeg(baseFullSpins + targetMod);

    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      const settled = pendingResultRef.current ?? spinResult;
      pendingResultRef.current = null;
      setIsSpinning(false);
      setResult(settled);
      setRemainingMs(getLuckySpinRemainingMs({ ...luckySpinState, lastSpinAt: Date.now() }));
      if (settled.isWeeklyGrand) {
        setWeeklyGrandMs(
          getLuckySpinWeeklyGrandRemainingMs({
            ...luckySpinState,
            lastGrandWinAt: Date.now(),
          })
        );
      }
      soundEngine.playMissionComplete();
      onSpinSettled(settled);
    }, 4200);
  };

  // Spin 2 logic
  const betSliceAngle = 360 / BET_SPIN_SEGMENTS.length;
  const betMultiplier = betStake === 100 ? 2 : 1;
  const canAffordBet = walletCoins >= betStake;
  const canBetSpin = !anySpinning && canAffordBet;

  const totalOddsWeight = BET_SPIN_SEGMENTS.reduce(
    (sum, seg) => sum + Math.max(0, betSpinOdds[seg.key] ?? 0),
    0
  );

  const handleBetSpin = () => {
    if (!canBetSpin) return;
    soundEngine.unlock();
    soundEngine.playBoostStart();

    const spinRes = executeBetSpin(betStake, betSpinOdds);
    if (!spinRes) return;

    pendingBetResultRef.current = spinRes;
    setIsBetSpinning(true);
    setBetResult(null);
    onSpinStarted(Math.max(0, walletCoins - spinRes.stakePaid));

    const jitter = (Math.random() - 0.5) * (betSliceAngle * 0.42);
    const targetMod = (360 - spinRes.segmentIndex * betSliceAngle + jitter + 360) % 360;
    const baseFullSpins = Math.ceil(betRotationDeg / 360) * 360 + 360 * 5;
    setBetRotationDeg(baseFullSpins + targetMod);

    betSettleTimerRef.current = window.setTimeout(() => {
      betSettleTimerRef.current = null;
      const settled = pendingBetResultRef.current ?? spinRes;
      pendingBetResultRef.current = null;
      setIsBetSpinning(false);
      setBetResult(settled);
      setBetTotalSpins((n) => n + 1);
      soundEngine.playMissionComplete();
      onBetSpinSettled(settled);
    }, 2600);
  };

  const wonSkin = result?.unlockedSkinId ? getSkinById(result.unlockedSkinId) : null;

  return (
    <div
      className="fixed inset-0 z-40 overflow-y-auto bg-[#050811]/82 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lucky-spin-title"
    >
      <div className="w-full max-w-lg my-auto bg-[#0B1120] border border-slate-700/80 rounded-2xl p-5 sm:p-6 animate-modal-enter">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="lucky-spin-title"
              className="font-display text-xl sm:text-2xl font-bold text-white flex items-center gap-2"
            >
              <Disc3 className="w-5 h-5 text-amber-400 shrink-0" />
              <span>Lucky Spin Arena</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {activeTab === 'daily'
                ? 'Spin Utama · Hadiah Terbesar 1x/Minggu & Skin Eksklusif'
                : 'Spin ke-2 Taruhan 50 / 100 Koin · Putar berkali-kali tanpa jeda'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label="Tutup Lucky Spin"
            className="flex items-center justify-center w-10 h-10 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2-Spin Mode Tabs */}
        <div className="mt-3.5 grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
          <button
            type="button"
            disabled={anySpinning}
            onClick={() => {
              soundEngine.playUiClick();
              setActiveTab('daily');
            }}
            className={`h-9 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              activeTab === 'daily'
                ? 'bg-slate-800 text-amber-300 border border-slate-700'
                : 'text-slate-400 hover:text-slate-200 cursor-pointer'
            } ${anySpinning ? 'opacity-60 cursor-not-allowed' : ''}`}
          >
            <Crown className="w-3.5 h-3.5 shrink-0" />
            <span>Spin 1 · Utama</span>
          </button>

          <button
            type="button"
            disabled={anySpinning}
            onClick={() => {
              soundEngine.playUiClick();
              setActiveTab('bet');
            }}
            className={`h-9 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              activeTab === 'bet'
                ? 'bg-slate-800 text-emerald-300 border border-slate-700'
                : 'text-slate-400 hover:text-slate-200 cursor-pointer'
            } ${anySpinning ? 'opacity-60 cursor-not-allowed' : ''}`}
          >
            <Flame className="w-3.5 h-3.5 shrink-0" />
            <span>Spin 2 · Taruhan 50/100</span>
          </button>
        </div>

        {activeTab === 'daily' ? (
          <>
            {/* Balance, Cost & Weekly Grand Status */}
            <div className="mt-3.5 space-y-2">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-900/90 border border-slate-800 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-1.5 text-slate-300">
                  <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Koin Kamu:</span>
                  <span className="font-mono-num font-bold text-amber-300">
                    {walletCoins.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="font-mono-num text-slate-300">
                  Harga Spin:{' '}
                  <span className="font-bold text-white">
                    {spinCostCoins.toLocaleString('id-ID')}
                  </span>{' '}
                  Koin
                </div>
              </div>

              <div
                className={`rounded-xl border px-3.5 py-2 flex items-center justify-between gap-2 text-xs ${
                  weeklyGrandReady
                    ? 'border-amber-400/50 bg-amber-500/12 text-amber-200'
                    : 'border-slate-800 bg-slate-900/70 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Crown
                    className={`w-4 h-4 shrink-0 ${
                      weeklyGrandReady ? 'text-amber-300' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate font-semibold">
                    {weeklyGrandReady
                      ? 'Hadiah Terbesar Mingguan Aktif: Astral Sovereign OP + 300 Koin / +1.500 Koin'
                      : 'Hadiah Terbesar 1x/Minggu sudah diklaim minggu ini'}
                  </span>
                </div>
                <span className="font-mono-num text-[11px] font-bold shrink-0">
                  {weeklyGrandReady ? 'SIAP' : `Lagi ${formatWeeklyCountdown(weeklyGrandMs)}`}
                </span>
              </div>
            </div>

            {/* Wheel 1 Arena */}
            <div className="relative mt-4 flex flex-col items-center">
              <div className="relative z-10 -mb-3 flex flex-col items-center" aria-hidden="true">
                <svg width="28" height="24" viewBox="0 0 28 24">
                  <polygon
                    points="14,22 2,2 26,2"
                    fill="#FACC15"
                    stroke="#0B1120"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <div className="relative w-[240px] h-[240px] sm:w-[264px] sm:h-[264px]">
                <svg
                  viewBox="0 0 320 320"
                  className="w-full h-full drop-shadow-[0_8px_24px_rgba(0,0,0,0.55)]"
                  style={{
                    transform: `rotate(${rotationDeg}deg)`,
                    transition: isSpinning
                      ? 'transform 4.2s cubic-bezier(0.12, 0.85, 0.18, 1)'
                      : 'none',
                  }}
                  role="img"
                  aria-label="Roda hadiah Lucky Spin Utama"
                >
                  <circle cx="160" cy="160" r="156" fill="#0F172A" stroke="#334155" strokeWidth="4" />

                  {LUCKY_SPIN_SEGMENTS.map((seg, idx) => {
                    const startAngle = idx * sliceAngle - sliceAngle / 2;
                    const endAngle = startAngle + sliceAngle;
                    const midAngle = idx * sliceAngle;
                    const pathD = describeSlicePath(160, 160, 146, startAngle, endAngle);
                    const labelPos = polarToCartesian(160, 160, 102, midAngle);

                    return (
                      <g key={seg.id}>
                        <path
                          d={pathD}
                          fill={seg.color}
                          stroke="#0B1120"
                          strokeWidth="2.5"
                        />
                        <text
                          x={labelPos.x}
                          y={labelPos.y}
                          fill="#F8FAFC"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="700"
                          fontSize="12.5"
                          textAnchor="middle"
                          dominantBaseline="middle"
                          transform={`rotate(${midAngle}, ${labelPos.x}, ${labelPos.y})`}
                        >
                          {seg.shortLabel}
                        </text>
                      </g>
                    );
                  })}

                  <circle cx="160" cy="160" r="32" fill="#0B1120" stroke="#FACC15" strokeWidth="3.5" />
                  <circle cx="160" cy="160" r="12" fill="#FACC15" />
                </svg>
              </div>
            </div>

            {/* Spin 1 Reward Result Display */}
            {result && (
              <div
                className={`mt-4 rounded-xl border p-3.5 animate-modal-enter ${
                  result.isWeeklyGrand
                    ? 'border-amber-400/70 bg-amber-500/12'
                    : 'border-emerald-500/50 bg-emerald-500/10'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {result.isWeeklyGrand ? (
                      <Crown className="w-5 h-5 text-amber-300 shrink-0" />
                    ) : wonSkin ? (
                      <Sparkles className="w-5 h-5 text-amber-300 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-bold ${
                          result.isWeeklyGrand ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        {result.isWeeklyGrand
                          ? 'Hadiah Terbesar Mingguan Khusus Spin!'
                          : 'Selamat! Kamu Mendapatkan'}
                      </div>
                      <div className="text-sm font-bold text-white truncate">
                        {wonSkin
                          ? `${wonSkin.name}${result.coinsWon > 0 ? ` + ${result.coinsWon.toLocaleString('id-ID')} Koin` : ''}`
                          : `+${result.coinsWon.toLocaleString('id-ID')} Koin Ekstra`}
                      </div>
                    </div>
                  </div>

                  {wonSkin && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onEquipSkin(wonSkin.id);
                        onClose();
                      }}
                      className="h-9 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Pakai Skin
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Spin 1 Action */}
            <div className="mt-4 space-y-2">
              <button
                type="button"
                disabled={!canSpin}
                onClick={handleSpin}
                className={`w-full h-12 rounded-xl font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  canSpin
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                    : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                }`}
              >
                {isSpinning ? (
                  <span>Memutar Roda Keberuntungan...</span>
                ) : onCooldown ? (
                  <>
                    <Clock className="w-4 h-4 text-sky-400" />
                    <span className="font-mono-num">
                      Tersedia dalam {formatCountdown(remainingMs)}
                    </span>
                  </>
                ) : !canAfford ? (
                  <span>Koin Kurang ({spinCostCoins.toLocaleString('id-ID')} Koin Dibutuhkan)</span>
                ) : (
                  <>
                    <Disc3 className="w-5 h-5" />
                    <span>
                      Putar Sekarang · {spinCostCoins.toLocaleString('id-ID')} Koin
                    </span>
                  </>
                )}
              </button>

              {luckySpinState.lastRewardLabel && !result && !isSpinning && (
                <div className="text-center text-[11px] text-slate-400">
                  Hadiah terakhirmu:{' '}
                  <span className="text-slate-200 font-medium">{luckySpinState.lastRewardLabel}</span>
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            {/* Spin 2: Wallet & Stake Picker (50 / 100 Coins, Unlimited Spins) */}
            <div className="mt-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-900/90 border border-slate-800 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-1.5 text-slate-300">
                  <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Koin Kamu:</span>
                  <span className="font-mono-num font-bold text-amber-300">
                    {walletCoins.toLocaleString('id-ID')}
                  </span>
                </div>
                <span className="text-[11px] font-bold text-emerald-300">
                  Bisa Putar Berkali-kali{betTotalSpins > 0 ? ` · ${betTotalSpins}x` : ''}
                </span>
              </div>

              {/* 50 / 100 Coin Stake Switcher */}
              <div className="grid grid-cols-2 gap-2">
                {BET_SPIN_STAKES.map((stakeOpt) => {
                  const selected = betStake === stakeOpt;
                  const mult = stakeOpt === 100 ? 2 : 1;
                  return (
                    <button
                      key={stakeOpt}
                      type="button"
                      disabled={isBetSpinning}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setBetStake(stakeOpt);
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        selected
                          ? stakeOpt === 100
                            ? 'bg-amber-500/15 border-amber-400/75 text-white'
                            : 'bg-emerald-500/15 border-emerald-400/75 text-white'
                          : 'bg-slate-900/75 border-slate-800 text-slate-300 hover:border-slate-700 cursor-pointer'
                      } ${isBetSpinning ? 'opacity-65 cursor-not-allowed' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono-num text-xs font-extrabold">
                          Taruhan {stakeOpt} Koin
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                            stakeOpt === 100
                              ? 'bg-amber-400/20 text-amber-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {mult}x
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono-num mt-0.5">
                        Hadiah {(25 * mult).toLocaleString('id-ID')} –{' '}
                        {(1000 * mult).toLocaleString('id-ID')} Koin
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Wheel 2 (7 Prize Tiers: 25, 50, 200, 300, 400, 500, 1000 * multiplier) */}
            <div className="relative mt-4 flex flex-col items-center">
              <div className="relative z-10 -mb-3 flex flex-col items-center" aria-hidden="true">
                <svg width="28" height="24" viewBox="0 0 28 24">
                  <polygon
                    points="14,22 2,2 26,2"
                    fill="#34D399"
                    stroke="#0B1120"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <div className="relative w-[240px] h-[240px] sm:w-[264px] sm:h-[264px]">
                <svg
                  viewBox="0 0 320 320"
                  className="w-full h-full drop-shadow-[0_8px_24px_rgba(0,0,0,0.55)]"
                  style={{
                    transform: `rotate(${betRotationDeg}deg)`,
                    transition: isBetSpinning
                      ? 'transform 2.6s cubic-bezier(0.12, 0.85, 0.18, 1)'
                      : 'none',
                  }}
                  role="img"
                  aria-label="Roda hadiah Spin Taruhan 50 dan 100 Koin"
                >
                  <circle cx="160" cy="160" r="156" fill="#0F172A" stroke="#334155" strokeWidth="4" />

                  {BET_SPIN_SEGMENTS.map((seg, idx) => {
                    const startAngle = idx * betSliceAngle - betSliceAngle / 2;
                    const endAngle = startAngle + betSliceAngle;
                    const midAngle = idx * betSliceAngle;
                    const pathD = describeSlicePath(160, 160, 146, startAngle, endAngle);
                    const labelPos = polarToCartesian(160, 160, 102, midAngle);
                    const prizeCoins = seg.baseCoins * betMultiplier;
                    const shortLabel = `+${prizeCoins.toLocaleString('id-ID')}`;

                    return (
                      <g key={seg.key}>
                        <path
                          d={pathD}
                          fill={seg.color}
                          stroke="#0B1120"
                          strokeWidth="2.5"
                        />
                        <text
                          x={labelPos.x}
                          y={labelPos.y}
                          fill="#F8FAFC"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="800"
                          fontSize={prizeCoins >= 1000 ? '12.5' : '13.5'}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          transform={`rotate(${midAngle}, ${labelPos.x}, ${labelPos.y})`}
                        >
                          {shortLabel}
                        </text>
                      </g>
                    );
                  })}

                  <circle cx="160" cy="160" r="32" fill="#0B1120" stroke="#34D399" strokeWidth="3.5" />
                  <circle cx="160" cy="160" r="12" fill="#34D399" />
                </svg>
              </div>
            </div>

            {/* Spin 2 Result Card */}
            {betResult && (
              <div
                className={`mt-4 rounded-xl border p-3.5 animate-modal-enter ${
                  betResult.isJackpot
                    ? 'border-amber-400/75 bg-amber-500/12'
                    : betResult.coinsWon >= betResult.stakePaid
                      ? 'border-emerald-500/55 bg-emerald-500/10'
                      : 'border-slate-700 bg-slate-900/90'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {betResult.isJackpot ? (
                      <Crown className="w-5 h-5 text-amber-300 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-bold ${
                          betResult.isJackpot ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        {betResult.isJackpot
                          ? 'JACKPOT UTAMA SPIN TARUHAN!'
                          : `Hasil Spin Taruhan ${betResult.stakePaid} Koin`}
                      </div>
                      <div className="text-sm font-bold text-white truncate font-mono-num">
                        +{betResult.coinsWon.toLocaleString('id-ID')} Koin Masuk Dompet
                      </div>
                    </div>
                  </div>
                  <span className="font-mono-num text-[11px] font-bold text-slate-300 shrink-0">
                    {betResult.coinsWon >= betResult.stakePaid
                      ? `Untung +${(betResult.coinsWon - betResult.stakePaid).toLocaleString('id-ID')}`
                      : `-${(betResult.stakePaid - betResult.coinsWon).toLocaleString('id-ID')}`}
                  </span>
                </div>
              </div>
            )}

            {/* Spin 2 CTA Button */}
            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                disabled={!canBetSpin}
                onClick={handleBetSpin}
                className={`w-full h-12 rounded-xl font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                  canBetSpin
                    ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950 cursor-pointer'
                    : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                }`}
              >
                {isBetSpinning ? (
                  <span>Memutar Roda Taruhan {betStake} Koin...</span>
                ) : !canAffordBet ? (
                  <span>Koin Kurang ({betStake} Koin Dibutuhkan)</span>
                ) : (
                  <>
                    <Disc3 className="w-5 h-5" />
                    <span>Putar Spin 2 · Taruhan {betStake} Koin</span>
                  </>
                )}
              </button>

              {/* Transparent Admin Odds Strip */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1.5">
                  <span>Daftar Hadiah &amp; Peluang Menang (Diatur Admin)</span>
                  <span className="font-mono-num text-emerald-300 font-semibold">
                    Taruhan {betStake} Koin ({betMultiplier}x)
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[...BET_SPIN_SEGMENTS]
                    .sort((a, b) => b.baseCoins - a.baseCoins)
                    .map((seg) => {
                      const rawW = Math.max(0, betSpinOdds[seg.key] ?? 0);
                      const pct =
                        totalOddsWeight > 0
                          ? ((rawW / totalOddsWeight) * 100).toFixed(1)
                          : '0.0';
                      const coins = seg.baseCoins * betMultiplier;
                      return (
                        <div
                          key={seg.key}
                          className={`px-2 py-1 rounded-lg border text-[10px] font-mono-num ${
                            seg.key === 'p1000'
                              ? 'border-amber-400/50 bg-amber-500/12 text-amber-200 font-bold'
                              : 'border-slate-800 bg-slate-950/70 text-slate-300'
                          }`}
                        >
                          {coins.toLocaleString('id-ID')} ({pct}%)
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          </>
        )}

        {/* Public Good & Grand Prize Winners Feed */}
        <div className="mt-4 pt-3.5 border-t border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-slate-200">
              <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Pemenang Spin Bagus Publik ({luckySpinWinners.length})</span>
            </div>
            {!currentUser && (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-bold cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3 h-3" />
                <span>Masuk agar tampil</span>
              </button>
            )}
          </div>

          {luckySpinWinners.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-3 text-center text-[11px] text-slate-400">
              Belum ada pemenang hadiah bagus atau grand mingguan yang tercatat. Jadilah yang pertama!
            </div>
          ) : (
            <div className="max-h-[145px] overflow-y-auto divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-slate-900/60">
              {luckySpinWinners.slice(0, 12).map((win) => {
                const playerSkin = getSkinById(win.skinId);
                const isMe = Boolean(currentUser && win.userId === currentUser.uid);

                return (
                  <div
                    key={win.id}
                    className={`flex items-center justify-between gap-2.5 px-3 py-2 text-xs ${
                      win.isWeeklyGrand
                        ? 'bg-amber-500/8'
                        : isMe
                          ? 'bg-emerald-500/8'
                          : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ProfileAvatar
                        avatarId={win.avatarId}
                        primaryColor={playerSkin.primary}
                        secondaryColor={playerSkin.secondary}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-bold truncate ${
                              isMe ? 'text-emerald-300' : 'text-white'
                            }`}
                          >
                            {win.playerName}
                            {isMe ? ' (Kamu)' : ''}
                          </span>
                          {win.isWeeklyGrand && (
                            <span className="text-[10px] font-extrabold text-amber-300 shrink-0">
                              · GRAND 1M
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-300 truncate">
                          {win.rewardTitle}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                      {formatRelativeTime(win.createdAtMs)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
