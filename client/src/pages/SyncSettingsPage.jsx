import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, FileUp, KeyRound, Loader2, RefreshCw, Server } from 'lucide-react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function SyncSettingsPage() {
  const { regenerateSyncKey } = useAuth();
  const queryClient = useQueryClient();

  const [copiedField, setCopiedField] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [reportFile, setReportFile] = useState(null);
  const [uploadMessage, setUploadMessage] = useState('');
  const [uploadError, setUploadError] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['sync-status'],
    queryFn: async () => (await api.get('/sync/status')).data,
  });

  const regenMutation = useMutation({
    mutationFn: regenerateSyncKey,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sync-status'] }),
  });

  const importMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.append('accountId', selectedAccountId || data?.accounts?.[0]?._id || '');
      formData.append('file', reportFile);
      const res = await api.post('/sync/import-report', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return res.data;
    },
    onSuccess: (res) => {
      setUploadError('');
      setUploadMessage(
        `${res.message} (Inserted: ${res.syncStats.inserted}, Updated: ${res.syncStats.updated}, Skipped: ${res.syncStats.skipped})`
      );
      setReportFile(null);
      queryClient.invalidateQueries({ queryKey: ['sync-status'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['trades'] });
    },
    onError: (err) => {
      setUploadMessage('');
      setUploadError(err.response?.data?.message || 'Report import failed.');
    },
  });

  const copyText = (field, text) => {
    navigator.clipboard.writeText(text || '');
    setCopiedField(field);
    setTimeout(() => setCopiedField(''), 2000);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* EA Webhook Configuration */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-emerald-500" />
              MT4 / MT5 Expert Advisor Webhook
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Paste these credentials into <code className="text-emerald-500">JournalSyncEA.mq5</code> or <code className="text-emerald-500">.mq4</code>.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 w-fit">
            Zero-Cost Self-Hosted Sync
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Webhook URL (InpWebhookUrl)
            </label>
            <div className="flex gap-2">
              <input
                readOnly
                value={data?.webhookUrl || ''}
                className="flex-1 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-mono"
              />
              <button
                onClick={() => copyText('url', data?.webhookUrl)}
                className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs flex items-center gap-1"
              >
                {copiedField === 'url' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Personal Sync API Key (InpSyncApiKey)
            </label>
            <div className="flex gap-2">
              <input
                readOnly
                value={data?.syncApiKey || ''}
                className="flex-1 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-mono"
              />
              <button
                onClick={() => copyText('key', data?.syncApiKey)}
                className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs"
              >
                {copiedField === 'key' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </button>
              <button
                onClick={() => regenMutation.mutate()}
                disabled={regenMutation.isPending}
                title="Regenerate API Key"
                className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs"
              >
                <RefreshCw className={`w-4 h-4 ${regenMutation.isPending ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* MT4 HTML / MT5 CSV Report Importer */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold flex items-center gap-2">
            <FileUp className="w-5 h-5 text-sky-500" />
            Import MT4 HTML / MT5 CSV Statement
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Bulk-import closed Forex trades with automatic duplicate protection.
          </p>
        </div>

        {uploadMessage && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs">
            {uploadMessage}
          </div>
        )}
        {uploadError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs">
            {uploadError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Target Trading Account
            </label>
            <select
              value={selectedAccountId || data?.accounts?.[0]?._id || ''}
              onChange={(e) => setSelectedAccountId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
            >
              {data?.accounts?.length ? (
                data.accounts.map((acc) => (
                  <option key={acc._id} value={acc._id}>
                    {acc.name} ({acc.platform})
                  </option>
                ))
              ) : (
                <option value="">Create an account in Settings first</option>
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Statement File (.html, .htm, .csv)
            </label>
            <input
              type="file"
              accept=".html,.htm,.csv,.tsv,.txt"
              onChange={(e) => setReportFile(e.target.files?.[0] || null)}
              className="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:bg-zinc-200 dark:file:bg-zinc-800 file:text-xs file:font-medium"
            />
          </div>
        </div>

        <button
          disabled={!reportFile || !data?.accounts?.length || importMutation.isPending}
          onClick={() => importMutation.mutate()}
          className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-zinc-950 font-semibold text-xs inline-flex items-center gap-2"
        >
          {importMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
          Upload & Import Trades
        </button>
      </section>

      {/* MetaApi Status */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Server className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-bold">MetaApi 24/7 Cloud Sync</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {data?.metaApiConfigured
                ? 'METAAPI_TOKEN is active on your server.'
                : 'Optional: Add METAAPI_TOKEN to server/.env to enable read-only cloud syncing.'}
            </p>
          </div>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-xs font-medium w-fit ${
            data?.metaApiConfigured
              ? 'bg-emerald-500/10 text-emerald-500'
              : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
          }`}
        >
          {data?.metaApiConfigured ? 'Configured' : 'Not Configured'}
        </span>
      </section>
    </div>
  );
}
