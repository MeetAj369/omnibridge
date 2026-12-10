import crypto from 'crypto';
import {
  addLog,
  createOrRefreshSession,
  getValidSession,
  listLogs,
  listRoomDevices,
  listRules,
  markDeviceOffline,
  markRuleTriggered,
  toggleRule,
  upsertDevice
} from '../store/stateStore.js';

const ALLOWED_OS_ACTIONS = new Set([
  'lock',
  'vol_up',
  'vol_down',
  'vol_mute',
  'play_pause',
  'slide_next',
  'slide_prev',
  'slide_start',
  'slide_exit'
]);

function generateRoomCode() {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function clamp(num, min, max) {
  const n = Number(num);
  if (!Number.isFinite(n)) return 0;
  return Math.max(min, Math.min(max, n));
}

export function attachOmniHub(io) {
  const hostAgents = new Map(); // socketId -> { deviceId, name, os, telemetry, socket }
  const roomClipboard = new Map(); // roomCode -> { text, fromDevice, updatedAt }
  const mobileDisconnectTimers = new Map(); // roomCode -> timeoutHandle

  function getPrimaryHostAgent() {
    for (const agent of hostAgents.values()) {
      return agent;
    }
    return null;
  }

  function getHostAgentStatus() {
    const primary = getPrimaryHostAgent();
    if (!primary) return { connected: false, name: null, os: null, telemetry: null };
    return {
      connected: true,
      deviceId: primary.deviceId,
      name: primary.name,
      os: primary.os,
      telemetry: primary.telemetry
    };
  }

  async function broadcastRoomSnapshot(roomCode) {
    const [devices, logs, rules] = await Promise.all([
      listRoomDevices(roomCode),
      listLogs(roomCode, 25),
      listRules(roomCode)
    ]);
    io.to(roomCode).emit('room:snapshot', {
      code: roomCode,
      devices,
      logs,
      rules,
      clipboard: roomClipboard.get(roomCode) || null,
      hostAgent: getHostAgentStatus()
    });
  }

  async function executeOsAction(roomCode, action, fromDeviceName) {
    if (!ALLOWED_OS_ACTIONS.has(action)) return { ok: false, reason: 'Invalid action' };
    const agent = getPrimaryHostAgent();
    if (!agent) return { ok: false, reason: 'Host Agent offline' };

    agent.socket.emit('agent:os_action', { action });
    await addLog({
      roomCode,
      kind: 'os_action',
      summary: `Executed OS action "${action}"`,
      transport: 'local-os',
      fromDevice: fromDeviceName || 'remote'
    });
    return { ok: true };
  }

  io.on('connection', (socket) => {
    let joinedRoom = null;
    let clientMeta = null;

    socket.on('host:register', async (payload = {}, ack) => {
      const expected = process.env.HOST_AGENT_SECRET || 'omnibridge-local-bridge-2026';
      if (payload.secret !== expected) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Invalid host agent secret' });
        socket.disconnect(true);
        return;
      }

      const agentInfo = {
        deviceId: payload.deviceId || `host-${socket.id.slice(0, 6)}`,
        name: payload.name || 'Desktop Host Agent',
        os: payload.os || process.platform,
        telemetry: payload.telemetry || null,
        socket
      };
      hostAgents.set(socket.id, agentInfo);
      io.emit('host:status', getHostAgentStatus());
      if (typeof ack === 'function') ack({ ok: true, status: getHostAgentStatus() });
    });

    socket.on('host:telemetry', (telemetry) => {
      const agent = hostAgents.get(socket.id);
      if (!agent) return;
      agent.telemetry = telemetry;
      io.emit('host:telemetry_update', {
        hostAgent: getHostAgentStatus(),
        telemetry
      });
    });

    socket.on('host:clipboard_update', async (payload = {}) => {
      const agent = hostAgents.get(socket.id);
      if (!agent || typeof payload.text !== 'string') return;
      const trimmed = payload.text.slice(0, 8000);
      for (const room of io.sockets.adapter.rooms.keys()) {
        if (room.length === 6) {
          const entry = {
            text: trimmed,
            fromDevice: `${agent.name} (OS Clipboard)`,
            updatedAt: new Date().toISOString()
          };
          roomClipboard.set(room, entry);
          io.to(room).emit('clipboard:sync', entry);
        }
      }
    });

    socket.on('room:create', async (payload = {}, ack) => {
      try {
        const requestedCode = String(payload.preferredCode || '').trim().toUpperCase();
        const code = /^[A-Z0-9]{6}$/.test(requestedCode) ? requestedCode : generateRoomCode();
        const session = await createOrRefreshSession(code);

        joinedRoom = code;
        clientMeta = {
          deviceId: payload.device?.deviceId || `hub-${socket.id.slice(0, 6)}`,
          name: payload.device?.name || 'Laptop Hub',
          role: 'desktop-hub',
          os: payload.device?.os || 'Desktop',
          browser: payload.device?.browser || 'Browser',
          capabilities: payload.device?.capabilities || {},
          online: true
        };

        socket.join(code);
        await upsertDevice(code, clientMeta);
        await addLog({
          roomCode: code,
          kind: 'pairing',
          summary: `Workspace room ${code} initialized by ${clientMeta.name}`,
          fromDevice: clientMeta.name
        });

        await broadcastRoomSnapshot(code);
        if (typeof ack === 'function') ack({ ok: true, code, expiresAt: session.expiresAt });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
      }
    });

    socket.on('room:join', async (payload = {}, ack) => {
      try {
        const code = String(payload.code || '').trim().toUpperCase();
        const session = await getValidSession(code);
        if (!session) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Pairing code invalid or expired' });
          return;
        }

        // Cancel pending heartbeat auto-lock timer if mobile reconnected
        if (mobileDisconnectTimers.has(code)) {
          clearTimeout(mobileDisconnectTimers.get(code));
          mobileDisconnectTimers.delete(code);
        }

        joinedRoom = code;
        clientMeta = {
          deviceId: payload.device?.deviceId || `dev-${socket.id.slice(0, 6)}`,
          name: payload.device?.name || 'Mobile Remote',
          role: payload.device?.role === 'desktop-hub' ? 'desktop-hub' : 'mobile-remote',
          os: payload.device?.os || 'Mobile',
          browser: payload.device?.browser || 'Mobile Browser',
          capabilities: payload.device?.capabilities || {},
          online: true
        };

        socket.join(code);
        await upsertDevice(code, clientMeta);
        await addLog({
          roomCode: code,
          kind: 'pairing',
          summary: `${clientMeta.name} (${clientMeta.os}) paired to mesh`,
          fromDevice: clientMeta.name
        });

        await broadcastRoomSnapshot(code);
        if (typeof ack === 'function') ack({ ok: true, code, hostAgent: getHostAgentStatus() });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
      }
    });

    socket.on('ping:probe', (ts, ack) => {
      if (typeof ack === 'function') ack(ts);
    });

    socket.on('spatial:mouse_move', (payload = {}) => {
      if (!joinedRoom) return;
      const agent = getPrimaryHostAgent();
      if (!agent) return;
      const dx = clamp(payload.dx, -220, 220);
      const dy = clamp(payload.dy, -220, 220);
      if (dx === 0 && dy === 0) return;
      agent.socket.emit('agent:mouse_move', { dx, dy });
    });

    socket.on('spatial:mouse_click', (payload = {}) => {
      if (!joinedRoom) return;
      const agent = getPrimaryHostAgent();
      if (!agent) return;
      const button = ['left', 'right', 'double'].includes(payload.button) ? payload.button : 'left';
      agent.socket.emit('agent:mouse_click', { button });
    });

    socket.on('spatial:mouse_scroll', (payload = {}) => {
      if (!joinedRoom) return;
      const agent = getPrimaryHostAgent();
      if (!agent) return;
      const dy = clamp(payload.dy, -120, 120);
      if (dy === 0) return;
      agent.socket.emit('agent:mouse_scroll', { dy });
    });

    socket.on('spatial:gyro_pose', (pose = {}) => {
      if (!joinedRoom) return;
      socket.to(joinedRoom).emit('twin:gyro_pose', {
        alpha: clamp(pose.alpha, -360, 360),
        beta: clamp(pose.beta, -180, 180),
        gamma: clamp(pose.gamma, -180, 180),
        clutchActive: Boolean(pose.clutchActive)
      });
    });

    socket.on('spatial:os_action', async (payload = {}, ack) => {
      if (!joinedRoom) return;
      const res = await executeOsAction(joinedRoom, payload.action, clientMeta?.name);
      await broadcastRoomSnapshot(joinedRoom);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('clipboard:push', async (payload = {}, ack) => {
      if (!joinedRoom || typeof payload.text !== 'string') return;
      const text = payload.text.slice(0, 8000);
      const entry = {
        text,
        fromDevice: clientMeta?.name || 'Device',
        updatedAt: new Date().toISOString()
      };
      roomClipboard.set(joinedRoom, entry);
      io.to(joinedRoom).emit('clipboard:sync', entry);

      // Check automation rule for pushing to Windows/macOS clipboard
      const rules = await listRules(joinedRoom);
      const clipRule = rules.find((r) => r.ruleKey === 'clipboard_os_sync');
      const agent = getPrimaryHostAgent();
      if (clipRule?.enabled && agent) {
        agent.socket.emit('agent:clipboard_set', { text });
        await markRuleTriggered(joinedRoom, 'clipboard_os_sync');
      }

      await addLog({
        roomCode: joinedRoom,
        kind: 'clipboard',
        summary: `Synced clipboard text (${text.length} chars)`,
        bytes: Buffer.byteLength(text, 'utf8'),
        transport: 'websocket',
        sha256: crypto.createHash('sha256').update(text).digest('hex').slice(0, 12),
        fromDevice: clientMeta?.name || 'Device'
      });

      await broadcastRoomSnapshot(joinedRoom);
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('rule:toggle', async (payload = {}, ack) => {
      if (!joinedRoom) return;
      const updated = await toggleRule(joinedRoom, payload.ruleKey, payload.enabled);
      await broadcastRoomSnapshot(joinedRoom);
      if (typeof ack === 'function') ack({ ok: Boolean(updated), rule: updated });
    });

    // WebRTC signaling hooks for Continuity Camera & P2P File Teleport
    socket.on('webrtc:signal', (payload = {}) => {
      if (!joinedRoom) return;
      socket.to(joinedRoom).emit('webrtc:signal', {
        ...payload,
        fromSocketId: socket.id
      });
    });

    socket.on('disconnect', async () => {
      if (hostAgents.has(socket.id)) {
        hostAgents.delete(socket.id);
        io.emit('host:status', getHostAgentStatus());
      }

      if (joinedRoom && clientMeta) {
        await markDeviceOffline(joinedRoom, clientMeta.deviceId);
        await addLog({
          roomCode: joinedRoom,
          kind: 'pairing',
          summary: `${clientMeta.name} disconnected`,
          fromDevice: clientMeta.name
        });

        // If a mobile remote disconnected and heartbeat auto-lock rule is active, schedule check
        if (clientMeta.role === 'mobile-remote') {
          const code = joinedRoom;
          const rules = await listRules(code);
          const lockRule = rules.find((r) => r.ruleKey === 'disconnect_auto_lock');
          if (lockRule?.enabled) {
            const delay = lockRule.config?.timeoutMs || 15000;
            const handle = setTimeout(async () => {
              const devices = await listRoomDevices(code);
              const anyMobileOnline = devices.some(
                (d) => d.role === 'mobile-remote' && d.online
              );
              if (!anyMobileOnline) {
                await executeOsAction(code, 'lock', 'Heartbeat Watchdog');
                await markRuleTriggered(code, 'disconnect_auto_lock');
                await broadcastRoomSnapshot(code);
              }
              mobileDisconnectTimers.delete(code);
            }, delay);
            mobileDisconnectTimers.set(code, handle);
          }
        }

        await broadcastRoomSnapshot(joinedRoom);
      }
    });
  });

  return { getHostAgentStatus };
}
