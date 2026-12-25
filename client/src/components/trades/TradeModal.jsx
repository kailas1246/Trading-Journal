import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckSquare, Loader2, Square, X } from 'lucide-react';
import { api } from '../../services/api.js';
import { formatCurrency, formatDateTimeLocalInput, getPipSize } from '../../utils/formatters.js';

const QUICK_PAIRS = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'GBPJPY', 'AUDUSD', 'NAS100'];
const EMOTIONS = ['Calm', 'Confident', 'Neutral', 'Anxious', 'FOMO', 'Revenge', 'Frustrated'];

export default function TradeModal({
  isOpen,
  onClose,
  trade = null,
  accounts = [],
  playbooks = [],
}) {
  const queryClient = useQueryClient();
  const isEditing = Boolean(trade?._id);

  const [form, setForm] = useState({
    accountId: '',
    playbookId: '',
    symbol: 'EURUSD',
    direction: 'BUY',
    lotSize: '0.10',
    entryDate: formatDateTimeLocalInput(new Date()),
    exitDate: formatDateTimeLocalInput(new Date()),
    entryPrice: '',
    exitPrice: '',
    stopLoss: '',
    takeProfit: '',
    grossPnL: '',
    commission: '0',
    swap: '0',
    status: 'CLOSED',
    session:'',
    emotion: 'Calm',
    tags: '',
    screenshotUrl: '',
    notes: '',
    rulesFollowed: [],
  });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (trade) {
      setForm({
        accountId: trade.accountId?._id || trade.accountId || accounts[0]?._id || '',
        playbookId: trade.playbookId?._id || trade.playbookId || '',
        symbol: trade.symbol || 'EURUSD',
        direction: trade.direction || 'BUY',
        lotSize: String(trade.lotSize ?? '0.10'),
        entryDate: formatDateTimeLocalInput(trade.entryDate),
        exitDate: trade.exitDate ? formatDateTimeLocalInput(trade.exitDate) : '',
        entryPrice: String(trade.entryPrice ?? ''),
        exitPrice: trade.exitPrice != null ? String(trade.exitPrice) : '',
        stopLoss: trade.stopLoss != null ? String(trade.stopLoss) : '',
        takeProfit: trade.takeProfit != null ? String(trade.takeProfit) : '',
        grossPnL: String(trade.grossPnL ?? ''),
        commission: String(trade.commission ?? '0'),
        swap: String(trade.swap ?? '0'),
        status: trade.status || 'CLOSED',
        session: trade.session || '',
        emotion: trade.emotion || 'Calm',
        tags: (trade.tags || []).join(', '),
        screenshotUrl: trade.screenshots?.[0] || '',
        notes: trade.notes || '',
        rulesFollowed: trade.rulesFollowed || [],
      });
    } else {
      setForm((prev) => ({
        ...prev,
        accountId: accounts[0]?._id || '',
        playbookId: '',
        symbol: 'EURUSD',
        direction: 'BUY',
        lotSize: '0.10',
        entryDate: formatDateTimeLocalInput(new Date()),
        exitDate: formatDateTimeLocalInput(new Date()),
        entryPrice: '',
        exitPrice: '',
        stopLoss: '',
        takeProfit: '',
        grossPnL: '',
        commission: '0',
        swap: '0',
        status: 'CLOSED',
        session: '',
        emotion: 'Calm',
        tags: '',
        screenshotUrl: '',
        notes: '',
        rulesFollowed: [],
      }));
    }
  }, [isOpen, trade, accounts]);

  // Auto-populate checklist when user selects a Playbook
  const handlePlaybookChange = (pbId) => {
    const pb = playbooks.find((p) => p._id === pbId);
    setForm((prev) => ({
      ...prev,
      playbookId: pbId,
      rulesFollowed: pb
        ? (pb.rules || []).map((rule) => ({ rule, followed: true }))
        : [],
    }));
  };

  const toggleRule = (idx) => {
    setForm((prev) => ({
      ...prev,
      rulesFollowed: prev.rulesFollowed.map((r, i) =>
        i === idx ? { ...r, followed: !r.followed } : r
      ),
    }));
  };

  // Live Preview Calculation (Net P&L, Pips, R-Multiple)
  const preview = useMemo(() => {
    const entry = Number(form.entryPrice);
    const exit = Number(form.exitPrice);
    const sl = Number(form.stopLoss);
    const gross = Number(form.grossPnL || 0);
    const comm = Number(form.commission || 0);
    const swap = Number(form.swap || 0);
    const netPnL = Number((gross + comm + swap).toFixed(2));

    let pips = 0;
    if (entry > 0 && exit > 0) {
      const pipSize = getPipSize(form.symbol);
      const diff = form.direction === 'BUY' ? exit - entry : entry - exit;
      pips = Number((diff / pipSize).toFixed(1));
    }

    let rMultiple = null;
    if (entry > 0 && exit > 0 && sl > 0) {
      const risk = form.direction === 'BUY' ? entry - sl : sl - entry;
      if (risk > 0) {
        const reward = form.direction === 'BUY' ? exit - entry : entry - exit;
        rMultiple = Number((reward / risk).toFixed(2));
      }
    }

    return { netPnL, pips, rMultiple };
  }, [form]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        accountId: form.accountId,
        playbookId: form.playbookId || null,
        symbol: form.symbol.trim().toUpperCase(),
        direction: form.direction,
        lotSize: Number(form.lotSize),
        entryDate: new Date(form.entryDate).toISOString(),
        exitDate: form.status === 'CLOSED' && form.exitDate ? new Date(form.exitDate).toISOString() : null,
        entryPrice: Number(form.entryPrice),
        exitPrice: form.exitPrice !== '' ? Number(form.exitPrice) : null,
        stopLoss: form.stopLoss !== '' ? Number(form.stopLoss) : null,
        takeProfit: form.takeProfit !== '' ? Number(form.takeProfit) : null,
        grossPnL: Number(form.grossPnL || 0),
        commission: Number(form.commission || 0),
        swap: Number(form.swap || 0),
        status: form.status,
        session: form.session || undefined,
        emotion: form.emotion,
        tags: form.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        screenshots: form.screenshotUrl.trim() ? [form.screenshotUrl.trim()] : [],
        notes: form.notes,
        rulesFollowed: form.rulesFollowed,
      };

      if (isEditing) {
        return (await api.put(`/trades/${trade._id}`, payload)).data;
      }
      return (await api.post('/trades', payload)).data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      onClose();
    },
    onError: (err) => {
      setError(err.response?.data?.message || 'Could not save trade. Check required fields.');
    },
  });

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (!form.accountId) {
      setError('Please select a trading account (create one in Settings if none exist).');
      return;
    }
    if (!form.entryPrice || Number(form.entryPrice) <= 0) {
      setError('Entry price must be greater than 0.');
      return;
    }
    saveMutation.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onClose} />

      <div className="relative w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-2xl shadow-2xl">
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md">
          <div>
            <h2 className="text-base font-bold">{isEditing ? 'Edit Forex Trade' : 'Log New Forex Trade'}</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Pips, Session, R-Multiple & Prop Firm Drawdown update automatically.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs">
              {error}
            </div>
          )}

          {/* Live Calculation Preview Bar */}
          <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-center">
            <div>
              <p className="text-[11px] text-zinc-500">Est. Net P&L</p>
              <p
                className={`text-sm font-bold ${
                  preview.netPnL > 0
                    ? 'text-emerald-500'
                    : preview.netPnL < 0
                    ? 'text-rose-500'
                    : 'text-zinc-400'
                }`}
              >
                {formatCurrency(preview.netPnL, 'USD', true)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-500">Est. Pips</p>
              <p
                className={`text-sm font-bold ${
                  preview.pips > 0
                    ? 'text-emerald-500'
                    : preview.pips < 0
                    ? 'text-rose-500'
                    : 'text-zinc-400'
                }`}
              >
                {preview.pips > 0 ? `+${preview.pips}` : preview.pips}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-500">R-Multiple</p>
              <p className="text-sm font-bold">
                {preview.rMultiple != null ? `${preview.rMultiple}R` : '—'}
              </p>
            </div>
          </div>

          {/* Account & Playbook */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Account *</label>
              <select
                required
                value={form.accountId}
                onChange={(e) => setForm({ ...form, accountId: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
              >
                {accounts.length ? (
                  accounts.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.name} ({a.accountType === 'PROP_FIRM' ? 'Prop' : 'Personal'})
                    </option>
                  ))
                ) : (
                  <option value="">No accounts — add one in Settings</option>
                )}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Playbook / Setup</label>
              <select
                value={form.playbookId}
                onChange={(e) => handlePlaybookChange(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
              >
                <option value="">None / Discretionary</option>
                {playbooks.map((pb) => (
                  <option key={pb._id} value={pb._id}>
                    {pb.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Symbol Quick Chips + Direction + Lot Size */}
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PAIRS.map((pair) => (
                <button
                  type="button"
                  key={pair}
                  onClick={() => setForm({ ...form, symbol: pair })}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    form.symbol === pair
                      ? 'bg-emerald-500 text-zinc-950'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                  }`}
                >
                  {pair}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-500">Symbol *</label>
                <input
                  required
                  value={form.symbol}
                  onChange={(e) => setForm({ ...form, symbol: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono uppercase"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-500">Direction *</label>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                  {['BUY', 'SELL'].map((dir) => (
                    <button
                      type="button"
                      key={dir}
                      onClick={() => setForm({ ...form, direction: dir })}
                      className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        form.direction === dir
                          ? dir === 'BUY'
                            ? 'bg-emerald-500 text-zinc-950'
                            : 'bg-rose-500 text-white'
                          : 'text-zinc-500'
                      }`}
                    >
                      {dir}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-500">Lots *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={form.lotSize}
                  onChange={(e) => setForm({ ...form, lotSize: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Prices */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { key: 'entryPrice', label: 'Entry Price *', required: true },
              { key: 'exitPrice', label: 'Exit Price', required: false },
              { key: 'stopLoss', label: 'Stop Loss', required: false },
              { key: 'takeProfit', label: 'Take Profit', required: false },
            ].map((f) => (
              <div key={f.key} className="space-y-1">
                <label className="text-xs font-medium text-zinc-500">{f.label}</label>
                <input
                  type="number"
                  step="any"
                  required={f.required}
                  value={form[f.key]}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  placeholder="0.00000"
                  className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono"
                />
              </div>
            ))}
          </div>

          {/* Dates & Financials */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-500">Entry Date & Time *</label>
              <input
                type="datetime-local"
                required
                value={form.entryDate}
                onChange={(e) => setForm({ ...form, entryDate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-500">Exit Date & Time</label>
              <input
                type="datetime-local"
                value={form.exitDate}
                onChange={(e) => setForm({ ...form, exitDate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-500">Gross P&L ($)</label>
              <input
                type="number"
                step="0.01"
                value={form.grossPnL}
                onChange={(e) => setForm({ ...form, grossPnL: e.target.value })}
                placeholder="e.g. 420.50"
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-500">Commission ($)</label>
              <input
                type="number"
                step="0.01"
                value={form.commission}
                onChange={(e) => setForm({ ...form, commission: e.target.value })}
                placeholder="-7.00"
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-500">Swap ($)</label>
              <input
                type="number"
                step="0.01"
                value={form.swap}
                onChange={(e) => setForm({ ...form, swap: e.target.value })}
                placeholder="0.00"
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
              />
            </div>
          </div>

          {/* Psychology, Tags & Screenshot */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-500">Session</label>
              <select
                value={form.session}
                onChange={(e) => setForm({ ...form, session: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
              >
                <option value="">Auto (from Entry Time)</option>
                <option value="ASIAN">Asian</option>
                <option value="LONDON">London</option>
                <option value="OVERLAP">London / NY Overlap</option>
                <option value="NEW_YORK">New York</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-500">Emotion</label>
              <select
                value={form.emotion}
                onChange={(e) => setForm({ ...form, emotion: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
              >
                {EMOTIONS.map((em) => (
                  <option key={em} value={em}>
                    {em}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-500">Tags (comma separated)</label>
              <input
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
                placeholder="#LiquiditySweep, #London"
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-500">Chart Screenshot URL</label>
              <input
                value={form.screenshotUrl}
                onChange={(e) => setForm({ ...form, screenshotUrl: e.target.value })}
                placeholder="https://www.tradingview.com/x/..."
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
              />
            </div>
          </div>

          {/* Playbook Rules Checklist */}
          {form.rulesFollowed.length > 0 && (
            <div className="space-y-2 p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
              <p className="text-xs font-semibold">Playbook Rule-Adherence Checklist</p>
              <div className="space-y-1.5">
                {form.rulesFollowed.map((item, idx) => (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => toggleRule(idx)}
                    className="w-full flex items-center gap-2 text-left text-xs py-1 hover:text-emerald-500"
                  >
                    {item.followed ? (
                      <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-zinc-400 shrink-0" />
                    )}
                    <span className={item.followed ? '' : 'line-through text-zinc-500'}>{item.rule}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-500">Trade Notes & Execution Review</label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Why did you take this setup? Did you follow your plan?"
              className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-zinc-950 font-semibold text-xs inline-flex items-center gap-2"
            >
              {saveMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              {isEditing ? 'Update Trade' : 'Save Trade'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
