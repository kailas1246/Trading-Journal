import { Account } from '../models/Account.js';
import { Trade } from '../models/Trade.js';
import { User } from '../models/User.js';
import { enrichTradeMetrics } from '../utils/forexCalc.js';
import { recalculateAccountBalances } from '../services/propFirmService.js';
import { parseMtReport } from '../utils/mtReportParser.js';
import { isMetaApiConfigured, syncDealsFromMetaApi } from '../services/metaApiService.js';

/**
 * Helper: Bulk upsert synced trades with strict duplicate prevention on { accountId, mtTicketId }.
 */
const upsertSyncedTrades = async (userId, accountId, rawTrades = []) => {
  let inserted = 0;
  let updated = 0;
  let skipped = 0;

  for (const raw of rawTrades) {
    const enriched = enrichTradeMetrics(raw);

    if (enriched.mtTicketId) {
      const existing = await Trade.findOne({ accountId, mtTicketId: enriched.mtTicketId });
      if (existing) {
        // Update financial fields if trade transitioned from OPEN -> CLOSED or swap/commission settled
        if (existing.status !== enriched.status || existing.netPnL !== enriched.netPnL) {
          Object.assign(existing, {
            exitDate: enriched.exitDate,
            exitPrice: enriched.exitPrice,
            stopLoss: enriched.stopLoss ?? existing.stopLoss,
            takeProfit: enriched.takeProfit ?? existing.takeProfit,
            commission: enriched.commission,
            swap: enriched.swap,
            grossPnL: enriched.grossPnL,
            netPnL: enriched.netPnL,
            pips: enriched.pips,
            rMultiple: enriched.rMultiple,
            status: enriched.status,
            outcome: enriched.outcome,
          });
          await existing.save();
          updated += 1;
        } else {
          skipped += 1;
        }
        continue;
      }
    }

    await Trade.create({
      ...enriched,
      userId,
      accountId,
    });
    inserted += 1;
  }

  return { inserted, updated, skipped };
};

/**
 * POST /api/sync/mt-webhook
 * Authenticated via x-sync-api-key header (sent by JournalSyncEA.mq5 / .mq4).
 */
export const handleMtWebhook = async (req, res, next) => {
  try {
    const userId = req.syncUser._id;
    const {
      accountId,
      mtAccountLogin,
      accountName,
      broker,
      platform = 'MT5',
      currency = 'USD',
      accountSnapshot,
      trades = [],
    } = req.body;

    let account = null;

    if (accountId) {
      account = await Account.findOne({ _id: accountId, userId });
    } else if (mtAccountLogin) {
      account = await Account.findOne({ userId, mtAccountLogin: String(mtAccountLogin) });
    }

    // Auto-provision a linked MT4/MT5 account on first EA ping if not yet created
    if (!account) {
      const initialBal = Number(accountSnapshot?.balance || 10000);
      account = await Account.create({
        userId,
        name: accountName || `${platform} #${mtAccountLogin || 'Synced'}`,
        broker: broker || 'MetaTrader Broker',
        platform,
        mtAccountLogin: mtAccountLogin ? String(mtAccountLogin) : '',
        accountType: 'PROP_FIRM',
        initialBalance: initialBal > 0 ? initialBal : 10000,
        currentBalance: initialBal,
        currentEquity: Number(accountSnapshot?.equity ?? initialBal),
        highWaterMark: Math.max(initialBal, Number(accountSnapshot?.equity ?? initialBal)),
        dailyStartingBalance: initialBal,
        currency,
      });
    }

    const syncStats = await upsertSyncedTrades(userId, account._id, trades);

    // Update live floating equity & trailing high-water mark from EA snapshot
    if (accountSnapshot && accountSnapshot.equity != null) {
      const liveEquity = Number(accountSnapshot.equity);
      account.currentEquity = liveEquity;
      if (
        account.propRules?.drawdownType === 'TRAILING_EQUITY' &&
        liveEquity > account.highWaterMark
      ) {
        account.highWaterMark = liveEquity;
      }
    }

    account.lastSyncedAt = new Date();
    await account.save();

    const updatedResult = await recalculateAccountBalances(account._id);

    return res.status(200).json({
      message: 'MT4/MT5 sync processed successfully.',
      accountId: account._id,
      mtAccountLogin: account.mtAccountLogin,
      syncStats,
      propFirmStatus: updatedResult?.propFirmStatus || null,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/sync/import-report
 * Uploads an MT4 HTML statement or MT5 CSV/TSV history export.
 */
export const importMtReport = async (req, res, next) => {
  try {
    const { accountId } = req.body;
    if (!accountId) {
      return res.status(400).json({ message: 'accountId is required.' });
    }
    if (!req.file) {
      return res.status(400).json({ message: 'Please upload an MT4 HTML or MT5 CSV report file.' });
    }

    const account = await Account.findOne({ _id: accountId, userId: req.user.id });
    if (!account) {
      return res.status(404).json({ message: 'Target trading account not found.' });
    }

    const { format, trades } = parseMtReport(req.file.buffer, req.file.originalname);
    if (!trades.length) {
      return res.status(400).json({
        message: 'No valid closed Forex trades were found in the uploaded report.',
        detectedFormat: format,
      });
    }

    const syncStats = await upsertSyncedTrades(req.user.id, account._id, trades);
    account.lastSyncedAt = new Date();
    await account.save();

    const updatedResult = await recalculateAccountBalances(account._id);

    return res.status(200).json({
      message: `Imported ${syncStats.inserted} trades from ${format} report.`,
      detectedFormat: format,
      totalParsed: trades.length,
      syncStats,
      propFirmStatus: updatedResult?.propFirmStatus || null,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/sync/metaapi/:accountId
 * Triggers a read-only cloud sync via MetaApi.
 */
export const syncMetaApiAccount = async (req, res, next) => {
  try {
    const result = await syncDealsFromMetaApi({
      userId: req.user.id,
      accountId: req.params.accountId,
      startTime: req.body?.startTime,
    });
    return res.status(200).json({
      message: 'MetaApi cloud sync completed.',
      ...result,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/sync/status
 * Returns user's Sync API Key, webhook endpoint URL, MetaApi readiness, and MT4/MT5 accounts.
 */
export const getSyncStatus = async (req, res, next) => {
  try {
    const [user, accounts] = await Promise.all([
      User.findById(req.user.id).select('syncApiKey'),
      Account.find({ userId: req.user.id })
        .select('name broker platform mtAccountLogin metaApiAccountId lastSyncedAt currentBalance currentEquity')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const protocol = req.protocol;
    const host = req.get('host');

    return res.status(200).json({
      syncApiKey: user?.syncApiKey || '',
      webhookUrl: `${protocol}://${host}/api/sync/mt-webhook`,
      metaApiConfigured: isMetaApiConfigured(),
      accounts,
    });
  } catch (err) {
    return next(err);
  }
};
