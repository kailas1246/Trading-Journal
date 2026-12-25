/**
 * Optional MetaApi Cloud Read-Only Sync Service (MT4 / MT5)
 *
 * Enables 24/7 hands-free syncing using a broker read-only Investor Password
 * without keeping MetaTrader desktop running.
 *
 * Setup:
 * 1. npm --prefix server install metaapi.cloud-sdk
 * 2. Add METAAPI_TOKEN=<your_token> to server/.env
 */

import { Trade } from '../models/Trade.js';
import { Account } from '../models/Account.js';
import { enrichTradeMetrics } from '../utils/forexCalc.js';
import { recalculateAccountBalances } from './propFirmService.js';

export const isMetaApiConfigured = () => Boolean(process.env.METAAPI_TOKEN);

const loadMetaApiClient = async () => {
  if (!isMetaApiConfigured()) {
    const err = new Error('METAAPI_TOKEN is not configured in server/.env.');
    err.status = 400;
    throw err;
  }

  try {
    const { default: MetaApi } = await import('metaapi.cloud-sdk');
    return new MetaApi(process.env.METAAPI_TOKEN);
  } catch (e) {
    const err = new Error(
      'metaapi.cloud-sdk is not installed. Run "npm --prefix server install metaapi.cloud-sdk" to enable cloud sync.'
    );
    err.status = 501;
    throw err;
  }
};

/**
 * Provisions a read-only MT4/MT5 account in MetaApi using an Investor Password.
 */
export const connectReadOnlyAccount = async ({ name, login, password, server, platform = 'mt5' }) => {
  const api = await loadMetaApiClient();
  const account = await api.metatraderAccountApi.createAccount({
    name,
    type: 'cloud',
    login: String(login),
    password,
    server,
    platform: platform.toLowerCase(),
    magic: 0,
  });
  await account.deploy();
  await account.waitConnected();
  return { metaApiAccountId: account.id, state: account.state };
};

/**
 * Fetches closed deals and live account equity from MetaApi and upserts them into MongoDB.
 */
export const syncDealsFromMetaApi = async ({ userId, accountId, startTime }) => {
  const account = await Account.findOne({ _id: accountId, userId });
  if (!account) {
    const err = new Error('Account not found.');
    err.status = 404;
    throw err;
  }

  if (!account.metaApiAccountId) {
    const err = new Error('Account is not linked to a MetaApi Account ID.');
    err.status = 400;
    throw err;
  }

  const api = await loadMetaApiClient();
  const mtAccount = await api.metatraderAccountApi.getAccount(account.metaApiAccountId);
  await mtAccount.waitConnected();

  const connection = mtAccount.getRPCConnection();
  await connection.connect();
  await connection.waitSynchronized();

  const [accountInfo, dealsRes] = await Promise.all([
    connection.getAccountInformation(),
    connection.getDealsByTimeRange(
      startTime ? new Date(startTime) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      new Date()
    ),
  ]);

  const deals = dealsRes?.deals || [];
  const entryDeals = new Map();
  const closingDeals = [];

  for (const deal of deals) {
    if (deal.entryType === 'DEAL_ENTRY_IN') {
      entryDeals.set(String(deal.positionId), deal);
    } else if (deal.entryType === 'DEAL_ENTRY_OUT' || deal.entryType === 'DEAL_ENTRY_INOUT') {
      closingDeals.push(deal);
    }
  }

  let inserted = 0;
  let skipped = 0;

  for (const outDeal of closingDeals) {
    const inDeal = entryDeals.get(String(outDeal.positionId));
    const ticketId = String(outDeal.positionId || outDeal.id);
    const direction =
      inDeal?.type === 'DEAL_TYPE_BUY' || outDeal.type === 'DEAL_TYPE_SELL' ? 'BUY' : 'SELL';

    const enriched = enrichTradeMetrics({
      mtTicketId: ticketId,
      symbol: outDeal.symbol,
      direction,
      lotSize: Number(outDeal.volume || 0.01),
      entryDate: inDeal?.time ? new Date(inDeal.time) : new Date(outDeal.time),
      exitDate: new Date(outDeal.time),
      entryPrice: Number(inDeal?.price || outDeal.price),
      exitPrice: Number(outDeal.price),
      stopLoss: outDeal.stopLoss || null,
      takeProfit: outDeal.takeProfit || null,
      commission: Number(outDeal.commission || 0) + Number(inDeal?.commission || 0),
      swap: Number(outDeal.swap || 0),
      grossPnL: Number(outDeal.profit || 0),
      status: 'CLOSED',
    });

    const result = await Trade.updateOne(
      { accountId: account._id, mtTicketId: ticketId },
      { $setOnInsert: { ...enriched, userId, accountId: account._id } },
      { upsert: true }
    );

    if (result.upsertedCount > 0) inserted += 1;
    else skipped += 1;
  }

  if (accountInfo?.equity != null) {
    account.currentEquity = Number(accountInfo.equity);
    if (
      account.propRules?.drawdownType === 'TRAILING_EQUITY' &&
      account.currentEquity > account.highWaterMark
    ) {
      account.highWaterMark = account.currentEquity;
    }
  }
  account.lastSyncedAt = new Date();
  await account.save();

  const updated = await recalculateAccountBalances(account._id);
  return {
    inserted,
    skipped,
    equity: account.currentEquity,
    propFirmStatus: updated?.propFirmStatus || null,
  };
};
