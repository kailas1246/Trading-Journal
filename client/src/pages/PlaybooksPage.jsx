import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, Loader2, Plus, Trash2, X } from 'lucide-react';
import { api } from '../services/api.js';
import { formatCurrency } from '../utils/formatters.js';

export default function PlaybooksPage() {
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [ruleInput, setRuleInput] = useState('');
  const [rules, setRules] = useState([
    'HTF bias aligned (H4 / Daily)',
    'Clear liquidity sweep before entry',
    'Risk <= 1% per trade with hard SL',
  ]);

  const { data, isLoading } = useQuery({
    queryKey: ['playbooks'],
    queryFn: async () => (await api.get('/playbooks')).data,
  });

  const createMutation = useMutation({
    mutationFn: async () => (await api.post('/playbooks', { name, description, rules })).data,
    onSuccess: () => {
      setName('');
      setDescription('');
      setRules([]);
      queryClient.invalidateQueries({ queryKey: ['playbooks'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => (await api.delete(`/playbooks/${id}`)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['playbooks'] }),
  });

  const addRule = () => {
    if (!ruleInput.trim()) return;
    setRules((prev) => [...prev, ruleInput.trim()]);
    setRuleInput('');
  };

  const removeRule = (idx) => {
    setRules((prev) => prev.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-6">
      {/* Create Playbook Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) createMutation.mutate();
        }}
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4"
      >
        <h2 className="text-sm font-bold flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-emerald-500" />
          Create New Trading Playbook
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            required
            placeholder="Strategy Name (e.g. London Breakout)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
          />
          <input
            placeholder="Short description or market conditions"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
          />
        </div>

        {/* Rule Builder */}
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              placeholder="Add checklist rule (e.g. No trading 15m before Red Folder news)"
              value={ruleInput}
              onChange={(e) => setRuleInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addRule();
                }
              }}
              className="flex-1 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs"
            />
            <button
              type="button"
              onClick={addRule}
              className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium"
            >
              Add Rule
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {rules.map((r, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs"
              >
                {r}
                <button type="button" onClick={() => removeRule(idx)} className="text-zinc-400 hover:text-rose-500">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={createMutation.isPending}
          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold text-xs inline-flex items-center gap-1.5"
        >
          {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          Save Playbook
        </button>
      </form>

      {/* Playbook Cards */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
        </div>
      ) : (data?.playbooks || []).length === 0 ? (
        <p className="text-xs text-zinc-500 text-center py-6">
          No playbooks yet. Create your first strategy above and link it when logging trades.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.playbooks.map((pb) => (
            <div
              key={pb._id}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-base">{pb.name}</h3>
                  {pb.description && <p className="text-xs text-zinc-500 mt-0.5">{pb.description}</p>}
                </div>
                <button
                  onClick={() => deleteMutation.mutate(pb._id)}
                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                  title="Delete playbook"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-center">
                <div>
                  <p className="text-[10px] text-zinc-500">Trades</p>
                  <p className="text-sm font-bold">{pb.stats?.tradeCount ?? 0}</p>
                </div>
                <div>
                  <p className="text-[10px] text-zinc-500">Win Rate</p>
                  <p className="text-sm font-bold">{pb.stats?.winRate ?? 0}%</p>
                </div>
                <div>
                  <p className="text-[10px] text-zinc-500">Net P&L</p>
                  <p
                    className={`text-sm font-bold ${
                      (pb.stats?.totalPnL ?? 0) >= 0 ? 'text-emerald-500' : 'text-rose-500'
                    }`}
                  >
                    {formatCurrency(pb.stats?.totalPnL ?? 0, 'USD', true)}
                  </p>
                </div>
              </div>

              {pb.rules?.length > 0 && (
                <ul className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                  {pb.rules.map((rule, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
