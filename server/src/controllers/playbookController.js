import { Playbook } from '../models/Playbook.js';
import { Trade } from '../models/Trade.js';

export const createPlaybook = async (req, res, next) => {
  try {
    const playbook = await Playbook.create({
      ...req.body,
      userId: req.user.id,
    });
    return res.status(201).json({ playbook });
  } catch (err) {
    return next(err);
  }
};

export const getPlaybooks = async (req, res, next) => {
  try {
    const playbooks = await Playbook.find({ userId: req.user.id }).sort({ createdAt: -1 }).lean();

    const stats = await Trade.aggregate([
      { $match: { userId: req.user.id, playbookId: { $ne: null }, status: 'CLOSED' } },
      {
        $group: {
          _id: '$playbookId',
          tradeCount: { $sum: 1 },
          wins: { $sum: { $cond: [{ $eq: ['$outcome', 'WIN'] }, 1, 0] } },
          totalPnL: { $sum: '$netPnL' },
        },
      },
    ]);

    const statsMap = new Map(stats.map((s) => [s._id.toString(), s]));
    const enriched = playbooks.map((pb) => {
      const s = statsMap.get(pb._id.toString());
      return {
        ...pb,
        stats: {
          tradeCount: s?.tradeCount || 0,
          winRate: s?.tradeCount ? Number(((s.wins / s.tradeCount) * 100).toFixed(1)) : 0,
          totalPnL: Number((s?.totalPnL || 0).toFixed(2)),
        },
      };
    });

    return res.status(200).json({ playbooks: enriched });
  } catch (err) {
    return next(err);
  }
};

export const updatePlaybook = async (req, res, next) => {
  try {
    const playbook = await Playbook.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!playbook) return res.status(404).json({ message: 'Playbook not found.' });
    return res.status(200).json({ playbook });
  } catch (err) {
    return next(err);
  }
};

export const deletePlaybook = async (req, res, next) => {
  try {
    const playbook = await Playbook.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!playbook) return res.status(404).json({ message: 'Playbook not found.' });

    await Trade.updateMany({ playbookId: playbook._id, userId: req.user.id }, { $set: { playbookId: null } });
    return res.status(200).json({ message: 'Playbook deleted.' });
  } catch (err) {
    return next(err);
  }
};
