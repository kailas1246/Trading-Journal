import { Trade } from '../models/Trade.js';
import { Account } from '../models/Account.js';
import { enrichTradeMetrics } from '../utils/forexCalc.js';
import { recalculateAccountBalances } from '../services/propFirmService.js';

const buildTradeFilter = (userId, query) => {
  const filter = { userId };

  if (query.accountId) filter.accountId = query.accountId;
  if (query.symbol) filter.symbol = query.symbol.toUpperCase();
  if (query.direction) filter.direction = query.direction.toUpperCase();
  if (query.session) filter.session = query.session.toUpperCase();
  if (query.outcome) filter.outcome = query.outcome.toUpperCase();
  if (query.status) filter.status = query.status.toUpperCase();
  if (query.playbookId) filter.playbookId = query.playbookId;
  if (query.tag) filter.tags = query.tag;

  if (query.dateFrom || query.dateTo) {
    filter.entryDate = {};
    if (query.dateFrom) filter.entryDate.$gte = new Date(query.dateFrom);
    if (query.dateTo) filter.entryDate.$lte = new Date(query.dateTo);
  }

  return filter;
};

export const createTrade = async (req, res, next) => {
  try {
    const account = await Account.findOne({ _id: req.body.accountId, userId: req.user.id });
    if (!account) {
      return res.status(404).json({ message: 'Target trading account not found.' });
    }

    const enriched = enrichTradeMetrics(req.body);
    const trade = await Trade.create({
      ...enriched,
      userId: req.user.id,
    });

    const updatedAccount = await recalculateAccountBalances(account._id);
    return res.status(201).json({
      trade,
      propFirmStatus: updatedAccount?.propFirmStatus || null,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: 'Duplicate MT ticket already logged for this account.' });
    }
    return next(err);
  }
};

export const getTrades = async (req, res, next) => {
  try {
    const filter = buildTradeFilter(req.user.id, req.query);
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
    const skip = (page - 1) * limit;

    const [trades, total] = await Promise.all([
      Trade.find(filter)
        .populate('accountId', 'name broker accountType currency')
        .populate('playbookId', 'name')
        .sort({ entryDate: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Trade.countDocuments(filter),
    ]);

    return res.status(200).json({
      trades,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    return next(err);
  }
};

export const getTradeById = async (req, res, next) => {
  try {
    const trade = await Trade.findOne({ _id: req.params.id, userId: req.user.id })
      .populate('accountId', 'name broker accountType currency')
      .populate('playbookId', 'name rules');
    if (!trade) return res.status(404).json({ message: 'Trade not found.' });
    return res.status(200).json({ trade });
  } catch (err) {
    return next(err);
  }
};

export const updateTrade = async (req, res, next) => {
  try {
    const existing = await Trade.findOne({ _id: req.params.id, userId: req.user.id });
    if (!existing) return res.status(404).json({ message: 'Trade not found.' });

    const merged = { ...existing.toObject(), ...req.body };
    const enriched = enrichTradeMetrics(merged);

    Object.assign(existing, enriched);
    await existing.save();

    const updatedAccount = await recalculateAccountBalances(existing.accountId);
    return res.status(200).json({
      trade: existing,
      propFirmStatus: updatedAccount?.propFirmStatus || null,
    });
  } catch (err) {
    return next(err);
  }
};

export const deleteTrade = async (req, res, next) => {
  try {
    const trade = await Trade.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!trade) return res.status(404).json({ message: 'Trade not found.' });

    const updatedAccount = await recalculateAccountBalances(trade.accountId);
    return res.status(200).json({
      message: 'Trade deleted.',
      propFirmStatus: updatedAccount?.propFirmStatus || null,
    });
  } catch (err) {
    return next(err);
  }
};

export const getAnalytics = async (req, res, next) => {
  try {
    const filter = buildTradeFilter(req.user.id, { ...req.query, status: 'CLOSED' });
    const trades = await Trade.find(filter)
      .populate('playbookId', 'name')
      .sort({ exitDate: 1, entryDate: 1 })
      .lean();

    const totalTrades = trades.length;
    let netPnL = 0;
    let grossProfit = 0;
    let grossLoss = 0;
    let wins = 0;
    let losses = 0;
    let breakevens = 0;
    let totalPips = 0;
    let totalFees = 0;
    let rSum = 0;
    let rCount = 0;

    let cumulativePnL = 0;
    let peak = 0;
    let maxDrawdown = 0;

    const equityCurve = [];
    const calendarMap = new Map();
    const pairMap = new Map();
    const sessionMap = new Map();
    const dayOfWeekMap = new Map();
    const playbookMap = new Map();
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    for (const t of trades) {
      const pnl = Number(t.netPnL || 0);
      netPnL += pnl;
      totalPips += Number(t.pips || 0);
      totalFees += Number(t.commission || 0) + Number(t.swap || 0);

      if (t.outcome === 'WIN') {
        wins += 1;
        grossProfit += pnl;
      } else if (t.outcome === 'LOSS') {
        losses += 1;
        grossLoss += Math.abs(pnl);
      } else {
        breakevens += 1;
      }

      if (t.rMultiple != null) {
        rSum += Number(t.rMultiple);
        rCount += 1;
      }

      cumulativePnL = Number((cumulativePnL + pnl).toFixed(2));
      if (cumulativePnL > peak) peak = cumulativePnL;
      const dd = peak - cumulativePnL;
      if (dd > maxDrawdown) maxDrawdown = dd;

      const dateObj = new Date(t.exitDate || t.entryDate);
      const dayKey = dateObj.toISOString().slice(0, 10);

      equityCurve.push({
        date: dayKey,
        tradeId: t._id,
        symbol: t.symbol,
        pnl,
        cumulativePnL,
      });

      // Calendar Heatmap aggregation
      const cal = calendarMap.get(dayKey) || { date: dayKey, pnl: 0, trades: 0, wins: 0 };
      cal.pnl = Number((cal.pnl + pnl).toFixed(2));
      cal.trades += 1;
      if (t.outcome === 'WIN') cal.wins += 1;
      calendarMap.set(dayKey, cal);

      // Pair breakdown
      const pair = pairMap.get(t.symbol) || { symbol: t.symbol, pnl: 0, trades: 0, wins: 0, pips: 0 };
      pair.pnl = Number((pair.pnl + pnl).toFixed(2));
      pair.pips = Number((pair.pips + Number(t.pips || 0)).toFixed(1));
      pair.trades += 1;
      if (t.outcome === 'WIN') pair.wins += 1;
      pairMap.set(t.symbol, pair);

      // Session breakdown
      const sessKey = t.session || 'LONDON';
      const sess = sessionMap.get(sessKey) || { session: sessKey, pnl: 0, trades: 0, wins: 0 };
      sess.pnl = Number((sess.pnl + pnl).toFixed(2));
      sess.trades += 1;
      if (t.outcome === 'WIN') sess.wins += 1;
      sessionMap.set(sessKey, sess);

      // Day of Week breakdown
      const dow = dayNames[dateObj.getUTCDay()];
      const dowObj = dayOfWeekMap.get(dow) || { day: dow, pnl: 0, trades: 0, wins: 0 };
      dowObj.pnl = Number((dowObj.pnl + pnl).toFixed(2));
      dowObj.trades += 1;
      if (t.outcome === 'WIN') dowObj.wins += 1;
      dayOfWeekMap.set(dow, dowObj);

      // Playbook breakdown
      const pbName = t.playbookId?.name || 'Unassigned';
      const pbObj = playbookMap.get(pbName) || { playbook: pbName, pnl: 0, trades: 0, wins: 0 };
      pbObj.pnl = Number((pbObj.pnl + pnl).toFixed(2));
      pbObj.trades += 1;
      if (t.outcome === 'WIN') pbObj.wins += 1;
      playbookMap.set(pbName, pbObj);
    }

    const winRate = totalTrades > 0 ? Number(((wins / totalTrades) * 100).toFixed(1)) : 0;
    const avgWin = wins > 0 ? Number((grossProfit / wins).toFixed(2)) : 0;
    const avgLoss = losses > 0 ? Number((grossLoss / losses).toFixed(2)) : 0;
    const profitFactor = grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : grossProfit > 0 ? 99.9 : 0;
    const expectancy = totalTrades > 0 ? Number((netPnL / totalTrades).toFixed(2)) : 0;
    const avgRMultiple = rCount > 0 ? Number((rSum / rCount).toFixed(2)) : 0;

    const addWinRate = (arr) =>
      arr.map((item) => ({
        ...item,
        winRate: item.trades > 0 ? Number(((item.wins / item.trades) * 100).toFixed(1)) : 0,
      }));

    return res.status(200).json({
      kpis: {
        totalTrades,
        wins,
        losses,
        breakevens,
        winRate,
        netPnL: Number(netPnL.toFixed(2)),
        profitFactor,
        expectancy,
        avgWin,
        avgLoss,
        totalPips: Number(totalPips.toFixed(1)),
        avgRMultiple,
        maxDrawdown: Number(maxDrawdown.toFixed(2)),
        totalFees: Number(totalFees.toFixed(2)),
      },
      equityCurve,
      calendarHeatmap: Array.from(calendarMap.values()),
      byPair: addWinRate(Array.from(pairMap.values())).sort((a, b) => b.pnl - a.pnl),
      bySession: addWinRate(Array.from(sessionMap.values())),
      byDayOfWeek: addWinRate(Array.from(dayOfWeekMap.values())),
      byPlaybook: addWinRate(Array.from(playbookMap.values())).sort((a, b) => b.pnl - a.pnl),
    });
  } catch (err) {
    return next(err);
  }
};
