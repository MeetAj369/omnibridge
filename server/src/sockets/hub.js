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

const ALLOWED_KEYBOARD_KEYS = new Set([
  'enter',
  'backspace',
  'tab',
  'esc',
  'space',
  'up',
  'down',
  'left',
  'right',
  'select_all',
  'copy',
  'paste',
  'new_tab',
  'switch_app',
  'show_desktop'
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
  const roomAgents = new Map(); // roomCode -> agentInfo
  const socketToRoomAgent = new Map(); // socketId -> roomCode | '__GLOBAL__'
  const activeDeviceSockets = new Map(); // `${roomCode}:${deviceId}` -> Set<socketId>
  let globalAgent = null; // Optional single-tenant HOST_AGENT_SECRET fallback
  const roomClipboard = new Map(); // roomCode -> { text, fromDevice, updatedAt }
  const roomMobileTelemetry = new Map(); // roomCode -> { batteryPercent, isCharging, networkType, updatedAt }
  const lowBatteryNotified = new Map(); // roomCode -> timestamp
  const mobileDisconnectTimers = new Map(); // roomCode -> timeoutHandle

  const MAX_RELAY_BYTES = 100 * 1024 * 1024; // 100 MB safety limit for cloud relay fallback

  function getRoomHostAgent(roomCode) {
    if (roomCode && roomAgents.has(roomCode)) {
      return roomAgents.get(roomCode);
    }
    return globalAgent;
  }

  function formatAgentStatus(agent) {
    if (!agent) return { connected: false, name: null, os: null, telemetry: null };
    return {
      connected: true,
      deviceId: agent.deviceId,
      name: agent.name,
      os: agent.os,
      roomCode: agent.roomCode || null,
      telemetry: agent.telemetry || null
    };
  }

  function getHostAgentStatus(roomCode = null) {
    if (roomCode) {
      return formatAgentStatus(getRoomHostAgent(roomCode));
    }
    if (globalAgent) {
      return formatAgentStatus(globalAgent);
    }
    if (roomAgents.size > 0) {
      const first = roomAgents.values().next().value;
      return { ...formatAgentStatus(first), activeRooms: roomAgents.size };
    }
    return { connected: false, name: null, os: null, telemetry: null };
  }

  function sendToAgent(agent, eventName, payload = {}) {
    if (!agent) return;
    if (agent.socket) {
      agent.socket.emit(eventName, payload);
      return;
    }
    if (agent.rawWs && agent.rawWs.readyState === 1) {
      let wire = null;
      switch (eventName) {
        case 'agent:mouse_move':
          wire = { t: 'm', dx: payload.dx, dy: payload.dy };
          break;
        case 'agent:mouse_click':
          wire = { t: 'c', b: payload.button };
          break;
        case 'agent:mouse_drag':
          wire = { t: 'd', state: payload.state };
          break;
        case 'agent:mouse_scroll':
          wire = { t: 's', dy: payload.dy };
          break;
        case 'agent:keyboard':
          wire = { t: 'k', text: payload.text, key: payload.key };
          break;
        case 'agent:os_action':
          wire = { t: 'a', action: payload.action };
          break;
        case 'agent:clipboard_set':
          wire = { t: 'clip', text: payload.text };
          break;
        default:
          wire = { t: eventName, ...payload };
      }
      try {
        agent.rawWs.send(JSON.stringify(wire));
      } catch {}
    }
  }

  function trackDeviceSocket(roomCode, deviceId, socketId) {
    if (!roomCode || !deviceId) return;
    const key = `${roomCode}:${deviceId}`;
    let set = activeDeviceSockets.get(key);
    if (!set) {
      set = new Set();
      activeDeviceSockets.set(key, set);
    }
    set.add(socketId);
  }

  function untrackDeviceSocket(roomCode, deviceId, socketId) {
    if (!roomCode || !deviceId) return true;
    const key = `${roomCode}:${deviceId}`;
    const set = activeDeviceSockets.get(key);
    if (!set) return true;
    set.delete(socketId);
    if (set.size === 0) {
      activeDeviceSockets.delete(key);
      return true;
    }
    return false;
  }

  function emitHostStatusForAgent(roomCode) {
    const status = getHostAgentStatus(roomCode);
    if (roomCode) {
      io.to(roomCode).emit('host:status', status);
    } else {
      io.emit('host:status', status);
    }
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
      mobileTelemetry: roomMobileTelemetry.get(roomCode) || null,
      hostAgent: getHostAgentStatus(roomCode)
    });
  }

  async function executeOsAction(roomCode, action, fromDeviceName) {
    if (!ALLOWED_OS_ACTIONS.has(action)) return { ok: false, reason: 'Invalid action' };
    const agent = getRoomHostAgent(roomCode);
    if (!agent) return { ok: false, reason: 'Host Agent offline' };

    sendToAgent(agent, 'agent:os_action', { action });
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

    // Immediately inform newly connected/reconnected browser clients of live Host Agent state
    socket.emit('host:status', getHostAgentStatus());

    socket.on('host:register', async (payload = {}, ack) => {
      const requestedRoom = String(payload.roomCode || '').trim().toUpperCase();
      const expected = process.env.HOST_AGENT_SECRET || 'omnibridge-local-bridge-2026';

      if (requestedRoom) {
        const session = await getValidSession(requestedRoom);
        if (!session) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Room code inactive or expired' });
          return;
        }
        const agentInfo = {
          deviceId: payload.deviceId || `host-${requestedRoom}`,
          name: payload.name || 'Desktop Host Agent',
          os: payload.os || process.platform,
          roomCode: requestedRoom,
          telemetry: payload.telemetry || null,
          socket
        };
        roomAgents.set(requestedRoom, agentInfo);
        socketToRoomAgent.set(socket.id, requestedRoom);
        emitHostStatusForAgent(requestedRoom);
        await broadcastRoomSnapshot(requestedRoom);
        if (typeof ack === 'function') ack({ ok: true, status: getHostAgentStatus(requestedRoom) });
        return;
      }

      if (payload.secret !== expected) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Provide a valid 6-digit roomCode or host agent secret' });
        socket.disconnect(true);
        return;
      }

      globalAgent = {
        deviceId: payload.deviceId || `host-${socket.id.slice(0, 6)}`,
        name: payload.name || 'Desktop Host Agent',
        os: payload.os || process.platform,
        roomCode: null,
        telemetry: payload.telemetry || null,
        socket
      };
      socketToRoomAgent.set(socket.id, '__GLOBAL__');
      emitHostStatusForAgent(null);
      if (typeof ack === 'function') ack({ ok: true, status: getHostAgentStatus() });
    });

    socket.on('host:telemetry', (telemetry) => {
      const targetKey = socketToRoomAgent.get(socket.id);
      if (!targetKey) return;
      if (targetKey === '__GLOBAL__') {
        if (!globalAgent) return;
        globalAgent.telemetry = telemetry;
        io.emit('host:telemetry_update', {
          hostAgent: getHostAgentStatus(),
          telemetry
        });
        return;
      }
      const agent = roomAgents.get(targetKey);
      if (!agent) return;
      agent.telemetry = telemetry;
      io.to(targetKey).emit('host:telemetry_update', {
        hostAgent: getHostAgentStatus(targetKey),
        telemetry
      });
    });

    socket.on('host:clipboard_update', async (payload = {}) => {
      const targetKey = socketToRoomAgent.get(socket.id);
      if (!targetKey || typeof payload.text !== 'string') return;
      const agent = targetKey === '__GLOBAL__' ? globalAgent : roomAgents.get(targetKey);
      if (!agent) return;
      const trimmed = payload.text.slice(0, 8000);
      const targetRooms = targetKey === '__GLOBAL__'
        ? [...io.sockets.adapter.rooms.keys()].filter((r) => r.length === 6)
        : [targetKey];
      for (const room of targetRooms) {
        const entry = {
          text: trimmed,
          fromDevice: `${agent.name} (OS Clipboard)`,
          updatedAt: new Date().toISOString()
        };
        roomClipboard.set(room, entry);
        io.to(room).emit('clipboard:sync', entry);
      }
    });

    socket.on('room:create', async (payload = {}, ack) => {
      try {
        const requestedCode = String(payload.preferredCode || '').trim().toUpperCase();
        const code = /^[A-Z0-9]{6}$/.test(requestedCode) ? requestedCode : generateRoomCode();
        const session = await createOrRefreshSession(code);

        if (joinedRoom && joinedRoom !== code) {
          socket.leave(joinedRoom);
          if (clientMeta?.deviceId && untrackDeviceSocket(joinedRoom, clientMeta.deviceId, socket.id)) {
            await markDeviceOffline(joinedRoom, clientMeta.deviceId);
            await broadcastRoomSnapshot(joinedRoom);
          }
        }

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
        trackDeviceSocket(code, clientMeta.deviceId, socket.id);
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

        if (joinedRoom && joinedRoom !== code) {
          socket.leave(joinedRoom);
          if (clientMeta?.deviceId && untrackDeviceSocket(joinedRoom, clientMeta.deviceId, socket.id)) {
            await markDeviceOffline(joinedRoom, clientMeta.deviceId);
            await broadcastRoomSnapshot(joinedRoom);
          }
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
        trackDeviceSocket(code, clientMeta.deviceId, socket.id);
        await upsertDevice(code, clientMeta);
        await addLog({
          roomCode: code,
          kind: 'pairing',
          summary: `${clientMeta.name} (${clientMeta.os}) paired to mesh`,
          fromDevice: clientMeta.name
        });

        await broadcastRoomSnapshot(joinedRoom);
        if (typeof ack === 'function') ack({ ok: true, code, hostAgent: getHostAgentStatus(code) });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
      }
    });

    socket.on('ping:probe', (ts, ack) => {
      if (typeof ack === 'function') ack(ts);
    });

    socket.on('spatial:mouse_move', (payload = {}) => {
      if (!joinedRoom) return;
      const agent = getRoomHostAgent(joinedRoom);
      if (!agent) return;
      const dx = clamp(payload.dx, -220, 220);
      const dy = clamp(payload.dy, -220, 220);
      if (dx === 0 && dy === 0) return;
      sendToAgent(agent, 'agent:mouse_move', { dx, dy });
    });

    socket.on('spatial:mouse_click', (payload = {}) => {
      if (!joinedRoom) return;
      const agent = getRoomHostAgent(joinedRoom);
      if (!agent) return;
      const button = ['left', 'right', 'double'].includes(payload.button) ? payload.button : 'left';
      sendToAgent(agent, 'agent:mouse_click', { button });
    });

    socket.on('spatial:mouse_drag', (payload = {}) => {
      if (!joinedRoom) return;
      const agent = getRoomHostAgent(joinedRoom);
      if (!agent) return;
      const state = payload.state === 'down' ? 'down' : 'up';
      sendToAgent(agent, 'agent:mouse_drag', { state });
    });

    socket.on('spatial:mouse_scroll', (payload = {}) => {
      if (!joinedRoom) return;
      const agent = getRoomHostAgent(joinedRoom);
      if (!agent) return;
      const dy = clamp(payload.dy, -120, 120);
      if (dy === 0) return;
      sendToAgent(agent, 'agent:mouse_scroll', { dy });
    });

    socket.on('spatial:keyboard', (payload = {}) => {
      if (!joinedRoom) return;
      const agent = getRoomHostAgent(joinedRoom);
      if (!agent) return;
      const key = typeof payload.key === 'string' && ALLOWED_KEYBOARD_KEYS.has(payload.key) ? payload.key : null;
      const text = typeof payload.text === 'string' ? payload.text.slice(0, 400) : null;
      if (!key && !text) return;
      sendToAgent(agent, 'agent:keyboard', { key, text });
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
      if (!joinedRoom) {
        if (typeof ack === 'function') ack({ ok: false, reason: 'Reconnecting to room...' });
        return;
      }
      const res = await executeOsAction(joinedRoom, payload.action, clientMeta?.name);
      await broadcastRoomSnapshot(joinedRoom);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('clipboard:push', async (payload = {}, ack) => {
      if (!joinedRoom || typeof payload.text !== 'string') {
        if (typeof ack === 'function') ack({ ok: false, error: 'Room not connected' });
        return;
      }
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
      const agent = getRoomHostAgent(joinedRoom);
      if (clipRule?.enabled && agent) {
        sendToAgent(agent, 'agent:clipboard_set', { text });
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
      if (!joinedRoom) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Room not connected' });
        return;
      }
      const updated = await toggleRule(joinedRoom, payload.ruleKey, payload.enabled);
      await broadcastRoomSnapshot(joinedRoom);
      if (typeof ack === 'function') ack({ ok: Boolean(updated), rule: updated });
    });

    // WebRTC signaling hooks for Continuity Camera & P2P File Teleport
    socket.on('webrtc:signal', (payload = {}) => {
      if (!joinedRoom) return;
      const packet = {
        ...payload,
        fromSocketId: socket.id,
        fromDevice: clientMeta?.name || 'Device'
      };
      if (payload.targetSocketId) {
        io.to(payload.targetSocketId).emit('webrtc:signal', packet);
      } else {
        socket.to(joinedRoom).emit('webrtc:signal', packet);
      }
    });

    // Hybrid Relay Fallback for File Teleport when college Wi-Fi/NAT blocks direct WebRTC
    socket.on('file:relay_start', (meta = {}, ack) => {
      if (!joinedRoom) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Room reconnecting — please retry' });
        return;
      }
      if (Number(meta.size) > MAX_RELAY_BYTES) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: 'Relay supports up to 100 MB; connect on same Wi-Fi for unlimited Direct P2P.' });
        }
        return;
      }
      socket.to(joinedRoom).emit('file:relay_start', {
        ...meta,
        fromSocketId: socket.id,
        fromDevice: clientMeta?.name || 'Device'
      });
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('file:relay_chunk', (payload = {}, ack) => {
      if (!joinedRoom || !payload.transferId) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Transfer interrupted (room reconnecting)' });
        return;
      }
      socket.to(joinedRoom).emit('file:relay_chunk', {
        transferId: payload.transferId,
        index: payload.index,
        chunk: payload.chunk
      });
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('file:relay_end', (payload = {}, ack) => {
      if (!joinedRoom || !payload.transferId) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Transfer interrupted' });
        return;
      }
      socket.to(joinedRoom).emit('file:relay_end', {
        transferId: payload.transferId
      });
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('transfer:complete', async (payload = {}) => {
      if (!joinedRoom) return;
      const bytes = Number(payload.bytes) || 0;
      const durationMs = Math.max(1, Number(payload.durationMs) || 1);
      const speedMbps = Number(((bytes / (1024 * 1024)) / (durationMs / 1000)).toFixed(2));
      const transport = payload.transport === 'webrtc-p2p' ? 'webrtc-p2p' : 'relay';
      await addLog({
        roomCode: joinedRoom,
        kind: 'file',
        summary: `Transferred "${String(payload.fileName || 'file').slice(0, 60)}" (${(bytes / 1024).toFixed(1)} KB via ${transport === 'webrtc-p2p' ? 'Direct P2P' : 'Relay'})`,
        bytes,
        durationMs,
        speedMbps,
        transport,
        sha256: String(payload.sha256 || '').slice(0, 64),
        fromDevice: clientMeta?.name || 'Device'
      });
      await broadcastRoomSnapshot(joinedRoom);
    });

    socket.on('camera:status', async (payload = {}) => {
      if (!joinedRoom) return;
      socket.to(joinedRoom).emit('camera:status', {
        active: Boolean(payload.active),
        quality: payload.quality || '720p',
        transport: payload.transport || 'webrtc-p2p',
        fromDevice: clientMeta?.name || 'Phone'
      });
      await addLog({
        roomCode: joinedRoom,
        kind: 'camera',
        summary: payload.active
          ? `Started Wireless Phone Camera (${payload.quality || '720p'})`
          : 'Stopped Wireless Phone Camera stream',
        transport: payload.transport === 'relay' ? 'relay' : 'webrtc-p2p',
        fromDevice: clientMeta?.name || 'Phone'
      });
      await broadcastRoomSnapshot(joinedRoom);
    });

    socket.on('camera:request_offer', () => {
      if (!joinedRoom) return;
      socket.to(joinedRoom).emit('camera:request_offer', { fromSocketId: socket.id });
    });

    socket.on('control:request_offer', () => {
      if (!joinedRoom) return;
      socket.to(joinedRoom).emit('control:request_offer', { fromSocketId: socket.id });
    });

    socket.on('camera:set_quality', (payload = {}) => {
      if (!joinedRoom) return;
      socket.to(joinedRoom).emit('camera:set_quality', {
        quality: String(payload.quality || '720p').slice(0, 10)
      });
    });

    socket.on('camera:meta', (payload = {}) => {
      if (!joinedRoom) return;
      socket.to(joinedRoom).emit('camera:meta', payload);
    });

    socket.on('camera:relay_frame', (payload = {}) => {
      if (!joinedRoom || typeof payload.dataUrl !== 'string') return;
      if (payload.dataUrl.length > 520000) return; // Cap single JPEG frame cleanly while allowing HD Android frames
      socket.to(joinedRoom).emit('camera:relay_frame', {
        dataUrl: payload.dataUrl,
        width: payload.width,
        height: payload.height,
        fps: payload.fps,
        quality: payload.quality,
        ts: payload.ts
      });
    });

    socket.on('mobile:telemetry', async (payload = {}) => {
      if (!joinedRoom) return;
      const entry = {
        batteryPercent: typeof payload.batteryPercent === 'number' ? Math.round(payload.batteryPercent) : null,
        isCharging: Boolean(payload.isCharging),
        networkType: String(payload.networkType || 'unknown').slice(0, 20),
        updatedAt: new Date().toISOString()
      };
      roomMobileTelemetry.set(joinedRoom, entry);
      socket.to(joinedRoom).emit('mobile:telemetry_update', entry);

      if (entry.batteryPercent !== null && !entry.isCharging) {
        const rules = await listRules(joinedRoom);
        const batRule = rules.find((r) => r.ruleKey === 'low_battery_alert');
        const threshold = batRule?.config?.threshold ?? 20;
        const lastAlert = lowBatteryNotified.get(joinedRoom) || 0;
        if (batRule?.enabled && entry.batteryPercent <= threshold && Date.now() - lastAlert > 120000) {
          lowBatteryNotified.set(joinedRoom, Date.now());
          await markRuleTriggered(joinedRoom, 'low_battery_alert');
          await addLog({
            roomCode: joinedRoom,
            kind: 'alert',
            summary: `Phone battery low (${entry.batteryPercent}%)`,
            fromDevice: clientMeta?.name || 'Phone'
          });
          io.to(joinedRoom).emit('rule:alert', {
            ruleKey: 'low_battery_alert',
            message: `Phone battery is low (${entry.batteryPercent}%)`
          });
          await broadcastRoomSnapshot(joinedRoom);
        }
      }
    });

    socket.on('room:leave', async (_payload, ack) => {
      if (joinedRoom && clientMeta) {
        const oldRoom = joinedRoom;
        joinedRoom = null;
        socket.leave(oldRoom);
        if (untrackDeviceSocket(oldRoom, clientMeta.deviceId, socket.id)) {
          await markDeviceOffline(oldRoom, clientMeta.deviceId);
        }
        await addLog({
          roomCode: oldRoom,
          kind: 'pairing',
          summary: `${clientMeta.name} left room`,
          fromDevice: clientMeta.name
        });
        await broadcastRoomSnapshot(oldRoom);
      }
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('disconnect', async () => {
      const targetKey = socketToRoomAgent.get(socket.id);
      if (targetKey) {
        socketToRoomAgent.delete(socket.id);
        if (targetKey === '__GLOBAL__') {
          if (globalAgent?.socket?.id === socket.id) {
            globalAgent = null;
            emitHostStatusForAgent(null);
          }
        } else {
          const existing = roomAgents.get(targetKey);
          if (existing?.socket?.id === socket.id) {
            roomAgents.delete(targetKey);
            emitHostStatusForAgent(targetKey);
            await broadcastRoomSnapshot(targetKey);
          }
        }
      }

      if (joinedRoom && clientMeta) {
        const isLastSocket = untrackDeviceSocket(joinedRoom, clientMeta.deviceId, socket.id);
        if (isLastSocket) {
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
      }
    });
  });

  function handleRawAgentConnection(ws, req) {
    let boundCode = null;
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const queryCode = String(url.searchParams.get('code') || '').trim().toUpperCase();
      if (/^[A-Z0-9]{6}$/.test(queryCode)) {
        boundCode = queryCode;
      }
    } catch {}

    const pingInterval = setInterval(() => {
      if (ws.readyState === 1) {
        try {
          ws.ping();
        } catch {}
      }
    }, 20000);

    ws.on('message', async (rawData) => {
      let msg = null;
      try {
        msg = JSON.parse(rawData.toString());
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'register') {
        const code = String(msg.code || boundCode || '').trim().toUpperCase();
        const session = await getValidSession(code);
        if (!session) {
          try {
            ws.send(JSON.stringify({ type: 'error', message: `Room ${code} is not active in browser yet` }));
            ws.close(4004, 'Room not active yet');
          } catch {}
          return;
        }
        const prevAgent = roomAgents.get(code);
        if (prevAgent?.rawWs && prevAgent.rawWs !== ws && prevAgent.rawWs.readyState === 1) {
          try {
            prevAgent.rawWs.send(JSON.stringify({ type: 'error', message: 'Replaced by another helper window' }));
            prevAgent.rawWs.close(4009, 'Replaced by newer helper');
          } catch {}
        }
        boundCode = code;
        const agentInfo = {
          deviceId: `ps-${code}`,
          name: String(msg.name || 'Windows PC').slice(0, 48),
          os: String(msg.os || 'Windows').slice(0, 24),
          roomCode: code,
          telemetry: msg.telemetry || null,
          rawWs: ws
        };
        roomAgents.set(code, agentInfo);
        try {
          ws.send(JSON.stringify({ type: 'registered', ok: true, code }));
        } catch {}
        emitHostStatusForAgent(code);
        await broadcastRoomSnapshot(code);
        await addLog({
          roomCode: code,
          kind: 'pairing',
          summary: `${agentInfo.name} helper connected to room ${code}`,
          transport: 'local-os',
          fromDevice: agentInfo.name
        });
        await broadcastRoomSnapshot(code);
      } else if (msg.type === 'telemetry' && boundCode) {
        const agent = roomAgents.get(boundCode);
        if (!agent || agent.rawWs !== ws) return;
        agent.telemetry = msg.telemetry || null;
        io.to(boundCode).emit('host:telemetry_update', {
          hostAgent: getHostAgentStatus(boundCode),
          telemetry: agent.telemetry
        });
      }
    });

    ws.on('close', async () => {
      clearInterval(pingInterval);
      if (boundCode) {
        const existing = roomAgents.get(boundCode);
        if (existing?.rawWs === ws) {
          roomAgents.delete(boundCode);
          emitHostStatusForAgent(boundCode);
          await broadcastRoomSnapshot(boundCode);
        }
      }
    });
  }

  return { getHostAgentStatus, handleRawAgentConnection };
}
