import { ChevronDown, ChevronUp, Crown, Globe, LogIn, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { getPlayerLevelInfo } from '../game/playerLevel';
import { getRankForRp, RANK_TIERS } from '../game/ranks';
import { getSkinById } from '../game/skins';
import { GlobalRankRecord, PlayerRankStats } from '../game/types';
import { RankInsignia } from './RankBadge';

interface RankTabProps {
  playerName: string;
  rankStats: PlayerRankStats;
  authReady: boolean;
  currentUser: User | null;
  globalRanks: GlobalRankRecord[];
  isSyncingRank: boolean;
  rankError: string | null;
  onSignInGoogle: () => void;
  onSyncRank: () => void;
}

import { User } from 'firebase/auth';

export function RankTab({
  playerName,
  rankStats,
  authReady,
  currentUser,
  globalRanks,
  isSyncingRank,
  rankError,
  onSignInGoogle,
  onSyncRank,
}: RankTabProps) {
  const [showAllTiers, setShowAllTiers] = useState(false);

  const info = getRankForRp(rankStats.rp);
  const levelInfo = getPlayerLevelInfo(rankStats.playerExp);
  const myGlobalPosition = currentUser
    ? globalRanks.findIndex((r) => r.userId === currentUser.uid) + 1
    : 0;

  return (
    <div className="flex-1 flex flex-col gap-3 min-h-0">
      {/* Player Current Pangkat Card */}
      <div className={`rounded-xl border p-3.5 ${info.tier.bgClass} ${info.tier.borderClass}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <RankInsignia tierId={info.tier.id} color={info.tier.color} size={34} />
            <div className="min-w-0">
              <div className="text-[11px] text-slate-300 truncate">
                {playerName}
                {myGlobalPosition > 0 ? ` · Global #${myGlobalPosition}` : ''}
              </div>
              <div className={`font-display text-lg font-extrabold leading-tight ${info.tier.textClass}`}>
                {info.fullTitle}
              </div>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="font-mono-num text-sm font-bold text-white">
              {rankStats.rp.toLocaleString('id-ID')} RP
            </div>
            <div className="text-[11px] text-slate-300 font-mono-num">
              {info.nextTier
                ? `-${info.rpToNext.toLocaleString('id-ID')} ke ${info.nextTier.name}`
                : 'Pangkat Tertinggi'}
            </div>
          </div>
        </div>

        {/* RP Progress Bar */}
        <div className="mt-2.5">
          <div className="h-1.5 w-full rounded-full bg-slate-950/70 overflow-hidden">
            <div
              className="h-full transition-transform duration-200 origin-left"
              style={{
                backgroundColor: info.tier.color,
                transform: `scaleX(${Math.max(0.04, info.progress)})`,
              }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-300">
            <span className="font-mono-num">
              Lv.{levelInfo.level} · Rekor {rankStats.bestScore.toLocaleString('id-ID')} · {rankStats.totalKills} Elim
            </span>
            <button
              type="button"
              onClick={() => setShowAllTiers((prev) => !prev)}
              className="inline-flex items-center gap-1 font-semibold text-slate-200 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Tingkatan</span>
              {showAllTiers ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Collapsible 8-Tier Pangkat Ladder */}
        {showAllTiers && (
          <div className="mt-2.5 pt-2.5 border-t border-white/10 grid grid-cols-2 gap-1.5">
            {RANK_TIERS.map((tier) => {
              const isCurrent = tier.id === info.tier.id;
              return (
                <div
                  key={tier.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-[11px] ${
                    isCurrent
                      ? 'bg-slate-950/75 border-white/30'
                      : 'bg-slate-950/40 border-slate-800/70'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <RankInsignia tierId={tier.id} color={tier.color} size={15} />
                    <span className={`font-semibold truncate ${tier.textClass}`}>{tier.name}</span>
                  </span>
                  <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                    {tier.minRp.toLocaleString('id-ID')}+
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Global Rank Standings (Public) */}
      {!authReady ? (
        <div className="flex-1 flex items-center justify-center bg-slate-900/60 border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
          Memuat peringkat pangkat global...
        </div>
      ) : (
        <div className="flex-1 flex flex-col gap-2 min-h-0">
          {!currentUser && (
            <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 px-3 py-2 flex items-center justify-between gap-2.5">
              <p className="text-[11px] text-slate-200 leading-snug">
                Masuk Google untuk menyinkronkan RP &amp; pangkatmu ke papan global.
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
          )}

          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 text-slate-200 font-semibold">
              <Globe className="w-3.5 h-3.5 text-sky-400" />
              <span>Global Rank Publik ({globalRanks.length})</span>
            </div>
            {currentUser && (
              <button
                type="button"
                onClick={onSyncRank}
                disabled={isSyncingRank}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3 h-3 text-sky-400 ${isSyncingRank ? 'animate-spin' : ''}`} />
                <span>Sinkron RP</span>
              </button>
            )}
          </div>

          {rankError && (
            <div className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-1.5">
              {rankError}
            </div>
          )}

          {globalRanks.length === 0 ? (
            <div className="flex-1 flex items-center justify-center bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 text-center text-xs text-slate-400">
              Belum ada data pangkat global.
            </div>
          ) : (
            <div className="flex-1 max-h-[265px] overflow-y-auto divide-y divide-slate-800/80 border border-slate-800/80 rounded-xl bg-slate-900/50">
              {globalRanks.map((entry, idx) => {
                const entryRank = getRankForRp(entry.rp);
                const entryLevel = getPlayerLevelInfo(entry.playerExp);
                const skin = getSkinById(entry.skinId);
                const isMe = Boolean(currentUser && entry.userId === currentUser.uid);
                return (
                  <div
                    key={entry.userId}
                    className={`flex items-center justify-between gap-2.5 px-3 py-2.5 text-xs ${
                      isMe ? 'bg-emerald-500/12' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-num w-5 text-slate-400 font-semibold shrink-0">
                        {idx === 0 ? (
                          <Crown className="w-3.5 h-3.5 text-amber-400 inline" />
                        ) : (
                          `${idx + 1}.`
                        )}
                      </span>
                      <RankInsignia
                        tierId={entryRank.tier.id}
                        color={entryRank.tier.color}
                        size={20}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: skin.primary }}
                            aria-hidden="true"
                          />
                          <span
                            className={`font-semibold truncate ${
                              isMe ? 'text-emerald-300' : 'text-slate-100'
                            }`}
                          >
                            {entry.playerName}
                            {isMe ? ' (Kamu)' : ''}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          <span className={entryRank.tier.textClass}>{entryRank.fullTitle}</span>
                          {' · '}
                          Lv.{entryLevel.level} · {entry.totalKills} Elim
                        </div>
                      </div>
                    </div>

                    <div className="font-mono-num font-bold text-slate-100 shrink-0">
                      {entry.rp.toLocaleString('id-ID')} RP
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
