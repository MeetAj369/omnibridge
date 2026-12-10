import { execFile } from 'child_process';
import os from 'os';
import { Button, Key, Point, clipboard, keyboard, mouse, screen } from '@nut-tree-fork/nut-js';
import si from 'systeminformation';

// Zero artificial delay for crisp real-time Air-Mouse & Touchpad cursor response
mouse.config.autoDelayMs = 0;
keyboard.config.autoDelayMs = 15;

let cachedScreenWidth = 1920;
let cachedScreenHeight = 1080;
let cachedBattery = { batteryPercent: null, isCharging: false };
let batteryRefreshInFlight = false;
let prevCpuSnapshot = null;

export async function refreshScreenBounds() {
  try {
    cachedScreenWidth = await screen.width();
    cachedScreenHeight = await screen.height();
  } catch {
    // Keep sensible defaults if display temporarily unavailable
  }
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

/**
 * Moves the OS cursor by relative (dx, dy) pixels, clamped inside screen bounds.
 */
export async function moveMouseRelative(dx, dy) {
  const pos = await mouse.getPosition();
  const nextX = Math.max(0, Math.min(cachedScreenWidth - 1, Math.round(pos.x + dx)));
  const nextY = Math.max(0, Math.min(cachedScreenHeight - 1, Math.round(pos.y + dy)));
  await mouse.setPosition(new Point(nextX, nextY));
}

export async function clickMouse(button = 'left') {
  if (button === 'right') {
    await mouse.rightClick();
  } else if (button === 'double') {
    await mouse.doubleClick(Button.LEFT);
  } else {
    await mouse.leftClick();
  }
}

export async function scrollMouse(dy) {
  const steps = Math.max(1, Math.min(12, Math.round(Math.abs(dy) / 10) || 1));
  if (dy > 0) {
    await mouse.scrollUp(steps);
  } else {
    await mouse.scrollDown(steps);
  }
}

export async function performOsAction(action) {
  switch (action) {
    case 'lock':
      if (process.platform === 'win32') {
        execFile('rundll32.exe', ['user32.dll,LockWorkStation']);
      } else if (process.platform === 'darwin') {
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
    screen: `${cachedScreenWidth}x${cachedScreenHeight}`
  };
}
