import { TrendingDown, TrendingUp } from 'lucide-react';
import {
  AdminConfig,
  CompanyLedgerStats,
  TopUpRecord,
  WithdrawRecord,
} from '../game/types';

interface AdminFinanceChartProps {
  ledger: CompanyLedgerStats;
  adminConfig: AdminConfig;
  walletCoins: number;
  topUpHistory: TopUpRecord[];
  withdrawHistory: WithdrawRecord[];
}

function formatShortIdr(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1)}M`;
  if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(1)}jt`;
  if (abs >= 10_000) return `${sign}Rp ${Math.round(abs / 1_000)}rb`;
  return `${sign}Rp ${abs.toLocaleString('id-ID')}`;
}

function describeArcSegment(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const clampedSweep = Math.min(359.9, Math.max(0.5, endDeg - startDeg));
  const actualEnd = startDeg + clampedSweep;
  const startRad = ((startDeg - 90) * Math.PI) / 180;
  const endRad = ((actualEnd - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(startRad);
  const y1 = cy + r * Math.sin(startRad);
  const x2 = cx + r * Math.cos(endRad);
  const y2 = cy + r * Math.sin(endRad);
  const largeArc = clampedSweep > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`;
}

export function AdminFinanceChart({
  ledger,
  adminConfig,
  walletCoins,
  topUpHistory,
  withdrawHistory,
}: AdminFinanceChartProps) {
  const coinToIdr = adminConfig.withdrawCoinToIdr;
  const netWithdrawMultiplier = Math.max(0, 1 - adminConfig.withdrawFeePct / 100);

  // Realized revenue (IDR)
  const stockFeeApproxIdr = ledger.stockFeeCoins * coinToIdr;
  const realizedRevenueIdr =
    ledger.topUpRevenueIdr + ledger.withdrawFeeIdr + stockFeeApproxIdr;

  // Pending Top Up revenue
  const pendingTopUpIdr = topUpHistory
    .filter((t) => t.status === 'pending')
    .reduce((sum, t) => sum + Math.max(0, t.priceIdr), 0);
  const totalProjectedRevenueIdr = realizedRevenueIdr + pendingTopUpIdr;

  // Expenses that SHOULD exist:
  // 1) Realized cashouts already paid
  const realizedExpenseIdr = ledger.withdrawNetPaidIdr;
  // 2) Pending withdrawal queue waiting for payout
  const pendingWithdrawIdr = withdrawHistory
    .filter((w) => w.status === 'pending')
    .reduce((sum, w) => sum + Math.max(0, w.amountIdr), 0);
  // 3) Circulating player wallet coins convertible into cashout liability
  const walletLiabilityIdr = Math.round(walletCoins * coinToIdr * netWithdrawMultiplier);

  const expectedTotalExpenseIdr =
    realizedExpenseIdr + pendingWithdrawIdr + walletLiabilityIdr;

  // Profits
  const realizedProfitIdr = realizedRevenueIdr - realizedExpenseIdr;
  const expectedNetProfitIdr = totalProjectedRevenueIdr - expectedTotalExpenseIdr;
  const isProjectedSurplus = expectedNetProfitIdr >= 0;

  // Spin net coins (house inflow vs prize outflow)
  const spinNetCoins = (ledger.spinCoinsIn ?? 0) - (ledger.spinCoinsOut ?? 0);
  const spinNetIdr = Math.round(spinNetCoins * coinToIdr);

  // Bar Chart scaling (3 bars: Pemasukan, Pengeluaran Seharusnya, Keuntungan Bersih)
  const chartMax = Math.max(
    1000,
    totalProjectedRevenueIdr,
    expectedTotalExpenseIdr,
    Math.abs(expectedNetProfitIdr),
    Math.abs(realizedProfitIdr)
  );

  const barPlotHeight = 112;
  const barBaseY = 128;
  const scaleH = (val: number) =>
    val <= 0 ? 0 : Math.max(4, Math.round((val / chartMax) * barPlotHeight));

  // Bar 1: Pemasukan (Realized + Pending TopUp)
  const revRealH = scaleH(realizedRevenueIdr);
  const revPendH = scaleH(pendingTopUpIdr);

  // Bar 2: Pengeluaran Seharusnya (Realized Withdraw + Pending Withdraw + Wallet Liability)
  const expRealH = scaleH(realizedExpenseIdr);
  const expPendH = scaleH(pendingWithdrawIdr);
  const expLiabH = scaleH(walletLiabilityIdr);

  // Bar 3: Keuntungan Bersih Seharusnya (Projected Net Profit)
  const profitAbsH = scaleH(Math.abs(expectedNetProfitIdr));

  // Donut Chart breakdown (Allocation of Expected Cashflow)
  const donutParts = [
    {
      label: 'Keuntungan Bersih',
      value: Math.max(0, expectedNetProfitIdr),
      color: '#10B981',
    },
    {
      label: 'Cair Disetujui',
      value: realizedExpenseIdr,
      color: '#F43F5E',
    },
    {
      label: 'Antrean Tarik',
      value: pendingWithdrawIdr,
      color: '#FB923C',
    },
    {
      label: 'Kewajiban Dompet',
      value: walletLiabilityIdr,
      color: '#FACC15',
    },
  ];
  const donutTotal = donutParts.reduce((s, p) => s + p.value, 0);

  let currentAngle = 0;
  const donutSlices =
    donutTotal > 0
      ? donutParts
          .filter((p) => p.value > 0)
          .map((p) => {
            const sweep = (p.value / donutTotal) * 360;
            const d = describeArcSegment(52, 52, 38, currentAngle, currentAngle + sweep);
            currentAngle += sweep;
            return { ...p, d, pct: ((p.value / donutTotal) * 100).toFixed(1) };
          })
      : [];

  const profitMarginPct =
    totalProjectedRevenueIdr > 0
      ? Math.round((expectedNetProfitIdr / totalProjectedRevenueIdr) * 100)
      : expectedNetProfitIdr < 0
        ? -100
        : 0;

  // Timeline of recent financial events (TopUps & Withdrawals, up to last 8)
  const timelineEvents = [
    ...topUpHistory
      .filter((t) => t.status !== 'rejected' && t.priceIdr > 0)
      .map((t) => ({
        id: `tu-${t.id}`,
        time: t.createdAt,
        label: t.packageName.replace('Paket ', ''),
        inflow: t.priceIdr,
        outflow: 0,
        pending: t.status === 'pending',
      })),
    ...withdrawHistory
      .filter((w) => w.status !== 'rejected' && w.amountIdr > 0)
      .map((w) => ({
        id: `wd-${w.id}`,
        time: w.createdAt,
        label: w.method.toUpperCase(),
        inflow: w.feeIdr ?? 0,
        outflow: w.amountIdr,
        pending: w.status === 'pending',
      })),
  ]
    .sort((a, b) => a.time - b.time)
    .slice(-8);

  const timelineMax = Math.max(
    1000,
    ...timelineEvents.map((ev) => Math.max(ev.inflow, ev.outflow))
  );

  return (
    <div className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-3.5 space-y-3.5">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-white flex items-center gap-1.5">
            {isProjectedSurplus ? (
              <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <TrendingDown className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>Grafik Keuntungan vs Pengeluaran Seharusnya</span>
          </div>
          <div className="text-[11px] text-slate-400">
            Menghitung kas masuk, pencairan cair, antrean tarik, &amp; kewajiban koin dompet (Rp{' '}
            {coinToIdr}/koin)
          </div>
        </div>

        <span
          className={`font-mono-num text-[11px] font-extrabold px-2.5 py-1 rounded-lg border ${
            isProjectedSurplus
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
          }`}
        >
          {isProjectedSurplus ? 'Surplus' : 'Defisit'}: {formatShortIdr(expectedNetProfitIdr)}
        </span>
      </div>

      {/* 3 Core Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="rounded-xl border border-emerald-500/30 bg-slate-950/75 p-2.5">
          <div className="text-[10px] text-slate-400">Pemasukan (+Pending Top Up)</div>
          <div className="font-mono-num text-sm font-extrabold text-emerald-400 mt-0.5">
            Rp {totalProjectedRevenueIdr.toLocaleString('id-ID')}
          </div>
          <div className="font-mono-num text-[10px] text-slate-400 mt-0.5">
            Kas masuk: Rp {realizedRevenueIdr.toLocaleString('id-ID')}
          </div>
        </div>

        <div className="rounded-xl border border-rose-500/30 bg-slate-950/75 p-2.5">
          <div className="text-[10px] text-slate-400">Pengeluaran Seharusnya</div>
          <div className="font-mono-num text-sm font-extrabold text-rose-400 mt-0.5">
            Rp {expectedTotalExpenseIdr.toLocaleString('id-ID')}
          </div>
          <div className="font-mono-num text-[10px] text-slate-400 mt-0.5">
            Cair Rp {realizedExpenseIdr.toLocaleString('id-ID')} · Kewajiban Rp{' '}
            {(pendingWithdrawIdr + walletLiabilityIdr).toLocaleString('id-ID')}
          </div>
        </div>

        <div
          className={`rounded-xl border bg-slate-950/75 p-2.5 ${
            isProjectedSurplus ? 'border-sky-500/35' : 'border-rose-500/50'
          }`}
        >
          <div className="text-[10px] text-slate-400">Keuntungan Bersih Seharusnya</div>
          <div
            className={`font-mono-num text-sm font-extrabold mt-0.5 ${
              isProjectedSurplus ? 'text-sky-300' : 'text-rose-300'
            }`}
          >
            {expectedNetProfitIdr < 0 ? '-' : ''}Rp{' '}
            {Math.abs(expectedNetProfitIdr).toLocaleString('id-ID')}
          </div>
          <div className="font-mono-num text-[10px] text-slate-400 mt-0.5">
            Laba kas saat ini: {realizedProfitIdr < 0 ? '-' : ''}Rp{' '}
            {Math.abs(realizedProfitIdr).toLocaleString('id-ID')}
          </div>
        </div>
      </div>

      {/* Main 2-Column Visual Charts */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        {/* Chart 1: Stacked Comparison SVG Bar Chart */}
        <div className="md:col-span-7 rounded-xl border border-slate-800 bg-slate-950/70 p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-200 mb-1.5">
            <span>Perbandingan Pemasukan, Pengeluaran &amp; Laba</span>
            <span className="font-mono-num text-[10px] text-slate-400">
              Maks {formatShortIdr(chartMax)}
            </span>
          </div>

          <svg
            viewBox="0 0 330 156"
            className="w-full h-40 overflow-visible"
            role="img"
            aria-label="Grafik perbandingan pemasukan, pengeluaran seharusnya, dan keuntungan bersih"
          >
            {/* Horizontal Grid Lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = barBaseY - ratio * barPlotHeight;
              return (
                <g key={ratio}>
                  <line
                    x1="8"
                    y1={y}
                    x2="322"
                    y2={y}
                    stroke={ratio === 0 ? '#475569' : '#1E293B'}
                    strokeWidth={ratio === 0 ? '1.2' : '1'}
                    strokeDasharray={ratio === 0 ? undefined : '3 3'}
                  />
                </g>
              );
            })}

            {/* Bar 1: Pemasukan */}
            <g>
              <rect
                x="34"
                y={barBaseY - revRealH}
                width="54"
                height={revRealH}
                rx={revPendH > 0 ? 0 : 5}
                fill="#10B981"
              />
              {revPendH > 0 && (
                <rect
                  x="34"
                  y={barBaseY - revRealH - revPendH}
                  width="54"
                  height={revPendH}
                  rx="4"
                  fill="#6EE7B7"
                  opacity="0.85"
                />
              )}
              <text
                x="61"
                y={Math.max(12, barBaseY - revRealH - revPendH - 5)}
                fill="#6EE7B7"
                fontFamily="JetBrains Mono, monospace"
                fontSize="9.5"
                fontWeight="700"
                textAnchor="middle"
              >
                {formatShortIdr(totalProjectedRevenueIdr)}
              </text>
              <text
                x="61"
                y="144"
                fill="#CBD5E1"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fontSize="10"
                fontWeight="700"
                textAnchor="middle"
              >
                Pemasukan
              </text>
            </g>

            {/* Bar 2: Pengeluaran Seharusnya (Stacked) */}
            <g>
              <rect
                x="138"
                y={barBaseY - expRealH}
                width="54"
                height={expRealH}
                fill="#F43F5E"
              />
              {expPendH > 0 && (
                <rect
                  x="138"
                  y={barBaseY - expRealH - expPendH}
                  width="54"
                  height={expPendH}
                  fill="#FB923C"
                />
              )}
              {expLiabH > 0 && (
                <rect
                  x="138"
                  y={barBaseY - expRealH - expPendH - expLiabH}
                  width="54"
                  height={expLiabH}
                  rx="4"
                  fill="#FACC15"
                />
              )}
              <text
                x="165"
                y={Math.max(12, barBaseY - expRealH - expPendH - expLiabH - 5)}
                fill="#FDA4AF"
                fontFamily="JetBrains Mono, monospace"
                fontSize="9.5"
                fontWeight="700"
                textAnchor="middle"
              >
                {formatShortIdr(expectedTotalExpenseIdr)}
              </text>
              <text
                x="165"
                y="144"
                fill="#CBD5E1"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fontSize="10"
                fontWeight="700"
                textAnchor="middle"
              >
                Pengeluaran
              </text>
            </g>

            {/* Bar 3: Keuntungan Bersih (or Defisit) */}
            <g>
              <rect
                x="242"
                y={barBaseY - profitAbsH}
                width="54"
                height={profitAbsH}
                rx="5"
                fill={isProjectedSurplus ? '#38BDF8' : '#E11D48'}
              />
              <text
                x="269"
                y={Math.max(12, barBaseY - profitAbsH - 5)}
                fill={isProjectedSurplus ? '#7DD3FC' : '#FDA4AF'}
                fontFamily="JetBrains Mono, monospace"
                fontSize="9.5"
                fontWeight="700"
                textAnchor="middle"
              >
                {formatShortIdr(expectedNetProfitIdr)}
              </text>
              <text
                x="269"
                y="144"
                fill="#CBD5E1"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fontSize="10"
                fontWeight="700"
                textAnchor="middle"
              >
                {isProjectedSurplus ? 'Keuntungan' : 'Defisit'}
              </text>
            </g>
          </svg>

          {/* Compact Legend */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1.5 border-t border-slate-800/80 text-[10px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-emerald-500" />
              Kas Masuk
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-rose-500" />
              Cair
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-orange-400" />
              Antrean Tarik
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-amber-400" />
              Kewajiban Koin
            </span>
          </div>
        </div>

        {/* Chart 2: Donut Ratio & Spin / Liability Breakdown */}
        <div className="md:col-span-5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 flex flex-col justify-between gap-2.5">
          <div className="text-[11px] font-bold text-slate-200">
            Porsi Laba &amp; Beban Pengeluaran
          </div>

          <div className="flex items-center gap-3">
            <svg
              viewBox="0 0 104 104"
              className="w-24 h-24 shrink-0"
              role="img"
              aria-label="Diagram lingkaran porsi laba dan pengeluaran"
            >
              <circle
                cx="52"
                cy="52"
                r="38"
                fill="none"
                stroke="#1E293B"
                strokeWidth="13"
              />
              {donutSlices.map((slice) => (
                <path
                  key={slice.label}
                  d={slice.d}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth="13"
                  strokeLinecap="butt"
                />
              ))}
              <text
                x="52"
                y="49"
                fill={isProjectedSurplus ? '#38BDF8' : '#FDA4AF'}
                fontFamily="JetBrains Mono, monospace"
                fontSize="13"
                fontWeight="800"
                textAnchor="middle"
              >
                {profitMarginPct}%
              </text>
              <text
                x="52"
                y="62"
                fill="#94A3B8"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fontSize="8"
                fontWeight="700"
                textAnchor="middle"
              >
                MARGIN
              </text>
            </svg>

            <div className="flex-1 min-w-0 space-y-1.5 text-[10px]">
              {donutParts.map((part) => {
                const pct =
                  donutTotal > 0 ? ((part.value / donutTotal) * 100).toFixed(0) : '0';
                return (
                  <div key={part.label} className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-slate-300 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: part.color }}
                      />
                      <span className="truncate">{part.label}</span>
                    </span>
                    <span className="font-mono-num font-bold text-slate-200 shrink-0">
                      {pct}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800/90 bg-slate-900/75 px-2.5 py-2 space-y-1 text-[10px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Kewajiban Dompet ({walletCoins.toLocaleString('id-ID')})</span>
              <span className="font-mono-num font-bold text-amber-300">
                Rp {walletLiabilityIdr.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Net Spin 1 &amp; 2 (Bandar)</span>
              <span
                className={`font-mono-num font-bold ${
                  spinNetCoins >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {spinNetCoins >= 0 ? '+' : ''}
                {spinNetCoins.toLocaleString('id-ID')} Koin ({formatShortIdr(spinNetIdr)})
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Chart 3: Chronological Transaction Cashflow Bars */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-bold text-slate-200">
            Arus Masuk vs Keluar ({timelineEvents.length} Transaksi Terakhir)
          </span>
          <span className="text-[10px] text-slate-400">
            Hijau = Masuk · Merah = Keluar (Termasuk Pending)
          </span>
        </div>

        {timelineEvents.length === 0 ? (
          <div className="text-[11px] text-slate-400 py-2 text-center">
            Belum ada transaksi Top Up atau Tarik Koin. Grafik arus transaksi muncul otomatis saat ada transaksi.
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${Math.max(240, timelineEvents.length * 42)} 76`}
            className="w-full h-20"
            role="img"
            aria-label="Grafik arus transaksi masuk dan keluar terbaru"
          >
            <line
              x1="0"
              y1="56"
              x2={Math.max(240, timelineEvents.length * 42)}
              y2="56"
              stroke="#334155"
              strokeWidth="1"
            />
            {timelineEvents.map((ev, idx) => {
              const x = 10 + idx * 42;
              const inH =
                ev.inflow > 0 ? Math.max(4, Math.round((ev.inflow / timelineMax) * 46)) : 0;
              const outH =
                ev.outflow > 0 ? Math.max(4, Math.round((ev.outflow / timelineMax) * 46)) : 0;
              return (
                <g key={ev.id} opacity={ev.pending ? 0.65 : 1}>
                  {inH > 0 && (
                    <rect
                      x={x}
                      y={56 - inH}
                      width="12"
                      height={inH}
                      rx="2"
                      fill="#10B981"
                    />
                  )}
                  {outH > 0 && (
                    <rect
                      x={x + 14}
                      y={56 - outH}
                      width="12"
                      height={outH}
                      rx="2"
                      fill="#F43F5E"
                    />
                  )}
                  <text
                    x={x + 13}
                    y="70"
                    fill="#94A3B8"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                    fontSize="8"
                    textAnchor="middle"
                  >
                    {ev.label.slice(0, 6)}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}
