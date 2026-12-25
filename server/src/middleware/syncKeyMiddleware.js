import { User } from '../models/User.js';

/**
 * Authenticates MetaTrader EA webhook requests using the per-user `x-sync-api-key` header.
 */
export const requireSyncApiKey = async (req, res, next) => {
  try {
    const apiKey = req.headers['x-sync-api-key'];
    if (!apiKey || typeof apiKey !== 'string') {
      return res.status(401).json({ message: 'Unauthorized: Missing x-sync-api-key header.' });
    }

    const user = await User.findOne({ syncApiKey: apiKey.trim() }).select('_id name email syncApiKey');
    if (!user) {
      return res.status(401).json({ message: 'Unauthorized: Invalid Sync API Key.' });
    }

    req.syncUser = user;
    return next();
  } catch (err) {
    return next(err);
  }
};
