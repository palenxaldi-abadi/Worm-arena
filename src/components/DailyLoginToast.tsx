import { Coins, X } from 'lucide-react';
import { DailyLoginClaimResult } from '../game/types';

interface DailyLoginToastProps {
  claim: DailyLoginClaimResult;
  onDismiss: () => void;
}

export function DailyLoginToast({ claim, onDismiss }: DailyLoginToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,420px)] pointer-events-auto animate-modal-enter"
    >
      <div className="bg-[#0B1120]/96 border border-amber-400/60 rounded-2xl px-4 py-3.5 shadow-xl shadow-black/50 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Coins className="w-5 h-5 text-amber-400" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-white leading-snug truncate">
              Hadiah Login Harian Diklaim!
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 text-xs mt-0.5">
              <span className="font-mono-num font-bold text-amber-300">
                +{claim.rewardCoins.toLocaleString('id-ID')} Koin Gratis
              </span>
              <span className="text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-num text-emerald-300 font-semibold">
                Hari ke-{claim.streak}/7
              </span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {claim.streak >= 7
                ? 'Bonus puncak 7 hari selesai! Besok mulai siklus baru.'
                : `Login besok untuk +${claim.nextRewardCoins.toLocaleString('id-ID')} Koin`}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup notifikasi hadiah harian"
          className="flex items-center justify-center w-10 h-10 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
