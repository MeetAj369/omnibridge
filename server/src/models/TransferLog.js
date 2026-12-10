import mongoose from 'mongoose';

const transferLogSchema = new mongoose.Schema(
  {
    roomCode: { type: String, required: true, index: true },
    kind: {
      type: String,
      enum: ['clipboard', 'file', 'os_action', 'pairing', 'camera', 'alert'],
      required: true
    },
    summary: { type: String, required: true },
    bytes: { type: Number, default: 0 },
    durationMs: { type: Number, default: 0 },
    speedMbps: { type: Number, default: 0 },
    transport: {
      type: String,
      enum: ['websocket', 'webrtc-p2p', 'relay', 'local-os'],
      default: 'websocket'
    },
    sha256: { type: String, default: '' },
    fromDevice: { type: String, default: 'unknown' }
  },
  { timestamps: true }
);

export const TransferLog =
  mongoose.models.TransferLog || mongoose.model('TransferLog', transferLogSchema);
