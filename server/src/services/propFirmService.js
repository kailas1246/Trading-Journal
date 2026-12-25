import { Account } from '../models/Account.js';
import { Trade } from '../models/Trade.js';

/**
 * Computes the start of the current trading day based on the prop firm's UTC reset hour.
 */
const getTradingDayStartUTC = (resetHourUTC = 0) => {
  const now = new Date();
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), resetHourUTC, 0, 0, 0)
  );
  if (now < start) {
    start.setUTCDate(start.getUTCDate() - 1);
  }
  return start;
};

/**
 * Calculates live Prop Firm Challenge & Drawdown metrics for an account.
 */
export const calculatePropFirmStatus = (account, closedTrades = []) => {
  const initialBalance = Number(account.initialBalance || 0);
  const rules = account.propRules || {};

  // Sort closed trades chronologically to compute historical balance peaks
  const sortedTrades = [...closedTrades].sort(
    (a, b) => new Date(a.exitDate || a.entryDate) - new Date(b.exitDate || b.entryDate)
  );

  let runningBalance = initialBalance;
  let peakClosedBalance = initialBalance;
  const tradingDaysSet = new Set();
  const dailyPnLMap = new Map();

  const dayStartUTC = getTradingDayStartUTC(rules.dailyResetHourUTC || 0);
  let todayRealizedPnL = 0;

  for (const trade of sortedTrades) {
    const pnl = Number(trade.netPnL || 0);
    runningBalance += pnl;
    if (runningBalance > peakClosedBalance) {
      peakClosedBalance = runningBalance;
    }

    const tradeDate = new Date(trade.exitDate || trade.entryDate);
    const dayKey = tradeDate.toISOString().slice(0, 10);
    tradingDaysSet.add(dayKey);
    dailyPnLMap.set(dayKey, (dailyPnLMap.get(dayKey) || 0) + pnl);

    if (tradeDate >= dayStartUTC) {
      todayRealizedPnL += pnl;
    }
  }

  const currentBalance = Number(runningBalance.toFixed(2));
  const floatingPnL = Number((Number(account.currentEquity ?? currentBalance) - currentBalance).toFixed(2));
  const currentEquity = Number((currentBalance + floatingPnL).toFixed(2));
  const totalNetPnL = Number((currentBalance - initialBalance).toFixed(2));

  // Determine High Water Mark depending on drawdown type
  let highWaterMark = Math.max(initialBalance, peakClosedBalance, Number(account.highWaterMark || initialBalance));
  if (rules.drawdownType === 'TRAILING_EQUITY') {
    highWaterMark = Math.max(highWaterMark, currentEquity);
  }

  // Daily Starting Balance = balance before today's realized trades
  const dailyStartingBalance = Number((currentBalance - todayRealizedPnL).toFixed(2));
  const todayTotalPnL = Number((todayRealizedPnL + floatingPnL).toFixed(2));

  // Limits in currency
  const profitTargetPct = Number(rules.profitTargetPct || 0);
  const dailyLossLimitPct = Number(rules.dailyLossLimitPct || 0);
  const maxDrawdownPct = Number(rules.maxDrawdownPct || 0);

  const profitTargetAmount = Number(((initialBalance * profitTargetPct) / 100).toFixed(2));
  const dailyLossLimitAmount = Number(((dailyStartingBalance * dailyLossLimitPct) / 100).toFixed(2));
  const maxDrawdownLimitAmount = Number(((initialBalance * maxDrawdownPct) / 100).toFixed(2));

  // Max Drawdown Floor
  let maxDrawdownFloor = initialBalance - maxDrawdownLimitAmount;
  if (rules.drawdownType === 'TRAILING_BALANCE') {
    maxDrawdownFloor = Math.min(initialBalance, peakClosedBalance) - maxDrawdownLimitAmount;
    // Standard trailing moves up with peakClosedBalance
    maxDrawdownFloor = peakClosedBalance - maxDrawdownLimitAmount;
  } else if (rules.drawdownType === 'TRAILING_EQUITY') {
    maxDrawdownFloor = highWaterMark - maxDrawdownLimitAmount;
  }
  maxDrawdownFloor = Number(maxDrawdownFloor.toFixed(2));

  // Drawdown Usage & Buffers
  const dailyDrawdownUsed = Number(Math.max(0, -todayTotalPnL).toFixed(2));
  const dailyDrawdownRemaining = Number(Math.max(0, dailyLossLimitAmount - dailyDrawdownUsed).toFixed(2));
  const dailyBufferPct =
    dailyLossLimitAmount > 0 ? Number(((dailyDrawdownRemaining / dailyLossLimitAmount) * 100).toFixed(1)) : 100;

  const maxDrawdownRemaining = Number(Math.max(0, currentEquity - maxDrawdownFloor).toFixed(2));
  const maxDrawdownUsed = Number(Math.max(0, maxDrawdownLimitAmount - maxDrawdownRemaining).toFixed(2));
  const maxBufferPct =
    maxDrawdownLimitAmount > 0 ? Number(((maxDrawdownRemaining / maxDrawdownLimitAmount) * 100).toFixed(1)) : 100;

  // Profit Progress
  const profitProgressPct =
    profitTargetAmount > 0 ? Number(((totalNetPnL / profitTargetAmount) * 100).toFixed(1)) : 0;
  const remainingToTarget = Number(Math.max(0, profitTargetAmount - totalNetPnL).toFixed(2));

  // Min Trading Days & Consistency Rule
  const tradingDaysCompleted = tradingDaysSet.size;
  const minTradingDays = Number(rules.minTradingDays || 0);
  const consistencyRulePct = Number(rules.consistencyRulePct || 0);

  let largestWinningDay = 0;
  for (const val of dailyPnLMap.values()) {
    if (val > largestWinningDay) largestWinningDay = val;
  }
  const largestDaySharePct =
    totalNetPnL > 0 ? Number(((largestWinningDay / totalNetPnL) * 100).toFixed(1)) : 0;
  const consistencyPassed =
    consistencyRulePct <= 0 || totalNetPnL <= 0 || largestDaySharePct <= consistencyRulePct;

  // Overall Safety Status
  const isBreached =
    (dailyLossLimitAmount > 0 && dailyDrawdownUsed >= dailyLossLimitAmount) ||
    (maxDrawdownLimitAmount > 0 && currentEquity <= maxDrawdownFloor);

  const isPassed =
    !isBreached &&
    profitTargetAmount > 0 &&
    totalNetPnL >= profitTargetAmount &&
    tradingDaysCompleted >= minTradingDays &&
    consistencyPassed;

  let safetyStatus = 'SAFE';
  if (isBreached) {
    safetyStatus = 'BREACHED';
  } else if (isPassed) {
    safetyStatus = 'PASSED';
  } else if (dailyBufferPct < 20 || maxBufferPct < 20) {
    safetyStatus = 'WARNING';
  }

  return {
    accountType: account.accountType,
    stage: rules.stage || 'PHASE_1',
    drawdownType: rules.drawdownType || 'STATIC',
    initialBalance,
    currentBalance,
    currentEquity,
    floatingPnL,
    highWaterMark: Number(highWaterMark.toFixed(2)),
    dailyStartingBalance,
    totalNetPnL,
    todayRealizedPnL: Number(todayRealizedPnL.toFixed(2)),
    todayTotalPnL,
    profitTarget: {
      targetAmount: profitTargetAmount,
      targetPct: profitTargetPct,
      progressPct: Math.max(0, Math.min(100, profitProgressPct)),
      remainingAmount: remainingToTarget,
    },
    dailyDrawdown: {
      limitAmount: dailyLossLimitAmount,
      limitPct: dailyLossLimitPct,
      usedAmount: dailyDrawdownUsed,
      remainingAmount: dailyDrawdownRemaining,
      bufferPct: dailyBufferPct,
    },
    maxDrawdown: {
      limitAmount: maxDrawdownLimitAmount,
      limitPct: maxDrawdownPct,
      floorBalance: maxDrawdownFloor,
      usedAmount: maxDrawdownUsed,
      remainingAmount: maxDrawdownRemaining,
      bufferPct: maxBufferPct,
    },
    tradingDays: {
      completed: tradingDaysCompleted,
      required: minTradingDays,
    },
    consistency: {
      rulePct: consistencyRulePct,
      largestDayProfit: Number(largestWinningDay.toFixed(2)),
      largestDaySharePct,
      passed: consistencyPassed,
    },
    safetyStatus,
  };
};

/**
 * Recalculates and persists account balances, high-water mark, and prop status after trade changes.
 */
export const recalculateAccountBalances = async (accountId) => {
  const account = await Account.findById(accountId);
  if (!account) return null;

  const closedTrades = await Trade.find({ accountId, status: 'CLOSED' }).lean();
  const status = calculatePropFirmStatus(account, closedTrades);

  account.currentBalance = status.currentBalance;
  account.dailyStartingBalance = status.dailyStartingBalance;
  account.highWaterMark = status.highWaterMark;

  // Keep equity synced to balance if no open floating P&L override
  if (account.platform === 'Manual'|| !account.lastSyncedAt) {
    account.currentEquity = status.currentBalance;
  }

  if (account.accountType === 'PROP_FIRM') {
    if (status.safetyStatus === 'BREACHED') account.propRules.status = 'BREACHED';
    else if (status.safetyStatus === 'PASSED') account.propRules.status = 'PASSED';
    else account.propRules.status = 'ACTIVE';
  }

  await account.save();
  return { account, propFirmStatus: status };
};
