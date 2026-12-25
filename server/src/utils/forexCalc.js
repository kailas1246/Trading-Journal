/**
 * Auto-detect Forex trading session from UTC entry timestamp.
 * - Asian:    00:00 - 07:59 UTC
 * - London:   08:00 - 12:59 UTC
 * - Overlap:  13:00 - 16:59 UTC (London / New York)
 * - New York: 17:00 - 23:59 UTC
 */
export const detectTradingSession = (entryDate) => {
  const date = new Date(entryDate);
  if (Number.isNaN(date.getTime())) return 'LONDON';
  const hour = date.getUTCHours();

  if (hour >= 0 && hour < 8) return 'ASIAN';
  if (hour >= 8 && hour < 13) return 'LONDON';
  if (hour >= 13 && hour < 17) return 'OVERLAP';
  return 'NEW_YORK';
};

/**
 * Determine pip size based on symbol convention.
 * - JPY pairs (e.g., USDJPY, GBPJPY): 0.01
 * - Gold (XAUUSD) / Silver (XAGUSD): 0.1
 * - Indices (US30, NAS100, GER40, SPX500): 1.0
 * - Standard FX pairs (EURUSD, GBPUSD): 0.0001
 */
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

export const calculatePips = (symbol, direction, entryPrice, exitPrice) => {
  if (entryPrice == null || exitPrice == null) return 0;
  const pipSize = getPipSize(symbol);
  const diff = direction === 'BUY' ? exitPrice - entryPrice : entryPrice - exitPrice;
  return Number((diff / pipSize).toFixed(1));
};

export const calculateRMultiple = (direction, entryPrice, exitPrice, stopLoss) => {
  if (entryPrice == null || exitPrice == null || stopLoss == null) return null;
  const risk = direction === 'BUY' ? entryPrice - stopLoss : stopLoss - entryPrice;
  if (risk <= 0) return null;
  const reward = direction === 'BUY' ? exitPrice - entryPrice : entryPrice - exitPrice;
  return Number((reward / risk).toFixed(2));
};

export const determineOutcome = (netPnL) => {
  if (netPnL > 0.01) return 'WIN';
  if (netPnL < -0.01) return 'LOSS';
  return 'BE';
};

export const enrichTradeMetrics = (payload) => {
  const commission = Number(payload.commission || 0);
  const swap = Number(payload.swap || 0);
  const grossPnL = Number(payload.grossPnL || 0);

  // If caller already supplied netPnL without grossPnL, preserve it
  const netPnL =
    payload.netPnL !== undefined && payload.grossPnL === undefined
      ? Number(payload.netPnL)
      : Number((grossPnL + commission + swap).toFixed(2));

  const pips =
    payload.pips !== undefined
      ? Number(payload.pips)
      : calculatePips(payload.symbol, payload.direction, payload.entryPrice, payload.exitPrice);

  const rMultiple =
    payload.rMultiple !== undefined
      ? payload.rMultiple
      : calculateRMultiple(payload.direction, payload.entryPrice, payload.exitPrice, payload.stopLoss);

  const session = payload.session || detectTradingSession(payload.entryDate);
  const status = payload.status || (payload.exitPrice != null || payload.exitDate ? 'CLOSED' : 'OPEN');
  const outcome = status === 'CLOSED' ? determineOutcome(netPnL) : 'BE';

  return {
    ...payload,
    commission,
    swap,
    grossPnL,
    netPnL,
    pips,
    rMultiple,
    session,
    status,
    outcome,
  };
};
