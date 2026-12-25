import mongoose from 'mongoose';
import crypto from 'crypto';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    syncApiKey: {
      type: String,
      unique: true,
      index: true,
      default: () => `fxj_${crypto.randomBytes(24).toString('hex')}`,
    },
    preferences: {
      theme: {
        type: String,
        enum: ['dark', 'light'],
        default: 'dark',
      },
      timezone: {
        type: String,
        default: 'UTC',
      },
      defaultCurrency: {
        type: String,
        default: 'USD',
      },
    },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);
