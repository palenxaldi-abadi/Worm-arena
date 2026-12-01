import { User } from 'firebase/auth';
import {
  CheckCircle2,
  Coins,
  Globe,
  Home,
  LogIn,
  Music,
  Play,
  RotateCcw,
  Target,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { loadAdminConfig } from '../game/admin';
import { formatMissionProgressValue, formatMissionRewardText } from '../game/missions';
import { getPlayerLevelInfo } from '../game/playerLevel';
import { isBattleLikeMode, isRankedMode } from '../game/storage';
import { AdminConfig, DailyMission, HudSnapshot, MatchProgressionSummary } from '../game/types';

interface PauseModalProps {
  missions: DailyMission[];
  soundEnabled: boolean;
  musicEnabled: boolean;
  onToggleSound: () => void;
  onToggleMusic: () => void;
  onResume: () => void;
  onRestart: () => void;
  onBackToMenu: () => void;
}

export function PauseModal({
  missions,
  soundEnabled,
  musicEnabled,
  onToggleSound,
  onToggleMusic,
  onResume,
  onRestart,
  onBackToMenu,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 bg-[#050811]/75 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-[#0B1120] border border-slate-700/80 rounded-2xl p-6 animate-modal-enter">
        <h2 className="font-display text-2xl font-bold text-white text-center">
          Permainan Dijeda
        </h2>
        <p className="text-xs text-slate-400 text-center mt-1">
          Tekan Esc atau klik Lanjutkan untuk kembali ke arena
        </p>

        {/* Audio Settings inside Pause */}
        <div className="grid grid-cols-2 gap-2.5 mt-4">
          <button
            type="button"
            onClick={onToggleSound}
            className={`flex items-center justify-center gap-2 h-11 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              soundEnabled
                ? 'bg-slate-800 border-slate-600 text-white'
                : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
            <span>SFX: {soundEnabled ? 'Aktif' : 'Mati'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMusic}
            className={`flex items-center justify-center gap-2 h-11 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              musicEnabled
                ? 'bg-slate-800 border-slate-600 text-white'
                : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            <Music className={`w-4 h-4 ${musicEnabled ? 'text-sky-400' : 'text-slate-500'}`} />
            <span>Musik: {musicEnabled ? 'Aktif' : 'Mati'}</span>
          </button>
        </div>

        {/* Daily Missions Session Status */}
        {missions.length > 0 && (
          <div className="mt-4 bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
              <Target className="w-3.5 h-3.5 text-emerald-400" />
              <span>Misi Harian (Sesi Ini)</span>
            </div>
            <div className="space-y-1.5">
              {missions.map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`truncate ${
                      m.completed ? 'text-emerald-400' : 'text-slate-300'
                    }`}
                  >
                    {m.description}
                  </span>
                  <span
                    className={`font-mono-num shrink-0 font-bold ${
                      m.completed ? 'text-emerald-400' : 'text-sky-300'
                    }`}
                  >
                    {m.completed
                      ? 'Selesai'
                      : `${formatMissionProgressValue(m.metric, m.progress)}/${formatMissionProgressValue(m.metric, m.target)}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2.5 mt-5">
          <button
            type="button"
            onClick={onResume}
            className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>Lanjutkan</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full h-11 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Mulai Ulang</span>
          </button>

          <button
            type="button"
            onClick={onBackToMenu}
            className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Home className="w-4 h-4" />
            <span>Menu Utama</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  hud: HudSnapshot;
  matchSummary: MatchProgressionSummary | null;
  currentUser: User | null;
  isSyncingGlobal: boolean;
  globalSyncMessage: string | null;
  globalError: string | null;
  adminConfig?: AdminConfig;
  onSignInAndSync: () => void;
  onPlayAgain: () => void;
  onBackToMenu: () => void;
}

export function GameOverModal({
  hud,
  matchSummary,
  currentUser,
  isSyncingGlobal,
  globalSyncMessage,
  globalError,
  adminConfig,
  onSignInAndSync,
  onPlayAgain,
  onBackToMenu,
}: GameOverModalProps) {
  const cfg = adminConfig ?? loadAdminConfig();
  const mins = Math.floor(hud.survivalTime / 60);
  const secs = Math.floor(hud.survivalTime % 60);
  const timeFormatted = `${mins}:${secs.toString().padStart(2, '0')}`;
  const completedInRun = hud.missions.filter((m) => m.completedThisRun);
  const levelInfo = matchSummary ? getPlayerLevelInfo(matchSummary.playerExpAfter) : null;
  const leveledUp =
    matchSummary !== null && matchSummary.newPlayerLevel > matchSummary.prevPlayerLevel;
  const isBattleLike = isBattleLikeMode(hud.mode);
  const isRanked = isRankedMode(hud.mode);

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-[#050811]/80 flex items-center justify-center p-4">
      <div className="w-full max-w-md my-auto bg-[#0B1120] border border-slate-700/80 rounded-2xl p-6 sm:p-7 animate-modal-enter">
        {hud.isVictory ? (
          <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-emerald-300 mb-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span>Juara #1 · Pemenang Terakhir di Arena!</span>
          </div>
        ) : (
          hud.isNewRecord && (
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-amber-300 mb-2">
              <Trophy className="w-4 h-4" />
              <span>Rekor Skor Tertinggi Baru!</span>
            </div>
          )
        )}

        <h2 className="font-display text-2xl sm:text-3xl font-bold text-white text-center">
          {hud.isVictory ? 'Kemenangan Battle Royale!' : 'Permainan Berakhir'}
        </h2>
        <p
          className={`text-xs sm:text-sm text-center mt-1.5 ${
            hud.isVictory ? 'text-emerald-300' : 'text-rose-300'
          }`}
        >
          {hud.isVictory
            ? 'Semua lawan tereliminasi — kamu menguasai zona terakhir'
            : hud.deathReason || 'Cacing bertabrakan di arena'}
        </p>
        {isRanked ? (
          <p className="text-[11px] text-amber-300/90 text-center mt-1 font-medium">
            {hud.mode === 'ranked_battle'
              ? `Mode Rank Battle Royale · RP +${cfg.rankedRpBonusPct}% · Koin ${cfg.rankedCoinRatePct}% · Kill ${cfg.rankedKillCoinRatePct}%`
              : `Mode Rank Single Player · RP +${cfg.rankedRpBonusPct}% · Koin ${cfg.rankedCoinRatePct}%`}
          </p>
        ) : (
          <p className="text-[11px] text-slate-400 text-center mt-1 font-medium">
            {hud.mode === 'battle'
              ? 'Mode Battle AI · Skill AI Aktif · Koin 0.1%'
              : 'Mode Single Player · Koin 0.1%'}
          </p>
        )}

        {/* Match Summary Stats */}
        <div className="grid grid-cols-2 gap-3 mt-5">
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5">
            <div className="text-[11px] text-slate-400">Skor Akhir</div>
            <div className="font-mono-num text-2xl font-bold text-white mt-0.5">
              {hud.score.toLocaleString('id-ID')}
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5">
            <div className="text-[11px] text-slate-400">Rekor Terbaik</div>
            <div className="font-mono-num text-2xl font-bold text-amber-400 mt-0.5">
              {hud.highScore.toLocaleString('id-ID')}
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5">
            <div className="text-[11px] text-slate-400">Panjang · Koin Sesi</div>
            <div className="font-mono-num text-lg font-bold text-emerald-400 mt-0.5">
              {hud.length} · {hud.coins.toLocaleString('id-ID')}
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5">
            <div className="text-[11px] text-slate-400">
              {isBattleLike ? 'Eliminasi & Level' : 'Waktu & Level'}
            </div>
            <div className="font-mono-num text-lg font-bold text-sky-400 mt-0.5">
              {isBattleLike
                ? `${hud.kills} · Lv.${hud.level}`
                : `${timeFormatted} · Lv.${hud.level}`}
            </div>
          </div>
        </div>

        {/* Persistent Player Level & RP Earned */}
        {matchSummary && levelInfo && (
          <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-white">
                Level Pemain{' '}
                <span className={`font-mono-num ${levelInfo.tier.textClass}`}>
                  Lv.{levelInfo.level}
                </span>
                <span className="text-slate-400 font-normal"> · {levelInfo.tier.title}</span>
              </span>
              <span className="font-mono-num font-bold text-emerald-400">
                +{matchSummary.expEarned.toLocaleString('id-ID')} EXP · +
                {matchSummary.rpEarned.toLocaleString('id-ID')} RP
              </span>
            </div>

            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-transform duration-200 origin-left ${levelInfo.tier.barClass}`}
                style={{ transform: `scaleX(${Math.max(0.03, levelInfo.progress)})` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono-num">
              <span>
                {levelInfo.expIntoLevel.toLocaleString('id-ID')} /{' '}
                {levelInfo.expForNextLevel.toLocaleString('id-ID')} EXP
              </span>
              {leveledUp && (
                <span className="text-amber-300 font-bold">
                  Naik Level! +{matchSummary.levelUpCoinsBonus.toLocaleString('id-ID')} Koin
                </span>
              )}
            </div>
          </div>
        )}

        {/* Global Leaderboard Sync Status */}
        <div className="mt-4 bg-slate-900/80 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Globe className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="text-slate-300 truncate">
              {currentUser
                ? isSyncingGlobal
                  ? 'Menyinkronkan ke Peringkat Global...'
                  : globalError || globalSyncMessage || 'Terhubung ke Peringkat Global'
                : 'Simpan skor ke Peringkat Global'}
            </span>
          </div>
          {!currentUser && (
            <button
              type="button"
              onClick={onSignInAndSync}
              className="flex items-center gap-1 h-7 px-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-[11px] shrink-0 cursor-pointer"
            >
              <LogIn className="w-3 h-3" />
              <span>Masuk</span>
            </button>
          )}
        </div>

        {/* Daily Missions Summary */}
        {hud.missions.length > 0 && (
          <div className="mt-3 bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="flex items-center gap-1.5 text-slate-200">
                <Target className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {completedInRun.length > 0 ? 'Misi Selesai di Sesi Ini!' : 'Misi Harian'}
                </span>
              </span>
              <span className="flex items-center gap-1 font-mono-num text-amber-300">
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                <span>{hud.walletCoins.toLocaleString('id-ID')}</span>
              </span>
            </div>

            <div className="space-y-1.5">
              {hud.missions.map((m) => (
                <div
                  key={m.id}
                  className={`flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg border ${
                    m.completedThisRun
                      ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-200'
                      : m.completed
                        ? 'bg-slate-900/50 border-slate-800/80 text-slate-400'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {m.completed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                    <span className="truncate">{m.description}</span>
                  </div>
                  <span className="font-mono-num shrink-0 font-semibold">
                    {m.completedThisRun
                      ? formatMissionRewardText(m)
                      : m.completed
                        ? 'Selesai'
                        : `${formatMissionProgressValue(m.metric, m.progress)}/${formatMissionProgressValue(m.metric, m.target)}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2.5 mt-5">
          <button
            type="button"
            onClick={onPlayAgain}
            className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Main Lagi</span>
          </button>

          <button
            type="button"
            onClick={onBackToMenu}
            className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Home className="w-4 h-4" />
            <span>Menu Utama</span>
          </button>
        </div>
      </div>
    </div>
  );
}
