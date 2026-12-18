import 'dotenv/config';
import os from 'os';
import { io } from 'socket.io-client';
import { WebSocketServer } from 'ws';
import {
  clickMouse,
  collectFastTelemetry,
  dragMouse,
  getOsClipboard,
  moveMouseRelative,
  performOsAction,
  refreshBatteryAsync,
  refreshScreenBounds,
  scrollMouse,
  sendKeyboardInput,
  setOsClipboard
} from './osBridge.js';

function readCliArg(prefix) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length).trim() : '';
}

const SERVER_URL = readCliArg('--server=') || process.env.SERVER_URL || 'https://omnibridge-hub.onrender.com';
const ROOM_CODE = (readCliArg('--room=') || process.env.ROOM_CODE || '').toUpperCase();
const HOST_AGENT_SECRET = process.env.HOST_AGENT_SECRET || 'omnibridge-local-bridge-2026';
const DEVICE_NAME = process.env.DEVICE_NAME || os.hostname();
const LOCAL_WS_PORT = Number(process.env.LOCAL_WS_PORT || 5179);

let lastKnownClipboard = '';
let suppressNextClipboardEcho = false;
let mouseQueue = Promise.resolve();

function isAllowedOrigin(origin) {
  if (!origin) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$|^https:\/\/[a-z0-9-]+\.(onrender\.com|trycloudflare\.com)$/i.test(
    origin
  );
}

function clamp(val, min, max) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function dispatchMouseMove(dx, dy) {
  const sx = clamp(dx, -220, 220);
  const sy = clamp(dy, -220, 220);
  if (sx === 0 && sy === 0) return;
  if (process.platform === 'win32') {
    moveMouseRelative(sx, sy);
  } else {
    mouseQueue = mouseQueue.then(() => moveMouseRelative(sx, sy)).catch(() => {});
  }
}

function dispatchMouseClick(button) {
  const safeBtn = ['left', 'right', 'double'].includes(button) ? button : 'left';
  if (process.platform === 'win32') {
    clickMouse(safeBtn);
  } else {
    mouseQueue = mouseQueue.then(() => clickMouse(safeBtn)).catch(() => {});
  }
}

function dispatchMouseScroll(dy) {
  const sdy = clamp(dy, -120, 120);
  if (sdy === 0) return;
  if (process.platform === 'win32') {
    scrollMouse(sdy);
  } else {
    mouseQueue = mouseQueue.then(() => scrollMouse(sdy)).catch(() => {});
  }
}

function dispatchMouseDrag(state) {
  const safeState = state === 'down' ? 'down' : 'up';
  if (process.platform === 'win32') {
    dragMouse(safeState);
  } else {
    mouseQueue = mouseQueue.then(() => dragMouse(safeState)).catch(() => {});
  }
}

function startLocalDirectBridge() {
  const wss = new WebSocketServer({ host: '127.0.0.1', port: LOCAL_WS_PORT });

  wss.on('listening', () => {
    console.log(`[Direct Local Bridge] Listening on ws://127.0.0.1:${LOCAL_WS_PORT}`);
  });

  wss.on('error', (err) => {
    console.warn(`[Direct Local Bridge] Port ${LOCAL_WS_PORT} unavailable (${err.message}); falling back to Cloud Socket.`);
  });

  wss.on('connection', (ws, req) => {
    const origin = req.headers.origin || '';
    if (!isAllowedOrigin(origin)) {
      ws.close(1008, 'Untrusted origin');
      return;
    }

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.t === 'm') dispatchMouseMove(msg.dx, msg.dy);
        else if (msg.t === 'c') dispatchMouseClick(msg.b);
        else if (msg.t === 'd') dispatchMouseDrag(msg.state);
        else if (msg.t === 's') dispatchMouseScroll(msg.dy);
        else if (msg.t === 'k') {
          await sendKeyboardInput({ text: msg.text, key: msg.key });
        }
        else if (msg.t === 'a' && typeof msg.action === 'string') {
          await performOsAction(msg.action);
        }
      } catch {
        // Ignore malformed packet
      }
    });
  });
}

async function startHostAgent() {
  startLocalDirectBridge();
  await refreshScreenBounds();
  collectFastTelemetry(); // Prime initial CPU baseline snapshot

  refreshBatteryAsync();
  getOsClipboard().then((c) => {
    lastKnownClipboard = c;
  });

  const socket = io(SERVER_URL, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1200
  });

  const sendRegistration = () => {
    const regPayload = {
      deviceId: `host-${os.hostname()}`,
      name: DEVICE_NAME,
      os: process.platform === 'win32' ? 'Windows' : process.platform === 'darwin' ? 'macOS' : 'Linux',
      telemetry: collectFastTelemetry()
    };
    if (/^[A-Z0-9]{6}$/.test(ROOM_CODE)) {
      regPayload.roomCode = ROOM_CODE;
    } else {
      regPayload.secret = HOST_AGENT_SECRET;
    }

    socket.emit('host:register', regPayload, (res) => {
      if (res?.ok) {
        console.log(
          `[OmniBridge Host Agent] Connected to ${SERVER_URL} as "${DEVICE_NAME}"${ROOM_CODE ? ` (Room ${ROOM_CODE})` : ''}`
        );
      } else {
        console.warn('[OmniBridge Host Agent] Registration pending/rejected:', res?.error);
        if (ROOM_CODE) {
          setTimeout(() => {
            if (socket.connected) sendRegistration();
          }, 4000);
        }
      }
    });
  };

  socket.on('connect', sendRegistration);

  socket.on('disconnect', (reason) => {
    console.log(`[OmniBridge Host Agent] Disconnected (${reason}), retrying...`);
  });

  socket.on('agent:mouse_move', ({ dx, dy }) => {
    dispatchMouseMove(dx, dy);
  });

  socket.on('agent:mouse_click', ({ button }) => {
    dispatchMouseClick(button);
  });

  socket.on('agent:mouse_scroll', ({ dy }) => {
    dispatchMouseScroll(dy);
  });

  socket.on('agent:mouse_drag', ({ state }) => {
    dispatchMouseDrag(state);
  });

  socket.on('agent:keyboard', async ({ text, key }) => {
    try {
      await sendKeyboardInput({ text, key });
    } catch {}
  });

  socket.on('agent:os_action', async ({ action }) => {
    try {
      await performOsAction(action);
      console.log(`[OS Action] Executed: ${action}`);
    } catch (err) {
      console.error(`[OS Action] Failed (${action}):`, err.message);
    }
  });

  socket.on('agent:clipboard_set', async ({ text }) => {
    try {
      if (typeof text !== 'string' || text === lastKnownClipboard) return;
      suppressNextClipboardEcho = true;
      lastKnownClipboard = text;
      await setOsClipboard(text);
    } catch (err) {
      console.error('[Clipboard] Write error:', err.message);
    }
  });

  setInterval(() => {
    if (!socket.connected) return;
    socket.emit('host:telemetry', collectFastTelemetry());
  }, 2500);

  setInterval(() => {
    if (!socket.connected) return;
    refreshBatteryAsync();
  }, 20000);

  setInterval(async () => {
    if (!socket.connected) return;
    try {
      const current = await getOsClipboard();
      if (!current || current === lastKnownClipboard) return;
      if (suppressNextClipboardEcho) {
        suppressNextClipboardEcho = false;
        lastKnownClipboard = current;
        return;
      }
      lastKnownClipboard = current;
      socket.emit('host:clipboard_update', { text: current });
    } catch {
      // Clipboard may be locked transiently by another Windows process
    }
  }, 1200);
}

startHostAgent();
