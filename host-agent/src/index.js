import 'dotenv/config';
import os from 'os';
import { io } from 'socket.io-client';
import {
  clickMouse,
  collectFastTelemetry,
  getOsClipboard,
  moveMouseRelative,
  performOsAction,
  refreshBatteryAsync,
  refreshScreenBounds,
  scrollMouse,
  setOsClipboard
} from './osBridge.js';

const SERVER_URL = process.env.SERVER_URL || 'http://127.0.0.1:5000';
const HOST_AGENT_SECRET = process.env.HOST_AGENT_SECRET || 'omnibridge-local-bridge-2026';
const DEVICE_NAME = process.env.DEVICE_NAME || os.hostname();

let lastKnownClipboard = '';
let suppressNextClipboardEcho = false;
let mouseQueue = Promise.resolve();

async function startHostAgent() {
  await refreshScreenBounds();
  const initialTelemetry = collectFastTelemetry();

  // Warm battery & initial clipboard asynchronously without delaying Socket connection
  refreshBatteryAsync();
  getOsClipboard().then((c) => {
    lastKnownClipboard = c;
  });

  const socket = io(SERVER_URL, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1500
  });

  socket.on('connect', () => {
    socket.emit(
      'host:register',
      {
        secret: HOST_AGENT_SECRET,
        deviceId: `host-${os.hostname()}`,
        name: DEVICE_NAME,
        os: process.platform === 'win32' ? 'Windows' : process.platform === 'darwin' ? 'macOS' : 'Linux',
        telemetry: initialTelemetry
      },
      (res) => {
        if (res?.ok) {
          console.log(`[OmniBridge Host Agent] Connected to ${SERVER_URL} as "${DEVICE_NAME}"`);
        } else {
          console.error('[OmniBridge Host Agent] Registration rejected:', res?.error);
        }
      }
    );
  });

  socket.on('disconnect', (reason) => {
    console.log(`[OmniBridge Host Agent] Disconnected (${reason}), retrying...`);
  });

  socket.on('agent:mouse_move', ({ dx, dy }) => {
    // Queue sequential updates so rapid 60Hz packets never overlap getPosition/setPosition
    mouseQueue = mouseQueue
      .then(() => moveMouseRelative(dx, dy))
      .catch(() => {});
  });

  socket.on('agent:mouse_click', ({ button }) => {
    mouseQueue = mouseQueue
      .then(() => clickMouse(button))
      .catch(() => {});
  });

  socket.on('agent:mouse_scroll', ({ dy }) => {
    mouseQueue = mouseQueue
      .then(() => scrollMouse(dy))
      .catch(() => {});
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

  // Emit sub-millisecond CPU/RAM telemetry every 2.5 seconds; refresh WMI battery every 20s
  setInterval(() => {
    if (!socket.connected) return;
    socket.emit('host:telemetry', collectFastTelemetry());
  }, 2500);

  setInterval(() => {
    if (!socket.connected) return;
    refreshBatteryAsync();
  }, 20000);

  // Watch local OS clipboard every 1.2 seconds for seamless laptop -> phone push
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
