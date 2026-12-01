import { User } from 'firebase/auth';
import {
  CheckCircle2,
  Coins,
  Eye,
  EyeOff,
  Globe,
  Lock,
  LogIn,
  LogOut,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Ticket,
  Trash2,
  TrendingUp,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  adminAdjustGlobalStockPrice,
  adminDeleteLeaderboardEntry,
  adminDeletePlayerRank,
  cloneAdminConfig,
  DEFAULT_ADMIN_CONFIG,
  DEFAULT_BET_SPIN_ODDS,
  DEFAULT_TOPUP_PACKAGES_CONFIG,
  deleteAdminVoucher,
  isGoogleAdminUser,
  loadAdminVouchers,
  loadCompanyLedger,
  loginAdminSession,
  logoutAdminSession,
  publishAppSettingsToFirestore,
  resetCompanyLedger,
  resetLuckySpinCooldownForAdmin,
  sanitizeBetSpinOdds,
  toggleAdminVoucher,
  upsertAdminVoucher,
} from '../game/admin';
import { soundEngine } from '../game/audio';
import { getSkinById } from '../game/skins';
import {
  addWalletCoins,
  approveTopUpRequest,
  approveWithdrawRequest,
  loadTopUpHistory,
  loadWithdrawHistory,
  rejectTopUpRequest,
  rejectWithdrawRequest,
  spendWalletCoins,
  TOPUP_PACKAGES,
} from '../game/storage';
import {
  AdminConfig,
  AdminVoucher,
  BetSpinPrizeKey,
  CompanyLedgerStats,
  GlobalLeaderboardRecord,
  GlobalRankRecord,
  TopUpPackageId,
  TopUpRecord,
  WithdrawRecord,
  WormMarketStock,
  WormMarketTrade,
} from '../game/types';
import { AdminFinanceChart } from './AdminFinanceChart';

const BET_SPIN_ODDS_TIERS: readonly {
  key: BetSpinPrizeKey;
  label: string;
  sublabel: string;
  isJackpot?: boolean;
}[] = [
  { key: 'p1000', label: '1.000 Koin', sublabel: '2.000 Koin di 100', isJackpot: true },
  { key: 'p500', label: '500 Koin', sublabel: '1.000 Koin di 100' },
  { key: 'p400', label: '400 Koin', sublabel: '800 Koin di 100' },
  { key: 'p300', label: '300 Koin', sublabel: '600 Koin di 100' },
  { key: 'p200', label: '200 Koin', sublabel: '400 Koin di 100' },
  { key: 'p50', label: '50 Koin', sublabel: '100 Koin di 100' },
  { key: 'p25', label: '25 Koin', sublabel: '50 Koin di 100' },
];

type AdminTabId = 'revenue' | 'economy' | 'vouchers' | 'moderation';

async function compressQrisImageFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Gagal membaca file gambar QRIS.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('File bukan gambar QRIS yang valid.'));
    el.src = dataUrl;
  });

  const maxSide = 260;
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
  const targetW = Math.max(64, Math.round(img.width * scale));
  const targetH = Math.max(64, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas browser tidak tersedia untuk memproses gambar.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  for (const quality of [0.85, 0.7, 0.52, 0.35]) {
    const jpeg = canvas.toDataURL('image/jpeg', quality);
    if (jpeg.length <= 42000) return jpeg;
  }
  throw new Error('Ukuran gambar QRIS masih terlalu besar. Gunakan gambar yang lebih kecil.');
}

interface AdminModalProps {
  isAdminLoggedIn: boolean;
  adminConfig: AdminConfig;
  walletCoins: number;
  currentUser: User | null;
  marketStocks: WormMarketStock[];
  marketTrades: WormMarketTrade[];
  globalLeaderboard: GlobalLeaderboardRecord[];
  globalRanks: GlobalRankRecord[];
  onAdminLoginChange: (loggedIn: boolean) => void;
  onUpdateAdminConfig: (nextConfig: AdminConfig) => void;
  onWalletCoinsChanged: (nextBalance: number) => void;
  onTransactionsChanged?: () => void;
  onProgressionRefresh: () => void;
  onResetLocalScores: () => void;
  onClose: () => void;
}

export function AdminModal({
  isAdminLoggedIn,
  adminConfig,
  walletCoins,
  currentUser,
  marketStocks,
  marketTrades,
  globalLeaderboard,
  globalRanks,
  onAdminLoginChange,
  onUpdateAdminConfig,
  onWalletCoinsChanged,
  onTransactionsChanged,
  onProgressionRefresh,
  onResetLocalScores,
  onClose,
}: AdminModalProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTabId>('revenue');
  const [draftConfig, setDraftConfig] = useState<AdminConfig>(() => cloneAdminConfig(adminConfig));
  const [ledger, setLedger] = useState<CompanyLedgerStats>(() => loadCompanyLedger());
  const [vouchers, setVouchers] = useState<AdminVoucher[]>(() => loadAdminVouchers());
  const [topUpHistory, setTopUpHistory] = useState<TopUpRecord[]>(() => loadTopUpHistory());
  const [withdrawHistory, setWithdrawHistory] = useState<WithdrawRecord[]>(() =>
    loadWithdrawHistory()
  );
  const [newVoucherCode, setNewVoucherCode] = useState('');
  const [newVoucherCoins, setNewVoucherCoins] = useState('1000');
  const [customWalletDelta, setCustomWalletDelta] = useState('2500');
  const [priceEdits, setPriceEdits] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    if (!isAdminLoggedIn) {
      setDraftConfig(cloneAdminConfig(adminConfig));
    } else if (activeTab === 'revenue') {
      setLedger(loadCompanyLedger());
      setTopUpHistory(loadTopUpHistory());
      setWithdrawHistory(loadWithdrawHistory());
    }
  }, [activeTab, adminConfig, isAdminLoggedIn]);

  const googleAdmin = isGoogleAdminUser(currentUser);
  const pendingTopUps = topUpHistory.filter((item) => item.status === 'pending');
  const pendingWithdraws = withdrawHistory.filter((item) => item.status === 'pending');
  const totalPendingRequests = pendingTopUps.length + pendingWithdraws.length;
  const stockFeeApproxIdr = ledger.stockFeeCoins * adminConfig.withdrawCoinToIdr;
  const totalCompanyGrossIdr =
    ledger.topUpRevenueIdr + ledger.withdrawFeeIdr + stockFeeApproxIdr;

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.unlock();
    const ok = loginAdminSession(username, password);
    if (!ok) {
      soundEngine.playUiClick();
      setLoginError('Nama pengguna atau kata sandi admin salah.');
      return;
    }
    soundEngine.playMissionComplete();
    setLoginError(null);
    setPassword('');
    setDraftConfig(cloneAdminConfig(adminConfig));
    setLedger(loadCompanyLedger());
    setVouchers(loadAdminVouchers());
    setTopUpHistory(loadTopUpHistory());
    setWithdrawHistory(loadWithdrawHistory());
    onAdminLoginChange(true);
  };

  const handleLogoutAdmin = () => {
    soundEngine.playUiClick();
    logoutAdminSession();
    onAdminLoginChange(false);
    setStatusMessage(null);
  };

  const handleSaveConfigLocal = () => {
    soundEngine.playMissionComplete();
    onUpdateAdminConfig(draftConfig);
    setStatusMessage({
      ok: true,
      text: 'Aturan ekonomi & status fitur aktif diterapkan.',
    });
  };

  const handlePublishGlobalConfig = async () => {
    if (!currentUser || !googleAdmin) {
      setStatusMessage({
        ok: false,
        text: 'Masuk dengan akun Google Admin untuk menyimpan konfigurasi ke server global.',
      });
      return;
    }
    setBusyAction(true);
    setStatusMessage(null);
    try {
      await publishAppSettingsToFirestore(currentUser, draftConfig);
      onUpdateAdminConfig(draftConfig);
      soundEngine.playMissionComplete();
      setStatusMessage({
        ok: true,
        text: 'Konfigurasi ekonomi & fitur berhasil disinkronkan ke server global!',
      });
    } catch (err) {
      setStatusMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal menyinkronkan ke server.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleResetDefaultConfig = () => {
    soundEngine.playUiClick();
    const clean = cloneAdminConfig(DEFAULT_ADMIN_CONFIG);
    setDraftConfig(clean);
    onUpdateAdminConfig(clean);
    setStatusMessage({
      ok: true,
      text: 'Tarif standar, harga Spin 1, peluang Spin 2, & paket Top Up dipulihkan.',
    });
  };

  const handleAdjustWallet = (delta: number) => {
    soundEngine.unlock();
    if (delta > 0) {
      const next = addWalletCoins(delta);
      onWalletCoinsChanged(next);
      soundEngine.playMissionComplete();
      setStatusMessage({
        ok: true,
        text: `+${delta.toLocaleString('id-ID')} Koin ditambahkan ke dompet aktif.`,
      });
    } else if (delta < 0) {
      const amount = Math.min(walletCoins, Math.abs(delta));
      if (amount <= 0) return;
      const res = spendWalletCoins(amount);
      onWalletCoinsChanged(res.balance);
      soundEngine.playUiClick();
      setStatusMessage({
        ok: true,
        text: `-${amount.toLocaleString('id-ID')} Koin dikurangi dari dompet aktif.`,
      });
    }
  };

  const handleCreateVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newVoucherCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const amount = Math.max(10, Math.floor(Number(newVoucherCoins.replace(/\D/g, '')) || 0));
    if (cleanCode.length < 3) {
      setStatusMessage({
        ok: false,
        text: 'Kode voucher minimal 3 karakter huruf/angka.',
      });
      return;
    }
    const nextList = upsertAdminVoucher(cleanCode, amount);
    setVouchers(nextList);
    setNewVoucherCode('');
    soundEngine.playMissionComplete();
    setStatusMessage({
      ok: true,
      text: `Voucher ${cleanCode} (+${amount.toLocaleString('id-ID')} Koin) aktif disimpan.`,
    });
  };

  const handleUpdateStockPrice = async (stock: WormMarketStock) => {
    if (!currentUser || !googleAdmin) {
      setStatusMessage({
        ok: false,
        text: 'Masuk dengan akun Google Admin untuk mengubah harga bursa global.',
      });
      return;
    }
    const raw = priceEdits[stock.ticker] ?? String(stock.currentPrice);
    const parsed = Math.max(100, Math.min(500000, Math.round(Number(raw.replace(/\D/g, '')) || 0)));
    setBusyAction(true);
    setStatusMessage(null);
    try {
      await adminAdjustGlobalStockPrice(currentUser, stock.ticker, parsed);
      soundEngine.playMissionComplete();
      setStatusMessage({
        ok: true,
        text: `Harga global ${stock.ticker} diperbarui menjadi ${parsed.toLocaleString('id-ID')} Koin.`,
      });
    } catch (err) {
      setStatusMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal memperbarui harga saham.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteGlobalScore = async (entryId: string, playerName: string) => {
    if (!currentUser || !googleAdmin) return;
    setBusyAction(true);
    try {
      await adminDeleteLeaderboardEntry(currentUser, entryId);
      soundEngine.playUiClick();
      setStatusMessage({
        ok: true,
        text: `Entri leaderboard "${playerName}" dihapus dari server.`,
      });
    } catch (err) {
      setStatusMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal menghapus entri leaderboard.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteGlobalRank = async (userId: string, playerName: string) => {
    if (!currentUser || !googleAdmin) return;
    setBusyAction(true);
    try {
      await adminDeletePlayerRank(currentUser, userId);
      soundEngine.playUiClick();
      setStatusMessage({
        ok: true,
        text: `Data rank global "${playerName}" dihapus dari server.`,
      });
    } catch (err) {
      setStatusMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal menghapus data rank.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#050811]/85 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
    >
      <div
        className={`w-full my-auto bg-[#0B1120] border border-slate-700/80 rounded-2xl p-5 sm:p-6 animate-modal-enter ${
          isAdminLoggedIn ? 'max-w-2xl' : 'max-w-md'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="admin-modal-title"
                className="font-display text-lg font-bold text-white leading-tight truncate"
              >
                {isAdminLoggedIn ? 'Panel Admin Perusahaan' : 'Login Admin'}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {isAdminLoggedIn
                  ? `Masuk sebagai admin1234 · ${googleAdmin ? 'Google Admin Terverifikasi' : 'Kontrol Lokal & Keuangan'}`
                  : 'Masuk untuk mengelola tarif koin, potongan, fitur aktif, dan keuangan'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isAdminLoggedIn && (
              <button
                type="button"
                onClick={handleLogoutAdmin}
                className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-rose-500/15 border border-slate-800 hover:border-rose-500/40 text-xs font-semibold text-slate-200 hover:text-rose-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Panel Admin"
              className="w-9 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Admin Login Screen */}
        {!isAdminLoggedIn ? (
          <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-3">
              <div>
                <label
                  htmlFor="admin-login-username"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Nama Pengguna Admin
                </label>
                <input
                  id="admin-login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setLoginError(null);
                  }}
                  placeholder="Masukkan nama admin..."
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-950/90 border border-slate-700/80 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-login-password"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Password Admin
                </label>
                <div className="relative">
                  <input
                    id="admin-login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setLoginError(null);
                    }}
                    placeholder="Masukkan password admin..."
                    className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-slate-950/90 border border-slate-700/80 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-slate-200 flex items-center justify-center cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            {loginError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/12 px-3.5 py-2.5 text-xs text-rose-200">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              className="w-full h-11 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              <span>Masuk Panel Admin</span>
            </button>
          </form>
        ) : (
          <div className="mt-4 space-y-4">
            {/* 4-Tab Switcher */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('revenue')}
                className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'revenue'
                    ? 'bg-slate-800 text-emerald-300 border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Wallet className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {totalPendingRequests > 0 ? `Keuangan (${totalPendingRequests})` : 'Keuangan'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('economy')}
                className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'economy'
                    ? 'bg-slate-800 text-amber-300 border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sliders className="w-3.5 h-3.5 shrink-0" />
                <span>Ekonomi &amp; Fitur</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('vouchers')}
                className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'vouchers'
                    ? 'bg-slate-800 text-sky-300 border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Ticket className="w-3.5 h-3.5 shrink-0" />
                <span>Voucher &amp; Saldo</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('moderation')}
                className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'moderation'
                    ? 'bg-slate-800 text-rose-300 border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                <span>Bursa &amp; Skor</span>
              </button>
            </div>

            {statusMessage && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
                  statusMessage.ok
                    ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-200'
                    : 'bg-rose-500/12 border-rose-500/40 text-rose-200'
                }`}
              >
                {statusMessage.ok && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                <span>{statusMessage.text}</span>
              </div>
            )}

            {/* TAB 1: Company Revenue & Cashflow Ledger */}
            {activeTab === 'revenue' && (
              <div className="space-y-4">
                {/* Pending Admin Confirmation Queue */}
                <div className="rounded-xl border border-amber-500/40 bg-slate-900/90 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-amber-300">
                      Antrean Konfirmasi Admin ({totalPendingRequests})
                    </div>
                    <span className="text-[11px] text-slate-400">
                      Top Up &amp; Tarik Uang wajib konfirmasi
                    </span>
                  </div>

                  {totalPendingRequests === 0 ? (
                    <div className="text-xs text-slate-400 py-2">
                      Tidak ada permintaan Top Up atau Tarik Koin yang menunggu konfirmasi.
                    </div>
                  ) : (
                    <div className="max-h-[190px] overflow-y-auto divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-slate-950/60">
                      {pendingTopUps.map((req) => (
                        <div
                          key={`pending-tu-${req.id}`}
                          className="p-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">
                              Top Up · {req.packageName} ({req.playerName ?? 'Pemain'})
                            </div>
                            <div className="text-[11px] text-emerald-300 font-mono-num">
                              +{req.coinsAdded.toLocaleString('id-ID')} Koin · Rp{' '}
                              {req.priceIdr.toLocaleString('id-ID')} ({req.method.toUpperCase()})
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.unlock();
                                const res = approveTopUpRequest(req.id);
                                setTopUpHistory(res.history);
                                setLedger(loadCompanyLedger());
                                onWalletCoinsChanged(res.walletCoins);
                                onTransactionsChanged?.();
                                if (res.success) soundEngine.playMissionComplete();
                                setStatusMessage({ ok: res.success, text: res.message });
                              }}
                              className="h-8 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                            >
                              Setujui
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.unlock();
                                const res = rejectTopUpRequest(req.id);
                                setTopUpHistory(res.history);
                                onTransactionsChanged?.();
                                soundEngine.playUiClick();
                                setStatusMessage({ ok: true, text: res.message });
                              }}
                              className="h-8 px-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/40 text-rose-200 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                            >
                              Tolak
                            </button>
                          </div>
                        </div>
                      ))}

                      {pendingWithdraws.map((req) => (
                        <div
                          key={`pending-wd-${req.id}`}
                          className="p-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">
                              Tarik Koin · {req.accountName} ({req.method.toUpperCase()} {req.accountNumber})
                            </div>
                            <div className="text-[11px] text-amber-300 font-mono-num">
                              {req.coinsWithdrawn.toLocaleString('id-ID')} Koin · Cair Rp{' '}
                              {req.amountIdr.toLocaleString('id-ID')} (Pot. Rp{' '}
                              {(req.feeIdr ?? 0).toLocaleString('id-ID')})
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.unlock();
                                const res = approveWithdrawRequest(req.id);
                                setWithdrawHistory(res.history);
                                setLedger(loadCompanyLedger());
                                onWalletCoinsChanged(res.walletCoins);
                                onTransactionsChanged?.();
                                if (res.success) soundEngine.playMissionComplete();
                                setStatusMessage({ ok: res.success, text: res.message });
                              }}
                              className="h-8 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                            >
                              Setujui
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.unlock();
                                const res = rejectWithdrawRequest(req.id);
                                setWithdrawHistory(res.history);
                                onWalletCoinsChanged(res.walletCoins);
                                onTransactionsChanged?.();
                                soundEngine.playUiClick();
                                setStatusMessage({ ok: true, text: res.message });
                              }}
                              className="h-8 px-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/40 text-rose-200 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                            >
                              Tolak
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Grafik Keuntungan vs Pengeluaran Seharusnya */}
                <AdminFinanceChart
                  ledger={ledger}
                  adminConfig={adminConfig}
                  walletCoins={walletCoins}
                  topUpHistory={topUpHistory}
                  withdrawHistory={withdrawHistory}
                />

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl border border-emerald-500/30 bg-slate-900/90 p-3">
                    <div className="text-[11px] text-slate-400">Total Pemasukan</div>
                    <div className="font-mono-num text-base font-bold text-emerald-400 mt-0.5">
                      Rp {totalCompanyGrossIdr.toLocaleString('id-ID')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
                    <div className="text-[11px] text-slate-400">Omzet Top Up</div>
                    <div className="font-mono-num text-base font-bold text-amber-300 mt-0.5">
                      Rp {ledger.topUpRevenueIdr.toLocaleString('id-ID')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
                    <div className="text-[11px] text-slate-400">
                      Pot. Tarik ({adminConfig.withdrawFeePct}%)
                    </div>
                    <div className="font-mono-num text-base font-bold text-sky-300 mt-0.5">
                      Rp {ledger.withdrawFeeIdr.toLocaleString('id-ID')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
                    <div className="text-[11px] text-slate-400">
                      Pot. Saham ({adminConfig.stockSellFeePct}%)
                    </div>
                    <div className="font-mono-num text-base font-bold text-purple-300 mt-0.5">
                      {ledger.stockFeeCoins.toLocaleString('id-ID')} Koin
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Koin Terjual via Top Up</span>
                    <span className="font-mono-num font-bold text-white">
                      {ledger.topUpCoinsIssued.toLocaleString('id-ID')} Koin
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Total Pencairan Bersih ke Pemain</span>
                    <span className="font-mono-num font-bold text-rose-300">
                      Rp {ledger.withdrawNetPaidIdr.toLocaleString('id-ID')} (
                      {ledger.withdrawCoinsProcessed.toLocaleString('id-ID')} Koin)
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Transaksi Jual Saham Tercatat</span>
                    <span className="font-mono-num font-bold text-slate-200">
                      {ledger.stockTradesCount.toLocaleString('id-ID')} transaksi · Est. Rp{' '}
                      {stockFeeApproxIdr.toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Recent Withdrawals */}
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2">
                    <div className="text-xs font-bold text-slate-200">
                      Log Penarikan Terbaru ({withdrawHistory.length})
                    </div>
                    {withdrawHistory.length === 0 ? (
                      <div className="text-[11px] text-slate-400 py-3">
                        Belum ada penarikan uang.
                      </div>
                    ) : (
                      <div className="max-h-[140px] overflow-y-auto divide-y divide-slate-800/80">
                        {withdrawHistory.slice(0, 6).map((w) => (
                          <div key={w.id} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">
                                {w.accountName} · {w.method.toUpperCase()}
                              </div>
                              <div className="text-slate-400 font-mono-num">
                                Cair Rp {w.amountIdr.toLocaleString('id-ID')} ·{' '}
                                <span
                                  className={
                                    w.status === 'pending'
                                      ? 'text-amber-300'
                                      : w.status === 'rejected'
                                        ? 'text-rose-400'
                                        : 'text-emerald-400'
                                  }
                                >
                                  {w.status === 'pending'
                                    ? 'Menunggu'
                                    : w.status === 'rejected'
                                      ? 'Ditolak'
                                      : 'Disetujui'}
                                </span>
                              </div>
                            </div>
                            <span className="font-mono-num font-bold text-amber-300 shrink-0">
                              {w.coinsWithdrawn.toLocaleString('id-ID')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Recent Top-Ups & Public Stock Fee Trades */}
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2">
                    <div className="text-xs font-bold text-slate-200">
                      Log Top Up &amp; Bursa Terbaru
                    </div>
                    {topUpHistory.length === 0 && marketTrades.length === 0 ? (
                      <div className="text-[11px] text-slate-400 py-3">
                        Belum ada transaksi tercatat.
                      </div>
                    ) : (
                      <div className="max-h-[140px] overflow-y-auto divide-y divide-slate-800/80">
                        {topUpHistory.slice(0, 4).map((t) => (
                          <div key={t.id} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">{t.packageName}</div>
                              <div className="text-slate-400 font-mono-num">
                                +{t.coinsAdded.toLocaleString('id-ID')} Koin ·{' '}
                                <span
                                  className={
                                    t.status === 'pending'
                                      ? 'text-amber-300'
                                      : t.status === 'rejected'
                                        ? 'text-rose-400'
                                        : 'text-emerald-400'
                                  }
                                >
                                  {t.status === 'pending'
                                    ? 'Menunggu'
                                    : t.status === 'rejected'
                                      ? 'Ditolak'
                                      : 'Disetujui'}
                                </span>
                              </div>
                            </div>
                            <span className="font-mono-num font-bold text-emerald-400 shrink-0">
                              Rp {t.priceIdr.toLocaleString('id-ID')}
                            </span>
                          </div>
                        ))}
                        {marketTrades.slice(0, 4).map((tr) => (
                          <div key={tr.id} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-200 truncate">
                                {tr.action === 'sell' ? 'Jual' : 'Beli'} {tr.ticker} · {tr.traderName}
                              </div>
                              <div className="text-slate-400 font-mono-num">
                                Potongan: {tr.feeCoins.toLocaleString('id-ID')} Koin
                              </div>
                            </div>
                            <span className="font-mono-num font-bold text-sky-300 shrink-0">
                              {tr.shares} Lot
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setLedger(resetCompanyLedger());
                      soundEngine.playUiClick();
                      setStatusMessage({
                        ok: true,
                        text: 'Laporan keuangan perusahaan direset ke 0.',
                      });
                    }}
                    className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Catatan Keuangan</span>
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: Active Economy Rates & Feature Switches */}
            {activeTab === 'economy' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label
                      htmlFor="cfg-ranked-coin"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Koin Mode Rank (%)
                    </label>
                    <input
                      id="cfg-ranked-coin"
                      type="number"
                      min={0.1}
                      max={100}
                      step={0.1}
                      value={draftConfig.rankedCoinRatePct}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        const clean = Number.isFinite(parsed)
                          ? Math.max(0, Math.min(100, Math.round(parsed * 10) / 10))
                          : 0;
                        setDraftConfig((p) => ({
                          ...p,
                          rankedCoinRatePct: clean,
                        }));
                      }}
                      onBlur={() =>
                        setDraftConfig((p) => ({
                          ...p,
                          rankedCoinRatePct: Math.max(0.1, Math.min(100, p.rankedCoinRatePct || 0.1)),
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 font-mono-num text-sm font-bold text-amber-300 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-ranked-kill"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Koin Kill Rank (%)
                    </label>
                    <input
                      id="cfg-ranked-kill"
                      type="number"
                      min={0.1}
                      max={25}
                      step={0.1}
                      value={draftConfig.rankedKillCoinRatePct}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        const clean = Number.isFinite(parsed)
                          ? Math.max(0, Math.min(25, Math.round(parsed * 10) / 10))
                          : 0;
                        setDraftConfig((p) => ({
                          ...p,
                          rankedKillCoinRatePct: clean,
                        }));
                      }}
                      onBlur={() =>
                        setDraftConfig((p) => ({
                          ...p,
                          rankedKillCoinRatePct: Math.max(
                            0.1,
                            Math.min(25, p.rankedKillCoinRatePct || 0.1)
                          ),
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 font-mono-num text-sm font-bold text-amber-300 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-ranked-rp"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Bonus RP Rank (+%)
                    </label>
                    <input
                      id="cfg-ranked-rp"
                      type="number"
                      min={0}
                      max={200}
                      value={draftConfig.rankedRpBonusPct}
                      onChange={(e) =>
                        setDraftConfig((p) => ({
                          ...p,
                          rankedRpBonusPct: Math.max(0, Math.min(200, Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 font-mono-num text-sm font-bold text-cyan-300 focus:outline-none focus:border-cyan-400"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-stock-fee"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Potongan Jual Saham (%)
                    </label>
                    <input
                      id="cfg-stock-fee"
                      type="number"
                      min={0}
                      max={30}
                      value={draftConfig.stockSellFeePct}
                      onChange={(e) =>
                        setDraftConfig((p) => ({
                          ...p,
                          stockSellFeePct: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 font-mono-num text-sm font-bold text-rose-300 focus:outline-none focus:border-rose-400"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-withdraw-fee"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Potongan Tarik Uang (%)
                    </label>
                    <input
                      id="cfg-withdraw-fee"
                      type="number"
                      min={0}
                      max={30}
                      value={draftConfig.withdrawFeePct}
                      onChange={(e) =>
                        setDraftConfig((p) => ({
                          ...p,
                          withdrawFeePct: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 font-mono-num text-sm font-bold text-rose-300 focus:outline-none focus:border-rose-400"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-withdraw-min"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Min. Tarik (Koin)
                    </label>
                    <input
                      id="cfg-withdraw-min"
                      type="number"
                      min={100}
                      max={50000}
                      step={100}
                      value={draftConfig.withdrawMinCoins}
                      onChange={(e) =>
                        setDraftConfig((p) => ({
                          ...p,
                          withdrawMinCoins: Math.max(
                            100,
                            Math.min(50000, Number(e.target.value) || 500)
                          ),
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 font-mono-num text-sm font-bold text-white focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="cfg-coin-idr"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Kurs 1 Koin (Rp)
                    </label>
                    <input
                      id="cfg-coin-idr"
                      type="number"
                      min={1}
                      max={1000}
                      value={draftConfig.withdrawCoinToIdr}
                      onChange={(e) =>
                        setDraftConfig((p) => ({
                          ...p,
                          withdrawCoinToIdr: Math.max(
                            1,
                            Math.min(1000, Number(e.target.value) || 10)
                          ),
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 font-mono-num text-sm font-bold text-emerald-300 focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cfg-announcement"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Pengumuman Arena (Opsional)
                    </label>
                    <input
                      id="cfg-announcement"
                      type="text"
                      maxLength={120}
                      value={draftConfig.announcement}
                      onChange={(e) =>
                        setDraftConfig((p) => ({ ...p, announcement: e.target.value }))
                      }
                      placeholder="Contoh: Turnamen Rank Royale aktif"
                      className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                {/* Lucky Spin & Top Up Price Controls */}
                <div className="rounded-xl border border-amber-500/30 bg-slate-900/75 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-amber-300">
                        Kontrol Harga Lucky Spin &amp; Paket Top Up
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Atur biaya putaran Spin dan tarif Rupiah / koin seluruh paket Top Up
                      </div>
                    </div>
                  </div>

                  {/* Spin Price Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2.5">
                    <label
                      htmlFor="cfg-spin-cost"
                      className="text-xs font-bold text-white"
                    >
                      Harga 1x Lucky Spin (Koin)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="cfg-spin-cost"
                        type="number"
                        min={10}
                        max={50000}
                        step={10}
                        value={draftConfig.luckySpinCostCoins}
                        onChange={(e) => {
                          const parsed = Number(e.target.value);
                          setDraftConfig((p) => ({
                            ...p,
                            luckySpinCostCoins: Number.isFinite(parsed)
                              ? Math.max(0, Math.min(50000, Math.round(parsed)))
                              : 0,
                          }));
                        }}
                        onBlur={() =>
                          setDraftConfig((p) => ({
                            ...p,
                            luckySpinCostCoins: Math.max(
                              10,
                              Math.min(50000, p.luckySpinCostCoins || 100)
                            ),
                          }))
                        }
                        className="w-28 h-9 px-3 rounded-lg bg-slate-900 border border-slate-700 font-mono-num text-sm font-bold text-amber-300 focus:outline-none focus:border-amber-400"
                      />
                      <span className="text-[11px] text-slate-400">Koin</span>
                    </div>
                  </div>

                  {/* Top Up Packages Grid */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold text-slate-300">
                      Harga &amp; Isi Paket Top Up (Rp &amp; Koin)
                    </div>
                    <div className="space-y-1.5">
                      {TOPUP_PACKAGES.map((pkg) => {
                        const pkgId = pkg.id as TopUpPackageId;
                        const current =
                          draftConfig.topUpPackages?.[pkgId] ??
                          DEFAULT_TOPUP_PACKAGES_CONFIG[pkgId];
                        const totalCoins = current.baseCoins + current.bonusCoins;
                        return (
                          <div
                            key={pkg.id}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2"
                          >
                            <div className="sm:col-span-4 min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {pkg.name}
                                {pkg.highlight ? (
                                  <span className="text-amber-300 font-semibold">
                                    {' '}
                                    · {pkg.highlight}
                                  </span>
                                ) : null}
                              </div>
                              <div className="font-mono-num text-[11px] text-emerald-400">
                                Total: {totalCoins.toLocaleString('id-ID')} Koin
                              </div>
                            </div>

                            <div className="sm:col-span-3">
                              <label
                                htmlFor={`cfg-tu-price-${pkg.id}`}
                                className="block text-[10px] text-slate-400 mb-0.5"
                              >
                                Harga (Rp)
                              </label>
                              <input
                                id={`cfg-tu-price-${pkg.id}`}
                                type="number"
                                min={1000}
                                max={50000000}
                                step={1000}
                                value={current.priceIdr}
                                onChange={(e) => {
                                  const parsed = Number(e.target.value);
                                  const val = Number.isFinite(parsed)
                                    ? Math.max(0, Math.min(50000000, Math.round(parsed)))
                                    : 0;
                                  setDraftConfig((p) => ({
                                    ...p,
                                    topUpPackages: {
                                      ...p.topUpPackages,
                                      [pkgId]: { ...current, priceIdr: val },
                                    },
                                  }));
                                }}
                                onBlur={() =>
                                  setDraftConfig((p) => {
                                    const cur = p.topUpPackages[pkgId];
                                    return {
                                      ...p,
                                      topUpPackages: {
                                        ...p.topUpPackages,
                                        [pkgId]: {
                                          ...cur,
                                          priceIdr: Math.max(
                                            1000,
                                            Math.min(
                                              50000000,
                                              cur.priceIdr || DEFAULT_TOPUP_PACKAGES_CONFIG[pkgId].priceIdr
                                            )
                                          ),
                                        },
                                      },
                                    };
                                  })
                                }
                                className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 font-mono-num text-xs font-bold text-amber-300 focus:outline-none focus:border-amber-400"
                              />
                            </div>

                            <div className="sm:col-span-3">
                              <label
                                htmlFor={`cfg-tu-base-${pkg.id}`}
                                className="block text-[10px] text-slate-400 mb-0.5"
                              >
                                Koin Dasar
                              </label>
                              <input
                                id={`cfg-tu-base-${pkg.id}`}
                                type="number"
                                min={10}
                                max={1000000}
                                step={100}
                                value={current.baseCoins}
                                onChange={(e) => {
                                  const parsed = Number(e.target.value);
                                  const val = Number.isFinite(parsed)
                                    ? Math.max(0, Math.min(1000000, Math.round(parsed)))
                                    : 0;
                                  setDraftConfig((p) => ({
                                    ...p,
                                    topUpPackages: {
                                      ...p.topUpPackages,
                                      [pkgId]: { ...current, baseCoins: val },
                                    },
                                  }));
                                }}
                                onBlur={() =>
                                  setDraftConfig((p) => {
                                    const cur = p.topUpPackages[pkgId];
                                    return {
                                      ...p,
                                      topUpPackages: {
                                        ...p.topUpPackages,
                                        [pkgId]: {
                                          ...cur,
                                          baseCoins: Math.max(
                                            10,
                                            Math.min(
                                              1000000,
                                              cur.baseCoins || DEFAULT_TOPUP_PACKAGES_CONFIG[pkgId].baseCoins
                                            )
                                          ),
                                        },
                                      },
                                    };
                                  })
                                }
                                className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 font-mono-num text-xs font-bold text-sky-300 focus:outline-none focus:border-sky-400"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label
                                htmlFor={`cfg-tu-bonus-${pkg.id}`}
                                className="block text-[10px] text-slate-400 mb-0.5"
                              >
                                Bonus
                              </label>
                              <input
                                id={`cfg-tu-bonus-${pkg.id}`}
                                type="number"
                                min={0}
                                max={500000}
                                step={50}
                                value={current.bonusCoins}
                                onChange={(e) => {
                                  const parsed = Number(e.target.value);
                                  const val = Number.isFinite(parsed)
                                    ? Math.max(0, Math.min(500000, Math.round(parsed)))
                                    : 0;
                                  setDraftConfig((p) => ({
                                    ...p,
                                    topUpPackages: {
                                      ...p.topUpPackages,
                                      [pkgId]: { ...current, bonusCoins: val },
                                    },
                                  }));
                                }}
                                className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 font-mono-num text-xs font-bold text-emerald-300 focus:outline-none focus:border-emerald-400"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Spin 2 (Bet 50 / 100 Coins) Win Percentage Controls */}
                <div className="rounded-xl border border-emerald-500/30 bg-slate-900/75 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-emerald-300">
                        Persentase Menang Spin 2 (Taruhan 50 / 100 Koin)
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Atur peluang (%) menang 1.000 Koin &amp; hadiah lainnya
                      </div>
                    </div>

                    {(() => {
                      const odds = draftConfig.betSpinOdds ?? DEFAULT_BET_SPIN_ODDS;
                      const totalPct = BET_SPIN_ODDS_TIERS.reduce(
                        (sum, tier) => sum + (odds[tier.key] ?? 0),
                        0
                      );
                      const roundedTotal = Math.round(totalPct * 10) / 10;
                      const balanced = Math.abs(roundedTotal - 100) < 0.05;
                      return (
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono-num text-[11px] font-bold px-2 py-0.5 rounded-md ${
                              balanced
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            Total: {roundedTotal}%
                          </span>
                          {!balanced && totalPct > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const keys = BET_SPIN_ODDS_TIERS.map((t) => t.key);
                                const nextOdds = { ...odds };
                                let running = 0;
                                keys.forEach((k, idx) => {
                                  if (idx === keys.length - 1) {
                                    nextOdds[k] = Math.max(
                                      0,
                                      Math.round((100 - running) * 10) / 10
                                    );
                                  } else {
                                    const scaled =
                                      Math.round(((odds[k] / totalPct) * 100) * 10) / 10;
                                    nextOdds[k] = Math.max(0, Math.min(100, scaled));
                                    running += nextOdds[k];
                                  }
                                });
                                soundEngine.playUiClick();
                                setDraftConfig((p) => ({
                                  ...p,
                                  betSpinOdds: sanitizeBetSpinOdds(nextOdds),
                                }));
                              }}
                              className="h-7 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-bold text-slate-200 cursor-pointer whitespace-nowrap"
                            >
                              Seimbangkan 100%
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {BET_SPIN_ODDS_TIERS.map((tier) => {
                      const odds = draftConfig.betSpinOdds ?? DEFAULT_BET_SPIN_ODDS;
                      const val = odds[tier.key] ?? DEFAULT_BET_SPIN_ODDS[tier.key];
                      const totalWeight = BET_SPIN_ODDS_TIERS.reduce(
                        (sum, t) => sum + (odds[t.key] ?? 0),
                        0
                      );
                      const effectivePct =
                        totalWeight > 0 ? ((val / totalWeight) * 100).toFixed(1) : '0.0';

                      return (
                        <div
                          key={tier.key}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                            tier.isJackpot
                              ? 'border-amber-400/50 bg-amber-500/10 sm:col-span-2'
                              : 'border-slate-800 bg-slate-950/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <div
                              className={`text-xs font-bold truncate ${
                                tier.isJackpot ? 'text-amber-300' : 'text-white'
                              }`}
                            >
                              {tier.isJackpot ? `Jackpot ${tier.label}` : `Hadiah ${tier.label}`}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono-num">
                              {tier.sublabel} · Efektif {effectivePct}%
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <input
                              id={`cfg-bet-odds-${tier.key}`}
                              type="number"
                              min={0}
                              max={100}
                              step={0.5}
                              value={val}
                              onChange={(e) => {
                                const parsed = Number(e.target.value);
                                const clean = Number.isFinite(parsed)
                                  ? Math.max(0, Math.min(100, Math.round(parsed * 10) / 10))
                                  : 0;
                                setDraftConfig((p) => ({
                                  ...p,
                                  betSpinOdds: {
                                    ...(p.betSpinOdds ?? DEFAULT_BET_SPIN_ODDS),
                                    [tier.key]: clean,
                                  },
                                }));
                              }}
                              onBlur={() =>
                                setDraftConfig((p) => ({
                                  ...p,
                                  betSpinOdds: sanitizeBetSpinOdds(p.betSpinOdds),
                                }))
                              }
                              className={`w-20 h-8 px-2.5 rounded-lg bg-slate-900 border font-mono-num text-xs font-bold focus:outline-none ${
                                tier.isJackpot
                                  ? 'border-amber-400/60 text-amber-300 focus:border-amber-300'
                                  : 'border-slate-700 text-emerald-300 focus:border-emerald-400'
                              }`}
                            />
                            <span className="text-[11px] text-slate-400">%</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Admin QRIS Top Up Sender (QRIS Only) */}
                <div className="rounded-xl border border-sky-500/30 bg-slate-900/75 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <QrCode className="w-4 h-4 text-sky-300 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-sky-300">
                          Kirim QRIS Top Up ke Pemain (Hanya QRIS)
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Pemain hanya melihat metode QRIS ini di menu Top Up tanpa e-wallet lain
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="cfg-qris-label"
                        className="block text-[11px] font-semibold text-slate-300 mb-1"
                      >
                        Nama Merchant / Penerima QRIS
                      </label>
                      <input
                        id="cfg-qris-label"
                        type="text"
                        maxLength={60}
                        value={draftConfig.topUpQrisLabel}
                        onChange={(e) =>
                          setDraftConfig((p) => ({ ...p, topUpQrisLabel: e.target.value }))
                        }
                        placeholder="WORM ARENA OFFICIAL"
                        className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-xs font-semibold text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                      />
                    </div>

                    <div>
                      <div className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Upload Gambar QRIS
                      </div>
                      <div className="flex items-center gap-1.5">
                        <label className="h-9 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Pilih Gambar</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              try {
                                const compressed = await compressQrisImageFile(file);
                                setDraftConfig((p) => ({ ...p, topUpQrisImage: compressed }));
                                soundEngine.playMissionComplete();
                                setStatusMessage({
                                  ok: true,
                                  text: 'Gambar QRIS siap dikirim. Klik Terapkan Sekarang atau Sinkron Global.',
                                });
                              } catch (err) {
                                setStatusMessage({
                                  ok: false,
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : 'Gagal memproses gambar QRIS.',
                                });
                              }
                            }}
                          />
                        </label>
                        {draftConfig.topUpQrisImage && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftConfig((p) => ({ ...p, topUpQrisImage: '' }))
                            }
                            className="h-9 px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-qris-link"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Atau Tempel URL Gambar QRIS (https://)
                    </label>
                    <input
                      id="cfg-qris-link"
                      type="url"
                      value={
                        draftConfig.topUpQrisImage.startsWith('https://')
                          ? draftConfig.topUpQrisImage
                          : ''
                      }
                      onChange={(e) =>
                        setDraftConfig((p) => ({ ...p, topUpQrisImage: e.target.value.trim() }))
                      }
                      placeholder="https://... (kosongkan jika sudah upload gambar di atas)"
                      className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-qris-note"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Catatan QRIS untuk Pemain
                    </label>
                    <input
                      id="cfg-qris-note"
                      type="text"
                      maxLength={160}
                      value={draftConfig.topUpQrisNote}
                      onChange={(e) =>
                        setDraftConfig((p) => ({ ...p, topUpQrisNote: e.target.value }))
                      }
                      placeholder="Scan QRIS resmi dari Admin lalu ajukan konfirmasi Top Up."
                      className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                  </div>

                  {draftConfig.topUpQrisImage && (
                    <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                      <div className="w-16 h-16 rounded-lg bg-white p-1 shrink-0 flex items-center justify-center">
                        <img
                          src={draftConfig.topUpQrisImage}
                          alt="Pratinjau QRIS Admin"
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 text-[11px]">
                        <div className="font-bold text-white truncate">
                          Pratinjau QRIS · {draftConfig.topUpQrisLabel || 'WORM ARENA OFFICIAL'}
                        </div>
                        <div className="text-slate-400">
                          Siap ditampilkan ke user pada menu Top Up (hanya QRIS).
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Active Feature Switches */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-300">
                    Kontrol Fitur Aktif Aplikasi
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(
                      [
                        { key: 'rankedModesEnabled', label: 'Mode Rank (Royale & Single)' },
                        { key: 'marketEnabled', label: 'Bursa Saham Cacing' },
                        { key: 'topUpEnabled', label: 'Menu Top Up Koin' },
                        { key: 'withdrawEnabled', label: 'Menu Tarik Uang' },
                        { key: 'luckySpinEnabled', label: 'Lucky Spin Harian' },
                      ] as const
                    ).map((item) => {
                      const enabled = draftConfig.features[item.key];
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() =>
                            setDraftConfig((p) => ({
                              ...p,
                              features: { ...p.features, [item.key]: !enabled },
                            }))
                          }
                          className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-slate-800 bg-slate-900/80 hover:border-slate-700 text-left cursor-pointer"
                        >
                          <span className="text-xs font-semibold text-slate-200 truncate">
                            {item.label}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${
                              enabled
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {enabled ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={handleResetDefaultConfig}
                    className="h-10 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Standar</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveConfigLocal}
                      className="h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Terapkan Sekarang</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction || !googleAdmin}
                      onClick={handlePublishGlobalConfig}
                      title={
                        googleAdmin
                          ? 'Simpan ke server Firestore untuk semua pemain'
                          : 'Masuk Google Admin terlebih dahulu'
                      }
                      className="h-10 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>{busyAction ? 'Menyimpan...' : 'Sinkron Global'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: Voucher Manager & Admin Wallet Controls */}
            {activeTab === 'vouchers' && (
              <div className="space-y-4">
                {/* Wallet Tools */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Coins className="w-4 h-4 text-amber-400" />
                      <span>Kontrol Dompet Koin Aktif</span>
                    </span>
                    <span className="font-mono-num text-sm font-bold text-amber-300">
                      {walletCoins.toLocaleString('id-ID')} Koin
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleAdjustWallet(1000)}
                      className="h-9 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-mono-num text-xs font-bold cursor-pointer"
                    >
                      +1.000
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustWallet(10000)}
                      className="h-9 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-mono-num text-xs font-bold cursor-pointer"
                    >
                      +10.000
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustWallet(-500)}
                      className="h-9 px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-mono-num text-xs font-bold cursor-pointer"
                    >
                      -500
                    </button>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={customWalletDelta}
                      onChange={(e) => setCustomWalletDelta(e.target.value.replace(/\D/g, '').slice(0, 7))}
                      className="w-24 h-9 px-2.5 rounded-lg bg-slate-950 border border-slate-800 font-mono-num text-xs font-bold text-white focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleAdjustWallet(Math.max(1, Number(customWalletDelta) || 0))
                      }
                      className="h-9 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      Tambah Koin
                    </button>
                  </div>

                  <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">
                      Reset cooldown 24 jam &amp; 1 minggu hadiah grand Lucky Spin
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        resetLuckySpinCooldownForAdmin();
                        onProgressionRefresh();
                        soundEngine.playMissionComplete();
                        setStatusMessage({
                          ok: true,
                          text: 'Cooldown spin & hadiah mingguan direset — siap diputar.',
                        });
                      }}
                      className="h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
                    >
                      Reset Cooldown Spin
                    </button>
                  </div>
                </div>

                {/* Voucher Manager */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 space-y-3">
                  <div className="text-xs font-bold text-white">Kelola Kode Voucher Promo</div>
                  <form onSubmit={handleCreateVoucher} className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      maxLength={16}
                      value={newVoucherCode}
                      onChange={(e) => setNewVoucherCode(e.target.value)}
                      placeholder="Kode baru (misal BONUS2026)"
                      className="flex-1 min-w-[140px] h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-xs font-semibold text-white uppercase placeholder:normal-case placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newVoucherCoins}
                      onChange={(e) => setNewVoucherCoins(e.target.value.replace(/\D/g, '').slice(0, 7))}
                      placeholder="Koin"
                      className="w-24 h-9 px-2.5 rounded-lg bg-slate-950 border border-slate-800 font-mono-num text-xs font-bold text-amber-300 focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="submit"
                      className="h-9 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Buat Voucher</span>
                    </button>
                  </form>

                  <div className="max-h-[175px] overflow-y-auto divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-slate-950/50">
                    {vouchers.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-400">
                        Belum ada voucher tersimpan.
                      </div>
                    ) : (
                      vouchers.map((v) => (
                        <div
                          key={v.code}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-mono-num font-bold text-white">{v.code}</span>
                            <span className="font-mono-num text-amber-300 ml-2">
                              +{v.bonusCoins.toLocaleString('id-ID')} Koin
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setVouchers(toggleAdminVoucher(v.code));
                                soundEngine.playUiClick();
                              }}
                              className={`h-7 px-2.5 rounded-md text-[11px] font-bold cursor-pointer ${
                                v.active
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {v.active ? 'Aktif' : 'Nonaktif'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setVouchers(deleteAdminVoucher(v.code));
                                soundEngine.playUiClick();
                              }}
                              aria-label={`Hapus voucher ${v.code}`}
                              className="w-7 h-7 rounded-md bg-slate-900 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: Market Price Controls & Leaderboard Moderation */}
            {activeTab === 'moderation' && (
              <div className="space-y-4">
                {!googleAdmin && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>
                      Aksi bursa global &amp; hapus skor server memerlukan login akun Google Admin
                      terverifikasi di menu Pengaturan.
                    </span>
                  </div>
                )}

                {/* Global Market Price Control */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-white">
                    Kontrol Harga Saham Cacing Global
                  </div>
                  {marketStocks.length === 0 ? (
                    <div className="text-xs text-slate-400 py-3">
                      Menunggu data bursa global dimuat...
                    </div>
                  ) : (
                    <div className="max-h-[160px] overflow-y-auto divide-y divide-slate-800/80">
                      {marketStocks.map((st) => {
                        const skin = getSkinById(st.skinId);
                        const editVal = priceEdits[st.ticker] ?? String(st.currentPrice);
                        return (
                          <div
                            key={st.ticker}
                            className="py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">
                                {st.ticker} · {skin.name}
                              </div>
                              <div className="text-[11px] text-slate-400 font-mono-num">
                                Live: {st.currentPrice.toLocaleString('id-ID')} Koin · Vol{' '}
                                {st.volume.toLocaleString('id-ID')}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                type="text"
                                inputMode="numeric"
                                value={editVal}
                                onChange={(e) =>
                                  setPriceEdits((prev) => ({
                                    ...prev,
                                    [st.ticker]: e.target.value.replace(/\D/g, '').slice(0, 6),
                                  }))
                                }
                                className="w-24 h-8 px-2 rounded-lg bg-slate-950 border border-slate-800 font-mono-num text-xs font-bold text-amber-300"
                              />
                              <button
                                type="button"
                                disabled={busyAction || !googleAdmin}
                                onClick={() => handleUpdateStockPrice(st)}
                                className="h-8 px-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                              >
                                Atur
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Global Leaderboard & Rank Moderation */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 space-y-2">
                    <div className="text-xs font-bold text-slate-200">
                      Moderasi Skor Global ({globalLeaderboard.length})
                    </div>
                    {globalLeaderboard.length === 0 ? (
                      <div className="text-[11px] text-slate-400 py-3">Belum ada data skor.</div>
                    ) : (
                      <div className="max-h-[140px] overflow-y-auto divide-y divide-slate-800/80">
                        {globalLeaderboard.slice(0, 10).map((entry) => (
                          <div
                            key={entry.id}
                            className="py-1.5 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">
                                {entry.playerName}
                              </div>
                              <div className="text-slate-400 font-mono-num">
                                {entry.mode} · {entry.score.toLocaleString('id-ID')}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busyAction || !googleAdmin}
                              onClick={() => handleDeleteGlobalScore(entry.id, entry.playerName)}
                              aria-label={`Hapus skor ${entry.playerName}`}
                              className="w-7 h-7 rounded-md bg-slate-900 hover:bg-rose-500/20 disabled:opacity-40 text-slate-400 hover:text-rose-300 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 space-y-2">
                    <div className="text-xs font-bold text-slate-200">
                      Moderasi Rank Global ({globalRanks.length})
                    </div>
                    {globalRanks.length === 0 ? (
                      <div className="text-[11px] text-slate-400 py-3">Belum ada data rank.</div>
                    ) : (
                      <div className="max-h-[140px] overflow-y-auto divide-y divide-slate-800/80">
                        {globalRanks.slice(0, 10).map((rk) => (
                          <div
                            key={rk.userId}
                            className="py-1.5 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">
                                {rk.playerName}
                              </div>
                              <div className="text-slate-400 font-mono-num">
                                {rk.rp.toLocaleString('id-ID')} RP · Skor{' '}
                                {rk.bestScore.toLocaleString('id-ID')}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busyAction || !googleAdmin}
                              onClick={() => handleDeleteGlobalRank(rk.userId, rk.playerName)}
                              aria-label={`Hapus rank ${rk.playerName}`}
                              className="w-7 h-7 rounded-md bg-slate-900 hover:bg-rose-500/20 disabled:opacity-40 text-slate-400 hover:text-rose-300 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Reset Local Scores Shortcut */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-300">
                    Bersihkan papan skor &amp; rekor lokal perangkat ini
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onResetLocalScores();
                      setStatusMessage({
                        ok: true,
                        text: 'Catatan skor lokal berhasil direset.',
                      });
                    }}
                    className="h-9 px-3 rounded-lg bg-slate-800 hover:bg-rose-500/20 border border-slate-700 text-xs font-bold text-slate-200 hover:text-rose-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Reset Skor Lokal</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
