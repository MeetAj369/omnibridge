import mongoose from 'mongoose';

const pairingSessionSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, index: true },
    active: { type: Boolean, default: true },
    expiresAt: { type: Date, required: true },
    lastActivityAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

export const PairingSession =
  mongoose.models.PairingSession || mongoose.model('PairingSession', pairingSessionSchema);
