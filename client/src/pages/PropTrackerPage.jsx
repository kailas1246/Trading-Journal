import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api } from '../services/api.js';
import { formatCurrency } from '../utils/formatters.js';

const ProgressBar = ({ pct, colorClass }) => (
  <div className="w-full h-2.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
    <div
      className={`h-full rounded-full transition-all duration-300 ${colorClass}`}
      style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
    />
  </div>
);

export default function PropTrackerPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => (await api.get('/accounts')).data,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
      </div>
    );
  }

  const propAccounts = (data?.accounts || []).filter((a) => a.accountType === 'PROP_FIRM');

  if (propAccounts.length === 0) {
    return (
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center space-y-3">
        <ShieldCheck className="w-10 h-10 text-emerald-500 mx-auto" />
        <h2 className="font-bold text-base">No Prop Firm Accounts Configured</h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
          Create a Prop Firm Challenge account (FTMO, The5ers, FundingPips, or Custom) in Settings to track Daily Loss Limits, Static/Trailing Drawdown, and Profit Targets live.
        </p>
        <Link
          to="/settings"
          className="inline-block px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold text-xs"
        >
          Add Prop Firm Account
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {propAccounts.map((acc) => {
        const st = acc.propFirmStatus;
        if (!st) return null;

        const dailyUsedPct =
          st.dailyDrawdown.limitAmount > 0
            ? (st.dailyDrawdown.usedAmount / st.dailyDrawdown.limitAmount) * 100
            : 0;
        const maxUsedPct =
          st.maxDrawdown.limitAmount > 0
            ? (st.maxDrawdown.usedAmount / st.maxDrawdown.limitAmount) * 100
            : 0;

        const statusConfig = {
          SAFE: {
            icon: ShieldCheck,
            cls: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
            label: 'SAFE',
          },
          WARNING: {
            icon: AlertTriangle,
            cls: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
            label: 'WARNING (<20% BUFFER)',
          },
          BREACHED: {
            icon: ShieldAlert,
            cls: 'bg-rose-500/10 text-rose-500 border-rose-500/20',
            label: 'BREACHED',
          },
          PASSED: {
            icon: CheckCircle2,
            cls: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
            label: 'TARGET PASSED',
          },
        }[st.safetyStatus || 'SAFE'];

        const StatusIcon = statusConfig.icon;

        return (
          <section
            key={acc._id}
            className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5"
          >
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-bold">{acc.name}</h2>
                  <span className="px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px] font-semibold">
                    {st.stage.replace('_', ' ')}
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px] text-zinc-500">
                    {st.drawdownType.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {acc.broker} • {acc.platform} • Initial: {formatCurrency(st.initialBalance, acc.currency)}
                </p>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border w-fit ${statusConfig.cls}`}
              >
                <StatusIcon className="w-4 h-4" />
                {statusConfig.label}
              </span>
            </div>

            {/* Balance & Equity Snapshot */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                <p className="text-[11px] text-zinc-500">Current Balance</p>
                <p className="text-base font-bold mt-0.5">{formatCurrency(st.currentBalance, acc.currency)}</p>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                <p className="text-[11px] text-zinc-500">Live Equity</p>
                <p className="text-base font-bold mt-0.5">{formatCurrency(st.currentEquity, acc.currency)}</p>
                <p className="text-[10px] text-zinc-500">
                  Floating: {formatCurrency(st.floatingPnL, acc.currency, true)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                <p className="text-[11px] text-zinc-500">High Water Mark</p>
                <p className="text-base font-bold mt-0.5">{formatCurrency(st.highWaterMark, acc.currency)}</p>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                <p className="text-[11px] text-zinc-500">Max DD Floor</p>
                <p className="text-base font-bold text-rose-500 mt-0.5">
                  {formatCurrency(st.maxDrawdown.floorBalance, acc.currency)}
                </p>
              </div>
            </div>

            {/* Progress Bars */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Profit Target */}
              <div className="space-y-2 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800">
                <div className="flex justify-between text-xs font-semibold">
                  <span>Profit Target ({st.profitTarget.targetPct}%)</span>
                  <span className="text-emerald-500">{st.profitTarget.progressPct}%</span>
                </div>
                <ProgressBar pct={st.profitTarget.progressPct} colorClass="bg-emerald-500" />
                <p className="text-[11px] text-zinc-500">
                  {formatCurrency(st.totalNetPnL, acc.currency, true)} /{' '}
                  {formatCurrency(st.profitTarget.targetAmount, acc.currency)} (
                  {formatCurrency(st.profitTarget.remainingAmount, acc.currency)} left)
                </p>
              </div>

              {/* Daily Loss Limit */}
              <div className="space-y-2 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800">
                <div className="flex justify-between text-xs font-semibold">
                  <span>Daily Loss Used ({st.dailyDrawdown.limitPct}%)</span>
                  <span
                    className={
                      st.dailyDrawdown.bufferPct < 20 ? 'text-rose-500' : 'text-amber-500'
                    }
                  >
                    {formatCurrency(st.dailyDrawdown.remainingAmount, acc.currency)} left
                  </span>
                </div>
                <ProgressBar
                  pct={dailyUsedPct}
                  colorClass={st.dailyDrawdown.bufferPct < 20 ? 'bg-rose-500' : 'bg-amber-500'}
                />
                <p className="text-[11px] text-zinc-500">
                  Today P&L: {formatCurrency(st.todayTotalPnL, acc.currency, true)} • Limit:{' '}
                  {formatCurrency(st.dailyDrawdown.limitAmount, acc.currency)}
                </p>
              </div>

              {/* Max Drawdown */}
              <div className="space-y-2 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800">
                <div className="flex justify-between text-xs font-semibold">
                  <span>Max Drawdown ({st.maxDrawdown.limitPct}%)</span>
                  <span
                    className={
                      st.maxDrawdown.bufferPct < 20 ? 'text-rose-500' : 'text-emerald-500'
                    }
                  >
                    {formatCurrency(st.maxDrawdown.remainingAmount, acc.currency)} buffer
                  </span>
                </div>
                <ProgressBar
                  pct={maxUsedPct}
                  colorClass={st.maxDrawdown.bufferPct < 20 ? 'bg-rose-500' : 'bg-sky-500'}
                />
                <p className="text-[11px] text-zinc-500">
                  Used: {formatCurrency(st.maxDrawdown.usedAmount, acc.currency)} /{' '}
                  {formatCurrency(st.maxDrawdown.limitAmount, acc.currency)}
                </p>
              </div>
            </div>

            {/* Min Trading Days & Consistency */}
            <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-500 pt-1">
              <span>
                Trading Days:{' '}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {st.tradingDays.completed} / {st.tradingDays.required}
                </strong>
              </span>
              {st.consistency.rulePct > 0 && (
                <span>
                  Consistency Rule (≤{st.consistency.rulePct}% best day):{' '}
                  <strong className={st.consistency.passed ? 'text-emerald-500' : 'text-rose-500'}>
                    {st.consistency.largestDaySharePct}% ({st.consistency.passed ? 'OK' : 'Exceeded'})
                  </strong>
                </span>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
