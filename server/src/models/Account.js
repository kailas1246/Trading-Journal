import mongoose from 'mongoose';

const propRulesSchema = new mongoose.Schema(
  {
    firmName: { type: String, trim: true, default: '' },
    stage: {
      type: String,
      enum: ['PHASE_1', 'PHASE_2', 'FUNDED'],
      default: 'PHASE_1',
    },
    profitTargetPct: { type: Number, default: 8, min: 0 },
    dailyLossLimitPct: { type: Number, default: 5, min: 0 },
    maxDrawdownPct: { type: Number, default: 10, min: 0 },
    drawdownType: {
      type: String,
      enum: ['STATIC', 'TRAILING_BALANCE', 'TRAILING_EQUITY'],
      default: 'STATIC',
    },
    minTradingDays: { type: Number, default: 4, min: 0 },
    consistencyRulePct: { type: Number, default: 0, min: 0, max: 100 },
    dailyResetHourUTC: { type: Number, default: 0, min: 0, max: 23 },
    status: {
      type: String,
      enum: ['ACTIVE', 'PASSED', 'BREACHED'],
      default: 'ACTIVE',
    },
  },
  { _id: false }
);

const accountSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    broker: {
      type: String,
      trim: true,
      default: 'Generic Broker',
    },
    platform: {
      type: String,
      enum: ['MT4', 'MT5', 'Manual'],
      default: 'MT5',
    },
    mtAccountLogin: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    metaApiAccountId: {
      type: String,
      trim: true,
      default: '',
    },
    lastSyncedAt: {
      type: Date,
      default: null,
    },
    accountType: {
      type: String,
      enum: ['PERSONAL', 'PROP_FIRM'],
      default: 'PROP_FIRM',
    },
    initialBalance: {
      type: Number,
      required: true,
      min: 1,
    },
    currentBalance: {
      type: Number,
      default: function () {
        return this.initialBalance;
      },
    },
    currentEquity: {
      type: Number,
      default: function () {
        return this.initialBalance;
      },
    },
    highWaterMark: {
      type: Number,
      default: function () {
        return this.initialBalance;
      },
    },
    dailyStartingBalance: {
      type: Number,
      default: function () {
        return this.initialBalance;
      },
    },
    currency: {
      type: String,
      default: 'USD',
      uppercase: true,
    },
    propRules: {
      type: propRulesSchema,
      default: () => ({}),
    },
  },
  { timestamps: true }
);

accountSchema.index({ userId: 1, createdAt: -1 });
accountSchema.index({ userId: 1, mtAccountLogin: 1 });

export const Account = mongoose.model('Account', accountSchema);
