import { execFile, spawn } from 'child_process';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { Button, Key, Point, clipboard, keyboard, mouse, screen } from '@nut-tree-fork/nut-js';
import si from 'systeminformation';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

mouse.config.autoDelayMs = 0;
keyboard.config.autoDelayMs = 15;

let cachedScreenWidth = 1920;
let cachedScreenHeight = 1080;
let cachedBattery = { batteryPercent: null, isCharging: false };
let batteryRefreshInFlight = false;
let prevCpuSnapshot = null;

// Windows persistent Win32 user32.dll bridge (avoids nut-js Node 24 ABI/DPI glitches)
let win32Proc = null;
let win32Interactive = true;

function ensureWin32Bridge() {
  if (process.platform !== 'win32') return Promise.resolve();
  if (win32Proc && !win32Proc.killed) return Promise.resolve();

  return new Promise((resolve) => {
    const scriptPath = path.join(__dirname, 'win32Bridge.ps1');
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
      { stdio: ['pipe', 'pipe', 'pipe'] }
    );
    win32Proc = child;

    let resolved = false;
    let buf = '';
    child.stdout.on('data', (chunk) => {
      buf += chunk.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || '';
      for (const line of lines) {
        if (line.startsWith('READY ')) {
          const [, w, h, interactive] = line.split(' ');
          cachedScreenWidth = Number(w) || cachedScreenWidth;
          cachedScreenHeight = Number(h) || cachedScreenHeight;
          win32Interactive = interactive === 'True';
          if (!win32Interactive) {
            console.warn(
              '\n[WARNING] Laptop Helper is running inside a non-interactive background session!\n' +
                'Windows blocks cursor/keyboard/lock from background sandboxes.\n' +
                'Double-click "Start-Laptop-Helper.cmd" (or run from your own Windows PowerShell) for live control.\n'
            );
          }
          if (!resolved) {
            resolved = true;
            resolve();
          }
        }
      }
    });

    child.stderr.on('data', (d) => {
      const msg = d.toString().trim();
      if (msg) console.error('[Win32 Bridge]', msg);
    });

    child.on('exit', () => {
      win32Proc = null;
      if (!resolved) {
        resolved = true;
        resolve();
      }
    });

    setTimeout(() => {
      if (!resolved) {
        resolved = true;
        resolve();
      }
    }, 5000);
  });
}

function sendWin32Command(cmdLine) {
  if (win32Proc && win32Proc.stdin.writable) {
    win32Proc.stdin.write(`${cmdLine}\n`);
    return true;
  }
  return false;
}

export async function refreshScreenBounds() {
  if (process.platform === 'win32') {
    await ensureWin32Bridge();
    return;
  }
  try {
    cachedScreenWidth = await screen.width();
    cachedScreenHeight = await screen.height();
  } catch {
    // Keep sensible defaults if display temporarily unavailable
  }
}

export function isInteractiveSession() {
  return process.platform !== 'win32' || win32Interactive;
}

function computeFastCpuLoad() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user +
      cpu.times.nice +
      cpu.times.sys +
      cpu.times.irq +
      cpu.times.idle;
  }

  if (!prevCpuSnapshot) {
    prevCpuSnapshot = { idle, total };
    return 0;
  }

  const idleDelta = idle - prevCpuSnapshot.idle;
  const totalDelta = total - prevCpuSnapshot.total;
  prevCpuSnapshot = { idle, total };
  if (totalDelta <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - idleDelta / totalDelta) * 100)));
}

export async function refreshBatteryAsync() {
  if (batteryRefreshInFlight) return cachedBattery;
  batteryRefreshInFlight = true;
  try {
    const battery = await si.battery();
    cachedBattery = {
      batteryPercent: battery.hasBattery ? battery.percent : null,
      isCharging: Boolean(battery.isCharging)
    };
  } catch {
    // Ignore transient battery WMI query errors
  } finally {
    batteryRefreshInFlight = false;
  }
  return cachedBattery;
}

export async function moveMouseRelative(dx, dy) {
  if (process.platform === 'win32') {
    sendWin32Command(`M ${Math.round(dx)} ${Math.round(dy)}`);
    return;
  }
  const pos = await mouse.getPosition();
  const nextX = Math.max(0, Math.min(cachedScreenWidth - 1, Math.round(pos.x + dx)));
  const nextY = Math.max(0, Math.min(cachedScreenHeight - 1, Math.round(pos.y + dy)));
  await mouse.setPosition(new Point(nextX, nextY));
}

export async function clickMouse(button = 'left') {
  if (process.platform === 'win32') {
    const safeBtn = ['left', 'right', 'double'].includes(button) ? button : 'left';
    sendWin32Command(`C ${safeBtn}`);
    return;
  }
  if (button === 'right') {
    await mouse.rightClick();
  } else if (button === 'double') {
    await mouse.doubleClick(Button.LEFT);
  } else {
    await mouse.leftClick();
  }
}

export async function dragMouse(state = 'up') {
  const isDown = state === 'down';
  if (process.platform === 'win32') {
    sendWin32Command(`D ${isDown ? 'down' : 'up'}`);
    return;
  }
  if (isDown) {
    await mouse.pressButton(Button.LEFT);
  } else {
    await mouse.releaseButton(Button.LEFT);
  }
}

export async function scrollMouse(dy) {
  if (process.platform === 'win32') {
    sendWin32Command(`S ${Math.round(dy)}`);
    return;
  }
  const steps = Math.max(1, Math.min(12, Math.round(Math.abs(dy) / 10) || 1));
  if (dy > 0) {
    await mouse.scrollUp(steps);
  } else {
    await mouse.scrollDown(steps);
  }
}

export async function performOsAction(action) {
  if (process.platform === 'win32') {
    const allowed = new Set([
      'lock',
      'slide_next',
      'slide_prev',
      'slide_start',
      'slide_exit',
      'vol_up',
      'vol_down',
      'vol_mute',
      'play_pause'
    ]);
    if (!allowed.has(action)) return false;
    return sendWin32Command(`K ${action}`);
  }

  switch (action) {
    case 'lock':
      if (process.platform === 'darwin') {
        execFile('pmset', ['displaysleepnow']);
      } else {
        execFile('loginctl', ['lock-session']);
      }
      return true;
    case 'slide_next':
      await keyboard.type(Key.Right);
      return true;
    case 'slide_prev':
      await keyboard.type(Key.Left);
      return true;
    case 'slide_start':
      await keyboard.type(Key.F5);
      return true;
    case 'slide_exit':
      await keyboard.type(Key.Escape);
      return true;
    case 'vol_up':
      await keyboard.type(Key.AudioVolUp);
      return true;
    case 'vol_down':
      await keyboard.type(Key.AudioVolDown);
      return true;
    case 'vol_mute':
      await keyboard.type(Key.AudioMute);
      return true;
    case 'play_pause':
      await keyboard.type(Key.AudioPlay);
      return true;
    default:
      return false;
  }
}

export async function sendKeyboardInput({ text = null, key = null } = {}) {
  if (process.platform === 'win32') {
    if (key) sendWin32Command(`P ${key}`);
    if (text) {
      const b64 = Buffer.from(String(text).slice(0, 400), 'utf8').toString('base64');
      sendWin32Command(`T ${b64}`);
    }
    return true;
  }

  if (key) {
    const keyMap = {
      enter: [Key.Return],
      backspace: [Key.Backspace],
      tab: [Key.Tab],
      esc: [Key.Escape],
      space: [Key.Space],
      left: [Key.Left],
      up: [Key.Up],
      right: [Key.Right],
      down: [Key.Down]
    };
    const comboMap = {
      select_all: [process.platform === 'darwin' ? Key.LeftSuper : Key.LeftControl, Key.A],
      copy: [process.platform === 'darwin' ? Key.LeftSuper : Key.LeftControl, Key.C],
      paste: [process.platform === 'darwin' ? Key.LeftSuper : Key.LeftControl, Key.V],
      new_tab: [process.platform === 'darwin' ? Key.LeftSuper : Key.LeftControl, Key.T],
      switch_app: [Key.LeftAlt, Key.Tab]
    };
    if (keyMap[key]) await keyboard.type(...keyMap[key]);
    else if (comboMap[key]) await keyboard.type(...comboMap[key]);
  }
  if (text) {
    await keyboard.type(String(text).slice(0, 400));
  }
  return true;
}

export async function setOsClipboard(text) {
  await clipboard.setContent(String(text));
}

export async function getOsClipboard() {
  try {
    return await clipboard.getContent();
  } catch {
    return '';
  }
}

export function collectFastTelemetry() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const cpus = os.cpus();

  return {
    hostname: os.hostname(),
    platform: process.platform,
    cpuModel: (cpus[0]?.model || 'CPU').replace(/\s+/g, ' ').trim(),
    cpuLoad: computeFastCpuLoad(),
    memPercent: Math.round((usedMem / totalMem) * 100),
    memUsedGb: (usedMem / 1024 ** 3).toFixed(1),
    memTotalGb: (totalMem / 1024 ** 3).toFixed(1),
    batteryPercent: cachedBattery.batteryPercent,
    isCharging: cachedBattery.isCharging,
    screen: `${cachedScreenWidth}x${cachedScreenHeight}`,
    interactiveDesktop: isInteractiveSession()
  };
}
