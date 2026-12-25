import mongoose from 'mongoose';

const ruleFollowedSchema = new mongoose.Schema(
  {
    rule: { type: String, required: true, trim: true },
    followed: { type: Boolean, default: true },
  },
  { _id: false }
);

const tradeSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: true,
      index: true,
    },
    playbookId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Playbook',
      default: null,
    },
    mtTicketId: {
      type: String,
      trim: true,
      default: undefined,
    },
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    direction: {
      type: String,
      enum: ['BUY', 'SELL'],
      required: true,
    },
    lotSize: {
      type: Number,
      required: true,
      min: 0.001,
    },
    entryDate: {
      type: Date,
      required: true,
      index: true,
    },
    exitDate: {
      type: Date,
      default: null,
    },
    entryPrice: {
      type: Number,
      required: true,
    },
    exitPrice: {
      type: Number,
      default: null,
    },
    stopLoss: {
      type: Number,
      default: null,
    },
    takeProfit: {
      type: Number,
      default: null,
    },
    pips: {
      type: Number,
      default: 0,
    },
    commission: {
      type: Number,
      default: 0,
    },
    swap: {
      type: Number,
      default: 0,
    },
    grossPnL: {
      type: Number,
      default: 0,
    },
    netPnL: {
      type: Number,
      default: 0,
    },
    rMultiple: {
      type: Number,
      default: null,
    },
    session: {
      type: String,
      enum: ['ASIAN', 'LONDON', 'NEW_YORK', 'OVERLAP'],
      default: 'LONDON',
    },
    status: {
      type: String,
      enum: ['OPEN', 'CLOSED'],
      default: 'CLOSED',
    },
    outcome: {
      type: String,
      enum: ['WIN', 'LOSS', 'BE'],
      default: 'BE',
    },
    emotion: {
      type: String,
      trim: true,
      default: 'Neutral',
    },
    mistakes: {
      type: [String],
      default: [],
    },
    tags: {
      type: [String],
      default: [],
    },
    notes: {
      type: String,
      default: '',
    },
    screenshots: {
      type: [String],
      default: [],
    },
    rulesFollowed: {
      type: [ruleFollowedSchema],
      default: [],
    },
  },
  { timestamps: true }
);

// Compound indexes for fast dashboard queries & duplicate prevention on MT4/MT5 sync
tradeSchema.index({ userId: 1, entryDate: -1 });
tradeSchema.index({ userId: 1, accountId: 1, exitDate: -1 });
tradeSchema.index(
  { accountId: 1, mtTicketId: 1 },
  {
    unique: true,
    partialFilterExpression: { mtTicketId: { $type: 'string' } },
  }
);

export const Trade = mongoose.model('Trade', tradeSchema);
