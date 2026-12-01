import { CheckCircle2, Crown, Music, Pause, Shield, Target, Volume2, VolumeX } from 'lucide-react';
import { isBattleLikeMode, isRankedMode } from '../game/storage';
import { formatMissionProgressValue } from '../game/missions';
import { AdminConfig, HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  soundEnabled: boolean;
  musicEnabled: boolean;
  adminConfig?: AdminConfig;
  onToggleSound: () => void;
  onToggleMusic: () => void;
  onPause: () => void;
}

export function GameHud({
  hud,
  soundEnabled,
  musicEnabled,
  onToggleSound,
  onToggleMusic,
  onPause,
}: GameHudProps) {
  const isBattleLike = isBattleLikeMode(hud.mode);
  const isRanked = isRankedMode(hud.mode);
  const activeMissions = hud.missions.filter(
    (m) => (m.modeHint === 'any' || isBattleLike) && !m.completed
  );
  const nextMission = activeMissions[0] ?? null;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2 sm:p-3">
      {/* Top Perimeter Bar */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Ultra-Compact Score, Stats, Worm Skill & Active Power-Ups */}
        <div className="flex flex-col gap-1.5 max-w-[190px] sm:max-w-[235px]">
          <div className="bg-[#0B1120]/75 backdrop-blur-sm border border-slate-700/60 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 w-[166px] sm:w-[196px]">
            {/* Compact 3-column metrics */}
            <div className="grid grid-cols-3 gap-1.5 items-baseline">
              <div className="min-w-0">
                <div className="text-[9px] font-medium text-slate-400 leading-none">Skor</div>
                <div className="font-mono-num text-sm sm:text-base font-bold text-white leading-tight truncate mt-0.5">
                  {hud.score.toLocaleString('id-ID')}
                </div>
              </div>
              <div className="text-center min-w-0">
                <div className="text-[9px] font-medium text-slate-400 leading-none">Koin</div>
                <div className="font-mono-num text-xs sm:text-sm font-bold text-amber-400 leading-tight truncate mt-0.5">
                  {hud.coins.toLocaleString('id-ID')}
                </div>
              </div>
              <div className="text-right min-w-0">
                <div className="text-[9px] font-medium text-slate-400 leading-none">Panjang</div>
                <div className="font-mono-num text-xs sm:text-sm font-bold text-emerald-400 leading-tight truncate mt-0.5">
                  {hud.length}
                </div>
              </div>
            </div>

            {/* Level + Boost slim bars */}
            <div className="mt-1.5 pt-1.5 border-t border-slate-800/80 space-y-1">
              <div>
                <div className="flex items-center justify-between text-[10px] leading-none mb-0.5">
                  <span className="font-semibold text-amber-300">Lv.{hud.level}</span>
                  <span className="font-mono-num text-slate-400">
                    {isBattleLike
                      ? `Kill ${hud.kills}`
                      : `Rekor ${hud.highScore.toLocaleString('id-ID')}`}
                  </span>
                </div>
                <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-transform duration-150 origin-left"
                    style={{ transform: `scaleX(${Math.max(0.04, hud.levelProgress)})` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[10px] leading-none mb-0.5">
                  <span className="text-slate-400">Boost</span>
                  <span
                    className={`font-mono-num font-semibold ${
                      hud.isBoosting ? 'text-amber-300' : 'text-sky-300'
                    }`}
                  >
                    {Math.round(hud.boostEnergy)}%
                  </span>
                </div>
                <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-transform duration-100 origin-left ${
                      hud.isBoosting ? 'bg-amber-400' : 'bg-sky-400'
                    }`}
                    style={{ transform: `scaleX(${Math.max(0.01, hud.boostEnergy / 100)})` }}
                  />
                </div>
              </div>
            </div>

            {/* Compact Worm Skill & Ranked Status (single tight strip) */}
            {(hud.wormAbilityTitle || isRanked) && (
              <div className="mt-1.5 pt-1 border-t border-slate-800/80 flex items-center justify-between gap-1.5 text-[10px] leading-tight">
                {hud.wormAbilityTitle ? (
                  <span className="font-semibold text-emerald-300 truncate">
                    {hud.wormAbilityTitle}
                  </span>
                ) : (
                  <span className="font-semibold text-amber-300">Rank</span>
                )}

                <div className="flex items-center gap-1.5 shrink-0">
                  {hud.passiveShieldMax !== undefined && hud.passiveShieldMax > 0 && (
                    <span
                      className={`inline-flex items-center gap-0.5 font-mono-num font-semibold ${
                        (hud.passiveShieldCooldown ?? 0) <= 0 ? 'text-amber-300' : 'text-slate-400'
                      }`}
                    >
                      <Shield className="w-2.5 h-2.5" />
                      {(hud.passiveShieldCooldown ?? 0) <= 0
                        ? 'Siap'
                        : `${Math.ceil(hud.passiveShieldCooldown ?? 0)}d`}
                    </span>
                  )}
                  {isRanked && hud.mode === 'ranked_battle' && hud.zoneRadius !== undefined && (
                    <span className="font-mono-num text-rose-300 font-semibold">
                      Z:{hud.zoneRadius}m
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Active Skills / Power-Ups: Compact Horizontal Micro-Badges */}
          {hud.activePowerUps.length > 0 && (
            <div className="flex flex-wrap gap-1 max-w-[190px] sm:max-w-[235px]">
              {hud.activePowerUps.map((p) => {
                const ratio = Math.max(0.04, Math.min(1, p.remaining / p.duration));
                return (
                  <div
                    key={p.type}
                    className="bg-[#0B1120]/78 backdrop-blur-sm border border-slate-700/60 rounded-lg px-2 py-1 min-w-[76px] max-w-[112px]"
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] leading-none mb-0.5">
                      <span className="font-semibold truncate" style={{ color: p.color }}>
                        {p.label}
                      </span>
                      <span className="font-mono-num text-slate-300 shrink-0">
                        {p.remaining.toFixed(0)}d
                      </span>
                    </div>
                    <div className="h-0.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full origin-left transition-transform duration-100"
                        style={{ backgroundColor: p.color, transform: `scaleX(${ratio})` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Ultra-Compact Single-Line Active Mission Hint (desktop only) */}
          {nextMission && (
            <div className="hidden md:flex items-center justify-between gap-2 bg-[#0B1120]/70 border border-slate-700/50 rounded-lg px-2 py-1 w-[196px] text-[10px]">
              <span className="inline-flex items-center gap-1 text-slate-300 truncate">
                <Target className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                <span className="truncate">{nextMission.title}</span>
              </span>
              <span className="font-mono-num font-semibold text-sky-300 shrink-0">
                {formatMissionProgressValue(nextMission.metric, nextMission.progress)}/
                {formatMissionProgressValue(nextMission.metric, nextMission.target)}
              </span>
            </div>
          )}
        </div>

        {/* Top-Right: Compact Utility Controls + Mini Arena Leaderboard */}
        <div className="flex flex-col items-end gap-1.5">
          {/* Compact Action Buttons */}
          <div className="pointer-events-auto flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleSound}
              title={soundEnabled ? 'Matikan Efek Suara' : 'Aktifkan Efek Suara'}
              aria-label={soundEnabled ? 'Matikan Efek Suara' : 'Aktifkan Efek Suara'}
              className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0B1120]/80 border border-slate-700/70 text-slate-200 hover:bg-slate-800 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-emerald-400 cursor-pointer"
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500" />
              )}
            </button>
            <button
              type="button"
              onClick={onToggleMusic}
              title={musicEnabled ? 'Matikan Musik' : 'Aktifkan Musik'}
              aria-label={musicEnabled ? 'Matikan Musik' : 'Aktifkan Musik'}
              className={`flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0B1120]/80 border border-slate-700/70 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-400 cursor-pointer ${
                musicEnabled ? 'text-emerald-400 hover:bg-slate-800' : 'text-slate-500 hover:bg-slate-800'
              }`}
            >
              <Music className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            <button
              type="button"
              onClick={onPause}
              title="Jeda Permainan (Esc)"
              aria-label="Jeda Permainan"
              className="flex items-center justify-center gap-1 h-8 sm:h-9 px-2.5 rounded-lg bg-[#0B1120]/80 border border-slate-700/70 text-slate-100 hover:bg-slate-800 transition-colors text-[11px] font-semibold whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-400 cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Jeda</span>
            </button>
          </div>

          {/* Mini Live Arena Leaderboard */}
          {isBattleLike && hud.leaderboard.length > 0 && (
            <div className="bg-[#0B1120]/75 backdrop-blur-sm border border-slate-700/60 rounded-xl px-2.5 py-1.5 w-[134px] sm:w-[164px]">
              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400 mb-1 pb-0.5 border-b border-slate-800/80">
                <span>Peringkat</span>
                <span className="font-mono-num text-slate-300">
                  #{hud.rank}/{hud.totalWorms}
                </span>
              </div>
              <div className="space-y-0.5">
                {hud.leaderboard.slice(0, 4).map((entry) => (
                  <div
                    key={entry.id}
                    className={`flex items-center justify-between text-[10px] sm:text-[11px] gap-1.5 leading-tight ${
                      entry.isPlayer ? 'text-emerald-300 font-bold' : 'text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="font-mono-num w-3.5 text-[10px] text-slate-400 shrink-0">
                        {entry.rank === 1 ? (
                          <Crown className="w-3 h-3 text-amber-400 inline" />
                        ) : (
                          `${entry.rank}.`
                        )}
                      </span>
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: entry.skinColor }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{entry.name}</span>
                    </div>
                    <span className="font-mono-num text-[10px] shrink-0">
                      {entry.score.toLocaleString('id-ID')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compact Top-Center Notifications (Unobtrusive above player worm) */}
      <div className="self-center mb-auto mt-1 flex flex-col items-center gap-1">
        {hud.missionBanner && (
          <div className="bg-[#0B1120]/90 border border-emerald-400/70 rounded-lg px-3 py-1.5 text-center animate-modal-enter">
            <div className="flex items-center justify-center gap-1.5 font-display text-xs font-bold text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Misi Selesai: {hud.missionBanner.title}</span>
              <span className="text-amber-300">({hud.missionBanner.rewardText})</span>
            </div>
          </div>
        )}

        {hud.levelBanner !== null && (
          <div className="bg-[#0B1120]/90 border border-amber-400/50 rounded-lg px-3.5 py-1 text-center animate-modal-enter">
            <div className="font-display text-xs sm:text-sm font-bold text-amber-300">
              Level {hud.levelBanner} Tercapai!
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
