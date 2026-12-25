export const formatCurrency = (val, currency = 'USD', showSign = false) => {
  const num = Number(val || 0);
  const abs = Math.abs(num).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const sym = currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';
  if (num < 0) return `-${sym}${abs}`;
  if (showSign && num > 0) return `+${sym}${abs}`;
  return `${sym}${abs}`;
};

export const formatShortDate = (dateStr) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: '2-digit' });
};

export const formatDateTimeLocalInput = (dateStr) => {
  const d = dateStr ? new Date(dateStr) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
};

export const getPipSize = (symbol = '') => {
  const clean = symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.includes('JPY')) return 0.01;
  if (clean.includes('XAU') || clean.includes('GOLD') || clean.includes('XAG')) return 0.1;
  if (
    clean.includes('US30') ||
    clean.includes('NAS100') ||
    clean.includes('USTEC') ||
    clean.includes('SPX') ||
    clean.includes('GER') ||
    clean.includes('DAX')
  ) {
    return 1.0;
  }
  return 0.0001;
};

export const exportTradesToCsv = (trades = [], filename = 'forex-trades.csv') => {
  const headers = [
    'Entry Date',
    'Exit Date',
    'Account',
    'Symbol',
    'Direction',
    'Lots',
    'Entry Price',
    'Exit Price',
    'SL',
    'TP',
    'Pips',
    'R-Multiple',
    'Session',
    'Commission',
    'Swap',
    'Gross PnL',
    'Net PnL',
    'Outcome',
    'Emotion',
    'Tags',
    'Notes',
  ];

  const escapeCell = (v) => {
    const str = v == null ? '' : String(v);
    return `"${str.replace(/"/g, '""')}"`;
  };

  const rows = trades.map((t) => [
    t.entryDate ? new Date(t.entryDate).toISOString() : '',
    t.exitDate ? new Date(t.exitDate).toISOString() : '',
    t.accountId?.name || '',
    t.symbol,
    t.direction,
    t.lotSize,
    t.entryPrice,
    t.exitPrice ?? '',
    t.stopLoss ?? '',
    t.takeProfit ?? '',
    t.pips ?? 0,
    t.rMultiple ?? '',
    t.session,
    t.commission ?? 0,
    t.swap ?? 0,
    t.grossPnL ?? 0,
    t.netPnL ?? 0,
    t.outcome,
    t.emotion || '',
    (t.tags || []).join('; '),
    t.notes || '',
  ]);

  const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
