import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Clipboard,
  Compass,
  Copy,
  FileUp,
  Info,
  Keyboard,
  Loader2,
  Lock,
  LogOut,
  Monitor,
  MousePointer2,
  Move,
  PictureInPicture2,
  Play,
  Presentation,
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wifi,
  X,
  Zap
} from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle';
import { FileDropCard } from '../components/FileDropCard';
import { useFileTeleport } from '../hooks/useFileTeleport';
import { useContinuityCamera } from '../hooks/useContinuityCamera';
import { useDirectControl } from '../hooks/useDirectControl';
import { detectDeviceProfile, getOrCreateDeviceId } from '../utils/capabilities';
import { GyroCursorFilter } from '../utils/gyroMath';
import { CAMERA_QUALITY_PRESETS, getCameraPreset } from '../utils/cameraPresets';

export function MobileRemote({
  initialCode,
  socketRef,
  connected,
  connectingSeconds,
  rttMs,
  snapshot,
  theme,
  onToggleTheme,
  onSwitchToDesktop
}) {
  const [profile] = useState(() => detectDeviceProfile());
  const [codeInput, setCodeInput] = useState(
    () => initialCode || sessionStorage.getItem('omnibridge_mobile_code') || ''
  );
  const [joinedCode, setJoinedCode] = useState('');
  const [joinError, setJoinError] = useState('');
  const [activeTab, setActiveTab] = useState(
    () => sessionStorage.getItem('omnibridge_mobile_tab') || 'control'
  );

  function selectTab(tab) {
    setActiveTab(tab);
    sessionStorage.setItem('omnibridge_mobile_tab', tab);
  }
  const [sensitivity, setSensitivity] = useState(2.4);
  const [gyroSensitivity, setGyroSensitivity] = useState(20);
  const [gyroReady, setGyroReady] = useState(
    () => profile.capabilities.gyroAirMouse && !profile.capabilities.gyroNeedsPermissionTap
  );
  const [clutchActive, setClutchActive] = useState(false);
  const [aimLocked, setAimLocked] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [kbOpen, setKbOpen] = useState(false);
  const [kbLiveText, setKbLiveText] = useState('');
  const [clipDraft, setClipDraft] = useState('');
  const [copiedClip, setCopiedClip] = useState(false);
  const [actionFeedback, setActionFeedback] = useState('');
  const [miniPipOpen, setMiniPipOpen] = useState(false);
  const [helperHelpOpen, setHelperHelpOpen] = useState(false);
  const [pipPos, setPipPos] = useState({ x: null, y: null });

  const { sendFile, sendFiles, queueCount, transferState, receivedFiles, sentFiles, errorMsg } = useFileTeleport(
    socketRef,
    connected
  );
  const {
    streaming: camStreaming,
    facingMode,
    qualityId,
    transport: camTransport,
    streamMeta,
    cameraError,
    localStream,
    startCamera,
    stopCamera,
    flipCamera,
    changeQuality,
    forceRelayMode
  } = useContinuityCamera(socketRef, connected, 'sender');

  // Direct WebRTC UDP channel (~5-12ms on same Wi-Fi!) with automatic Socket.io fallback
  const { directActive, sendDirect } = useDirectControl(
    socketRef,
    connected,
    'remote',
    Boolean(joinedCode)
  );

  const activePointersRef = useRef(new Map());
  const gestureRef = useRef({
    maxPointers: 0,
    moved: false,
    startTime: 0,
    startX: 0,
    startY: 0,
    lastTwoY: 0,
    scrollAccum: 0,
    twoFingerMoved: false
  });
  const scrollStateRef = useRef({ active: false, lastY: 0 });
  const gyroFilterRef = useRef(new GyroCursorFilter({ sensitivity: 20 }));
  const clutchRef = useRef(false);
  const localVideoRef = useRef(null);
  const miniPipVideoRef = useRef(null);
  const pipDragRef = useRef({ active: false, offsetX: 0, offsetY: 0 });

  // Sub-pixel floating accumulators so Android Chrome 90/120Hz moves never drop or flood Socket.io
  const mouseAccumRef = useRef({ dx: 0, dy: 0 });
  const scrollAccumRef = useRef(0);

  useEffect(() => {
    const flushIntervalMs = directActive ? 12 : 32;
    const timer = setInterval(() => {
      const accum = mouseAccumRef.current;
      const sendX = Math.trunc(accum.dx);
      const sendY = Math.trunc(accum.dy);
      if (sendX !== 0 || sendY !== 0) {
        accum.dx -= sendX;
        accum.dy -= sendY;
        const clampedX = Math.max(-220, Math.min(220, sendX));
        const clampedY = Math.max(-220, Math.min(220, sendY));
        if (!sendDirect({ t: 'm', dx: clampedX, dy: clampedY })) {
          const socket = socketRef.current;
          if (socket && socket.connected) {
            socket.volatile.emit('spatial:mouse_move', { dx: clampedX, dy: clampedY });
          }
        }
      }

      const scrollStep = Math.trunc(scrollAccumRef.current);
      if (scrollStep !== 0) {
        scrollAccumRef.current -= scrollStep;
        const clampedScroll = Math.max(-60, Math.min(60, scrollStep));
        if (!sendDirect({ t: 's', dy: clampedScroll })) {
          const socket = socketRef.current;
          if (socket && socket.connected) {
            socket.volatile.emit('spatial:mouse_scroll', { dy: clampedScroll });
          }
        }
      }
    }, flushIntervalMs);

    return () => clearInterval(timer);
  }, [directActive, sendDirect, socketRef]);

  function queueMouseDelta(dx, dy) {
    mouseAccumRef.current.dx += dx;
    mouseAccumRef.current.dy += dy;
  }

  function queueScrollDelta(dy) {
    scrollAccumRef.current += dy;
  }

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream || null;
      if (localStream) localVideoRef.current.play().catch(() => {});
    }
  }, [localStream, activeTab]);

  // Clone stream for Mini-PiP so iOS Safari never freezes the main camera track
  useEffect(() => {
    const mini = miniPipVideoRef.current;
    if (!mini) return;
    let cloned = null;
    if (miniPipOpen && localStream) {
      cloned = localStream.clone();
      mini.srcObject = cloned;
      mini.play().catch(() => {});
    } else {
      mini.srcObject = null;
    }
    return () => {
      if (cloned) cloned.getTracks().forEach((t) => t.stop());
    };
  }, [localStream, miniPipOpen]);

  useEffect(() => {
    gyroFilterRef.current.setSensitivity(gyroSensitivity);
  }, [gyroSensitivity]);

  useEffect(() => {
    const active = clutchActive || aimLocked;
    clutchRef.current = active;
    if (active) {
      gyroFilterRef.current.reset();
    }
  }, [clutchActive, aimLocked]);

  // Keep Android/iOS screen awake while camera broadcast or Air-Mouse aim lock is active
  useEffect(() => {
    let sentinel = null;
    if ((camStreaming || aimLocked) && navigator.wakeLock?.request) {
      navigator.wakeLock.request('screen').then((s) => {
        sentinel = s;
      }).catch(() => {});
    }
    return () => {
      if (sentinel) sentinel.release().catch(() => {});
    };
  }, [camStreaming, aimLocked]);

  useEffect(() => {
    if (!joinedCode || !connected) return;

    async function emitMobileTelemetry() {
      let batteryPercent = null;
      let isCharging = false;
      try {
        if (navigator.getBattery) {
          const bat = await navigator.getBattery();
          batteryPercent = Math.round(bat.level * 100);
          isCharging = Boolean(bat.charging);
        }
      } catch {
        // iOS Safari omits Battery API cleanly
      }
      const networkType = navigator.connection?.effectiveType || 'wifi/cellular';
      socketRef.current?.emit('mobile:telemetry', { batteryPercent, isCharging, networkType });
    }

    emitMobileTelemetry();
    const timer = setInterval(emitMobileTelemetry, 15000);
    return () => clearInterval(timer);
  }, [joinedCode, connected, socketRef]);

  function joinRoom(targetCode) {
    const clean = String(targetCode || codeInput).trim().toUpperCase();
    const socket = socketRef.current;
    if (!clean || !socket || !socket.connected) return;
    setJoinError('');

    socket.emit(
      'room:join',
      {
        code: clean,
        device: {
          deviceId: getOrCreateDeviceId('mob'),
          name: `${profile.os} Phone`,
          role: 'mobile-remote',
          os: profile.os,
          browser: profile.browser,
          capabilities: profile.capabilities
        }
      },
      (res) => {
        if (res?.ok) {
          setJoinedCode(res.code);
          sessionStorage.setItem('omnibridge_mobile_code', res.code);
          setJoinError('');
          const nextUrl = `/?pair=${encodeURIComponent(res.code)}`;
          if (window.location.pathname + window.location.search !== nextUrl) {
            window.history.replaceState({ mode: 'mobile', code: res.code }, '', nextUrl);
          }
        } else {
          setJoinError(res?.error || 'Could not pair with that code. Check and try again.');
        }
      }
    );
  }

  useEffect(() => {
    const activeCode = joinedCode || initialCode || codeInput;
    if (connected && activeCode && activeCode.trim().length >= 6) {
      joinRoom(activeCode);
    }
  }, [connected, initialCode]);

  useEffect(() => {
    if (!gyroReady || !joinedCode) return;
    let lastPoseSent = 0;
    let lastOrientValidAt = 0;
    let lastMotionAt = performance.now();

    function onOrientation(ev) {
      const socket = socketRef.current;
      if (!socket || !socket.connected) return;
      if (ev.alpha == null || ev.beta == null) return;
      lastOrientValidAt = performance.now();

      const alpha = ev.alpha;
      const beta = ev.beta;
      const gamma = ev.gamma ?? 0;

      if (lastOrientValidAt - lastPoseSent >= 45) {
        lastPoseSent = lastOrientValidAt;
        socket.volatile.emit('spatial:gyro_pose', {
          alpha,
          beta,
          gamma,
          clutchActive: clutchRef.current
        });
      }

      if (clutchRef.current) {
        const { dx, dy } = gyroFilterRef.current.process(alpha, beta);
        if (dx !== 0 || dy !== 0) {
          queueMouseDelta(dx, dy);
        }
      }
    }

    function onDeviceMotion(ev) {
      const now = performance.now();
      const dt = (now - lastMotionAt) / 1000;
      lastMotionAt = now;
      if (!clutchRef.current) return;
      // Fallback for Android devices without compass (alpha === null)
      if (now - lastOrientValidAt < 140) return;
      const rr = ev.rotationRate;
      if (!rr || (rr.alpha == null && rr.gamma == null)) return;
      const { dx, dy } = gyroFilterRef.current.processRate(rr.gamma ?? rr.beta ?? 0, rr.alpha ?? 0, dt);
      if (dx !== 0 || dy !== 0) {
        queueMouseDelta(dx, dy);
      }
    }

    window.addEventListener('deviceorientation', onOrientation);
    window.addEventListener('devicemotion', onDeviceMotion);
    return () => {
      window.removeEventListener('deviceorientation', onOrientation);
      window.removeEventListener('devicemotion', onDeviceMotion);
    };
  }, [gyroReady, joinedCode]);

  async function requestIosMotionPermission() {
    try {
      if (typeof window.DeviceOrientationEvent?.requestPermission === 'function') {
        const perm = await window.DeviceOrientationEvent.requestPermission();
        if (perm === 'granted') {
          setGyroReady(true);
          flashMessage('Air-Mouse motion enabled!');
        } else {
          flashMessage('Motion permission declined in browser');
        }
      } else {
        setGyroReady(true);
      }
    } catch {
      flashMessage('HTTPS connection needed for motion sensors');
    }
  }

  function leaveRoom() {
    if (dragging) toggleDrag(false);
    if (camStreaming) stopCamera();
    socketRef.current?.emit('room:leave');
    sessionStorage.removeItem('omnibridge_mobile_code');
    setJoinedCode('');
    setCodeInput('');
    setJoinError('');
    window.history.replaceState({ mode: 'mobile', code: '' }, '', '/?view=remote');
  }

  useEffect(() => {
    if (activeTab !== 'control' && dragging) {
      toggleDrag(false);
    }
  }, [activeTab]);

  useEffect(() => {
    return () => {
      if (socketRef.current?.connected) {
        socketRef.current.emit('spatial:mouse_drag', { state: 'up' });
      }
    };
  }, []);

  function flashMessage(msg) {
    setActionFeedback(msg);
    setTimeout(() => setActionFeedback(''), 2200);
  }

  function sendMouseClick(button) {
    if (dragging && button === 'left') {
      toggleDrag(false);
      return;
    }
    if (!sendDirect({ t: 'c', b: button })) {
      socketRef.current?.emit('spatial:mouse_click', { button });
    }
  }

  function toggleDrag(forceState) {
    const next = typeof forceState === 'boolean' ? forceState : !dragging;
    setDragging(next);
    const state = next ? 'down' : 'up';
    if (!sendDirect({ t: 'd', state })) {
      socketRef.current?.emit('spatial:mouse_drag', { state });
    }
    flashMessage(next ? 'Drag Lock ON — slide finger to drag' : 'Released mouse button');
  }

  function sendKeyInput({ text = null, key = null }) {
    if (!text && !key) return;
    if (!sendDirect({ t: 'k', text, key })) {
      socketRef.current?.emit('spatial:keyboard', { text, key });
    }
  }

  function sendTypedPhrase(submitText) {
    const val = typeof submitText === 'string' ? submitText : kbLiveText;
    if (!val) return;
    sendKeyInput({ text: val });
    setKbLiveText('');
    flashMessage('Typed on PC');
  }

  function sendOsAction(action, label) {
    if (sendDirect({ t: 'a', action })) {
      flashMessage(label || `Done: ${action}`);
      return;
    }
    socketRef.current?.emit('spatial:os_action', { action }, (res) => {
      if (res?.ok) flashMessage(label || `Done: ${action}`);
      else flashMessage(res?.reason || 'Start the Laptop Helper on your PC first');
    });
  }

  function onPadPointerDown(e) {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const ptrs = activePointersRef.current;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (ptrs.size === 1) {
      gestureRef.current = {
        maxPointers: 1,
        moved: false,
        startTime: performance.now(),
        startX: e.clientX,
        startY: e.clientY,
        lastTwoY: e.clientY,
        scrollAccum: 0,
        twoFingerMoved: false
      };
    } else if (ptrs.size === 2) {
      const vals = Array.from(ptrs.values());
      gestureRef.current.maxPointers = 2;
      gestureRef.current.lastTwoY = (vals[0].y + vals[1].y) / 2;
      gestureRef.current.scrollAccum = 0;
      gestureRef.current.twoFingerMoved = false;
    }
  }

  function onPadPointerMove(e) {
    const ptrs = activePointersRef.current;
    const prev = ptrs.get(e.pointerId);
    if (!prev) return;
    if (!e.buttons && e.pointerType === 'mouse') return;

    const curX = e.clientX;
    const curY = e.clientY;
    const rawDx = curX - prev.x;
    const rawDy = curY - prev.y;
    ptrs.set(e.pointerId, { x: curX, y: curY });

    const g = gestureRef.current;

    if (ptrs.size >= 2) {
      const vals = Array.from(ptrs.values());
      const avgY = (vals[0].y + vals[1].y) / 2;
      const dyTwo = avgY - g.lastTwoY;
      g.lastTwoY = avgY;
      if (Math.abs(dyTwo) > 2.5) {
        g.twoFingerMoved = true;
        g.moved = true;
      }
      queueScrollDelta(dyTwo * -1.1);
      return;
    }

    // Prevent cursor jump after lifting 1 finger from a 2-finger gesture
    if (g.maxPointers > 1) return;

    if (Math.hypot(curX - g.startX, curY - g.startY) > 12) {
      g.moved = true;
    }

    const speed = Math.hypot(rawDx, rawDy);
    const curve = speed < 1.8 ? 0.65 : 1 + Math.min(1.4, (speed - 1.8) / 14);
    queueMouseDelta(rawDx * sensitivity * curve, rawDy * sensitivity * curve);
  }

  function onPadPointerUp(e) {
    const ptrs = activePointersRef.current;
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);

    if (ptrs.size === 0) {
      const g = gestureRef.current;
      const elapsed = performance.now() - g.startTime;
      if (e.type !== 'pointercancel') {
        if (g.maxPointers === 2 && !g.twoFingerMoved && elapsed < 360) {
          sendMouseClick('right');
        } else if (g.maxPointers === 1 && !g.moved && elapsed < 300) {
          sendMouseClick('left');
        }
      }
      g.maxPointers = 0;
    }
  }

  function onScrollDown(e) {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    scrollStateRef.current = { active: true, lastY: e.clientY };
  }

  function onScrollMove(e) {
    if (!scrollStateRef.current.active) return;
    const dy = (e.clientY - scrollStateRef.current.lastY) * -1.6;
    scrollStateRef.current.lastY = e.clientY;
    queueScrollDelta(dy);
  }

  function onScrollUp() {
    scrollStateRef.current.active = false;
  }

  function startPipDrag(e) {
    const rect = e.currentTarget.parentElement.getBoundingClientRect();
    pipDragRef.current = {
      active: true,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  }

  function movePipDrag(e) {
    if (!pipDragRef.current.active) return;
    const x = Math.max(6, Math.min(window.innerWidth - 180, e.clientX - pipDragRef.current.offsetX));
    const y = Math.max(48, Math.min(window.innerHeight - 160, e.clientY - pipDragRef.current.offsetY));
    setPipPos({ x, y });
  }

  function stopPipDrag() {
    pipDragRef.current.active = false;
  }

  if (!joinedCode) {
    return (
      <div className="min-h-screen app-bg flex items-center justify-center p-5 text-stone-900 dark:text-zinc-100">
        <div className="glass-panel rounded-2xl p-6 w-full max-w-sm space-y-5">
          <div className="flex items-center justify-between">
            <img
              src={theme === 'dark' ? '/brand/logo-dark.png?v=3' : '/brand/logo-light.png?v=3'}
              alt="OmniBridge"
              className="h-8 w-auto object-contain"
            />
            <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />
          </div>

          <div className="text-center space-y-1">
            <h2 className="text-xl font-semibold">Pair With Your Laptop</h2>
            <p className="text-xs text-stone-600 dark:text-zinc-400">
              Enter the 6-character code shown on your computer screen.
            </p>
          </div>

          {!connected && connectingSeconds >= 2 && (
            <div className="rounded-xl bg-amber-500/15 border border-amber-500/35 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              Waking cloud server ({connectingSeconds}s)...
            </div>
          )}

          <div className="space-y-2">
            <input
              type="text"
              maxLength={6}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="A1B2C3"
              className="w-full text-center font-mono text-2xl tracking-[0.25em] rounded-xl surface-well py-3 text-[#ea580c] dark:text-[#fb923c] placeholder:text-stone-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ea580c]"
            />
            {joinError && <p className="text-xs text-rose-600 dark:text-rose-400 text-center">{joinError}</p>}
          </div>

          <button
            onClick={() => joinRoom(codeInput)}
            disabled={!connected || codeInput.trim().length < 6}
            className="w-full py-3 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] disabled:opacity-40 text-white font-semibold text-sm cursor-pointer active:scale-[0.98] transition"
          >
            {connected ? 'Connect Phone Remote' : 'Connecting...'}
          </button>

          <button
            onClick={onSwitchToDesktop}
            className="w-full py-2 text-xs text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-200 hover:underline cursor-pointer"
          >
            Back to Computer Dashboard
          </button>
        </div>
      </div>
    );
  }

  const hostOnline = Boolean(snapshot.hostAgent?.connected);
  const desktopOnline = (snapshot.devices || []).some(
    (d) => d.role === 'desktop-hub' && d.online
  );
  const devicesPaired = connected && (desktopOnline || hostOnline || directActive);
  const activePreset = getCameraPreset(qualityId);

  return (
    <div className="h-[100dvh] overflow-hidden app-bg text-stone-900 dark:text-zinc-100 flex flex-col select-none">
      {/* Top Remote Bar (safe-area padded for iPhone & Android cutouts) */}
      <header className="px-4 pb-2.5 pt-[max(0.75rem,env(safe-area-inset-top))] border-b border-[#e5e3dc] dark:border-[#27272a] bg-white dark:bg-[#161618] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={theme === 'dark' ? '/brand/emblem-dark.png?v=3' : '/brand/emblem-light.png?v=3'}
            alt="OmniBridge"
            className="w-7 h-7 object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold flex items-center gap-1.5">
              <span>OmniBridge</span>
              <span className="font-mono text-[11px] text-[#ea580c] dark:text-[#fb923c] surface-well px-2 py-0.5 rounded">
                {joinedCode}
              </span>
              <button
                type="button"
                onClick={leaveRoom}
                title="Change room / Disconnect"
                className="p-1 rounded hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-500 hover:text-rose-500 cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
              </button>
            </div>
            <div
              className={`text-[11px] font-medium truncate ${
                hostOnline ? 'text-emerald-600 dark:text-emerald-400' : 'text-stone-500 dark:text-zinc-400'
              }`}
            >
              {hostOnline ? `Controlling: ${snapshot.hostAgent.name}` : 'Helper offline · Media & Files ready'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`text-[11px] font-semibold inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border ${
              devicesPaired
                ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/35 text-rose-700 dark:text-rose-300'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${devicesPaired ? 'bg-emerald-500' : 'bg-rose-500'}`}
            />
            {devicesPaired ? (directActive ? 'Direct' : rttMs != null ? `${rttMs}ms` : 'Connected') : 'Not Connected'}
          </span>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />
          <button
            onClick={onSwitchToDesktop}
            className="p-1.5 rounded-full glass-pill text-stone-700 dark:text-zinc-300 cursor-pointer"
            title="Switch to Computer View"
          >
            <Monitor className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {!hostOnline && (
        <button
          type="button"
          onClick={() => setHelperHelpOpen(true)}
          className="w-full bg-rose-500/10 hover:bg-rose-500/15 border-b border-rose-500/25 text-rose-700 dark:text-rose-300 text-[11px] text-center py-1.5 px-3 leading-snug cursor-pointer transition"
        >
          Waiting for <strong>OmniBridge Helper</strong> to connect on your PC —{' '}
          <span className="underline font-semibold">Tap for steps</span>
        </button>
      )}

      {helperHelpOpen && !hostOnline && (
        <div
          onClick={() => setHelperHelpOpen(false)}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel rounded-2xl max-w-sm w-full p-5 space-y-4 text-stone-900 dark:text-zinc-100"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">How to Connect OmniBridge Helper</h3>
                <p className="text-[11px] text-stone-500 dark:text-zinc-400 mt-0.5">
                  Required on your PC for Mouse, Keyboard, Slides &amp; Lock.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHelperHelpOpen(false)}
                className="p-1.5 rounded-lg glass-pill text-stone-500 dark:text-zinc-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-2 text-xs text-stone-700 dark:text-zinc-300 surface-well rounded-xl p-3.5">
              <li>
                1. On your Windows PC, click <strong>1. Start OmniBridge Helper</strong> (or{' '}
                <strong>Get Helper</strong>).
              </li>
              <li>
                2. Click <strong>Download OmniBridge-Helper-{joinedCode}.cmd</strong> and double-click the file.
              </li>
              <li>
                3. If Windows SmartScreen appears, choose <strong>More info → Run anyway</strong>. Once connected,
                all controls unlock automatically.
              </li>
            </ol>

            <div className="space-y-2">
              <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                Already working without Helper:
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setHelperHelpOpen(false);
                    selectTab('share');
                  }}
                  className="py-2.5 rounded-lg surface-well text-stone-800 dark:text-zinc-200 cursor-pointer"
                >
                  Open Files &amp; Clip
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHelperHelpOpen(false);
                    selectTab('camera');
                  }}
                  className="py-2.5 rounded-lg bg-[#ea580c] text-white cursor-pointer"
                >
                  Open Camera
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {hostOnline && snapshot.hostAgent?.telemetry?.interactiveDesktop === false && (
        <div className="bg-rose-500/20 border-b border-rose-500/40 text-rose-800 dark:text-rose-200 text-[11px] text-center py-1.5 px-3">
          Helper is in a restricted session — run the downloaded Helper on your desktop!
        </div>
      )}

      {actionFeedback && (
        <div className="bg-[#ea580c]/15 border-b border-[#ea580c]/30 text-[#c2410c] dark:text-[#fb923c] text-xs text-center py-1.5 font-medium">
          {actionFeedback}
        </div>
      )}

      {/* Main Controller Body */}
      <div className="flex-1 min-h-0 p-3 flex flex-col gap-3 max-w-md w-full mx-auto overflow-y-auto overscroll-contain">
        {activeTab === 'control' && (
          <>
            <div className="flex gap-2 flex-1 min-h-[190px]">
              <div
                onPointerDown={onPadPointerDown}
                onPointerMove={onPadPointerMove}
                onPointerUp={onPadPointerUp}
                onPointerCancel={onPadPointerUp}
                onLostPointerCapture={onPadPointerUp}
                onContextMenu={(e) => e.preventDefault()}
                style={{ touchAction: 'none' }}
                className="flex-1 rounded-xl glass-panel flex flex-col items-center justify-center p-4 active:border-orange-500"
              >
                <MousePointer2 className="w-7 h-7 text-[#ea580c] dark:text-[#fb923c] mb-2" />
                <div className="text-sm font-semibold">Touchpad</div>
                <div className="text-xs text-stone-500 dark:text-zinc-400 text-center mt-1">
                  Slide to move · Tap to click · 2-finger scroll or tap for right-click
                </div>
                <div className="text-[10px] mt-2 text-stone-400 dark:text-zinc-500">
                  {directActive ? 'Direct P2P Link Active' : 'Cloud Mode (Keep Laptop tab open for Direct Link)'}
                </div>
              </div>

              <div
                onPointerDown={onScrollDown}
                onPointerMove={onScrollMove}
                onPointerUp={onScrollUp}
                onPointerCancel={onScrollUp}
                onLostPointerCapture={onScrollUp}
                onContextMenu={(e) => e.preventDefault()}
                style={{ touchAction: 'none' }}
                className="w-12 rounded-xl glass-panel flex flex-col items-center justify-center text-[10px] font-semibold text-stone-500 dark:text-zinc-400 tracking-wider"
              >
                <span>▲</span>
                <span className="my-2 [writing-mode:vertical-rl]">SCROLL</span>
                <span>▼</span>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              <button
                onClick={() => sendMouseClick('left')}
                className="py-3 rounded-lg glass-panel active:bg-stone-100 dark:active:bg-zinc-800 text-[11px] font-semibold"
              >
                Left Click
              </button>
              <button
                onClick={() => sendMouseClick('double')}
                className="py-3 rounded-lg glass-panel active:bg-stone-100 dark:active:bg-zinc-800 text-[11px] font-semibold"
              >
                Double
              </button>
              <button
                onClick={() => toggleDrag()}
                className={`py-3 rounded-lg border text-[11px] font-semibold transition-colors ${
                  dragging
                    ? 'bg-[#ea580c] text-white border-[#ea580c]'
                    : 'glass-panel active:bg-stone-100 dark:active:bg-zinc-800'
                }`}
              >
                {dragging ? 'Drop' : 'Drag Hold'}
              </button>
              <button
                onClick={() => sendMouseClick('right')}
                className="py-3 rounded-lg glass-panel active:bg-stone-100 dark:active:bg-zinc-800 text-[11px] font-semibold"
              >
                Right Click
              </button>
            </div>

            {/* Collapsible Remote Keyboard & Shortcuts */}
            <div className="glass-panel rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setKbOpen((v) => !v)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-stone-800 dark:text-zinc-100 cursor-pointer"
                >
                  <Keyboard className="w-4 h-4 text-stone-500 dark:text-zinc-400" />
                  Remote Keyboard
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded surface-well text-stone-600 dark:text-zinc-300">
                    {kbOpen ? 'Hide' : 'Shortcuts'}
                  </span>
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => sendKeyInput({ key: 'backspace' })}
                    className="px-2 py-1 rounded-md surface-well text-[10px] font-semibold"
                    title="Backspace"
                  >
                    ⌫
                  </button>
                  <button
                    type="button"
                    onClick={() => sendKeyInput({ key: 'enter' })}
                    className="px-2 py-1 rounded-md bg-[#171614] dark:bg-zinc-100 text-white dark:text-zinc-950 text-[10px] font-semibold"
                    title="Enter"
                  >
                    ↵ Enter
                  </button>
                </div>
              </div>

              {kbOpen && (
                <div className="space-y-2 pt-1 select-text">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={kbLiveText}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      onChange={(e) => setKbLiveText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (kbLiveText.trim().length > 0) {
                            sendTypedPhrase(kbLiveText);
                          }
                          sendKeyInput({ key: 'enter' });
                        } else if (e.key === 'Backspace' && kbLiveText === '') {
                          sendKeyInput({ key: 'backspace' });
                        }
                      }}
                      placeholder="Type text for PC (Enter sends)..."
                      className="flex-1 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => sendTypedPhrase()}
                      className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shrink-0"
                    >
                      Type
                    </button>
                  </div>

                  <div className="grid grid-cols-5 gap-1 text-[10px] font-semibold">
                    {[
                      { label: '⌫ Back', key: 'backspace' },
                      { label: 'Space', key: 'space' },
                      { label: 'Tab', key: 'tab' },
                      { label: 'Esc', key: 'esc' },
                      { label: '↵ Enter', key: 'enter' }
                    ].map((btn) => (
                      <button
                        key={btn.key}
                        type="button"
                        onClick={() => sendKeyInput({ key: btn.key })}
                        className="py-2 rounded-lg bg-slate-100 dark:bg-slate-900 active:bg-amber-500/20 border border-slate-300 dark:border-slate-700"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-4 gap-1 text-[10px] font-semibold">
                    {[
                      { label: '←', key: 'left' },
                      { label: '↑', key: 'up' },
                      { label: '↓', key: 'down' },
                      { label: '→', key: 'right' },
                      { label: 'Ctrl+A', key: 'select_all' },
                      { label: 'Ctrl+C', key: 'copy' },
                      { label: 'Ctrl+V', key: 'paste' },
                      { label: 'Alt+Tab', key: 'switch_app' }
                    ].map((btn) => (
                      <button
                        key={btn.key}
                        type="button"
                        onClick={() => sendKeyInput({ key: btn.key })}
                        className="py-1.5 rounded-lg bg-slate-100/80 dark:bg-slate-900/80 active:bg-amber-500/20 border border-slate-300 dark:border-slate-700"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="glass-panel rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Compass className="w-4 h-4 text-stone-500 dark:text-zinc-400" />
                  Air-Mouse
                </div>
                <div className="flex items-center gap-2">
                  {gyroReady && window.isSecureContext && (
                    <button
                      type="button"
                      onClick={() => setAimLocked((v) => !v)}
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border cursor-pointer ${
                        aimLocked
                          ? 'bg-[#ea580c] border-[#ea580c] text-white'
                          : 'glass-pill text-stone-600 dark:text-zinc-300'
                      }`}
                    >
                      {aimLocked ? 'Aim Lock ON' : 'Aim Lock'}
                    </button>
                  )}
                  <button
                    onClick={() => gyroFilterRef.current.reset()}
                    className="text-[11px] text-stone-500 dark:text-zinc-400 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Center
                  </button>
                </div>
              </div>

              {!window.isSecureContext ? (
                <div className="text-[11px] text-stone-600 dark:text-zinc-400 surface-well rounded-lg p-2.5">
                  Touchpad works now; HTTPS is required for phone motion sensors.
                </div>
              ) : !gyroReady ? (
                <button
                  onClick={requestIosMotionPermission}
                  className="w-full py-2.5 rounded-lg bg-[#ea580c] hover:bg-[#c2410c] text-white text-xs font-semibold"
                >
                  Tap to Allow Motion Control
                </button>
              ) : (
                <>
                  <button
                    onPointerDown={(e) => {
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {}
                      setClutchActive(true);
                    }}
                    onPointerUp={() => setClutchActive(false)}
                    onPointerCancel={() => setClutchActive(false)}
                    onLostPointerCapture={() => setClutchActive(false)}
                    onContextMenu={(e) => e.preventDefault()}
                    style={{ touchAction: 'none' }}
                    className={`w-full py-3.5 rounded-lg font-semibold text-xs transition border ${
                      clutchActive || aimLocked
                        ? 'bg-[#ea580c] text-white border-[#ea580c]'
                        : 'surface-well text-stone-800 dark:text-zinc-200'
                    }`}
                  >
                    {clutchActive || aimLocked ? 'Aiming — Wave Phone to Move Cursor' : 'Hold & Wave Phone to Move Mouse'}
                  </button>
                  <div className="flex items-center justify-between text-[11px] text-stone-600 dark:text-zinc-400 gap-3">
                    <span>Air Speed</span>
                    <input
                      type="range"
                      min="8"
                      max="36"
                      value={gyroSensitivity}
                      onChange={(e) => setGyroSensitivity(Number(e.target.value))}
                      className="flex-1 accent-[#ea580c]"
                    />
                    <span className="font-mono w-6 text-right">{gyroSensitivity}</span>
                  </div>
                </>
              )}

              <div className="flex items-center justify-between text-[11px] text-stone-600 dark:text-zinc-400 gap-3">
                <span>Touch Speed</span>
                <input
                  type="range"
                  min="1"
                  max="4.5"
                  step="0.2"
                  value={sensitivity}
                  onChange={(e) => setSensitivity(Number(e.target.value))}
                  className="flex-1 accent-[#ea580c]"
                />
                <span className="font-mono w-6 text-right">{sensitivity}x</span>
              </div>
            </div>
          </>
        )}

        {activeTab === 'deck' && (
          <div className="space-y-3 flex-1">
            <div className="glass-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="card-icon-badge">
                  <Presentation className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                    Presentation Slide Remote
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                    PowerPoint, Google Slides &amp; PDFs
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => sendOsAction('slide_prev', 'Previous Slide')}
                  className="py-6 rounded-xl surface-well active:scale-[0.98] hover:border-stone-300 dark:hover:border-zinc-700 flex flex-col items-center gap-1.5 text-xs font-semibold text-stone-800 dark:text-zinc-100 transition cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5 text-stone-600 dark:text-zinc-300" />
                  PREVIOUS
                </button>
                <button
                  onClick={() => sendOsAction('slide_next', 'Next Slide')}
                  className="py-6 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] active:scale-[0.98] text-white flex flex-col items-center gap-1.5 text-xs font-semibold shadow-xs transition cursor-pointer"
                >
                  <ArrowRight className="w-5 h-5" />
                  NEXT SLIDE
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  onClick={() => sendOsAction('slide_start', 'Started Slideshow')}
                  className="py-2.5 rounded-lg surface-well active:scale-[0.98] font-medium text-stone-800 dark:text-zinc-200 transition cursor-pointer"
                >
                  Start Show (F5)
                </button>
                <button
                  onClick={() => sendOsAction('slide_exit', 'Exited Slideshow')}
                  className="py-2.5 rounded-lg surface-well active:scale-[0.98] font-medium text-stone-800 dark:text-zinc-200 transition cursor-pointer"
                >
                  Exit Show (ESC)
                </button>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="card-icon-badge">
                  <Volume2 className="w-4 h-4" />
                </span>
                <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                  Sound &amp; Video Controls
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 text-xs">
                <button
                  onClick={() => sendOsAction('vol_down', 'Volume Down')}
                  className="py-3 rounded-xl surface-well active:scale-[0.98] font-semibold text-stone-800 dark:text-zinc-200 transition cursor-pointer"
                >
                  Vol -
                </button>
                <button
                  onClick={() => sendOsAction('play_pause', 'Play / Pause')}
                  className="py-3 rounded-xl surface-well active:scale-[0.98] flex items-center justify-center text-emerald-600 dark:text-emerald-400 transition cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                </button>
                <button
                  onClick={() => sendOsAction('vol_mute', 'Mute Toggled')}
                  className="py-3 rounded-xl surface-well active:scale-[0.98] flex items-center justify-center text-[#ea580c] dark:text-[#fb923c] transition cursor-pointer"
                >
                  <VolumeX className="w-4 h-4" />
                </button>
                <button
                  onClick={() => sendOsAction('vol_up', 'Volume Up')}
                  className="py-3 rounded-xl surface-well active:scale-[0.98] font-semibold text-stone-800 dark:text-zinc-200 transition cursor-pointer"
                >
                  Vol +
                </button>
              </div>
            </div>

            <div className="glass-panel rounded-2xl border-rose-500/35 bg-rose-500/8 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                <ShieldAlert className="w-4 h-4" />
                Privacy Screen Lock
              </div>
              <button
                onClick={() => sendOsAction('lock', 'Laptop Locked!')}
                className="w-full py-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white font-semibold text-xs inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                LOCK MY LAPTOP NOW
              </button>
            </div>
          </div>
        )}

        {activeTab === 'share' && (
          <div className="space-y-3 flex-1">
            <FileDropCard
              onSendFile={sendFile}
              onSendFiles={sendFiles}
              queueCount={queueCount}
              transferState={transferState}
              receivedFiles={receivedFiles}
              sentFiles={sentFiles}
              errorMsg={errorMsg}
              directionLabel="Phone ↔ PC"
              compact
            />

            <div className="glass-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="card-icon-badge">
                    <Clipboard className="w-4 h-4" />
                  </span>
                  <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                    Shared Clipboard (Phone ↔ PC)
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="rounded-xl surface-well p-3 text-xs font-mono min-h-[56px] break-words text-stone-800 dark:text-zinc-200">
                  {snapshot.clipboard?.text || 'Nothing sent from laptop yet.'}
                </div>
                <button
                  onClick={() => {
                    if (!snapshot.clipboard?.text) return;
                    navigator.clipboard.writeText(snapshot.clipboard.text);
                    setCopiedClip(true);
                    setTimeout(() => setCopiedClip(false), 1800);
                  }}
                  disabled={!snapshot.clipboard?.text}
                  className="w-full py-2.5 rounded-lg bg-[#171614] hover:bg-stone-800 dark:bg-zinc-100 dark:hover:bg-white disabled:opacity-40 text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  {copiedClip ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedClip ? 'Copied to Phone!' : 'Copy to Phone Clipboard'}
                </button>
              </div>

              <div className="space-y-2 pt-2 border-t border-stone-200 dark:border-zinc-800">
                <textarea
                  rows={3}
                  value={clipDraft}
                  onChange={(e) => setClipDraft(e.target.value)}
                  placeholder="Paste any link or note to send to laptop..."
                  className="w-full rounded-lg surface-well p-2.5 text-xs text-stone-900 dark:text-zinc-100 placeholder:text-stone-400 focus:outline-none focus:border-[#ea580c] select-text"
                />
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const txt = await navigator.clipboard.readText();
                        if (txt) {
                          setClipDraft(txt);
                        } else {
                          flashMessage('Clipboard is empty');
                        }
                      } catch {
                        flashMessage('Tap input and paste manually');
                      }
                    }}
                    className="py-2.5 rounded-lg glass-pill text-stone-700 dark:text-zinc-200 font-semibold text-xs inline-flex items-center justify-center gap-1 active:scale-[0.98] transition cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Paste
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!clipDraft.trim()) return;
                      socketRef.current?.emit('clipboard:push', { text: clipDraft.trim() }, (res) => {
                        if (res?.ok) {
                          flashMessage('Sent to PC clipboard');
                          setClipDraft('');
                        } else {
                          flashMessage(res?.error || 'Could not send clipboard');
                        }
                      });
                    }}
                    className="col-span-2 py-2.5 rounded-lg bg-[#ea580c] hover:bg-[#c2410c] active:scale-[0.98] text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send to PC Clipboard
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'camera' && (
          <div className="glass-panel rounded-2xl p-4 space-y-3.5 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="card-icon-badge">
                  <Video className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                    Wireless Camera Broadcast
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                    Front &amp; Back · 144p–4K
                  </div>
                </div>
              </div>
              <span
                className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                  camStreaming
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                    : 'surface-well text-stone-600 dark:text-zinc-400'
                }`}
              >
                {camStreaming ? (facingMode === 'environment' ? 'Back Live' : 'Front Live') : 'Off'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-stone-600 dark:text-zinc-400 font-medium">Quality (144p–4K):</span>
              <select
                value={qualityId}
                onChange={(e) => changeQuality(e.target.value)}
                className="rounded-lg surface-well px-2.5 py-1.5 text-xs font-medium text-stone-900 dark:text-zinc-100 focus:outline-none focus:border-[#ea580c]"
              >
                {CAMERA_QUALITY_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} ({p.width}×{p.height} · {p.tag})
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl overflow-hidden bg-zinc-950 aspect-video border border-stone-200 dark:border-zinc-800 flex items-center justify-center">
              <video
                ref={localVideoRef}
                playsInline
                autoPlay
                muted
                className={`w-full h-full object-cover ${localStream ? 'block' : 'hidden'}`}
              />
              {!localStream && (
                <div className="text-center text-xs text-zinc-400 space-y-1.5 px-4">
                  <VideoOff className="w-6 h-6 mx-auto text-zinc-500" />
                  <div>Pick 144p to 4K above &amp; tap Start</div>
                </div>
              )}
            </div>

            <div className="rounded-xl surface-well px-3 py-2 text-[11px] space-y-1">
              <div className="flex items-center justify-between font-medium text-stone-700 dark:text-zinc-300">
                <span className="inline-flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 text-[#ea580c] dark:text-[#fb923c]" />
                  {camStreaming && streamMeta?.width
                    ? `${streamMeta.width}×${streamMeta.height} (${streamMeta.tier}) · ${streamMeta.fps} FPS`
                    : `Preset: ${activePreset.width}×${activePreset.height} (${activePreset.label})`}
                </span>
                <span className="font-mono text-[#ea580c] dark:text-[#fb923c]">
                  {activePreset.bitrateLabel}
                </span>
              </div>
              <div className="text-[10px] text-stone-500 dark:text-zinc-400 flex items-center justify-between">
                <span>
                  Mode: {camTransport === 'relay' ? 'Relay Fallback' : 'WebRTC Direct'}
                </span>
                {camStreaming && camTransport !== 'relay' && (
                  <button
                    onClick={forceRelayMode}
                    className="text-[#ea580c] dark:text-[#fb923c] font-semibold underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Radio className="w-3 h-3" /> Use Relay Mode
                  </button>
                )}
              </div>
            </div>

            {cameraError && (
              <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2.5">
                {cameraError}
              </div>
            )}

            {!camStreaming ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => startCamera('environment', qualityId)}
                  className="py-3.5 px-3 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] active:scale-[0.98] text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  Start Back Cam
                </button>
                <button
                  onClick={() => startCamera('user', qualityId)}
                  className="py-3.5 px-3 rounded-xl bg-[#171614] hover:bg-stone-800 dark:bg-zinc-100 dark:hover:bg-white active:scale-[0.98] text-white dark:text-zinc-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Video className="w-4 h-4" />
                  Start Front Cam
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={flipCamera}
                  className="py-3 rounded-xl surface-well active:scale-[0.98] font-semibold text-[11px] inline-flex items-center justify-center gap-1 text-stone-800 dark:text-zinc-200 transition cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Flip
                </button>
                <button
                  onClick={() => setMiniPipOpen((v) => !v)}
                  className="py-3 rounded-xl bg-[#171614] dark:bg-zinc-100 active:scale-[0.98] text-white dark:text-zinc-950 font-semibold text-[11px] inline-flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <PictureInPicture2 className="w-3.5 h-3.5" />
                  {miniPipOpen ? 'Close PiP' : 'Float PiP'}
                </button>
                <button
                  onClick={stopCamera}
                  className="py-3 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white font-semibold text-[11px] inline-flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <VideoOff className="w-3.5 h-3.5" />
                  Stop
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Draggable Floating Mini-PiP Window on Phone (Works across all tabs & mobile browsers!) */}
      {miniPipOpen && localStream && (
        <div
          style={
            pipPos.x !== null
              ? { left: `${pipPos.x}px`, top: `${pipPos.y}px` }
              : { right: '12px', bottom: '84px' }
          }
          className="fixed z-50 w-44 rounded-2xl overflow-hidden shadow-2xl border-2 border-[#ea580c] bg-zinc-950"
        >
          <div
            onPointerDown={startPipDrag}
            onPointerMove={movePipDrag}
            onPointerUp={stopPipDrag}
            onPointerCancel={stopPipDrag}
            style={{ touchAction: 'none' }}
            className="px-2.5 py-1 bg-zinc-900 flex items-center justify-between text-[10px] text-zinc-200 cursor-grab active:cursor-grabbing"
          >
            <span className="font-semibold flex items-center gap-1">
              <Move className="w-3 h-3 text-[#fb923c]" />
              PiP · {activePreset.label}
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setMiniPipOpen(false);
              }}
              className="p-0.5"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          <div className="aspect-video bg-black">
            <video ref={miniPipVideoRef} playsInline autoPlay muted className="w-full h-full object-cover" />
          </div>
        </div>
      )}

      {/* Bottom Tab Navigation (safe-area padded for iPhone home indicator) */}
      <nav className="border-t border-[#e5e3dc] dark:border-[#27272a] bg-white dark:bg-[#161618] grid grid-cols-4 text-[10px] font-semibold pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {[
          { id: 'control', icon: MousePointer2, label: 'Mouse' },
          { id: 'deck', icon: Presentation, label: 'Slides/Lock' },
          { id: 'share', icon: FileUp, label: 'Files/Clip' },
          { id: 'camera', icon: Video, label: 'Camera' }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => selectTab(tab.id)}
              className={`relative py-3 flex flex-col items-center gap-1 transition cursor-pointer ${
                active ? 'text-[#ea580c] dark:text-[#fb923c]' : 'text-stone-500 dark:text-zinc-400'
              }`}
            >
              {active && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[#ea580c] dark:bg-[#fb923c]" />
              )}
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
