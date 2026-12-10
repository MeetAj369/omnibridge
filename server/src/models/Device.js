import mongoose from 'mongoose';

const deviceSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, index: true },
    roomCode: { type: String, required: true, index: true },
    name: { type: String, required: true },
    role: {
      type: String,
      enum: ['desktop-hub', 'mobile-remote', 'host-agent'],
      required: true
    },
    os: { type: String, default: 'Unknown' },
    browser: { type: String, default: 'Unknown' },
    capabilities: { type: mongoose.Schema.Types.Mixed, default: {} },
    online: { type: Boolean, default: true },
    lastSeen: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

deviceSchema.index({ roomCode: 1, deviceId: 1 }, { unique: true });

export const Device = mongoose.models.Device || mongoose.model('Device', deviceSchema);
