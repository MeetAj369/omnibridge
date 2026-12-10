import { getDatabaseState } from '../config/db.js';
import { Device } from '../models/Device.js';
import { PairingSession } from '../models/PairingSession.js';
import { TransferLog } from '../models/TransferLog.js';
import { AutomationRule } from '../models/AutomationRule.js';

const mem = {
  sessions: new Map(),
  devices: new Map(), // key: `${roomCode}:${deviceId}`
  logs: [],
  rules: new Map() // key: `${roomCode}:${ruleKey}`
};

const DEFAULT_RULES = [
  {
    ruleKey: 'clipboard_os_sync',
    name: 'Bidirectional OS Clipboard Sync',
    description: 'Mirror pushed mobile clipboard entries straight into the laptop OS clipboard.',
    enabled: true,
    config: {}
  },
  {
    ruleKey: 'disconnect_auto_lock',
    name: 'Heartbeat Loss Auto-Lock (15s)',
    description: 'Automatically lock Windows/macOS when the paired mobile remote disconnects for >15s.',
    enabled: false,
    config: { timeoutMs: 15000 }
  },
  {
    ruleKey: 'low_battery_alert',
    name: 'Phone Low-Battery Desktop Alert',
    description: 'Warn on the Laptop Hub when the connected phone battery drops below 20%.',
    enabled: true,
    config: { threshold: 20 }
  }
];

function isMongoReady() {
  return getDatabaseState().connected;
}

export async function createOrRefreshSession(code, ttlMs = 1000 * 60 * 60 * 12) {
  const expiresAt = new Date(Date.now() + ttlMs);
  if (isMongoReady()) {
    const doc = await PairingSession.findOneAndUpdate(
      { code },
      { code, active: true, expiresAt, lastActivityAt: new Date() },
      { upsert: true, new: true }
    ).lean();
    await ensureDefaultRules(code);
    return doc;
  }

  const session = {
    code,
    active: true,
    expiresAt,
    lastActivityAt: new Date()
  };
  mem.sessions.set(code, session);
  await ensureDefaultRules(code);
  return session;
}

export async function getValidSession(code) {
  const normalized = String(code || '').trim().toUpperCase();
  if (!normalized) return null;

  if (isMongoReady()) {
    const doc = await PairingSession.findOne({ code: normalized, active: true }).lean();
    if (!doc || new Date(doc.expiresAt) < new Date()) return null;
    return doc;
  }

  const session = mem.sessions.get(normalized);
  if (!session || !session.active || new Date(session.expiresAt) < new Date()) return null;
  return session;
}

export async function upsertDevice(roomCode, device) {
  const payload = {
    deviceId: device.deviceId,
    roomCode,
    name: device.name || 'Unnamed Device',
    role: device.role,
    os: device.os || 'Unknown',
    browser: device.browser || 'Unknown',
    capabilities: device.capabilities || {},
    online: device.online ?? true,
    lastSeen: new Date()
  };

  if (isMongoReady()) {
    return Device.findOneAndUpdate(
      { roomCode, deviceId: payload.deviceId },
      payload,
      { upsert: true, new: true }
    ).lean();
  }

  const key = `${roomCode}:${payload.deviceId}`;
  mem.devices.set(key, payload);
  return payload;
}

export async function markDeviceOffline(roomCode, deviceId) {
  if (!roomCode || !deviceId) return;
  if (isMongoReady()) {
    await Device.findOneAndUpdate(
      { roomCode, deviceId },
      { online: false, lastSeen: new Date() }
    );
    return;
  }
  const key = `${roomCode}:${deviceId}`;
  const existing = mem.devices.get(key);
  if (existing) {
    mem.devices.set(key, { ...existing, online: false, lastSeen: new Date() });
  }
}

export async function listRoomDevices(roomCode) {
  if (isMongoReady()) {
    return Device.find({ roomCode }).sort({ online: -1, lastSeen: -1 }).lean();
  }
  const result = [];
  for (const val of mem.devices.values()) {
    if (val.roomCode === roomCode) result.push(val);
  }
  return result.sort((a, b) => Number(b.online) - Number(a.online));
}

export async function ensureDefaultRules(roomCode) {
  if (isMongoReady()) {
    for (const rule of DEFAULT_RULES) {
      await AutomationRule.findOneAndUpdate(
        { roomCode, ruleKey: rule.ruleKey },
        { $setOnInsert: { ...rule, roomCode } },
        { upsert: true }
      );
    }
    return AutomationRule.find({ roomCode }).lean();
  }

  for (const rule of DEFAULT_RULES) {
    const key = `${roomCode}:${rule.ruleKey}`;
    if (!mem.rules.has(key)) {
      mem.rules.set(key, { ...rule, roomCode, lastTriggeredAt: null });
    }
  }
  return listRules(roomCode);
}

export async function listRules(roomCode) {
  if (isMongoReady()) {
    return AutomationRule.find({ roomCode }).lean();
  }
  const out = [];
  for (const val of mem.rules.values()) {
    if (val.roomCode === roomCode) out.push(val);
  }
  return out;
}

export async function toggleRule(roomCode, ruleKey, enabled) {
  if (isMongoReady()) {
    return AutomationRule.findOneAndUpdate(
      { roomCode, ruleKey },
      { enabled: Boolean(enabled) },
      { new: true }
    ).lean();
  }
  const key = `${roomCode}:${ruleKey}`;
  const existing = mem.rules.get(key);
  if (!existing) return null;
  const updated = { ...existing, enabled: Boolean(enabled) };
  mem.rules.set(key, updated);
  return updated;
}

export async function markRuleTriggered(roomCode, ruleKey) {
  const now = new Date();
  if (isMongoReady()) {
    await AutomationRule.findOneAndUpdate(
      { roomCode, ruleKey },
      { lastTriggeredAt: now }
    );
    return;
  }
  const key = `${roomCode}:${ruleKey}`;
  const existing = mem.rules.get(key);
  if (existing) mem.rules.set(key, { ...existing, lastTriggeredAt: now });
}

export async function addLog(entry) {
  const doc = {
    roomCode: entry.roomCode,
    kind: entry.kind,
    summary: entry.summary,
    bytes: entry.bytes || 0,
    durationMs: entry.durationMs || 0,
    speedMbps: entry.speedMbps || 0,
    transport: entry.transport || 'websocket',
    sha256: entry.sha256 || '',
    fromDevice: entry.fromDevice || 'system',
    createdAt: new Date()
  };

  if (isMongoReady()) {
    const created = await TransferLog.create(doc);
    return created.toObject();
  }

  mem.logs.unshift({ ...doc, _id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` });
  if (mem.logs.length > 200) mem.logs.length = 200;
  return mem.logs[0];
}

export async function listLogs(roomCode, limit = 30) {
  if (isMongoReady()) {
    return TransferLog.find({ roomCode }).sort({ createdAt: -1 }).limit(limit).lean();
  }
  return mem.logs.filter((l) => l.roomCode === roomCode).slice(0, limit);
}
