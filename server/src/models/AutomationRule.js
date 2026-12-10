import mongoose from 'mongoose';

const automationRuleSchema = new mongoose.Schema(
  {
    roomCode: { type: String, required: true, index: true },
    ruleKey: { type: String, required: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    enabled: { type: Boolean, default: false },
    config: { type: mongoose.Schema.Types.Mixed, default: {} },
    lastTriggeredAt: { type: Date, default: null }
  },
  { timestamps: true }
);

automationRuleSchema.index({ roomCode: 1, ruleKey: 1 }, { unique: true });

export const AutomationRule =
  mongoose.models.AutomationRule || mongoose.model('AutomationRule', automationRuleSchema);
