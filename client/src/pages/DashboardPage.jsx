import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  Award,
  BarChart3,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { api } from '../services/api.js';
import { formatCurrency } from '../utils/formatters.js';

const RANGES = [
  { id: '7D', label: '7D', days: 7 },
  { id: '30D', label: '30D', days: 30 },
  { id: '90D', label: '90D', days: 90 },
  { id: 'ALL', label: 'All', days: null },
];

export default function DashboardPage() {
  const [accountId, setAccountId] = useState('');
  const [range, setRange] = useState('ALL');

  const dateFrom = useMemo(() => {
    const found = RANGES.find((r) => r.id === range);
    if (!found?.days) return '';
    const d = new Date();
    d.setDate(d.getDate() - found.days);
    return d.toISOString();
  }, [range]);

  const { data: accountsData } = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => (await api.get('/accounts')).data,
  });

  const { data: analytics, isLoading } = useQuery({
    queryKey: ['analytics', accountId, dateFrom],
    queryFn: async () => {
      const params = {};
      if (accountId) params.accountId = accountId;
      if (dateFrom) params.dateFrom = dateFrom;
      return (await api.get('/trades/analytics', { params })).data;
    },
  });

  const accounts = accountsData?.accounts || [];
  const propAccounts = accounts.filter((a) => a.accountType === 'PROP_FIRM');
  const kpis = analytics?.kpis || {};
  const equityCurve = analytics?.equityCurve || [];
  const bySession = analytics?.bySession || [];
  const byPair = analytics?.byPair || [];
  const byDayOfWeek = analytics?.byDayOfWeek || [];

  const isPositiveNet = (kpis.netPnL || 0) >= 0;

  return (
    <div className="space-y-6">
      {/* Global Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-medium"
          >
            <option value="">All Trading Accounts ({accounts.length})</option>
            {accounts.map((acc) => (
              <option key={acc._id} value={acc._id}>
                {acc.name} ({acc.platform})
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl bg-zinc-100 dark:bg-zinc-950 p-1 border border-zinc-200 dark:border-zinc-800">
            {RANGES.map((r) => (
              <button
                key={r.id}
                onClick={() => setRange(r.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  range === r.id
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/sync"
            className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5 text-emerald-500" />
            Sync MT4/MT5
          </Link>
          <Link
            to="/trades?new=1"
            className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Log Trade
          </Link>
        </div>
      </div>

      {/* Prop Firm Quick Status Strip */}
      {propAccounts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {propAccounts.slice(0, 3).map((acc) => {
            const st = acc.propFirmStatus;
            const badgeStyle =
              st?.safetyStatus === 'BREACHED'
                ? 'bg-rose-500/10 text-rose-500 border-rose-500/20'
                : st?.safetyStatus === 'WARNING'
                ? 'bg-amber-500/10 text-amber-500 border-amber-500/20'
                : st?.safetyStatus === 'PASSED'
                ? 'bg-sky-500/10 text-sky-400 border-sky-500/20'
                : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';

            return (
              <Link
                key={acc._id}
                to="/prop-tracker"
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/40 rounded-2xl p-4 transition-colors space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 truncate">
                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span className="text-sm font-bold truncate">{acc.name}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeStyle}`}>
                    {st?.safetyStatus || 'SAFE'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-zinc-500">Profit Target</p>
                    <p className="font-semibold">{st?.profitTarget?.progressPct ?? 0}%</p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Daily DD Left</p>
                    <p className="font-semibold">
                      {formatCurrency(st?.dailyDrawdown?.remainingAmount ?? 0, acc.currency)}
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-7 h-7 animate-spin text-emerald-500" />
        </div>
      ) : (
        <>
          {/* Primary KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Net P&L</span>
                {isPositiveNet ? (
                  <TrendingUp className="w-4 h-4 text-emerald-500" />
                ) : (
                  <TrendingDown className="w-4 h-4 text-rose-500" />
                )}
              </div>
              <p
                className={`text-xl sm:text-2xl font-bold mt-1 ${
                  isPositiveNet ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                {formatCurrency(kpis.netPnL || 0, 'USD', true)}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1">
                Fees & Swap: {formatCurrency(kpis.totalFees || 0)}
              </p>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Win Rate</span>
                <Award className="w-4 h-4 text-sky-400" />
              </div>
              <p className="text-xl sm:text-2xl font-bold mt-1">{kpis.winRate || 0}%</p>
              <p className="text-[11px] text-zinc-500 mt-1">
                {kpis.wins || 0}W / {kpis.losses || 0}L / {kpis.breakevens || 0}BE
              </p>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Profit Factor</span>
                <BarChart3 className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-xl sm:text-2xl font-bold mt-1">{kpis.profitFactor || 0}</p>
              <p className="text-[11px] text-zinc-500 mt-1">
                Expectancy: {formatCurrency(kpis.expectancy || 0, 'USD', true)}
              </p>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Total Pips / Avg R</span>
                <Activity className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-xl sm:text-2xl font-bold mt-1">
                {(kpis.totalPips || 0) > 0 ? `+${kpis.totalPips}` : kpis.totalPips || 0}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1">
                Avg R: {kpis.avgRMultiple || 0}R • Max DD: {formatCurrency(kpis.maxDrawdown || 0)}
              </p>
            </div>
          </div>

          {/* Equity Curve Chart */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold">Cumulative Equity Curve</h2>
                <p className="text-xs text-zinc-500">Realized net P&L progression across closed trades</p>
              </div>
              <span className="text-xs text-zinc-500">{kpis.totalTrades || 0} closed trades</span>
            </div>

            {equityCurve.length === 0 ? (
              <div className="h-60 flex flex-col items-center justify-center text-center text-xs text-zinc-500 gap-2">
                <p>No closed trades yet to plot your equity curve.</p>
                <Link to="/trades?new=1" className="text-emerald-500 font-semibold hover:underline">
                  Log your first trade →
                </Link>
              </div>
            ) : (
              <div className="h-64 sm:h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={equityCurve} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="equityFill" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="5%"
                          stopColor={isPositiveNet ? '#10b981' : '#f43f5e'}
                          stopOpacity={0.35}
                        />
                        <stop
                          offset="95%"
                          stopColor={isPositiveNet ? '#10b981' : '#f43f5e'}
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" opacity={0.4} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#71717a' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#71717a' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#18181b',
                        border: '1px solid #27272a',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(val) => [formatCurrency(val, 'USD', true), 'Cumulative P&L']}
                    />
                    <Area
                      type="monotone"
                      dataKey="cumulativePnL"
                      stroke={isPositiveNet ? '#10b981' : '#f43f5e'}
                      strokeWidth={2.5}
                      fill="url(#equityFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Breakdown Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Performance by Trading Session */}
            <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold">Performance by Trading Session</h2>
                <p className="text-xs text-zinc-500">Auto-tagged from entry UTC timestamp</p>
              </div>
              {bySession.length === 0 ? (
                <p className="text-xs text-zinc-500 py-10 text-center">No session data yet.</p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={bySession} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" opacity={0.35} />
                      <XAxis dataKey="session" tick={{ fontSize: 11, fill: '#71717a' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#71717a' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#18181b',
                          border: '1px solid #27272a',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                        formatter={(val) => [formatCurrency(val, 'USD', true), 'Net P&L']}
                      />
                      <Bar dataKey="pnl" radius={[6, 6, 0, 0]}>
                        {bySession.map((entry, idx) => (
                          <Cell key={idx} fill={entry.pnl >= 0 ? '#10b981' : '#f43f5e'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Performance by Day of Week */}
            <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold">Performance by Day of Week</h2>
                <p className="text-xs text-zinc-500">Spot your strongest and weakest trading days</p>
              </div>
              {byDayOfWeek.length === 0 ? (
                <p className="text-xs text-zinc-500 py-10 text-center">No weekday data yet.</p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={byDayOfWeek} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" opacity={0.35} />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#71717a' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#71717a' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#18181b',
                          border: '1px solid #27272a',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                        formatter={(val) => [formatCurrency(val, 'USD', true), 'Net P&L']}
                      />
                      <Bar dataKey="pnl" radius={[6, 6, 0, 0]}>
                        {byDayOfWeek.map((entry, idx) => (
                          <Cell key={idx} fill={entry.pnl >= 0 ? '#10b981' : '#f43f5e'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>

          {/* Currency Pair Breakdown */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold">Performance by Currency Pair</h2>
            {byPair.length === 0 ? (
              <p className="text-xs text-zinc-500">Log trades to see pair-by-pair P&L, win rate, and pips.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {byPair.map((p) => (
                  <div
                    key={p.symbol}
                    className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between"
                  >
                    <div>
                      <p className="text-sm font-bold font-mono">{p.symbol}</p>
                      <p className="text-[11px] text-zinc-500">
                        {p.trades} trades • {p.winRate}% WR • {p.pips > 0 ? `+${p.pips}` : p.pips} pips
                      </p>
                    </div>
                    <p
                      className={`text-sm font-bold ${
                        p.pnl >= 0 ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {formatCurrency(p.pnl, 'USD', true)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
