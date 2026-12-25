import { Account } from '../models/Account.js';
import { Trade } from '../models/Trade.js';
import { calculatePropFirmStatus } from '../services/propFirmService.js';

export const createAccount = async (req, res, next) => {
  try {
    const account = await Account.create({
      ...req.body,
      userId: req.user.id,
      currentBalance: req.body.initialBalance,
      currentEquity: req.body.initialBalance,
      highWaterMark: req.body.initialBalance,
      dailyStartingBalance: req.body.initialBalance,
    });

    const propFirmStatus = calculatePropFirmStatus(account, []);
    return res.status(201).json({ account, propFirmStatus });
  } catch (err) {
    return next(err);
  }
};

export const getAccounts = async (req, res, next) => {
  try {
    const accounts = await Account.find({ userId: req.user.id }).sort({ createdAt: -1 }).lean();
    const accountIds = accounts.map((a) => a._id);
    const trades = await Trade.find({
      userId: req.user.id,
      accountId: { $in: accountIds },
      status: 'CLOSED',
    }).lean();

    const tradesByAccount = new Map();
    for (const t of trades) {
      const key = t.accountId.toString();
      if (!tradesByAccount.has(key)) tradesByAccount.set(key, []);
      tradesByAccount.get(key).push(t);
    }

    const enriched = accounts.map((account) => ({
      ...account,
      propFirmStatus: calculatePropFirmStatus(account, tradesByAccount.get(account._id.toString()) || []),
    }));

    return res.status(200).json({ accounts: enriched });
  } catch (err) {
    return next(err);
  }
};

export const getAccountById = async (req, res, next) => {
  try {
    const account = await Account.findOne({ _id: req.params.id, userId: req.user.id }).lean();
    if (!account) return res.status(404).json({ message: 'Account not found.' });

    const closedTrades = await Trade.find({ accountId: account._id, status: 'CLOSED' }).lean();
    const propFirmStatus = calculatePropFirmStatus(account, closedTrades);

    return res.status(200).json({ account, propFirmStatus });
  } catch (err) {
    return next(err);
  }
};

export const updateAccount = async (req, res, next) => {
  try {
    const account = await Account.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!account) return res.status(404).json({ message: 'Account not found.' });

    const closedTrades = await Trade.find({ accountId: account._id, status: 'CLOSED' }).lean();
    const propFirmStatus = calculatePropFirmStatus(account, closedTrades);

    return res.status(200).json({ account, propFirmStatus });
  } catch (err) {
    return next(err);
  }
};

export const deleteAccount = async (req, res, next) => {
  try {
    const account = await Account.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!account) return res.status(404).json({ message: 'Account not found.' });

    await Trade.deleteMany({ accountId: account._id, userId: req.user.id });
    return res.status(200).json({ message: 'Account and associated trades deleted.' });
  } catch (err) {
    return next(err);
  }
};
