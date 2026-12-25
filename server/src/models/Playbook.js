import mongoose from 'mongoose';

const playbookSchema = new mongoose.Schema(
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
    description: {
      type: String,
      trim: true,
      default: '',
    },
    rules: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

playbookSchema.index({ userId: 1, name: 1 });

export const Playbook = mongoose.model('Playbook', playbookSchema);
