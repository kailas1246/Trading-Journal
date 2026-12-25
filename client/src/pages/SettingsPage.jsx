import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';

export default function SettingsPage() {
  const { user, updatePreferences } = useAuth();
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();

  const [currency, setCurrency] = useState(user?.preferences?.defaultCurrency || 'USD');
  const [timezone, setTimezone] = useState(user?.preferences?.timezone || 'UTC');
  const [savedNotice, setSavedNotice] = useState('');

  // Quick Add Account form state
  const [accForm, setAccForm] = useState({
    name: '',
    broker: 'FTMO',
    platform: 'MT5',
    accountType: 'PROP_FIRM',
    initialBalance: 100000,
    profitTargetPct: 10,
    dailyLossLimitPct: 5,
    maxDrawdownPct: 10,
    drawdownType: 'STATIC',
  });

  const { data: accountsData } = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => (await api.get('/accounts')).data,
  });

  const createAccMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: accForm.name,
        broker: accForm.broker,
        platform: accForm.platform,
        accountType: accForm.accountType,
        initialBalance: Number(accForm.initialBalance),
        currency,
        propRules: {
          firmName: accForm.broker,
          profitTargetPct: Number(accForm.profitTargetPct),
          dailyLossLimitPct: Number(accForm.dailyLossLimitPct),
          maxDrawdownPct: Number(accForm.maxDrawdownPct),
          drawdownType: accForm.drawdownType,
        },
      };
      return (await api.post('/accounts', payload)).data;
    },
    onSuccess: () => {
      setAccForm((prev) => ({ ...prev, name: '' }));
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['sync-status'] });
    },
  });

  const deleteAccMutation = useMutation({
    mutationFn: async (id) => (await api.delete(`/accounts/${id}`)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['accounts'] }),
  });

  const handleSavePrefs = async (e) => {
    e.preventDefault();
    await updatePreferences({ theme, defaultCurrency: currency, timezone });
    setSavedNotice('Preferences saved.');
    setTimeout(() => setSavedNotice(''), 2500);
  };

  return (
    <div className="space-y-6">
      {/* User Preferences */}
      <form
        onSubmit={handleSavePrefs}
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Profile & Preferences</h2>
          {savedNotice && <span className="text-xs text-emerald-500 font-medium">{savedNotice}</span>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Theme</label>
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
            >
              <option value="dark">Dark Terminal</option>
              <option value="light">Light Clean</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Default Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Timezone</label>
            <input
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold text-xs"
        >
          Save Preferences
        </button>
      </form>

      {/* Trading & Prop Firm Accounts */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
        <h2 className="text-base font-bold">Trading & Prop Firm Accounts</h2>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (accForm.name.trim()) createAccMutation.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
        >
          <input
            required
            placeholder="Account Name (e.g. FTMO 100k)"
            value={accForm.name}
            onChange={(e) => setAccForm({ ...accForm, name: e.target.value })}
            className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
          />
          <input
            placeholder="Broker / Prop Firm"
            value={accForm.broker}
            onChange={(e) => setAccForm({ ...accForm, broker: e.target.value })}
            className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
          />
          <select
            value={accForm.accountType}
            onChange={(e) => setAccForm({ ...accForm, accountType: e.target.value })}
            className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
          >
            <option value="PROP_FIRM">Prop Firm Challenge</option>
            <option value="PERSONAL">Personal Live / Demo</option>
          </select>
          <input
            type="number"
            min="100"
            placeholder="Starting Balance"
            value={accForm.initialBalance}
            onChange={(e) => setAccForm({ ...accForm, initialBalance: e.target.value })}
            className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
          />
          <select
            value={accForm.drawdownType}
            onChange={(e) => setAccForm({ ...accForm, drawdownType: e.target.value })}
            className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
          >
            <option value="STATIC">Static Drawdown</option>
            <option value="TRAILING_BALANCE">Trailing (Balance)</option>
            <option value="TRAILING_EQUITY">Trailing (Equity)</option>
          </select>
          <input
            type="number"
            step="0.5"
            placeholder="Profit Target %"
            value={accForm.profitTargetPct}
            onChange={(e) => setAccForm({ ...accForm, profitTargetPct: e.target.value })}
            className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
          />
          <input
            type="number"
            step="0.5"
            placeholder="Daily Loss %"
            value={accForm.dailyLossLimitPct}
            onChange={(e) => setAccForm({ ...accForm, dailyLossLimitPct: e.target.value })}
            className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
          />
          <button
            type="submit"
            disabled={createAccMutation.isPending}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5"
          >
            {createAccMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Add Account
          </button>
        </form>

        <div className="space-y-2">
          {accountsData?.accounts?.length ? (
            accountsData.accounts.map((acc) => (
              <div
                key={acc._id}
                className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800"
              >
                <div>
                  <p className="text-sm font-semibold">
                    {acc.name}{' '}
                    <span className="text-xs font-normal text-zinc-500">
                      • {acc.broker} ({acc.platform})
                    </span>
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Balance: {acc.currency} {Number(acc.currentBalance).toLocaleString()} • {acc.accountType}
                  </p>
                </div>
                <button
                  onClick={() => deleteAccMutation.mutate(acc._id)}
                  className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10"
                  title="Delete account"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          ) : (
            <p className="text-xs text-zinc-500">No trading accounts yet. Add your first account above.</p>
          )}
        </div>
      </section>
    </div>
  );
}
