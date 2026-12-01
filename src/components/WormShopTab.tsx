import {
  Check,
  Coins,
  Disc3,
  Lock,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useState } from 'react';
import { WORM_SKINS, getSkinTierMeta, isSkinUnlocked } from '../game/skins';
import { WormPortfolio, WormSkin } from '../game/types';

interface WormShopTabProps {
  walletCoins: number;
  activeSkinId: string;
  unlockedSkins: string[];
  portfolio: WormPortfolio;
  onBuySkin: (skin: WormSkin) => void;
  onEquipSkin: (skinId: string) => void;
  onOpenMissions: () => void;
  onOpenLuckySpin: () => void;
  onOpenMarket: () => void;
  onOpenTopUp: () => void;
}

type ShopFilter = 'all' | 'shop' | 'market' | 'owned';

function MiniWormGraphic({ skin }: { skin: WormSkin }) {
  const dots = [0, 1, 2, 3, 4, 5];
  return (
    <svg width="60" height="26" viewBox="0 0 68 28" aria-hidden="true" className="shrink-0">
      {dots.map((idx) => {
        const cx = 10 + idx * 9;
        const cy = 14 + Math.sin(idx * 0.95) * 3.5;
        const r = idx === dots.length - 1 ? 7.5 : 5 + idx * 0.4;
        const fill = idx % 2 === 0 ? skin.primary : skin.secondary;
        return <circle key={idx} cx={cx} cy={cy} r={r} fill={fill} />;
      })}
      <circle cx="57" cy="11.5" r="1.7" fill="#FFFFFF" />
      <circle cx="57.7" cy="11.5" r="0.85" fill="#0F172A" />
    </svg>
  );
}

export function WormShopTab({
  walletCoins,
  activeSkinId,
  unlockedSkins,
  portfolio,
  onBuySkin,
  onEquipSkin,
  onOpenMissions,
  onOpenLuckySpin,
  onOpenMarket,
  onOpenTopUp,
}: WormShopTabProps) {
  const [filter, setFilter] = useState<ShopFilter>('all');

  const catalogSkins = WORM_SKINS.filter((skin) => {
    if (filter === 'shop') {
      return !skin.tradable && !skin.missionExclusive && !skin.spinExclusive;
    }
    if (filter === 'market') return Boolean(skin.tradable);
    if (filter === 'owned') return isSkinUnlocked(skin.id, unlockedSkins, portfolio);
    return true;
  }).sort((a, b) => {
    const tierA = getSkinTierMeta(a).order;
    const tierB = getSkinTierMeta(b).order;
    if (tierA !== tierB) return tierA - tierB;
    return (a.price ?? 0) - (b.price ?? 0);
  });

  const unlockedCount = WORM_SKINS.filter((s) =>
    isSkinUnlocked(s.id, unlockedSkins, portfolio)
  ).length;

  return (
    <div className="flex-1 flex flex-col gap-3 min-h-0">
      {/* Header & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-slate-200">
            Koleksi <span className="font-mono-num text-emerald-400">{unlockedCount}/{WORM_SKINS.length}</span>
          </span>
          <button
            type="button"
            onClick={onOpenTopUp}
            className="inline-flex items-center gap-1 h-7 px-2 rounded-lg bg-amber-400/12 hover:bg-amber-400/22 border border-amber-400/40 text-[11px] font-bold text-amber-200 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            <span>Top Up</span>
          </button>
        </div>

        <div className="flex items-center gap-0.5 p-0.5 bg-slate-900 border border-slate-800 rounded-lg">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'shop', label: 'Koin' },
              { id: 'market', label: 'Saham' },
              { id: 'owned', label: 'Milikku' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filter === item.id ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Catalog List */}
      <div className="flex-1 max-h-[390px] overflow-y-auto divide-y divide-slate-800/80 border border-slate-800 rounded-xl bg-slate-900/60">
        {catalogSkins.map((skin) => {
          const unlocked = isSkinUnlocked(skin.id, unlockedSkins, portfolio);
          const equipped = activeSkinId === skin.id;
          const tier = getSkinTierMeta(skin);
          const price = skin.price ?? 0;
          const canBuyDirect =
            !skin.tradable && !skin.missionExclusive && !skin.spinExclusive && price > 0;
          const canAfford = canBuyDirect && walletCoins >= price;

          return (
            <div
              key={skin.id}
              className={`px-3.5 py-3 transition-colors ${
                equipped ? 'bg-emerald-500/10' : 'hover:bg-slate-900/90'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <MiniWormGraphic skin={skin} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-white truncate">{skin.name}</span>
                      {!unlocked && <Lock className="w-3 h-3 text-slate-500 shrink-0" />}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      <span className={`font-semibold ${tier.textClass}`}>{tier.label}</span>
                      {' · '}
                      {price === 0
                        ? skin.missionExclusive
                          ? 'Eksklusif Misi'
                          : skin.spinExclusive
                            ? 'Lucky Spin'
                            : 'Starter Gratis'
                        : skin.tradable
                          ? `Bursa ~${price.toLocaleString('id-ID')} Koin`
                          : `${price.toLocaleString('id-ID')} Koin`}
                    </div>
                  </div>
                </div>

                {/* Action Button */}
                <div className="shrink-0">
                  {equipped ? (
                    <span className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xs font-bold whitespace-nowrap">
                      <Check className="w-3.5 h-3.5" />
                      <span>Dipakai</span>
                    </span>
                  ) : unlocked ? (
                    <button
                      type="button"
                      onClick={() => onEquipSkin(skin.id)}
                      className="h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Pakai
                    </button>
                  ) : skin.tradable ? (
                    <button
                      type="button"
                      onClick={onOpenMarket}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-amber-200 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>Bursa</span>
                    </button>
                  ) : canBuyDirect ? (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onBuySkin(skin)}
                      className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                        canAfford
                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                          : 'bg-slate-800/80 border border-slate-700 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <Coins className="w-3.5 h-3.5" />
                      <span className="font-mono-num">{price.toLocaleString('id-ID')}</span>
                    </button>
                  ) : skin.spinExclusive ? (
                    <button
                      type="button"
                      onClick={onOpenLuckySpin}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/40 text-purple-200 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Disc3 className="w-3.5 h-3.5" />
                      <span>Spin</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenMissions}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Target className="w-3.5 h-3.5" />
                      <span>Misi</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Clean Ability Line */}
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-300 truncate">
                  <strong className="text-amber-300">{skin.ability.title}</strong> ·{' '}
                  {skin.ability.summary}
                </span>
                <span className="font-mono-num font-bold text-emerald-300 shrink-0">
                  Power {skin.ability.powerRank}
                </span>
              </div>
            </div>
          );
        })}

        {catalogSkins.length === 0 && (
          <div className="p-8 text-center text-xs text-slate-400">
            <Sparkles className="w-5 h-5 text-amber-400 mx-auto mb-1.5" />
            Belum ada skin di kategori ini.
          </div>
        )}
      </div>
    </div>
  );
}
