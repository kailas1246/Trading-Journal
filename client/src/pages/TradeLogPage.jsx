import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Edit3, ExternalLink, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../services/api.js';
import TradeModal from '../components/trades/TradeModal.jsx';
import { exportTradesToCsv, formatCurrency, formatShortDate } from '../utils/formatters.js';

export default function TradeLogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const [filters, setFilters] = useState({
    accountId: '',
    symbol: '',
    direction: '',
    session: '',
    outcome: '',
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState(null);

  // Auto-open modal when navigated via "/trades?new=1"
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setEditingTrade(null);
      setModalOpen(true);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const { data: accountsData } = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => (await api.get('/accounts')).data,
  });

  const { data: playbooksData } = useQuery({
    queryKey: ['playbooks'],
    queryFn: async () => (await api.get('/playbooks')).data,
  });

  const { data: tradesData, isLoading } = useQuery({
    queryKey: ['trades', filters],
    queryFn: async () => {
      const params = { limit: 100 };
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params[k] = v;
      });
      return (await api.get('/trades', { params })).data;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => (await api.delete(`/trades/${id}`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
    },
  });

  const trades = tradesData?.trades || [];
  const accounts = accountsData?.accounts || [];
  const playbooks = playbooksData?.playbooks || [];

  const openCreate = () => {
    setEditingTrade(null);
    setModalOpen(true);
  };

  const openEdit = (trade) => {
    setEditingTrade(trade);
    setModalOpen(true);
  };

  return (
    <div className="space-y-4">
      {/* Filter & Action Toolbar */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              placeholder="Filter pair (e.g. XAUUSD)..."
              value={filters.symbol}
              onChange={(e) => setFilters({ ...filters, symbol: e.target.value.toUpperCase() })}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => exportTradesToCsv(trades)}
              disabled={!trades.length}
              className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              onClick={openCreate}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold text-xs inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Log Trade
            </button>
          </div>
        </div>

        {/* Horizontally scrollable filter pills on mobile */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <select
            value={filters.accountId}
            onChange={(e) => setFilters({ ...filters, accountId: e.target.value })}
            className="px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs shrink-0"
          >
            <option value="">All Accounts</option>
            {accounts.map((a) => (
              <option key={a._id} value={a._id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            value={filters.direction}
            onChange={(e) => setFilters({ ...filters, direction: e.target.value })}
            className="px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs shrink-0"
          >
            <option value="">All Sides</option>
            <option value="BUY">BUY</option>
            <option value="SELL">SELL</option>
          </select>

          <select
            value={filters.session}
            onChange={(e) => setFilters({ ...filters, session: e.target.value })}
            className="px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs shrink-0"
          >
            <option value="">All Sessions</option>
            <option value="ASIAN">Asian</option>
            <option value="LONDON">London</option>
            <option value="OVERLAP">LDN/NY Overlap</option>
            <option value="NEW_YORK">New York</option>
          </select>

          <select
            value={filters.outcome}
            onChange={(e) => setFilters({ ...filters, outcome: e.target.value })}
            className="px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs shrink-0"
          >
            <option value="">All Outcomes</option>
            <option value="WIN">Win</option>
            <option value="LOSS">Loss</option>
            <option value="BE">Breakeven</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
        </div>
      ) : trades.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-10 text-center space-y-2">
          <p className="font-semibold text-sm">No trades match your filters</p>
          <p className="text-xs text-zinc-500">Log a trade manually or sync from MT4/MT5.</p>
        </div>
      ) : (
        <>
          {/* Desktop Data Table */}
          <div className="hidden md:block bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 dark:bg-zinc-950/70 text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Date</th>
                    <th className="py-3 px-4 font-semibold">Pair</th>
                    <th className="py-3 px-4 font-semibold">Side</th>
                    <th className="py-3 px-4 font-semibold">Lots</th>
                    <th className="py-3 px-4 font-semibold">Entry → Exit</th>
                    <th className="py-3 px-4 font-semibold">Pips</th>
                    <th className="py-3 px-4 font-semibold">R</th>
                    <th className="py-3 px-4 font-semibold">Session</th>
                    <th className="py-3 px-4 font-semibold text-right">Net P&L</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
                  {trades.map((t) => (
                    <tr key={t._id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                      <td className="py-3 px-4 whitespace-nowrap text-zinc-500">
                        {formatShortDate(t.entryDate)}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold">
                        {t.symbol}
                        {t.playbookId?.name && (
                          <span className="block text-[10px] font-sans font-normal text-zinc-500">
                            {t.playbookId.name}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            t.direction === 'BUY'
                              ? 'bg-emerald-500/10 text-emerald-500'
                              : 'bg-rose-500/10 text-rose-500'
                          }`}
                        >
                          {t.direction}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono">{t.lotSize}</td>
                      <td className="py-3 px-4 font-mono text-zinc-500">
                        {t.entryPrice} → {t.exitPrice ?? 'OPEN'}
                      </td>
                      <td
                        className={`py-3 px-4 font-mono font-semibold ${
                          t.pips > 0 ? 'text-emerald-500' : t.pips < 0 ? 'text-rose-500' : 'text-zinc-500'
                        }`}
                      >
                        {t.pips > 0 ? `+${t.pips}` : t.pips}
                      </td>
                      <td className="py-3 px-4 font-mono">
                        {t.rMultiple != null ? `${t.rMultiple}R` : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[10px] font-medium">
                          {t.session}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-bold font-mono ${
                          t.netPnL > 0
                            ? 'text-emerald-500'
                            : t.netPnL < 0
                            ? 'text-rose-500'
                            : 'text-zinc-400'
                        }`}
                      >
                        {formatCurrency(t.netPnL, 'USD', true)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {t.screenshots?.[0] && (
                            <a
                              href={t.screenshots[0]}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded-lg text-sky-400 hover:bg-sky-500/10"
                              title="View chart screenshot"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            onClick={() => openEdit(t)}
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
                            title="Edit trade"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => deleteMutation.mutate(t._id)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                            title="Delete trade"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Forex Summary Cards */}
          <div className="md:hidden space-y-3">
            {trades.map((t) => (
              <div
                key={t._id}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm">{t.symbol}</span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          t.direction === 'BUY'
                            ? 'bg-emerald-500/10 text-emerald-500'
                            : 'bg-rose-500/10 text-rose-500'
                        }`}
                      >
                        {t.direction}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[10px]">
                        {t.session}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      {formatShortDate(t.entryDate)} • {t.lotSize} lots
                    </p>
                  </div>

                  <div className="text-right">
                    <p
                      className={`text-sm font-bold font-mono ${
                        t.netPnL > 0 ? 'text-emerald-500' : t.netPnL < 0 ? 'text-rose-500' : 'text-zinc-400'
                      }`}
                    >
                      {formatCurrency(t.netPnL, 'USD', true)}
                    </p>
                    <p className="text-[11px] text-zinc-500 font-mono">
                      {t.pips > 0 ? `+${t.pips}` : t.pips} pips
                      {t.rMultiple != null ? ` • ${t.rMultiple}R` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800 text-xs">
                  <span className="text-zinc-500 truncate">{t.accountId?.name || 'Account'}</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openEdit(t)}
                      className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-medium"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => deleteMutation.mutate(t._id)}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-500 text-xs font-medium"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <TradeModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        trade={editingTrade}
        accounts={accounts}
        playbooks={playbooks}
      />
    </div>
  );
}
