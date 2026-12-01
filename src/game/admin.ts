import { User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AdminConfig,
  AdminVoucher,
  BetSpinOddsConfig,
  BetSpinPrizeKey,
  CompanyLedgerStats,
  TopUpPackageId,
  TopUpPackagesConfig,
} from './types';

const ADMIN_SESSION_KEY = 'worm_arena_admin_session_v2';
const ADMIN_CONFIG_KEY_V1 = 'worm_arena_admin_config_v1';
const ADMIN_CONFIG_KEY = 'worm_arena_admin_config_v2';
const ADMIN_VOUCHERS_KEY = 'worm_arena_admin_vouchers_v1';
const COMPANY_LEDGER_KEY = 'worm_arena_company_ledger_v1';
const LUCKY_SPIN_KEY = 'worm_arena_lucky_spin_v1';

const ADMIN_USERNAME = 'admin1234';
const ADMIN_PASSWORD = 'Wm#94xKp!2026z';

const BOOTSTRAPPED_ADMIN_EMAILS = new Set([
  'aaldi907943@gmail.com',
  'palenxaldi@gmail.com',
]);

export const TOPUP_PACKAGE_IDS: readonly TopUpPackageId[] = [
  'pack-starter',
  'pack-arena',
  'pack-trader',
  'pack-investor',
  'pack-sultan',
];

export const DEFAULT_TOPUP_PACKAGES_CONFIG: TopUpPackagesConfig = {
  'pack-starter': { baseCoins: 500, bonusCoins: 0, priceIdr: 5000 },
  'pack-arena': { baseCoins: 1500, bonusCoins: 150, priceIdr: 15000 },
  'pack-trader': { baseCoins: 5000, bonusCoins: 750, priceIdr: 45000 },
  'pack-investor': { baseCoins: 12500, bonusCoins: 2500, priceIdr: 99000 },
  'pack-sultan': { baseCoins: 30000, bonusCoins: 7500, priceIdr: 199000 },
};

export const BET_SPIN_PRIZE_KEYS: readonly BetSpinPrizeKey[] = [
  'p25',
  'p50',
  'p200',
  'p300',
  'p400',
  'p500',
  'p1000',
];

export const DEFAULT_BET_SPIN_ODDS: BetSpinOddsConfig = {
  p25: 44,
  p50: 28,
  p200: 13,
  p300: 7,
  p400: 4,
  p500: 3,
  p1000: 1,
};

export const DEFAULT_ADMIN_CONFIG: AdminConfig = {
  rankedCoinRatePct: 0.5,
  rankedKillCoinRatePct: 0.2,
  rankedRpBonusPct: 45,
  stockSellFeePct: 10,
  withdrawFeePct: 10,
  withdrawMinCoins: 500,
  withdrawCoinToIdr: 10,
  luckySpinCostCoins: 100,
  betSpinOdds: { ...DEFAULT_BET_SPIN_ODDS },
  topUpPackages: {
    'pack-starter': { ...DEFAULT_TOPUP_PACKAGES_CONFIG['pack-starter'] },
    'pack-arena': { ...DEFAULT_TOPUP_PACKAGES_CONFIG['pack-arena'] },
    'pack-trader': { ...DEFAULT_TOPUP_PACKAGES_CONFIG['pack-trader'] },
    'pack-investor': { ...DEFAULT_TOPUP_PACKAGES_CONFIG['pack-investor'] },
    'pack-sultan': { ...DEFAULT_TOPUP_PACKAGES_CONFIG['pack-sultan'] },
  },
  topUpQrisLabel: 'WORM ARENA OFFICIAL',
  topUpQrisImage: '',
  topUpQrisNote: 'Scan QRIS resmi dari Admin lalu ajukan konfirmasi Top Up.',
  features: {
    topUpEnabled: true,
    withdrawEnabled: true,
    marketEnabled: true,
    rankedModesEnabled: true,
    luckySpinEnabled: true,
  },
  announcement: '',
};

const DEFAULT_VOUCHERS: AdminVoucher[] = [
  { code: 'WORM1000', bonusCoins: 1000, active: true, createdAt: 1700000000000 },
  { code: 'BURSA5000', bonusCoins: 5000, active: true, createdAt: 1700000000001 },
  { code: 'APEXVIP', bonusCoins: 12000, active: true, createdAt: 1700000000002 },
];

const DEFAULT_COMPANY_LEDGER: CompanyLedgerStats = {
  topUpRevenueIdr: 0,
  topUpCoinsIssued: 0,
  withdrawFeeIdr: 0,
  withdrawNetPaidIdr: 0,
  withdrawCoinsProcessed: 0,
  stockFeeCoins: 0,
  stockTradesCount: 0,
  spinCoinsIn: 0,
  spinCoinsOut: 0,
  updatedAt: Date.now(),
};

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function clampRatePct(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  const rounded = Math.round(val * 10) / 10;
  return Math.max(min, Math.min(max, rounded));
}

function sanitizeTopUpPackages(raw: unknown): TopUpPackagesConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : undefined;
  const result = {} as TopUpPackagesConfig;
  for (const id of TOPUP_PACKAGE_IDS) {
    const def = DEFAULT_TOPUP_PACKAGES_CONFIG[id];
    const item = obj?.[id] && typeof obj[id] === 'object' ? (obj[id] as Record<string, unknown>) : undefined;
    result[id] = {
      baseCoins: clampInt(item?.baseCoins, def.baseCoins, 10, 1000000),
      bonusCoins: clampInt(item?.bonusCoins, def.bonusCoins, 0, 500000),
      priceIdr: clampInt(item?.priceIdr, def.priceIdr, 1000, 50000000),
    };
  }
  return result;
}

export function sanitizeBetSpinOdds(raw: unknown): BetSpinOddsConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : undefined;
  const result = {} as BetSpinOddsConfig;
  let total = 0;
  for (const key of BET_SPIN_PRIZE_KEYS) {
    const val = clampRatePct(obj?.[key], DEFAULT_BET_SPIN_ODDS[key], 0, 100);
    result[key] = val;
    total += val;
  }
  if (total <= 0) {
    return { ...DEFAULT_BET_SPIN_ODDS };
  }
  return result;
}

export function cloneAdminConfig(config: AdminConfig): AdminConfig {
  return {
    ...config,
    betSpinOdds: sanitizeBetSpinOdds(config.betSpinOdds),
    topUpPackages: sanitizeTopUpPackages(config.topUpPackages),
    features: { ...config.features },
  };
}

function sanitizeQrisImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 45000) return '';
  if (trimmed.startsWith('https://')) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function sanitizeAdminConfig(raw: Partial<AdminConfig> | null | undefined): AdminConfig {
  if (!raw || typeof raw !== 'object') {
    return cloneAdminConfig(DEFAULT_ADMIN_CONFIG);
  }
  const f = raw.features && typeof raw.features === 'object' ? raw.features : undefined;
  return {
    rankedCoinRatePct: clampRatePct(
      raw.rankedCoinRatePct,
      DEFAULT_ADMIN_CONFIG.rankedCoinRatePct,
      0.1,
      100
    ),
    rankedKillCoinRatePct: clampRatePct(
      raw.rankedKillCoinRatePct,
      DEFAULT_ADMIN_CONFIG.rankedKillCoinRatePct,
      0.1,
      25
    ),
    rankedRpBonusPct: clampInt(raw.rankedRpBonusPct, DEFAULT_ADMIN_CONFIG.rankedRpBonusPct, 0, 200),
    stockSellFeePct: clampInt(raw.stockSellFeePct, DEFAULT_ADMIN_CONFIG.stockSellFeePct, 0, 30),
    withdrawFeePct: clampInt(raw.withdrawFeePct, DEFAULT_ADMIN_CONFIG.withdrawFeePct, 0, 30),
    withdrawMinCoins: clampInt(
      raw.withdrawMinCoins,
      DEFAULT_ADMIN_CONFIG.withdrawMinCoins,
      100,
      50000
    ),
    withdrawCoinToIdr: clampInt(
      raw.withdrawCoinToIdr,
      DEFAULT_ADMIN_CONFIG.withdrawCoinToIdr,
      1,
      1000
    ),
    luckySpinCostCoins: clampInt(
      raw.luckySpinCostCoins,
      DEFAULT_ADMIN_CONFIG.luckySpinCostCoins,
      10,
      50000
    ),
    betSpinOdds: sanitizeBetSpinOdds(raw.betSpinOdds),
    topUpPackages: sanitizeTopUpPackages(raw.topUpPackages),
    topUpQrisLabel:
      typeof raw.topUpQrisLabel === 'string'
        ? raw.topUpQrisLabel.trim().slice(0, 60)
        : DEFAULT_ADMIN_CONFIG.topUpQrisLabel,
    topUpQrisImage: sanitizeQrisImageUrl(raw.topUpQrisImage),
    topUpQrisNote:
      typeof raw.topUpQrisNote === 'string'
        ? raw.topUpQrisNote.trim().slice(0, 160)
        : DEFAULT_ADMIN_CONFIG.topUpQrisNote,
    features: {
      topUpEnabled:
        typeof f?.topUpEnabled === 'boolean'
          ? f.topUpEnabled
          : DEFAULT_ADMIN_CONFIG.features.topUpEnabled,
      withdrawEnabled:
        typeof f?.withdrawEnabled === 'boolean'
          ? f.withdrawEnabled
          : DEFAULT_ADMIN_CONFIG.features.withdrawEnabled,
      marketEnabled:
        typeof f?.marketEnabled === 'boolean'
          ? f.marketEnabled
          : DEFAULT_ADMIN_CONFIG.features.marketEnabled,
      rankedModesEnabled:
        typeof f?.rankedModesEnabled === 'boolean'
          ? f.rankedModesEnabled
          : DEFAULT_ADMIN_CONFIG.features.rankedModesEnabled,
      luckySpinEnabled:
        typeof f?.luckySpinEnabled === 'boolean'
          ? f.luckySpinEnabled
          : DEFAULT_ADMIN_CONFIG.features.luckySpinEnabled,
    },
    announcement:
      typeof raw.announcement === 'string' ? raw.announcement.trim().slice(0, 120) : '',
  };
}

export function verifyAdminCredentials(username: string, password: string): boolean {
  return username.trim() === ADMIN_USERNAME && password === ADMIN_PASSWORD;
}

export function isAdminSessionActive(): boolean {
  try {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === 'active';
  } catch {
    return false;
  }
}

export function loginAdminSession(username: string, password: string): boolean {
  if (!verifyAdminCredentials(username, password)) {
    return false;
  }
  try {
    sessionStorage.setItem(ADMIN_SESSION_KEY, 'active');
  } catch {
    // Ignore sessionStorage errors
  }
  return true;
}

export function logoutAdminSession(): void {
  try {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {
    // Ignore sessionStorage errors
  }
}

export function isGoogleAdminUser(user: User | null): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  return BOOTSTRAPPED_ADMIN_EMAILS.has(user.email.toLowerCase());
}

export function loadAdminConfig(): AdminConfig {
  try {
    const raw = localStorage.getItem(ADMIN_CONFIG_KEY);
    if (raw) {
      return sanitizeAdminConfig(JSON.parse(raw) as Partial<AdminConfig>);
    }
    const legacyRaw = localStorage.getItem(ADMIN_CONFIG_KEY_V1);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<AdminConfig>;
      const migrated = sanitizeAdminConfig({
        ...legacy,
        rankedCoinRatePct: DEFAULT_ADMIN_CONFIG.rankedCoinRatePct,
        rankedKillCoinRatePct: DEFAULT_ADMIN_CONFIG.rankedKillCoinRatePct,
      });
      localStorage.setItem(ADMIN_CONFIG_KEY, JSON.stringify(migrated));
      return migrated;
    }
    return cloneAdminConfig(DEFAULT_ADMIN_CONFIG);
  } catch {
    return cloneAdminConfig(DEFAULT_ADMIN_CONFIG);
  }
}

export function saveAdminConfig(config: AdminConfig): AdminConfig {
  const clean = sanitizeAdminConfig(config);
  try {
    localStorage.setItem(ADMIN_CONFIG_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
  return clean;
}

export function resetAdminConfig(): AdminConfig {
  return saveAdminConfig(DEFAULT_ADMIN_CONFIG);
}

export function loadAdminVouchers(): AdminVoucher[] {
  try {
    const raw = localStorage.getItem(ADMIN_VOUCHERS_KEY);
    if (!raw) {
      saveAdminVouchers(DEFAULT_VOUCHERS);
      return DEFAULT_VOUCHERS.map((v) => ({ ...v }));
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_VOUCHERS.map((v) => ({ ...v }));
    return parsed
      .filter(
        (v): v is AdminVoucher =>
          Boolean(v) &&
          typeof v.code === 'string' &&
          v.code.trim().length > 0 &&
          typeof v.bonusCoins === 'number' &&
          v.bonusCoins > 0 &&
          typeof v.active === 'boolean'
      )
      .map((v) => ({
        code: v.code.trim().toUpperCase().slice(0, 16),
        bonusCoins: Math.max(10, Math.min(1000000, Math.round(v.bonusCoins))),
        active: v.active,
        createdAt: typeof v.createdAt === 'number' ? v.createdAt : Date.now(),
      }));
  } catch {
    return DEFAULT_VOUCHERS.map((v) => ({ ...v }));
  }
}

export function saveAdminVouchers(vouchers: AdminVoucher[]): void {
  try {
    localStorage.setItem(ADMIN_VOUCHERS_KEY, JSON.stringify(vouchers.slice(0, 30)));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertAdminVoucher(rawCode: string, bonusCoins: number): AdminVoucher[] {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
  const amount = clampInt(bonusCoins, 100, 10, 1000000);
  if (code.length < 3) {
    return loadAdminVouchers();
  }
  const current = loadAdminVouchers();
  const idx = current.findIndex((v) => v.code === code);
  const nextItem: AdminVoucher = {
    code,
    bonusCoins: amount,
    active: true,
    createdAt: Date.now(),
  };
  if (idx >= 0) {
    current[idx] = nextItem;
  } else {
    current.unshift(nextItem);
  }
  saveAdminVouchers(current);
  return current;
}

export function toggleAdminVoucher(code: string): AdminVoucher[] {
  const next = loadAdminVouchers().map((v) =>
    v.code === code ? { ...v, active: !v.active } : v
  );
  saveAdminVouchers(next);
  return next;
}

export function deleteAdminVoucher(code: string): AdminVoucher[] {
  const next = loadAdminVouchers().filter((v) => v.code !== code);
  saveAdminVouchers(next);
  return next;
}

export function loadCompanyLedger(): CompanyLedgerStats {
  try {
    const raw = localStorage.getItem(COMPANY_LEDGER_KEY);
    if (!raw) return { ...DEFAULT_COMPANY_LEDGER };
    const parsed = JSON.parse(raw) as Partial<CompanyLedgerStats>;
    return {
      topUpRevenueIdr: Math.max(0, Math.round(parsed.topUpRevenueIdr ?? 0)),
      topUpCoinsIssued: Math.max(0, Math.round(parsed.topUpCoinsIssued ?? 0)),
      withdrawFeeIdr: Math.max(0, Math.round(parsed.withdrawFeeIdr ?? 0)),
      withdrawNetPaidIdr: Math.max(0, Math.round(parsed.withdrawNetPaidIdr ?? 0)),
      withdrawCoinsProcessed: Math.max(0, Math.round(parsed.withdrawCoinsProcessed ?? 0)),
      stockFeeCoins: Math.max(0, Math.round(parsed.stockFeeCoins ?? 0)),
      stockTradesCount: Math.max(0, Math.round(parsed.stockTradesCount ?? 0)),
      spinCoinsIn: Math.max(0, Math.round(parsed.spinCoinsIn ?? 0)),
      spinCoinsOut: Math.max(0, Math.round(parsed.spinCoinsOut ?? 0)),
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return { ...DEFAULT_COMPANY_LEDGER };
  }
}

function saveCompanyLedger(ledger: CompanyLedgerStats): CompanyLedgerStats {
  const next = { ...ledger, updatedAt: Date.now() };
  try {
    localStorage.setItem(COMPANY_LEDGER_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function recordTopUpLedger(priceIdr: number, coinsAdded: number): CompanyLedgerStats {
  const prev = loadCompanyLedger();
  return saveCompanyLedger({
    ...prev,
    topUpRevenueIdr: prev.topUpRevenueIdr + Math.max(0, Math.round(priceIdr)),
    topUpCoinsIssued: prev.topUpCoinsIssued + Math.max(0, Math.round(coinsAdded)),
  });
}

export function recordWithdrawLedger(
  coinsWithdrawn: number,
  feeIdr: number,
  netPaidIdr: number
): CompanyLedgerStats {
  const prev = loadCompanyLedger();
  return saveCompanyLedger({
    ...prev,
    withdrawFeeIdr: prev.withdrawFeeIdr + Math.max(0, Math.round(feeIdr)),
    withdrawNetPaidIdr: prev.withdrawNetPaidIdr + Math.max(0, Math.round(netPaidIdr)),
    withdrawCoinsProcessed: prev.withdrawCoinsProcessed + Math.max(0, Math.round(coinsWithdrawn)),
  });
}

export function recordStockSellLedger(feeCoins: number): CompanyLedgerStats {
  const prev = loadCompanyLedger();
  return saveCompanyLedger({
    ...prev,
    stockFeeCoins: prev.stockFeeCoins + Math.max(0, Math.round(feeCoins)),
    stockTradesCount: prev.stockTradesCount + 1,
  });
}

export function recordSpinLedger(coinsSpent: number, coinsWon: number): CompanyLedgerStats {
  const prev = loadCompanyLedger();
  return saveCompanyLedger({
    ...prev,
    spinCoinsIn: prev.spinCoinsIn + Math.max(0, Math.round(coinsSpent)),
    spinCoinsOut: prev.spinCoinsOut + Math.max(0, Math.round(coinsWon)),
  });
}

export function resetCompanyLedger(): CompanyLedgerStats {
  return saveCompanyLedger({ ...DEFAULT_COMPANY_LEDGER });
}

export function resetLuckySpinCooldownForAdmin(): void {
  try {
    const raw = localStorage.getItem(LUCKY_SPIN_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as {
      lastRewardLabel?: string | null;
      totalSpins?: number;
      totalGrandWins?: number;
    };
    localStorage.setItem(
      LUCKY_SPIN_KEY,
      JSON.stringify({
        lastSpinAt: null,
        lastGrandWinAt: null,
        lastRewardLabel: parsed.lastRewardLabel ?? null,
        totalSpins: typeof parsed.totalSpins === 'number' ? parsed.totalSpins : 0,
        totalGrandWins: typeof parsed.totalGrandWins === 'number' ? parsed.totalGrandWins : 0,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

// --- Firestore Global Admin Sync & Moderation ---
const APP_SETTINGS_COLLECTION = 'app_settings';
const GLOBAL_SETTINGS_DOC_ID = 'global';

export function subscribeToGlobalAppSettings(
  onUpdate: (config: AdminConfig) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const docPath = `${APP_SETTINGS_COLLECTION}/${GLOBAL_SETTINGS_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, GLOBAL_SETTINGS_DOC_ID);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      const merged = saveAdminConfig({
        rankedCoinRatePct:
          typeof d.rankedCoinRatePct === 'number'
            ? d.rankedCoinRatePct
            : DEFAULT_ADMIN_CONFIG.rankedCoinRatePct,
        rankedKillCoinRatePct:
          typeof d.rankedKillCoinRatePct === 'number'
            ? d.rankedKillCoinRatePct
            : DEFAULT_ADMIN_CONFIG.rankedKillCoinRatePct,
        rankedRpBonusPct:
          typeof d.rankedRpBonusPct === 'number'
            ? d.rankedRpBonusPct
            : DEFAULT_ADMIN_CONFIG.rankedRpBonusPct,
        stockSellFeePct:
          typeof d.stockSellFeePct === 'number'
            ? d.stockSellFeePct
            : DEFAULT_ADMIN_CONFIG.stockSellFeePct,
        withdrawFeePct:
          typeof d.withdrawFeePct === 'number'
            ? d.withdrawFeePct
            : DEFAULT_ADMIN_CONFIG.withdrawFeePct,
        withdrawMinCoins:
          typeof d.withdrawMinCoins === 'number'
            ? d.withdrawMinCoins
            : DEFAULT_ADMIN_CONFIG.withdrawMinCoins,
        withdrawCoinToIdr:
          typeof d.withdrawCoinToIdr === 'number'
            ? d.withdrawCoinToIdr
            : DEFAULT_ADMIN_CONFIG.withdrawCoinToIdr,
        luckySpinCostCoins:
          typeof d.luckySpinCostCoins === 'number'
            ? d.luckySpinCostCoins
            : DEFAULT_ADMIN_CONFIG.luckySpinCostCoins,
        betSpinOdds: sanitizeBetSpinOdds(d.betSpinOdds),
        topUpPackages: sanitizeTopUpPackages(d.topUpPackages),
        topUpQrisLabel:
          typeof d.topUpQrisLabel === 'string'
            ? d.topUpQrisLabel
            : DEFAULT_ADMIN_CONFIG.topUpQrisLabel,
        topUpQrisImage: typeof d.topUpQrisImage === 'string' ? d.topUpQrisImage : '',
        topUpQrisNote:
          typeof d.topUpQrisNote === 'string'
            ? d.topUpQrisNote
            : DEFAULT_ADMIN_CONFIG.topUpQrisNote,
        features: {
          topUpEnabled: typeof d.topUpEnabled === 'boolean' ? d.topUpEnabled : true,
          withdrawEnabled: typeof d.withdrawEnabled === 'boolean' ? d.withdrawEnabled : true,
          marketEnabled: typeof d.marketEnabled === 'boolean' ? d.marketEnabled : true,
          rankedModesEnabled:
            typeof d.rankedModesEnabled === 'boolean' ? d.rankedModesEnabled : true,
          luckySpinEnabled: typeof d.luckySpinEnabled === 'boolean' ? d.luckySpinEnabled : true,
        },
        announcement: typeof d.announcement === 'string' ? d.announcement : '',
      });
      onUpdate(merged);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, docPath);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function publishAppSettingsToFirestore(
  user: User,
  config: AdminConfig
): Promise<void> {
  if (!isGoogleAdminUser(user)) {
    throw new Error('Akun Google ini tidak terdaftar sebagai admin global terverifikasi.');
  }
  const clean = saveAdminConfig(config);
  const docPath = `${APP_SETTINGS_COLLECTION}/${GLOBAL_SETTINGS_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, GLOBAL_SETTINGS_DOC_ID);
  try {
    await setDoc(ref, {
      rankedCoinRatePct: clean.rankedCoinRatePct,
      rankedKillCoinRatePct: clean.rankedKillCoinRatePct,
      rankedRpBonusPct: clean.rankedRpBonusPct,
      stockSellFeePct: clean.stockSellFeePct,
      withdrawFeePct: clean.withdrawFeePct,
      withdrawMinCoins: clean.withdrawMinCoins,
      withdrawCoinToIdr: clean.withdrawCoinToIdr,
      luckySpinCostCoins: clean.luckySpinCostCoins,
      betSpinOdds: clean.betSpinOdds,
      topUpPackages: clean.topUpPackages,
      topUpQrisLabel: clean.topUpQrisLabel,
      topUpQrisImage: clean.topUpQrisImage,
      topUpQrisNote: clean.topUpQrisNote,
      topUpEnabled: clean.features.topUpEnabled,
      withdrawEnabled: clean.features.withdrawEnabled,
      marketEnabled: clean.features.marketEnabled,
      rankedModesEnabled: clean.features.rankedModesEnabled,
      luckySpinEnabled: clean.features.luckySpinEnabled,
      announcement: clean.announcement,
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function adminAdjustGlobalStockPrice(
  user: User,
  ticker: string,
  targetPrice: number
): Promise<void> {
  if (!isGoogleAdminUser(user)) {
    throw new Error('Masuk dengan akun Google Admin untuk mengubah harga bursa global.');
  }
  const docPath = `worm_market/${ticker}`;
  const ref = doc(db, 'worm_market', ticker);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error('Saham cacing belum diinisialisasi di server.');
    }
    const data = snap.data();
    const prevPrice = Math.max(100, Math.round(Number(data.currentPrice)));
    const nextPrice = Math.max(100, Math.min(500000, Math.round(targetPrice)));
    const prevHigh = typeof data.dayHigh === 'number' ? data.dayHigh : prevPrice;
    const prevLow = typeof data.dayLow === 'number' ? data.dayLow : prevPrice;
    const prevHistory = Array.isArray(data.priceHistory)
      ? data.priceHistory.filter((n): n is number => typeof n === 'number' && n > 0)
      : [prevPrice];

    await updateDoc(ref, {
      currentPrice: nextPrice,
      prevPrice,
      dayHigh: Math.max(prevHigh, nextPrice),
      dayLow: Math.min(prevLow, nextPrice),
      priceHistory: [...prevHistory.slice(-11), nextPrice],
      lastTraderUid: user.uid,
      lastTraderName: 'Admin',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('belum diinisialisasi')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function adminDeleteLeaderboardEntry(user: User, entryId: string): Promise<void> {
  if (!isGoogleAdminUser(user)) {
    throw new Error('Masuk dengan akun Google Admin untuk memoderasi skor global.');
  }
  const docPath = `leaderboard/${entryId}`;
  try {
    await deleteDoc(doc(db, 'leaderboard', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function adminDeletePlayerRank(user: User, userId: string): Promise<void> {
  if (!isGoogleAdminUser(user)) {
    throw new Error('Masuk dengan akun Google Admin untuk memoderasi pangkat global.');
  }
  const docPath = `player_ranks/${userId}`;
  try {
    await deleteDoc(doc(db, 'player_ranks', userId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
