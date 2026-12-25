import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Loader2, X } from 'lucide-react';
import { api } from '../services/api.js';
import { formatCurrency } from '../utils/formatters.js';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function CalendarPage() {
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [accountId, setAccountId] = useState('');
  const [selectedDayKey, setSelectedDayKey] = useState(null);

  const { data: accountsData } = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => (await api.get('/accounts')).data,
  });

  const { data: analytics, isLoading } = useQuery({
    queryKey: ['analytics', 'calendar', accountId],
    queryFn: async () => {
      const params = accountId ? { accountId } : {};
      return (await api.get('/trades/analytics', { params })).data;
    },
  });

  const { data: dayTradesData, isLoading: loadingDayTrades } = useQuery({
    queryKey: ['trades', 'day', selectedDayKey, accountId],
    enabled: Boolean(selectedDayKey),
    queryFn: async () => {
      const start = `${selectedDayKey}T00:00:00.000Z`;
      const end = `${selectedDayKey}T23:59:59.999Z`;
      const params = { dateFrom: start, dateTo: end, limit: 50 };
      if (accountId) params.accountId = accountId;
      return (await api.get('/trades', { params })).data;
    },
  });

  const calendarMap = useMemo(() => {
    const map = new Map();
    (analytics?.calendarHeatmap || []).forEach((item) => map.set(item.date, item));
    return map;
  }, [analytics]);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < firstDayOfWeek; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ day: d, key, stats: calendarMap.get(key) || null });
  }

  const monthSummary = useMemo(() => {
    let pnl = 0;
    let trades = 0;
    let greenDays = 0;
    let redDays = 0;
    cells.forEach((c) => {
      if (c?.stats) {
        pnl += c.stats.pnl;
        trades += c.stats.trades;
        if (c.stats.pnl > 0) greenDays += 1;
        else if (c.stats.pnl < 0) redDays += 1;
      }
    });
    return { pnl, trades, greenDays, redDays };
  }, [cells]);

  const monthLabel = currentMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentMonth(new Date(year, month - 1, 1))}
            className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <h2 className="text-sm sm:text-base font-bold min-w-[150px] text-center">{monthLabel}</h2>
          <button
            onClick={() => setCurrentMonth(new Date(year, month + 1, 1))}
            className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
          >
            <option value="">All Accounts</option>
            {(accountsData?.accounts || []).map((a) => (
              <option key={a._id} value={a._id}>
                {a.name}
              </option>
            ))}
          </select>

          <span
            className={`font-bold ${
              monthSummary.pnl >= 0 ? 'text-emerald-500' : 'text-rose-500'
            }`}
          >
            Month: {formatCurrency(monthSummary.pnl, 'USD', true)}
          </span>
          <span className="text-zinc-500">
            {monthSummary.greenDays}G / {monthSummary.redDays}R • {monthSummary.trades} trades
          </span>
        </div>
      </div>

      {/* Calendar Grid */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
        </div>
      ) : (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3 sm:p-5">
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2 mb-2 text-center text-[11px] font-semibold text-zinc-500">
            {WEEKDAYS.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {cells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-16 sm:h-24 rounded-xl bg-transparent" />;
              }

              const st = cell.stats;
              const isWin = st && st.pnl > 0;
              const isLoss = st && st.pnl < 0;

              const cellStyle = isWin
                ? 'bg-emerald-500/15 border-emerald-500/30 hover:border-emerald-500'
                : isLoss
                ? 'bg-rose-500/15 border-rose-500/30 hover:border-rose-500'
                : 'bg-zinc-50 dark:bg-zinc-950/60 border-zinc-200 dark:border-zinc-800/80 hover:border-zinc-600';

              return (
                <button
                  key={cell.key}
                  onClick={() => setSelectedDayKey(cell.key)}
                  className={`h-16 sm:h-24 p-1.5 sm:p-2.5 rounded-xl border text-left flex flex-col justify-between transition-colors ${cellStyle}`}
                >
                  <span className="text-[11px] font-semibold text-zinc-500">{cell.day}</span>
                  {st ? (
                    <div>
                      <p
                        className={`text-[11px] sm:text-xs font-bold font-mono truncate ${
                          isWin ? 'text-emerald-500' : isLoss ? 'text-rose-500' : 'text-zinc-400'
                        }`}
                      >
                        {formatCurrency(st.pnl, 'USD', true)}
                      </p>
                      <p className="text-[10px] text-zinc-500 hidden sm:block">
                        {st.trades} {st.trades === 1 ? 'trade' : 'trades'}
                      </p>
                    </div>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Day Drilldown Drawer / Panel */}
      {selectedDayKey && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Trades on {selectedDayKey}</h3>
            <button
              onClick={() => setSelectedDayKey(null)}
              className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {loadingDayTrades ? (
            <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
          ) : (dayTradesData?.trades || []).length === 0 ? (
            <p className="text-xs text-zinc-500">No trades logged on this date.</p>
          ) : (
            <div className="space-y-2">
              {dayTradesData.trades.map((t) => (
                <div
                  key={t._id}
                  className="flex items-center justify-between p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs"
                >
                  <div>
                    <span className="font-mono font-bold mr-2">{t.symbol}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        t.direction === 'BUY'
                          ? 'bg-emerald-500/10 text-emerald-500'
                          : 'bg-rose-500/10 text-rose-500'
                      }`}
                    >
                      {t.direction}
                    </span>
                    <span className="ml-2 text-zinc-500">
                      {t.lotSize} lots • {t.pips > 0 ? `+${t.pips}` : t.pips} pips
                    </span>
                  </div>
                  <span
                    className={`font-bold font-mono ${
                      t.netPnL >= 0 ? 'text-emerald-500' : 'text-rose-500'
                    }`}
                  >
                    {formatCurrency(t.netPnL, 'USD', true)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
