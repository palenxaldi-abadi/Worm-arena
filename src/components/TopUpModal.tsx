import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Coins,
  CreditCard,
  History,
  QrCode,
  Smartphone,
  Ticket,
  Wallet,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { loadAdminConfig, loadAdminVouchers } from '../game/admin';
import { soundEngine } from '../game/audio';
import {
  calculateWithdrawBreakdown,
  executeTopUpPurchase,
  executeWithdrawCoins,
  getAdminTopUpPackages,
  loadTopUpHistory,
  loadWithdrawHistory,
  redeemTopUpVoucher,
  WITHDRAW_PRESET_AMOUNTS,
} from '../game/storage';
import {
  AdminConfig,
  TopUpPackage,
  TopUpPaymentMethod,
  TopUpRecord,
  WithdrawMethod,
  WithdrawRecord,
} from '../game/types';

export type WalletModalTab = 'topup' | 'withdraw' | 'history';

interface TopUpModalProps {
  initialTab?: 'topup' | 'withdraw';
  walletCoins: number;
  defaultAccountName?: string;
  playerName?: string;
  adminConfig?: AdminConfig;
  onCoinsUpdated: (newWalletCoins: number) => void;
  onTransactionsChanged?: () => void;
  onClose: () => void;
}

const WITHDRAW_METHODS: { id: WithdrawMethod; label: string; icon: typeof Building2 }[] = [
  { id: 'bank', label: 'Bank', icon: Building2 },
  { id: 'dana', label: 'DANA', icon: Wallet },
  { id: 'ovo', label: 'OVO', icon: Smartphone },
  { id: 'gopay', label: 'GoPay', icon: QrCode },
];

const METHOD_LABEL: Record<TopUpRecord['method'], string> = {
  qris: 'QRIS',
  ewallet: 'E-Wallet',
  bank: 'Transfer Bank',
  pulsa: 'Pulsa',
  voucher: 'Voucher',
};

const WITHDRAW_METHOD_LABEL: Record<WithdrawMethod, string> = {
  bank: 'Transfer Bank',
  dana: 'DANA',
  ovo: 'OVO',
  gopay: 'GoPay',
};

export function TopUpModal({
  initialTab = 'topup',
  walletCoins,
  defaultAccountName = '',
  playerName = 'Pemain',
  adminConfig,
  onCoinsUpdated,
  onTransactionsChanged,
  onClose,
}: TopUpModalProps) {
  const activeConfig = adminConfig ?? loadAdminConfig();
  const minWithdrawCoins = activeConfig.withdrawMinCoins;
  const coinToIdr = activeConfig.withdrawCoinToIdr;
  const withdrawFeePct = activeConfig.withdrawFeePct;
  const topUpEnabled = activeConfig.features.topUpEnabled;
  const withdrawEnabled = activeConfig.features.withdrawEnabled;
  const topUpPackages = getAdminTopUpPackages(activeConfig);
  const activeVouchers = loadAdminVouchers().filter((v) => v.active);

  const [activeTab, setActiveTab] = useState<WalletModalTab>(initialTab);
  const [selectedPkgId, setSelectedPkgId] = useState<string>(
    () => topUpPackages[2]?.id ?? topUpPackages[0]?.id ?? 'pack-trader'
  );
  const method: TopUpPaymentMethod = 'qris';
  const qrisLabel = activeConfig.topUpQrisLabel.trim() || 'WORM ARENA OFFICIAL';
  const qrisImage = activeConfig.topUpQrisImage.trim();
  const qrisNote =
    activeConfig.topUpQrisNote.trim() ||
    'Scan QRIS resmi dari Admin lalu ajukan konfirmasi Top Up.';
  const [processing, setProcessing] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [voucherInput, setVoucherInput] = useState('');
  const [topUpHistory, setTopUpHistory] = useState<TopUpRecord[]>(() => loadTopUpHistory());
  const [withdrawHistory, setWithdrawHistory] = useState<WithdrawRecord[]>(() =>
    loadWithdrawHistory()
  );
  const pendingCount =
    topUpHistory.filter((item) => item.status === 'pending').length +
    withdrawHistory.filter((item) => item.status === 'pending').length;

  // Withdraw form state
  const [withdrawCoinsInput, setWithdrawCoinsInput] = useState<string>(() =>
    walletCoins >= minWithdrawCoins ? String(Math.min(walletCoins, Math.max(minWithdrawCoins, 1000))) : String(minWithdrawCoins)
  );
  const [withdrawMethod, setWithdrawMethod] = useState<WithdrawMethod>('dana');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState(defaultAccountName);

  const selectedPkg: TopUpPackage =
    topUpPackages.find((p) => p.id === selectedPkgId) ?? topUpPackages[0];
  const totalSelectedCoins = selectedPkg.baseCoins + selectedPkg.bonusCoins;

  const parsedWithdrawCoins = Math.max(
    0,
    Math.floor(Number(withdrawCoinsInput.replace(/\D/g, '')) || 0)
  );
  const withdrawBreakdown = calculateWithdrawBreakdown(parsedWithdrawCoins);
  const remainingAfterWithdraw = Math.max(0, walletCoins - parsedWithdrawCoins);

  const handleConfirmTopUp = () => {
    if (processing) return;
    if (!topUpEnabled) {
      setFeedback({ ok: false, text: 'Layanan Top Up sedang dinonaktifkan sementara oleh Admin.' });
      return;
    }
    soundEngine.unlock();
    setProcessing(true);
    setFeedback(null);

    window.setTimeout(() => {
      const res = executeTopUpPurchase(selectedPkg, method, playerName);
      soundEngine.playMissionComplete();
      onCoinsUpdated(res.walletCoins);
      setTopUpHistory(res.history);
      onTransactionsChanged?.();
      setProcessing(false);
      setFeedback({
        ok: true,
        text: `Permintaan Top Up ${selectedPkg.name} (+${res.record.coinsAdded.toLocaleString('id-ID')} Koin) masuk antrean konfirmasi Admin.`,
      });
    }, 450);
  };

  const handleRedeemVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!voucherInput.trim()) return;
    if (!topUpEnabled) {
      setFeedback({ ok: false, text: 'Penukaran voucher sedang dinonaktifkan sementara oleh Admin.' });
      return;
    }
    soundEngine.unlock();
    const res = redeemTopUpVoucher(voucherInput);
    if (res.success) {
      soundEngine.playMissionComplete();
      onCoinsUpdated(res.walletCoins);
      setTopUpHistory(res.history);
      onTransactionsChanged?.();
      setVoucherInput('');
    } else {
      soundEngine.playUiClick();
    }
    setFeedback({ ok: res.success, text: res.message });
  };

  const handleConfirmWithdraw = (e: React.FormEvent) => {
    e.preventDefault();
    if (processing) return;
    if (!withdrawEnabled) {
      setFeedback({ ok: false, text: 'Layanan tarik koin sedang dinonaktifkan sementara oleh Admin.' });
      return;
    }
    soundEngine.unlock();
    setProcessing(true);
    setFeedback(null);

    window.setTimeout(() => {
      const res = executeWithdrawCoins({
        coins: parsedWithdrawCoins,
        method: withdrawMethod,
        accountNumber,
        accountName,
      });
      setProcessing(false);
      setFeedback({ ok: res.success, text: res.message });
      if (res.success) {
        soundEngine.playMissionComplete();
        onCoinsUpdated(res.walletCoins);
        setWithdrawHistory(res.history);
        onTransactionsChanged?.();
        setWithdrawCoinsInput(
          res.walletCoins >= minWithdrawCoins ? String(Math.min(res.walletCoins, minWithdrawCoins)) : '0'
        );
      } else {
        soundEngine.playUiClick();
      }
    }, 450);
  };

  const combinedHistory = [
    ...topUpHistory.map((item) => ({
      id: `topup-${item.id}`,
      kind: 'topup' as const,
      title: item.packageName,
      subtitle: `${METHOD_LABEL[item.method]}${item.priceIdr > 0 ? ` · Rp ${item.priceIdr.toLocaleString('id-ID')}` : ' · Gratis'}`,
      coins: item.coinsAdded,
      status: item.status ?? 'approved',
      createdAt: item.createdAt,
    })),
    ...withdrawHistory.map((item) => ({
      id: `wd-${item.id}`,
      kind: 'withdraw' as const,
      title: `Tarik ke ${WITHDRAW_METHOD_LABEL[item.method]}`,
      subtitle:
        item.feeIdr && item.feeIdr > 0
          ? `${item.accountNumber} (${item.accountName}) · Bersih Rp ${item.amountIdr.toLocaleString('id-ID')} (Pot. Admin: Rp ${item.feeIdr.toLocaleString('id-ID')})`
          : `${item.accountNumber} (${item.accountName}) · Rp ${item.amountIdr.toLocaleString('id-ID')}`,
      coins: item.coinsWithdrawn,
      status: item.status ?? 'approved',
      createdAt: item.createdAt,
    })),
  ]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 20);

  return (
    <div
      className="fixed inset-0 z-40 overflow-y-auto bg-[#050811]/82 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="topup-modal-title"
    >
      <div className="w-full max-w-lg my-auto bg-[#0B1120] border border-slate-700/80 rounded-2xl p-5 sm:p-6 animate-modal-enter">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="topup-modal-title"
                className="font-display text-lg font-bold text-white leading-tight"
              >
                Dompet Koin Arena
              </h2>
              <p className="text-xs text-slate-400">
                Top Up &amp; Tarik Koin diverifikasi Admin perusahaan
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Dompet"
            className="w-9 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Balance Summary */}
        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/85 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-xs text-slate-300">Saldo Dompet</span>
          </div>
          <span className="font-mono-num text-sm font-bold text-amber-300">
            {walletCoins.toLocaleString('id-ID')} Koin
          </span>
        </div>

        {pendingCount > 0 && (
          <div className="mt-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200 flex items-center justify-between gap-2">
            <span>
              Ada <span className="font-mono-num font-bold">{pendingCount}</span> permintaan menunggu konfirmasi Admin.
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className="text-[11px] font-bold text-amber-300 underline underline-offset-2 shrink-0 cursor-pointer"
            >
              Cek Riwayat
            </button>
          </div>
        )}

        {/* 3-Tab Switcher: Top Up | Tarik Koin | Riwayat */}
        <div className="grid grid-cols-3 gap-1 p-1 mt-3 bg-slate-900 border border-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setActiveTab('topup');
              setFeedback(null);
            }}
            className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'topup'
                ? 'bg-slate-800 text-amber-300 border border-slate-700'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Top Up</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('withdraw');
              setFeedback(null);
            }}
            className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'withdraw'
                ? 'bg-slate-800 text-emerald-300 border border-slate-700'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            <span>Tarik Koin</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('history');
              setFeedback(null);
            }}
            className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'history'
                ? 'bg-slate-800 text-sky-300 border border-slate-700'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5 shrink-0" />
            <span>Riwayat ({combinedHistory.length})</span>
          </button>
        </div>

        {feedback && (
          <div
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
              feedback.ok
                ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-500/12 border-rose-500/40 text-rose-200'
            }`}
          >
            {feedback.ok && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="mt-4 space-y-2">
            <div className="text-xs font-semibold text-slate-300">
              Riwayat Top Up &amp; Penarikan
            </div>
            {combinedHistory.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-center text-xs text-slate-400">
                Belum ada riwayat transaksi koin.
              </div>
            ) : (
              <div className="max-h-[290px] overflow-y-auto divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-slate-900/60">
                {combinedHistory.map((item) => {
                  const statusText =
                    item.status === 'pending'
                      ? 'Menunggu Admin'
                      : item.status === 'rejected'
                        ? 'Ditolak'
                        : 'Disetujui';
                  const statusColor =
                    item.status === 'pending'
                      ? 'text-amber-300'
                      : item.status === 'rejected'
                        ? 'text-rose-400'
                        : 'text-emerald-400';

                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{item.title}</div>
                        <div className="text-[11px] text-slate-400 truncate">{item.subtitle}</div>
                        <div className={`text-[10px] font-bold mt-0.5 ${statusColor}`}>
                          Status: {statusText}
                        </div>
                      </div>
                      <div
                        className={`font-mono-num font-bold shrink-0 ${
                          item.status === 'rejected'
                            ? 'text-slate-500 line-through'
                            : item.kind === 'topup'
                              ? 'text-emerald-400'
                              : 'text-amber-300'
                        }`}
                      >
                        {item.kind === 'topup' ? '+' : '-'}
                        {item.coins.toLocaleString('id-ID')} Koin
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'topup' && (
          <>
            {!topUpEnabled && (
              <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                Layanan Top Up sedang dinonaktifkan sementara oleh Admin perusahaan.
              </div>
            )}

            {/* Top Up Coin Packages */}
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="text-xs font-semibold text-slate-300">Pilih Paket Koin</div>
                <span className="text-[11px] text-slate-400">Harga resmi diatur Admin</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {topUpPackages.map((pkg) => {
                  const selected = pkg.id === selectedPkg.id;
                  const total = pkg.baseCoins + pkg.bonusCoins;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedPkgId(pkg.id)}
                      className={`flex items-center justify-between gap-2 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-amber-500/14 border-amber-400 text-white'
                          : 'bg-slate-900/80 border-slate-800 text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">
                          {pkg.name}
                          {pkg.highlight ? (
                            <span className="text-amber-300 font-semibold"> · {pkg.highlight}</span>
                          ) : null}
                        </div>
                        <div className="font-mono-num text-sm font-extrabold text-amber-300 mt-0.5 flex items-center gap-1">
                          <Coins className="w-3.5 h-3.5 shrink-0" />
                          <span>{total.toLocaleString('id-ID')}</span>
                        </div>
                        {pkg.bonusCoins > 0 && (
                          <div className="font-mono-num text-[10px] text-emerald-400">
                            Termasuk bonus +{pkg.bonusCoins.toLocaleString('id-ID')}
                          </div>
                        )}
                      </div>

                      <div className="font-mono-num text-xs font-bold text-slate-100 shrink-0">
                        Rp {pkg.priceIdr.toLocaleString('id-ID')}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Payment Method: QRIS Only from Admin */}
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="text-xs font-semibold text-slate-300">
                  Metode Pembayaran Top Up
                </div>
                <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/35 text-[11px] font-bold text-sky-300">
                  Hanya QRIS Admin
                </span>
              </div>

              <div className="rounded-xl border border-sky-500/35 bg-slate-900/90 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-300 shrink-0">
                      <QrCode className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        QRIS · {qrisLabel}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Dikirim langsung oleh Admin (tanpa e-wallet lain)
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-num text-xs font-bold text-amber-300 shrink-0">
                    Rp {selectedPkg.priceIdr.toLocaleString('id-ID')}
                  </div>
                </div>

                {qrisImage ? (
                  <div className="flex flex-col items-center gap-2 rounded-xl bg-white p-3">
                    <img
                      src={qrisImage}
                      alt={`QRIS ${qrisLabel}`}
                      className="w-44 h-44 object-contain rounded-lg"
                    />
                    <span className="text-[11px] font-bold text-slate-800">
                      {qrisLabel}
                    </span>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/70 px-3 py-4 text-center space-y-1">
                    <QrCode className="w-7 h-7 text-sky-400 mx-auto" />
                    <div className="text-xs font-semibold text-slate-200">
                      Gambar QRIS belum diunggah Admin
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Minta Admin mengirim gambar QRIS melalui Panel Admin atau tetap ajukan konfirmasi Top Up QRIS.
                    </div>
                  </div>
                )}

                <div className="text-[11px] text-slate-300 leading-relaxed">
                  {qrisNote}
                </div>
              </div>
            </div>

            {/* Confirm Top Up Button */}
            <div className="mt-3 rounded-xl border border-sky-500/30 bg-sky-500/8 px-3 py-2 text-[11px] text-sky-200">
              Setiap pengajuan Top Up via QRIS akan diperiksa dan dikonfirmasi Admin terlebih dahulu sebelum koin masuk dompet.
            </div>
            <button
              type="button"
              disabled={processing || !topUpEnabled}
              onClick={handleConfirmTopUp}
              className="mt-2.5 w-full h-11 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Coins className="w-4 h-4" />
              <span>
                {!topUpEnabled
                  ? 'Top Up Dinonaktifkan Admin'
                  : processing
                    ? 'Mengirim ke Admin...'
                    : `Ajukan Top Up +${totalSelectedCoins.toLocaleString('id-ID')} Koin (Rp ${selectedPkg.priceIdr.toLocaleString('id-ID')})`}
              </span>
            </button>

            {/* Promo Voucher Box */}
            <form
              onSubmit={handleRedeemVoucher}
              className="mt-4 pt-3.5 border-t border-slate-800 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="flex items-center gap-1 font-semibold text-slate-300 shrink-0">
                  <Ticket className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Tukar Kode Voucher</span>
                </span>
                <span className="font-mono-num truncate">
                  {activeVouchers.length > 0
                    ? `Kode: ${activeVouchers.slice(0, 3).map((v) => v.code).join(' · ')}`
                    : 'Tidak ada voucher aktif'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={16}
                  disabled={!topUpEnabled}
                  value={voucherInput}
                  onChange={(e) => setVoucherInput(e.target.value)}
                  placeholder="Masukkan kode voucher..."
                  className="flex-1 h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-white uppercase placeholder:normal-case placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!topUpEnabled}
                  className="h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  Klaim
                </button>
              </div>
            </form>
          </>
        )}

        {activeTab === 'withdraw' && (
          <form onSubmit={handleConfirmWithdraw} className="mt-4 space-y-3.5">
            {!withdrawEnabled && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                Penarikan koin sedang dinonaktifkan sementara oleh Admin perusahaan.
              </div>
            )}

            {/* Quick Presets + Custom Coin Amount */}
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-slate-300">Nominal Koin Ditarik</span>
                <span className="text-[11px] text-slate-400 font-mono-num">
                  Min. {minWithdrawCoins.toLocaleString('id-ID')} · 1 Koin = Rp {coinToIdr} · Pot. {withdrawFeePct}%
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mb-2">
                {WITHDRAW_PRESET_AMOUNTS.map((preset) => {
                  const selected = parsedWithdrawCoins === preset;
                  const affordable = walletCoins >= preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      disabled={!affordable}
                      onClick={() => setWithdrawCoinsInput(String(preset))}
                      className={`h-9 rounded-lg border font-mono-num text-[11px] font-bold transition-colors whitespace-nowrap ${
                        selected
                          ? 'bg-emerald-500/15 border-emerald-400 text-emerald-200'
                          : affordable
                            ? 'bg-slate-900/80 border-slate-800 text-slate-200 hover:border-slate-600 cursor-pointer'
                            : 'bg-slate-950/60 border-slate-800/60 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {preset.toLocaleString('id-ID')}
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={walletCoins < minWithdrawCoins}
                  onClick={() => setWithdrawCoinsInput(String(walletCoins))}
                  className={`h-9 rounded-lg border text-[11px] font-bold transition-colors whitespace-nowrap ${
                    parsedWithdrawCoins === walletCoins && walletCoins >= minWithdrawCoins
                      ? 'bg-emerald-500/15 border-emerald-400 text-emerald-200'
                      : walletCoins >= minWithdrawCoins
                        ? 'bg-slate-900/80 border-slate-800 text-amber-300 hover:border-slate-600 cursor-pointer'
                        : 'bg-slate-950/60 border-slate-800/60 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  Semua
                </button>
              </div>

              <input
                type="text"
                inputMode="numeric"
                value={withdrawCoinsInput}
                onChange={(e) => setWithdrawCoinsInput(e.target.value.replace(/\D/g, '').slice(0, 9))}
                placeholder="Masukkan jumlah koin..."
                className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 font-mono-num text-sm font-bold text-white placeholder:font-sans placeholder:font-normal placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
            </div>

            {/* Destination Method */}
            <div>
              <div className="text-xs font-semibold text-slate-300 mb-2">
                Tujuan Penarikan (Simulasi)
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {WITHDRAW_METHODS.map((m) => {
                  const Icon = m.icon;
                  const active = withdrawMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setWithdrawMethod(m.id)}
                      className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-emerald-500/15 border-emerald-400 text-white'
                          : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Account Number & Account Holder */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="withdraw-account-number"
                  className="block text-[11px] font-semibold text-slate-300 mb-1"
                >
                  {withdrawMethod === 'bank' ? 'Nomor Rekening' : 'Nomor E-Wallet'}
                </label>
                <input
                  id="withdraw-account-number"
                  type="text"
                  maxLength={24}
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder={withdrawMethod === 'bank' ? 'Contoh: 1234567890' : 'Contoh: 08123456789'}
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono-num text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div>
                <label
                  htmlFor="withdraw-account-name"
                  className="block text-[11px] font-semibold text-slate-300 mb-1"
                >
                  Nama Pemilik Akun
                </label>
                <input
                  id="withdraw-account-name"
                  type="text"
                  maxLength={32}
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="Nama penerima..."
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            {/* Withdrawal Summary */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Nilai Kotor Penarikan</span>
                <span className="font-mono-num font-semibold text-slate-200">
                  Rp {withdrawBreakdown.grossIdr.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Potongan Admin ({withdrawFeePct}%)</span>
                <span className="font-mono-num font-semibold text-rose-300">
                  -Rp {withdrawBreakdown.feeIdr.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-300 font-semibold">Dana Diterima Bersih</span>
                <span className="font-mono-num font-bold text-emerald-400">
                  Rp {withdrawBreakdown.netIdr.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-slate-800/80">
                <span className="text-slate-400">Sisa Saldo Dompet</span>
                <span className="font-mono-num font-bold text-amber-300">
                  {remainingAfterWithdraw.toLocaleString('id-ID')} Koin
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 px-3 py-2 text-[11px] text-amber-200">
              Koin akan ditahan sementara dan masuk pencairan setelah Admin menyetujui permintaan Anda (dikembalikan otomatis bila ditolak).
            </div>

            <button
              type="submit"
              disabled={processing || !withdrawEnabled || walletCoins < minWithdrawCoins}
              className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>
                {!withdrawEnabled
                  ? 'Penarikan Dinonaktifkan Admin'
                  : processing
                    ? 'Mengirim ke Admin...'
                    : walletCoins < minWithdrawCoins
                      ? `Saldo Minimal ${minWithdrawCoins.toLocaleString('id-ID')} Koin`
                      : `Ajukan Tarik ${parsedWithdrawCoins.toLocaleString('id-ID')} Koin (Bersih Rp ${withdrawBreakdown.netIdr.toLocaleString('id-ID')})`}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
