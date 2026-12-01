import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { getTradableSkins } from './skins';
import { calculateStockSellBreakdown } from './storage';
import { MarketAction, WormMarketStock, WormMarketTrade } from './types';

const WORM_MARKET_COLLECTION = 'worm_market';
const WORM_MARKET_TRADES_COLLECTION = 'worm_market_trades';
const MIN_TRADE_TIMESTAMP = Timestamp.fromDate(new Date('2020-01-01T00:00:00Z'));

function sanitizeTraderName(name: string): string {
  const cleaned = name.trim().replace(/\s+/g, ' ');
  return cleaned.length > 0 ? cleaned.slice(0, 16) : 'Trader';
}

export async function ensureWormMarketInitialized(
  user: User,
  playerName: string
): Promise<void> {
  if (!user.emailVerified) return;

  const tradable = getTradableSkins();
  const cleanName = sanitizeTraderName(playerName || user.displayName || 'Trader');

  for (const skin of tradable) {
    if (!skin.ticker || typeof skin.price !== 'number') continue;
    const ticker = skin.ticker;
    const docPath = `${WORM_MARKET_COLLECTION}/${ticker}`;
    const docRef = doc(db, WORM_MARKET_COLLECTION, ticker);

    let exists = false;
    try {
      const snap = await getDoc(docRef);
      exists = snap.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, docPath);
    }

    if (!exists) {
      try {
        await setDoc(docRef, {
          ticker,
          skinId: skin.id,
          basePrice: skin.price,
          currentPrice: skin.price,
          prevPrice: skin.price,
          dayHigh: skin.price,
          dayLow: skin.price,
          totalShares: 0,
          volume: 0,
          priceHistory: [skin.price],
          lastTraderUid: user.uid,
          lastTraderName: cleanName,
          lastAction: 'init',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        // Ignore race condition if another player initialized the stock simultaneously
        const msg = error instanceof Error ? error.message : String(error);
        if (!msg.includes('Missing or insufficient permissions')) {
          throw error;
        }
        handleFirestoreError(error, OperationType.CREATE, docPath);
      }
    }
  }
}

export function subscribeToWormMarket(
  onUpdate: (stocks: WormMarketStock[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, WORM_MARKET_COLLECTION),
    where('currentPrice', '>', 0),
    orderBy('currentPrice', 'desc'),
    limit(20)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const stocks: WormMarketStock[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (
          typeof data.ticker !== 'string' ||
          typeof data.skinId !== 'string' ||
          typeof data.basePrice !== 'number' ||
          typeof data.currentPrice !== 'number'
        ) {
          return;
        }
        const ts = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now();
        const rawHistory = Array.isArray(data.priceHistory)
          ? data.priceHistory.filter((n): n is number => typeof n === 'number' && n > 0)
          : [data.currentPrice];
        const lastAction: MarketAction =
          data.lastAction === 'buy' || data.lastAction === 'sell' ? data.lastAction : 'init';

        stocks.push({
          ticker: data.ticker,
          skinId: data.skinId,
          basePrice: data.basePrice,
          currentPrice: data.currentPrice,
          prevPrice: typeof data.prevPrice === 'number' ? data.prevPrice : data.currentPrice,
          dayHigh: typeof data.dayHigh === 'number' ? data.dayHigh : data.currentPrice,
          dayLow: typeof data.dayLow === 'number' ? data.dayLow : data.currentPrice,
          totalShares: typeof data.totalShares === 'number' ? data.totalShares : 0,
          volume: typeof data.volume === 'number' ? data.volume : 0,
          priceHistory: rawHistory.slice(-12),
          lastTraderUid: typeof data.lastTraderUid === 'string' ? data.lastTraderUid : '',
          lastTraderName: typeof data.lastTraderName === 'string' ? data.lastTraderName : 'Arena',
          lastAction,
          updatedAtMs: ts,
        });
      });
      stocks.sort((a, b) => a.basePrice - b.basePrice);
      onUpdate(stocks);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, WORM_MARKET_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToWormMarketTrades(
  onUpdate: (trades: WormMarketTrade[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, WORM_MARKET_TRADES_COLLECTION),
    where('createdAt', '>', MIN_TRADE_TIMESTAMP),
    orderBy('createdAt', 'desc'),
    limit(40)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const trades: WormMarketTrade[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (
          typeof data.ticker !== 'string' ||
          typeof data.skinId !== 'string' ||
          (data.action !== 'buy' && data.action !== 'sell') ||
          typeof data.shares !== 'number' ||
          typeof data.unitPrice !== 'number'
        ) {
          return;
        }
        const createdAtMs =
          data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
        trades.push({
          id: docSnap.id,
          ticker: data.ticker,
          skinId: data.skinId,
          action: data.action,
          shares: data.shares,
          unitPrice: data.unitPrice,
          totalCoins:
            typeof data.totalCoins === 'number'
              ? data.totalCoins
              : data.unitPrice * data.shares,
          feeCoins: typeof data.feeCoins === 'number' ? data.feeCoins : 0,
          netCoins:
            typeof data.netCoins === 'number'
              ? data.netCoins
              : data.unitPrice * data.shares,
          nextPrice:
            typeof data.nextPrice === 'number' ? data.nextPrice : data.unitPrice,
          traderUid: typeof data.traderUid === 'string' ? data.traderUid : '',
          traderName: typeof data.traderName === 'string' ? data.traderName : 'Trader',
          createdAtMs,
        });
      });
      onUpdate(trades);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, WORM_MARKET_TRADES_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export type StockChartTimeframe = '1d' | '1m' | '1y';

export interface StockChartPoint {
  label: string;
  price: number;
}

function hashTickerSeed(ticker: string): number {
  let h = 2166136261;
  for (let i = 0; i < ticker.length; i++) {
    h ^= ticker.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildStockChartSeries(
  stock: WormMarketStock,
  timeframe: StockChartTimeframe
): StockChartPoint[] {
  const seed = hashTickerSeed(stock.ticker);
  const current = Math.max(100, Math.round(stock.currentPrice));
  const base = Math.max(100, Math.round(stock.basePrice));

  if (timeframe === '1d') {
    const raw = stock.priceHistory.length > 0 ? [...stock.priceHistory] : [stock.prevPrice, current];
    const targetLen = 14;
    const points: StockChartPoint[] = [];

    if (raw.length >= targetLen) {
      const slice = raw.slice(-targetLen);
      for (let i = 0; i < slice.length; i++) {
        const hour = Math.round((i / (slice.length - 1)) * 24);
        const label = i === slice.length - 1 ? 'Live' : `${String(hour).padStart(2, '0')}:00`;
        points.push({ label, price: i === slice.length - 1 ? current : slice[i] });
      }
      return points;
    }

    const synthCount = targetLen - raw.length;
    const anchorStart = raw[0] ?? stock.prevPrice ?? base;
    for (let i = 0; i < synthCount; i++) {
      const t = i / Math.max(1, synthCount);
      const wave =
        Math.sin((i + 1) * 1.45 + (seed % 11)) * 0.028 +
        Math.cos((i + 2) * 0.8 + (seed % 7)) * 0.015;
      const interp = anchorStart * (1 + wave * (1 - t * 0.4));
      const hour = Math.round((i / (targetLen - 1)) * 24);
      points.push({
        label: `${String(hour).padStart(2, '0')}:00`,
        price: Math.max(100, Math.round(interp)),
      });
    }
    for (let i = 0; i < raw.length; i++) {
      const idx = synthCount + i;
      const isLast = idx === targetLen - 1;
      const hour = Math.round((idx / (targetLen - 1)) * 24);
      points.push({
        label: isLast ? 'Live' : `${String(hour).padStart(2, '0')}:00`,
        price: isLast ? current : raw[i],
      });
    }
    return points;
  }

  if (timeframe === '1m') {
    const count = 16;
    const startFactor = 0.82 + ((seed % 26) / 100); // 0.82x .. 1.07x
    const startPrice = Math.max(100, Math.round(base * startFactor));
    const points: StockChartPoint[] = [];

    for (let i = 0; i < count; i++) {
      const progress = i / (count - 1);
      const smooth = progress * progress * (3 - 2 * progress);
      const trend = startPrice + (current - startPrice) * smooth;
      const damp = 1 - Math.pow(progress, 2.2);
      const wave =
        (Math.sin(i * 1.15 + (seed % 13)) * 0.065 +
          Math.cos(i * 0.55 + (seed % 5)) * 0.035) *
        damp;
      const dayAgo = Math.round((1 - progress) * 30);
      const price =
        i === count - 1 ? current : Math.max(100, Math.round(trend * (1 + wave)));
      points.push({
        label: dayAgo === 0 ? 'Hari Ini' : `H-${dayAgo}`,
        price,
      });
    }
    return points;
  }

  // '1y' (1 Tahun - 13 points across 12 months)
  const count = 13;
  const startFactor = 0.58 + ((seed % 34) / 100); // 0.58x .. 0.91x
  const startPrice = Math.max(100, Math.round(base * startFactor));
  const points: StockChartPoint[] = [];

  for (let i = 0; i < count; i++) {
    const progress = i / (count - 1);
    const smooth = Math.pow(progress, 1.15);
    const trend = startPrice + (current - startPrice) * smooth;
    const damp = 1 - Math.pow(progress, 2.4);
    const wave =
      (Math.sin(i * 0.95 + (seed % 17)) * 0.12 +
        Math.cos(i * 0.45 + (seed % 9)) * 0.07) *
      damp;
    const monthsAgo = count - 1 - i;
    const price =
      i === count - 1 ? current : Math.max(100, Math.round(trend * (1 + wave)));
    points.push({
      label: monthsAgo === 0 ? 'Bln Ini' : `-${monthsAgo} Bln`,
      price,
    });
  }
  return points;
}

export interface MarketTradeExecution {
  ticker: string;
  action: 'buy' | 'sell';
  shares: number;
  executedUnitPrice: number;
  nextGlobalPrice: number;
}

export async function executeGlobalMarketTrade(
  user: User,
  params: {
    ticker: string;
    action: 'buy' | 'sell';
    shares: number;
    playerName: string;
    expectedMaxCost?: number;
  }
): Promise<MarketTradeExecution> {
  if (!user.emailVerified) {
    throw new Error('Akun Google harus terverifikasi untuk transaksi bursa global.');
  }

  const shares = Math.max(1, Math.min(1000, Math.floor(params.shares)));
  const cleanName = sanitizeTraderName(params.playerName || user.displayName || 'Trader');
  const docPath = `${WORM_MARKET_COLLECTION}/${params.ticker}`;
  const docRef = doc(db, WORM_MARKET_COLLECTION, params.ticker);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists()) {
        throw new Error('Saham cacing belum terdaftar di bursa.');
      }

      const data = snap.data();
      const currentPrice = Math.max(100, Math.round(Number(data.currentPrice)));
      const basePrice = Math.max(500, Math.round(Number(data.basePrice)));
      const prevHigh = typeof data.dayHigh === 'number' ? data.dayHigh : currentPrice;
      const prevLow = typeof data.dayLow === 'number' ? data.dayLow : currentPrice;
      const prevTotalShares = typeof data.totalShares === 'number' ? data.totalShares : 0;
      const prevVolume = typeof data.volume === 'number' ? data.volume : 0;
      const prevHistory = Array.isArray(data.priceHistory)
        ? data.priceHistory.filter((n): n is number => typeof n === 'number' && n > 0)
        : [currentPrice];

      if (
        params.action === 'buy' &&
        typeof params.expectedMaxCost === 'number' &&
        currentPrice * shares > params.expectedMaxCost
      ) {
        throw new Error('Koin tidak cukup untuk harga pasar terkini.');
      }

      // Dynamic global market price impact bounded inside [0.72x, 1.38x] per transaction
      let nextPrice = currentPrice;
      if (params.action === 'buy') {
        const impactRatio = Math.min(0.35, 0.035 * shares);
        const rawNext = Math.round(currentPrice * (1 + impactRatio));
        const maxGlobalCap = Math.min(450_000, Math.round(basePrice * 4));
        const minStepUp = Math.min(maxGlobalCap, currentPrice + Math.max(15, Math.round(currentPrice * 0.015)));
        nextPrice = Math.max(minStepUp, Math.min(maxGlobalCap, rawNext));
      } else {
        const impactRatio = Math.min(0.26, 0.03 * shares);
        const rawNext = Math.round(currentPrice * (1 - impactRatio));
        const minGlobalFloor = Math.max(100, Math.round(basePrice * 0.45));
        const ruleFloor = Math.ceil(currentPrice * 0.71);
        nextPrice = Math.max(minGlobalFloor, ruleFloor, Math.min(currentPrice, rawNext));
      }

      const nextHistory = [...prevHistory.slice(-11), nextPrice];
      const nextDayHigh = Math.max(prevHigh, nextPrice);
      const nextDayLow = Math.min(prevLow, nextPrice);
      const nextTotalShares =
        params.action === 'buy'
          ? prevTotalShares + shares
          : Math.max(0, prevTotalShares - shares);

      const skinId = typeof data.skinId === 'string' ? data.skinId : params.ticker.toLowerCase();
      const totalCoins = currentPrice * shares;
      const sellCalc =
        params.action === 'sell'
          ? calculateStockSellBreakdown(currentPrice, shares)
          : null;
      const feeCoins = sellCalc ? sellCalc.feeCoins : 0;
      const netCoins = sellCalc ? sellCalc.netProceeds : totalCoins;

      tx.update(docRef, {
        currentPrice: nextPrice,
        prevPrice: currentPrice,
        dayHigh: nextDayHigh,
        dayLow: nextDayLow,
        totalShares: nextTotalShares,
        volume: prevVolume + shares,
        priceHistory: nextHistory,
        lastTraderUid: user.uid,
        lastTraderName: cleanName,
        lastAction: params.action,
        updatedAt: serverTimestamp(),
      });

      const tradeRef = doc(collection(db, WORM_MARKET_TRADES_COLLECTION));
      tx.set(tradeRef, {
        ticker: params.ticker,
        skinId,
        action: params.action,
        shares,
        unitPrice: currentPrice,
        totalCoins,
        feeCoins,
        netCoins,
        nextPrice,
        traderUid: user.uid,
        traderName: cleanName,
        createdAt: serverTimestamp(),
      });

      return {
        ticker: params.ticker,
        action: params.action,
        shares,
        executedUnitPrice: currentPrice,
        nextGlobalPrice: nextPrice,
      };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Koin tidak cukup') ||
        error.message.includes('Saham cacing belum terdaftar'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}
