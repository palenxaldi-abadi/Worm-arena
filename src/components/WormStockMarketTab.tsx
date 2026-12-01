import { User } from 'firebase/auth';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Coins,
  History,
  LogIn,
  Minus,
  Plus,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { loadAdminConfig } from '../game/admin';
import { getSkinById, getSkinTierMeta, getTradableSkins } from '../game/skins';
import { calculateStockSellBreakdown } from '../game/storage';
import {
  AdminConfig,
  WormMarketStock,
  WormMarketTrade,
  WormPortfolio,
  WormSkin,
} from '../game/types';
import {
  buildStockChartSeries,
  StockChartPoint,
  StockChartTimeframe,
} from '../game/wormMarket';

interface WormStockMarketTabProps {
  walletCoins: number;
  activeSkinId: string;
  portfolio: WormPortfolio;
  marketStocks: WormMarketStock[];
  marketTrades: WormMarketTrade[];
  authReady: boolean;
  currentUser: User | null;
  marketError: string | null;
  adminConfig?: AdminConfig;
  onSignInGoogle: () => void;
  onBuyStock: (stock: WormMarketStock, shares: number) => Promise<void>;
  onSellStock: (
    stock: WormMarketStock,
    shares: number
  ) => Promise<{ coinsReceived: number; feeCoins: number; sharesSold: number }>;
  onEquipSkin: (skinId: string) => void;
  onOpenTopUp: () => void;
  onOpenWithdraw: () => void;
}

const TIMEFRAME_OPTIONS: { id: StockChartTimeframe; label: string }[] = [
  { id: '1d', label: '1 Hari' },
  { id: '1m', label: '1 Bulan' },
  { id: '1y', label: '1 Tahun' },
];

function InteractiveStockChart({
  series,
  isUp,
  onHoverPoint,
}: {
  series: StockChartPoint[];
  isUp: boolean;
  onHoverPoint: (pt: StockChartPoint | null) => void;
}) {
  const gradId = useId();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const w = 340;
  const h = 92;
  const padX = 6;
  const padY = 10;

  const prices = series.map((p) => p.price);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const span = Math.max(1, maxPrice - minPrice);

  const coords = series.map((pt, idx) => {
    const x = padX + (idx / Math.max(1, series.length - 1)) * (w - padX * 2);
    const y = h - padY - ((pt.price - minPrice) / span) * (h - padY * 2);
    return { x, y, pt };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    coords.length > 0
      ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${h} L${coords[0].x.toFixed(1)},${h} Z`
      : '';

  const strokeColor = isUp ? '#34D399' : '#FB7185';

  const updateHoverFromPointer = (clientX: number, rect: DOMRect) => {
    if (rect.width <= 0 || series.length === 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const idx = Math.round(ratio * (series.length - 1));
    setHoverIdx(idx);
    onHoverPoint(series[idx] ?? null);
  };

  const activeCoord = hoverIdx !== null ? coords[hoverIdx] : coords[coords.length - 1];

  return (
    <div className="relative select-none">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-[92px] touch-none cursor-crosshair"
        onPointerMove={(e) => updateHoverFromPointer(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerDown={(e) => updateHoverFromPointer(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerLeave={() => {
          setHoverIdx(null);
          onHoverPoint(null);
        }}
        role="img"
        aria-label="Grafik pergerakan harga saham cacing"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.26" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        <line x1={padX} y1={padY} x2={w - padX} y2={padY} stroke="#1E293B" strokeDasharray="3 3" />
        <line x1={padX} y1={h / 2} x2={w - padX} y2={h / 2} stroke="#1E293B" strokeDasharray="3 3" />
        <line x1={padX} y1={h - padY} x2={w - padX} y2={h - padY} stroke="#1E293B" strokeDasharray="3 3" />

        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {activeCoord && (
          <>
            {hoverIdx !== null && (
              <line
                x1={activeCoord.x}
                y1={padY / 2}
                x2={activeCoord.x}
                y2={h - padY / 2}
                stroke="#64748B"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
            )}
            <circle
              cx={activeCoord.x}
              cy={activeCoord.y}
              r={hoverIdx !== null ? 4.2 : 3.2}
              fill={strokeColor}
              stroke="#0B1120"
              strokeWidth="1.5"
            />
          </>
        )}
      </svg>

      <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono-num mt-0.5">
        <span>{series[0]?.label ?? ''}</span>
        <span>
          Min {minPrice.toLocaleString('id-ID')} · Maks {maxPrice.toLocaleString('id-ID')}
        </span>
        <span>{series[series.length - 1]?.label ?? 'Live'}</span>
      </div>
    </div>
  );
}

function fallbackStockFromSkin(skin: WormSkin): WormMarketStock {
  const price = skin.price ?? 2000;
  return {
    ticker: skin.ticker ?? 'WORM',
    skinId: skin.id,
    basePrice: price,
    currentPrice: price,
    prevPrice: price,
    dayHigh: price,
    dayLow: price,
    totalShares: 0,
    volume: 0,
    priceHistory: [price, price],
    lastTraderUid: '',
    lastTraderName: 'Bursa Global',
    lastAction: 'init',
    updatedAtMs: Date.now(),
  };
}

function formatRelativeTimeId(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 45) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}j lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay}h lalu`;
  return new Date(timestampMs).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
  });
}

export function WormStockMarketTab({
  walletCoins,
  activeSkinId,
  portfolio,
  marketStocks,
  marketTrades,
  authReady,
  currentUser,
  marketError,
  adminConfig,
  onSignInGoogle,
  onBuyStock,
  onSellStock,
  onEquipSkin,
  onOpenTopUp,
  onOpenWithdraw,
}: WormStockMarketTabProps) {
  const activeConfig = adminConfig ?? loadAdminConfig();
  const stockSellFeePct = activeConfig.stockSellFeePct;
  const marketEnabled = activeConfig.features.marketEnabled;

  const tradableSkins = getTradableSkins();
  const displayStocks: WormMarketStock[] = tradableSkins.map((skin) => {
    const live = marketStocks.find((s) => s.ticker === skin.ticker);
    return live ?? fallbackStockFromSkin(skin);
  });

  const [marketView, setMarketView] = useState<'trade' | 'history'>('trade');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'buy' | 'sell'>('all');
  const [historyTickerOnly, setHistoryTickerOnly] = useState(false);
  const [selectedTicker, setSelectedTicker] = useState<string>(
    () => displayStocks[0]?.ticker ?? 'HYDR'
  );
  const [timeframe, setTimeframe] = useState<StockChartTimeframe>('1d');
  const [hoveredPoint, setHoveredPoint] = useState<StockChartPoint | null>(null);
  const [tradeSide, setTradeSide] = useState<'buy' | 'sell'>('buy');
  const [lotQty, setLotQty] = useState<number>(1);
  const [busyTicker, setBusyTicker] = useState<string | null>(null);
  const [tradeFeedback, setTradeFeedback] = useState<string | null>(null);

  const selectedStock =
    displayStocks.find((s) => s.ticker === selectedTicker) ?? displayStocks[0];
  const selectedSkin = getSkinById(selectedStock.skinId);
  const selectedTier = getSkinTierMeta(selectedSkin);
  const selectedHolding = portfolio[selectedStock.ticker];
  const sharesOwned = selectedHolding?.shares ?? 0;

  const maxBuyLots = Math.min(1000, Math.floor(walletCoins / Math.max(1, selectedStock.currentPrice)));
  const maxLotsForSide = tradeSide === 'buy' ? Math.max(1, maxBuyLots) : Math.max(1, sharesOwned);
  const effectiveQty = Math.max(1, Math.min(maxLotsForSide, lotQty));

  useEffect(() => {
    setLotQty((prev) => Math.max(1, Math.min(maxLotsForSide, prev)));
  }, [maxLotsForSide, selectedTicker, tradeSide]);

  useEffect(() => {
    if (tradeSide === 'sell' && sharesOwned <= 0) {
      setTradeSide('buy');
    }
  }, [sharesOwned, tradeSide]);

  let totalNetSellValue = 0;
  let totalPortfolioCost = 0;
  let totalOwnedShares = 0;
  for (const stock of displayStocks) {
    const holding = portfolio[stock.ticker];
    if (holding && holding.shares > 0) {
      totalOwnedShares += holding.shares;
      totalNetSellValue += calculateStockSellBreakdown(stock.currentPrice, holding.shares).netProceeds;
      totalPortfolioCost += holding.totalCost;
    }
  }
  const totalPnl = totalNetSellValue - totalPortfolioCost;

  const chartSeries = buildStockChartSeries(selectedStock, timeframe);
  const firstPrice = chartSeries[0]?.price ?? selectedStock.currentPrice;
  const shownPrice = hoveredPoint ? hoveredPoint.price : selectedStock.currentPrice;
  const periodChangePct =
    firstPrice > 0 ? ((shownPrice - firstPrice) / firstPrice) * 100 : 0;
  const isPeriodUp = shownPrice >= firstPrice;

  const totalBuyCost = effectiveQty * selectedStock.currentPrice;
  const sellBreakdown = calculateStockSellBreakdown(selectedStock.currentPrice, effectiveQty);

  const canExecuteBuy =
    marketEnabled &&
    Boolean(currentUser) &&
    maxBuyLots >= 1 &&
    totalBuyCost <= walletCoins &&
    busyTicker === null;
  const canExecuteSell =
    marketEnabled &&
    Boolean(currentUser) &&
    sharesOwned >= 1 &&
    effectiveQty <= sharesOwned &&
    busyTicker === null;

  const handleBuy = async () => {
    if (!canExecuteBuy) return;
    setBusyTicker(selectedStock.ticker);
    setTradeFeedback(null);
    try {
      await onBuyStock(selectedStock, effectiveQty);
      setTradeFeedback(
        `Berhasil beli ${effectiveQty.toLocaleString('id-ID')} lot ${selectedStock.ticker}! Cacing siap dipakai.`
      );
    } catch (err) {
      setTradeFeedback(err instanceof Error ? err.message : 'Gagal membeli saham cacing.');
    } finally {
      setBusyTicker(null);
    }
  };

  const handleSell = async () => {
    if (!canExecuteSell) return;
    setBusyTicker(selectedStock.ticker);
    setTradeFeedback(null);
    try {
      const res = await onSellStock(selectedStock, effectiveQty);
      setTradeFeedback(
        `Terjual ${res.sharesSold.toLocaleString('id-ID')} lot ${selectedStock.ticker}! Terima ${res.coinsReceived.toLocaleString('id-ID')} Koin (potongan ${stockSellFeePct}%: -${res.feeCoins.toLocaleString('id-ID')}).`
      );
    } catch (err) {
      setTradeFeedback(err instanceof Error ? err.message : 'Gagal menjual saham cacing.');
    } finally {
      setBusyTicker(null);
    }
  };

  const equipped = activeSkinId === selectedSkin.id;

  return (
    <div className="flex-1 flex flex-col gap-2.5 min-h-0">
      {/* Compact Portfolio Summary Strip (Single Surface + Hairline Dividers) */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/75 px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80 text-xs">
          <span className="font-mono-num text-slate-300">
            Portofolio: <strong className="text-white">{totalOwnedShares} Lot</strong>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenTopUp}
              className="inline-flex items-center gap-0.5 h-6 px-2 rounded-md bg-amber-400/12 hover:bg-amber-400/22 border border-amber-400/35 text-[11px] font-bold text-amber-200 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              <span>Top Up</span>
            </button>
            <button
              type="button"
              onClick={onOpenWithdraw}
              className="inline-flex items-center gap-0.5 h-6 px-2 rounded-md bg-emerald-400/12 hover:bg-emerald-400/22 border border-emerald-400/35 text-[11px] font-bold text-emerald-200 cursor-pointer whitespace-nowrap"
            >
              <span>Tarik</span>
            </button>
          </div>
        </div>

        <div className="pt-2 grid grid-cols-2 divide-x divide-slate-800/90 text-xs">
          <div className="pr-3">
            <div className="text-[10px] text-slate-400">Nilai Bersih (-{stockSellFeePct}%)</div>
            <div className="font-mono-num font-bold text-white">
              {totalNetSellValue.toLocaleString('id-ID')} Koin
            </div>
          </div>
          <div className="pl-3">
            <div className="text-[10px] text-slate-400">Laba/Rugi Bersih</div>
            <div
              className={`font-mono-num font-bold ${
                totalPnl > 0
                  ? 'text-emerald-400'
                  : totalPnl < 0
                    ? 'text-rose-400'
                    : 'text-slate-300'
              }`}
            >
              {totalPnl > 0 ? '+' : ''}
              {totalPnl.toLocaleString('id-ID')} Koin
            </div>
          </div>
        </div>
      </div>

      {/* View Switcher */}
      <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg">
        <button
          type="button"
          onClick={() => setMarketView('trade')}
          className={`h-8 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
            marketView === 'trade' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>Pasar &amp; Grafik</span>
        </button>
        <button
          type="button"
          onClick={() => setMarketView('history')}
          className={`h-8 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
            marketView === 'history' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <History className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>Histori Publik ({marketTrades.length})</span>
        </button>
      </div>

      {!authReady ? (
        <div className="text-xs text-slate-400 text-center py-2">Menghubungkan ke Bursa Global...</div>
      ) : !currentUser ? (
        <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 px-3 py-2 flex items-center justify-between gap-3">
          <p className="text-[11px] text-slate-200 leading-snug">
            Masuk Google untuk jual beli &amp; pantau histori publik bursa saham.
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
      ) : null}

      {!marketEnabled && (
        <div className="text-[11px] text-amber-200 bg-amber-500/12 border border-amber-500/35 rounded-lg px-3 py-1.5">
          Bursa Saham Cacing sedang ditutup sementara oleh Admin perusahaan.
        </div>
      )}

      {marketError && (
        <div className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-1.5">
          {marketError}
        </div>
      )}

      {tradeFeedback && (
        <div className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-1.5">
          {tradeFeedback}
        </div>
      )}

      {marketView === 'history' ? (
        <div className="flex-1 flex flex-col gap-2 min-h-0">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-900 border border-slate-800 rounded-lg">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'buy', label: 'Beli' },
                  { id: 'sell', label: 'Jual' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHistoryFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    historyFilter === tab.id
                      ? tab.id === 'buy'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : tab.id === 'sell'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setHistoryTickerOnly((prev) => !prev)}
              className={`h-7 px-2.5 rounded-lg border text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                historyTickerOnly
                  ? 'bg-amber-400/15 border-amber-400/60 text-amber-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {historyTickerOnly ? `Hanya ${selectedStock.ticker}` : 'Semua Ticker'}
            </button>
          </div>

          {(() => {
            const visibleTrades = marketTrades.filter((t) => {
              if (historyFilter !== 'all' && t.action !== historyFilter) return false;
              if (historyTickerOnly && t.ticker !== selectedStock.ticker) return false;
              return true;
            });

            if (visibleTrades.length === 0) {
              return (
                <div className="flex-1 flex items-center justify-center rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-center text-xs text-slate-400">
                  Belum ada transaksi publik yang cocok dengan filter ini.
                </div>
              );
            }

            return (
              <div className="flex-1 max-h-[300px] overflow-y-auto divide-y divide-slate-800/80 border border-slate-800 rounded-xl bg-slate-900/60">
                {visibleTrades.map((trade) => {
                  const skin = getSkinById(trade.skinId);
                  const isBuy = trade.action === 'buy';
                  const isMe = Boolean(currentUser && trade.traderUid === currentUser.uid);

                  return (
                    <div
                      key={trade.id}
                      className={`flex items-center justify-between gap-2.5 px-3 py-2.5 text-xs ${
                        isMe ? 'bg-emerald-500/8' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-6 h-6 rounded-full border border-white/20 shrink-0"
                          style={{
                            background: `linear-gradient(135deg, ${skin.primary} 0%, ${skin.secondary} 100%)`,
                          }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[10px] font-extrabold uppercase tracking-wide ${
                                isBuy ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {isBuy ? 'BELI' : 'JUAL'}
                            </span>
                            <span className="font-mono-num text-[11px] font-extrabold text-amber-300">
                              {trade.ticker}
                            </span>
                            <span className="font-mono-num text-[11px] font-bold text-white">
                              {trade.shares.toLocaleString('id-ID')} Lot
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            <span className={isMe ? 'text-emerald-300 font-semibold' : 'text-slate-300'}>
                              {trade.traderName}
                              {isMe ? ' (Kamu)' : ''}
                            </span>
                            <span> · {formatRelativeTimeId(trade.createdAtMs)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono-num font-bold ${
                            isBuy ? 'text-amber-300' : 'text-emerald-300'
                          }`}
                        >
                          {trade.netCoins.toLocaleString('id-ID')} Koin
                        </div>
                        <div className="font-mono-num text-[10px] text-slate-400">
                          @{trade.unitPrice.toLocaleString('id-ID')} → {trade.nextPrice.toLocaleString('id-ID')}
                          {!isBuy && trade.feeCoins > 0
                            ? ` · Fee -${trade.feeCoins.toLocaleString('id-ID')}`
                            : ''}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      ) : (
        <div className="flex-1 flex flex-col gap-2.5 min-h-0">
          {/* Quick Horizontal Ticker Selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {displayStocks.map((stock) => {
              const skin = getSkinById(stock.skinId);
              const holding = portfolio[stock.ticker];
              const owned = holding?.shares ?? 0;
              const pctChange =
                stock.prevPrice > 0
                  ? ((stock.currentPrice - stock.prevPrice) / stock.prevPrice) * 100
                  : 0;
              const isUp = stock.currentPrice >= stock.prevPrice;
              const isSelected = stock.ticker === selectedStock.ticker;

              return (
                <button
                  key={stock.ticker}
                  type="button"
                  onClick={() => {
                    setSelectedTicker(stock.ticker);
                    setHoveredPoint(null);
                    setLotQty(1);
                  }}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-colors shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-slate-800 border-amber-400/75 text-white'
                      : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full border border-white/25 shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${skin.primary} 0%, ${skin.secondary} 100%)`,
                    }}
                    aria-hidden="true"
                  />
                  <div>
                    <div className="flex items-center gap-1">
                      <span className="font-mono-num text-[11px] font-extrabold text-amber-300">
                        {stock.ticker}
                      </span>
                      {owned > 0 && (
                        <span className="font-mono-num text-[10px] text-emerald-400 font-bold">
                          ({owned})
                        </span>
                      )}
                    </div>
                    <div className="font-mono-num text-[10px] flex items-center gap-1">
                      <span className="text-slate-200">{stock.currentPrice.toLocaleString('id-ID')}</span>
                      <span className={isUp ? 'text-emerald-400' : 'text-rose-400'}>
                        {pctChange >= 0 ? '+' : ''}
                        {pctChange.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Stock Chart & Order Ticket */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-7 h-7 rounded-full border border-white/25 shrink-0"
                  style={{
                    background: `linear-gradient(135deg, ${selectedSkin.primary} 0%, ${selectedSkin.secondary} 100%)`,
                  }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-num text-xs font-extrabold text-amber-300">
                      {selectedStock.ticker}
                    </span>
                    <span className="text-xs font-bold text-white truncate">
                      {selectedSkin.name}
                    </span>
                    <span className={`text-[10px] font-semibold ${selectedTier.textClass}`}>
                      · {selectedTier.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono-num text-[11px]">
                    <span className="font-bold text-white flex items-center gap-0.5">
                      <Coins className="w-3 h-3 text-amber-400" />
                      {shownPrice.toLocaleString('id-ID')}
                    </span>
                    <span
                      className={`inline-flex items-center font-bold ${
                        isPeriodUp ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isPeriodUp ? (
                        <ArrowUpRight className="w-3 h-3" />
                      ) : (
                        <ArrowDownRight className="w-3 h-3" />
                      )}
                      {periodChangePct >= 0 ? '+' : ''}
                      {periodChangePct.toFixed(1)}%
                    </span>
                    {hoveredPoint && (
                      <span className="text-slate-400 text-[10px]">· {hoveredPoint.label}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-0.5 p-0.5 bg-slate-950 border border-slate-800 rounded-lg shrink-0">
                {TIMEFRAME_OPTIONS.map((tf) => {
                  const active = timeframe === tf.id;
                  return (
                    <button
                      key={tf.id}
                      type="button"
                      onClick={() => {
                        setTimeframe(tf.id);
                        setHoveredPoint(null);
                      }}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                        active ? 'bg-slate-800 text-amber-300' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tf.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <InteractiveStockChart
              series={chartSeries}
              isUp={isPeriodUp}
              onHoverPoint={setHoveredPoint}
            />

            {/* Single-line Ability Info */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
              <span className="text-slate-300 truncate">
                <strong className="text-amber-300">{selectedSkin.ability.title}</strong> ·{' '}
                {selectedSkin.ability.summary}
              </span>
              <span className="font-mono-num font-extrabold text-emerald-300 shrink-0">
                Power {selectedSkin.ability.powerRank}/100
              </span>
            </div>

            {/* Buy / Sell Controls */}
            <div className="pt-2 border-t border-slate-800/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-950 border border-slate-800 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTradeSide('buy')}
                    className={`px-3 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      tradeSide === 'buy'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Beli
                  </button>
                  <button
                    type="button"
                    disabled={sharesOwned <= 0}
                    onClick={() => setTradeSide('sell')}
                    className={`px-3 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap ${
                      tradeSide === 'sell'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 cursor-pointer'
                        : sharesOwned > 0
                          ? 'text-slate-400 hover:text-slate-200 cursor-pointer'
                          : 'text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    Jual ({sharesOwned})
                  </button>
                </div>

                {sharesOwned > 0 && (
                  <button
                    type="button"
                    onClick={() => onEquipSkin(selectedSkin.id)}
                    disabled={equipped}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap ${
                      equipped
                        ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                        : 'bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white cursor-pointer'
                    }`}
                  >
                    {equipped ? (
                      <span className="inline-flex items-center gap-1">
                        <Check className="w-3 h-3" />
                        Dipakai
                      </span>
                    ) : (
                      'Pakai Cacing'
                    )}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLotQty((prev) => Math.max(1, prev - 1))}
                  disabled={effectiveQty <= 1}
                  aria-label="Kurangi jumlah lot"
                  className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>

                <input
                  type="range"
                  min={1}
                  max={maxLotsForSide}
                  step={1}
                  value={effectiveQty}
                  disabled={
                    (tradeSide === 'buy' && maxBuyLots < 1) ||
                    (tradeSide === 'sell' && sharesOwned < 1)
                  }
                  onChange={(e) => setLotQty(Number(e.target.value))}
                  aria-label="Geser jumlah lot saham"
                  className={`flex-1 h-2 rounded-lg appearance-none bg-slate-800 cursor-pointer ${
                    tradeSide === 'buy' ? 'accent-emerald-400' : 'accent-rose-400'
                  }`}
                />

                <button
                  type="button"
                  onClick={() => setLotQty((prev) => Math.min(maxLotsForSide, prev + 1))}
                  disabled={effectiveQty >= maxLotsForSide}
                  aria-label="Tambah jumlah lot"
                  className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setLotQty(maxLotsForSide)}
                  disabled={
                    (tradeSide === 'buy' && maxBuyLots < 1) ||
                    (tradeSide === 'sell' && sharesOwned < 1)
                  }
                  className="h-7 px-2.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 disabled:opacity-40 border border-amber-400/45 text-[11px] font-extrabold text-amber-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Max ({maxLotsForSide})
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-mono-num text-slate-300">
                  Jumlah: <strong className="text-white">{effectiveQty} Lot</strong>
                </span>
                {tradeSide === 'buy' ? (
                  <span
                    className={`font-mono-num font-semibold ${
                      maxBuyLots >= 1 ? 'text-amber-300' : 'text-rose-400'
                    }`}
                  >
                    Total {totalBuyCost.toLocaleString('id-ID')} Koin
                  </span>
                ) : (
                  <span className="font-mono-num font-semibold text-emerald-300">
                    Bersih +{sellBreakdown.netProceeds.toLocaleString('id-ID')} (-{stockSellFeePct}%: -
                    {sellBreakdown.feeCoins.toLocaleString('id-ID')})
                  </span>
                )}
              </div>

              {tradeSide === 'buy' ? (
                <button
                  type="button"
                  disabled={!canExecuteBuy}
                  onClick={() => void handleBuy()}
                  className={`w-full h-9 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                    canExecuteBuy
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                      : 'bg-slate-800/80 border border-slate-700 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {!marketEnabled
                    ? 'Bursa Ditutup Admin'
                    : busyTicker === selectedStock.ticker
                      ? 'Memproses Beli...'
                      : maxBuyLots < 1
                        ? `Koin Kurang (${selectedStock.currentPrice.toLocaleString('id-ID')} Koin/Lot)`
                        : `Beli ${effectiveQty} Lot ${selectedStock.ticker} (${totalBuyCost.toLocaleString('id-ID')} Koin)`}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canExecuteSell}
                  onClick={() => void handleSell()}
                  className={`w-full h-9 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                    canExecuteSell
                      ? 'bg-rose-500 hover:bg-rose-400 text-white cursor-pointer'
                      : 'bg-slate-800/80 border border-slate-700 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {!marketEnabled
                    ? 'Bursa Ditutup Admin'
                    : busyTicker === selectedStock.ticker
                      ? 'Memproses Jual...'
                      : `Jual ${effectiveQty} Lot ${selectedStock.ticker} (+${sellBreakdown.netProceeds.toLocaleString('id-ID')} Koin)`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
