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
  Lock,
  Monitor,
  MousePointer2,
  Play,
  Presentation,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wifi
} from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle';
import { FileDropCard } from '../components/FileDropCard';
import { useFileTeleport } from '../hooks/useFileTeleport';
import { useContinuityCamera } from '../hooks/useContinuityCamera';
import { detectDeviceProfile, getOrCreateDeviceId } from '../utils/capabilities';
import { GyroCursorFilter } from '../utils/gyroMath';

export function MobileRemote({
  initialCode,
  socketRef,
  connected,
  rttMs,
  snapshot,
  theme,
  onToggleTheme,
  onSwitchToDesktop
}) {
  const [profile] = useState(() => detectDeviceProfile());
  const [codeInput, setCodeInput] = useState(initialCode || '');
  const [joinedCode, setJoinedCode] = useState('');
  const [joinError, setJoinError] = useState('');
  const [activeTab, setActiveTab] = useState('control');
  const [sensitivity, setSensitivity] = useState(2.2);
  const [gyroSensitivity, setGyroSensitivity] = useState(19);
  const [gyroReady, setGyroReady] = useState(
    () => profile.capabilities.gyroAirMouse && !profile.capabilities.gyroNeedsPermissionTap
  );
  const [clutchActive, setClutchActive] = useState(false);
  const [clipDraft, setClipDraft] = useState('');
  const [copiedClip, setCopiedClip] = useState(false);
  const [actionFeedback, setActionFeedback] = useState('');

  const { sendFile, transferState, receivedFiles, sentFiles, errorMsg } = useFileTeleport(
    socketRef,
    connected
  );
  const {
    streaming: camStreaming,
    facingMode,
    cameraError,
    localStream,
    startCamera,
    stopCamera,
    flipCamera
  } = useContinuityCamera(socketRef, connected, 'sender');

  const touchStateRef = useRef({ lastX: 0, lastY: 0, startX: 0, startY: 0, startTime: 0, moved: false });
  const scrollStateRef = useRef({ lastY: 0 });
  const gyroFilterRef = useRef(new GyroCursorFilter({ sensitivity: 19 }));
  const clutchRef = useRef(false);
  const localVideoRef = useRef(null);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream || null;
      if (localStream) localVideoRef.current.play().catch(() => {});
    }
  }, [localStream, activeTab]);

  useEffect(() => {
    gyroFilterRef.current.setSensitivity(gyroSensitivity);
  }, [gyroSensitivity]);

  useEffect(() => {
    clutchRef.current = clutchActive;
    if (clutchActive) {
      gyroFilterRef.current.reset();
    }
  }, [clutchActive]);

  // Periodically emit battery & connection telemetry from mobile phone when supported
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
          setJoinError('');
        } else {
          setJoinError(res?.error || 'Could not pair with that code. Check and try again.');
        }
      }
    );
  }

  // Re-join room automatically on initial connect AND after iOS/Android sleep/wake socket reconnects
  useEffect(() => {
    const activeCode = joinedCode || initialCode;
    if (connected && activeCode) {
      joinRoom(activeCode);
    }
  }, [connected, initialCode]);

  useEffect(() => {
    if (!gyroReady || !joinedCode) return;

    function onOrientation(ev) {
      const socket = socketRef.current;
      if (!socket || !socket.connected) return;
      const alpha = ev.alpha ?? 0;
      const beta = ev.beta ?? 0;
      const gamma = ev.gamma ?? 0;

      socket.emit('spatial:gyro_pose', {
        alpha,
        beta,
        gamma,
        clutchActive: clutchRef.current
      });

      if (clutchRef.current) {
        const { dx, dy } = gyroFilterRef.current.process(alpha, beta);
        if (dx !== 0 || dy !== 0) {
          socket.emit('spatial:mouse_move', { dx, dy });
        }
      }
    }

    window.addEventListener('deviceorientation', onOrientation);
    return () => window.removeEventListener('deviceorientation', onOrientation);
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

  function flashMessage(msg) {
    setActionFeedback(msg);
    setTimeout(() => setActionFeedback(''), 2000);
  }

  function sendOsAction(action, label) {
    socketRef.current?.emit('spatial:os_action', { action }, (res) => {
      if (res?.ok) flashMessage(label || `Done: ${action}`);
      else flashMessage(res?.reason || 'Start the Laptop Helper on your PC first');
    });
  }

  function onPadPointerDown(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    touchStateRef.current = {
      lastX: e.clientX,
      lastY: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      moved: false
    };
  }

  function onPadPointerMove(e) {
    if (!e.buttons && e.pointerType === 'mouse') return;
    const st = touchStateRef.current;
    const rawDx = e.clientX - st.lastX;
    const rawDy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;

    if (Math.hypot(e.clientX - st.startX, e.clientY - st.startY) > 5) {
      st.moved = true;
    }

    const dx = Math.round(rawDx * sensitivity);
    const dy = Math.round(rawDy * sensitivity);
    if (dx !== 0 || dy !== 0) {
      socketRef.current?.emit('spatial:mouse_move', { dx, dy });
    }
  }

  function onPadPointerUp() {
    const st = touchStateRef.current;
    const elapsed = performance.now() - st.startTime;
    if (!st.moved && elapsed < 220) {
      socketRef.current?.emit('spatial:mouse_click', { button: 'left' });
    }
  }

  function onScrollDown(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    scrollStateRef.current.lastY = e.clientY;
  }

  function onScrollMove(e) {
    const dy = (e.clientY - scrollStateRef.current.lastY) * -2.2;
    scrollStateRef.current.lastY = e.clientY;
    const step = Math.round(dy);
    if (step !== 0) {
      socketRef.current?.emit('spatial:mouse_scroll', { dy: step });
    }
  }

  if (!joinedCode) {
    return (
      <div className="min-h-screen app-bg flex items-center justify-center p-5 text-slate-900 dark:text-slate-100">
        <div className="glass-panel rounded-3xl p-6 w-full max-w-sm space-y-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
              OmniBridge Remote
            </span>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />
          </div>

          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold">Connect to Your Laptop</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Enter the 6-digit code shown on your computer screen.
            </p>
          </div>

          <div className="space-y-2">
            <input
              type="text"
              maxLength={6}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="e.g. A1B2C3"
              className="w-full text-center font-mono text-2xl tracking-[0.25em] rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 py-3 text-cyan-700 dark:text-cyan-300 focus:outline-none focus:border-cyan-500"
            />
            {joinError && <p className="text-xs text-rose-600 dark:text-rose-400 text-center">{joinError}</p>}
          </div>

          <button
            onClick={() => joinRoom(codeInput)}
            disabled={!connected || codeInput.trim().length < 6}
            className="w-full py-3 rounded-2xl bg-cyan-600 hover:bg-cyan-500 dark:bg-cyan-500 dark:hover:bg-cyan-400 disabled:opacity-40 text-white dark:text-slate-950 font-bold text-sm cursor-pointer"
          >
            {connected ? 'Connect Phone Remote' : 'Connecting...'}
          </button>

          <button
            onClick={onSwitchToDesktop}
            className="w-full py-2 text-xs text-slate-600 dark:text-slate-400 hover:underline cursor-pointer"
          >
            Back to Computer Dashboard
          </button>
        </div>
      </div>
    );
  }

  const hostOnline = snapshot.hostAgent?.connected;

  return (
    <div className="min-h-screen app-bg text-slate-900 dark:text-slate-100 flex flex-col select-none">
      {/* Top Remote Bar (safe-area padded for iPhone notch / Dynamic Island) */}
      <header className="px-4 pb-2.5 pt-[max(0.75rem,env(safe-area-inset-top))] border-b border-slate-200 dark:border-slate-800/90 bg-white/90 dark:bg-slate-900/90 backdrop-blur flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold flex items-center gap-2">
            OmniBridge
            <span className="font-mono text-[11px] text-cyan-700 dark:text-cyan-300 bg-cyan-500/15 px-2 py-0.5 rounded">
              {joinedCode}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {hostOnline ? `Controlling: ${snapshot.hostAgent.name}` : 'Helper not started on laptop yet'}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 bg-emerald-500/10 px-2 py-0.5 rounded-full">
            <Wifi className="w-3 h-3" />
            {rttMs != null ? `${rttMs}ms` : '--'}
          </span>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />
          <button
            onClick={onSwitchToDesktop}
            className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
            title="Switch to Computer View"
          >
            <Monitor className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {!hostOnline && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 text-amber-800 dark:text-amber-200 text-[11px] text-center py-1.5 px-3">
          Tip: Double-click <strong>Start-Laptop-Helper.cmd</strong> on your Windows PC for mouse &amp; screen lock.
        </div>
      )}

      {hostOnline && snapshot.hostAgent?.telemetry?.interactiveDesktop === false && (
        <div className="bg-rose-500/20 border-b border-rose-500/40 text-rose-800 dark:text-rose-200 text-[11px] text-center py-1.5 px-3">
          Helper is running in a restricted background session — close it and double-click <strong>Start-Laptop-Helper.cmd</strong> on your desktop!
        </div>
      )}

      {actionFeedback && (
        <div className="bg-cyan-500/20 border-b border-cyan-500/30 text-cyan-800 dark:text-cyan-200 text-xs text-center py-1.5 font-medium">
          {actionFeedback}
        </div>
      )}

      {/* Main Controller Body */}
      <div className="flex-1 p-3 flex flex-col gap-3 max-w-md w-full mx-auto overflow-y-auto">
        {activeTab === 'control' && (
          <>
            <div className="flex gap-2 flex-1 min-h-[240px]">
              <div
                onPointerDown={onPadPointerDown}
                onPointerMove={onPadPointerMove}
                onPointerUp={onPadPointerUp}
                style={{ touchAction: 'none' }}
                className="flex-1 rounded-2xl glass-panel border-2 border-cyan-500/30 flex flex-col items-center justify-center p-4 active:border-cyan-500"
              >
                <MousePointer2 className="w-8 h-8 text-cyan-600 dark:text-cyan-400/80 mb-2" />
                <div className="text-sm font-bold">Touchpad</div>
                <div className="text-xs text-slate-600 dark:text-slate-400 text-center mt-1">
                  Slide finger to move cursor · Tap once to click
                </div>
              </div>

              <div
                onPointerDown={onScrollDown}
                onPointerMove={onScrollMove}
                style={{ touchAction: 'none' }}
                className="w-12 rounded-2xl bg-white/90 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 flex flex-col items-center justify-center text-[10px] font-semibold text-slate-500 dark:text-slate-400 tracking-wider"
              >
                <span>▲</span>
                <span className="my-2 [writing-mode:vertical-rl]">SCROLL</span>
                <span>▼</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => socketRef.current?.emit('spatial:mouse_click', { button: 'left' })}
                className="py-3 rounded-xl bg-white dark:bg-slate-900 active:bg-cyan-500/20 border border-slate-300 dark:border-slate-700 text-xs font-semibold shadow-sm"
              >
                Left Click
              </button>
              <button
                onClick={() => socketRef.current?.emit('spatial:mouse_click', { button: 'double' })}
                className="py-3 rounded-xl bg-white dark:bg-slate-900 active:bg-cyan-500/20 border border-slate-300 dark:border-slate-700 text-xs font-semibold shadow-sm"
              >
                Double Click
              </button>
              <button
                onClick={() => socketRef.current?.emit('spatial:mouse_click', { button: 'right' })}
                className="py-3 rounded-xl bg-white dark:bg-slate-900 active:bg-cyan-500/20 border border-slate-300 dark:border-slate-700 text-xs font-semibold shadow-sm"
              >
                Right Click
              </button>
            </div>

            <div className="glass-panel rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Compass className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                  Air-Mouse (Wave Phone to Point)
                </div>
                <button
                  onClick={() => gyroFilterRef.current.reset()}
                  className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Center
                </button>
              </div>

              {!window.isSecureContext ? (
                <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5">
                  Touchpad works now! Open over HTTPS (like Render) to unlock Air-Mouse motion.
                </div>
              ) : !gyroReady ? (
                <button
                  onClick={requestIosMotionPermission}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
                >
                  Tap to Allow Motion Control
                </button>
              ) : (
                <>
                  <button
                    onPointerDown={() => setClutchActive(true)}
                    onPointerUp={() => setClutchActive(false)}
                    onPointerCancel={() => setClutchActive(false)}
                    onPointerLeave={() => setClutchActive(false)}
                    style={{ touchAction: 'none' }}
                    className={`w-full py-4 rounded-xl font-bold text-xs sm:text-sm transition-all border ${
                      clutchActive
                        ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-[0_0_25px_rgba(34,211,238,0.45)]'
                        : 'bg-slate-100 dark:bg-slate-900 text-cyan-700 dark:text-cyan-300 border-cyan-500/40'
                    }`}
                  >
                    {clutchActive ? 'AIMING NOW — MOVE PHONE IN AIR' : 'HOLD & WAVE PHONE TO MOVE MOUSE'}
                  </button>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 gap-3">
                    <span>Air Speed</span>
                    <input
                      type="range"
                      min="8"
                      max="36"
                      value={gyroSensitivity}
                      onChange={(e) => setGyroSensitivity(Number(e.target.value))}
                      className="flex-1 accent-cyan-500"
                    />
                    <span className="font-mono w-6 text-right">{gyroSensitivity}</span>
                  </div>
                </>
              )}

              <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 gap-3">
                <span>Touch Speed</span>
                <input
                  type="range"
                  min="1"
                  max="4.5"
                  step="0.2"
                  value={sensitivity}
                  onChange={(e) => setSensitivity(Number(e.target.value))}
                  className="flex-1 accent-indigo-500"
                />
                <span className="font-mono w-6 text-right">{sensitivity}x</span>
              </div>
            </div>
          </>
        )}

        {activeTab === 'deck' && (
          <div className="space-y-3 flex-1">
            <div className="glass-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-cyan-700 dark:text-cyan-300">
                <Presentation className="w-4 h-4" />
                Presentation Slide Remote
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => sendOsAction('slide_prev', 'Previous Slide')}
                  className="py-7 rounded-2xl bg-slate-100 dark:bg-slate-900 active:bg-slate-200 dark:active:bg-slate-800 border border-slate-300 dark:border-slate-700 flex flex-col items-center gap-1.5 text-sm font-bold"
                >
                  <ArrowLeft className="w-6 h-6 text-cyan-600 dark:text-cyan-400" />
                  PREVIOUS
                </button>
                <button
                  onClick={() => sendOsAction('slide_next', 'Next Slide')}
                  className="py-7 rounded-2xl bg-cyan-500/15 active:bg-cyan-500/30 border border-cyan-500/40 flex flex-col items-center gap-1.5 text-sm font-bold text-cyan-800 dark:text-cyan-200"
                >
                  <ArrowRight className="w-6 h-6 text-cyan-600 dark:text-cyan-300" />
                  NEXT SLIDE
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  onClick={() => sendOsAction('slide_start', 'Started Slideshow')}
                  className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Start Show (F5)
                </button>
                <button
                  onClick={() => sendOsAction('slide_exit', 'Exited Slideshow')}
                  className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Exit Show (ESC)
                </button>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                <Volume2 className="w-4 h-4" />
                Sound &amp; Video Controls
              </div>
              <div className="grid grid-cols-4 gap-2 text-xs">
                <button
                  onClick={() => sendOsAction('vol_down', 'Volume Down')}
                  className="py-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Vol -
                </button>
                <button
                  onClick={() => sendOsAction('play_pause', 'Play / Pause')}
                  className="py-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 flex items-center justify-center"
                >
                  <Play className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                </button>
                <button
                  onClick={() => sendOsAction('vol_mute', 'Mute Toggled')}
                  className="py-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 flex items-center justify-center"
                >
                  <VolumeX className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                </button>
                <button
                  onClick={() => sendOsAction('vol_up', 'Volume Up')}
                  className="py-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Vol +
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-rose-500/10 border border-rose-500/35 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                <ShieldAlert className="w-4 h-4" />
                Privacy Screen Lock
              </div>
              <button
                onClick={() => sendOsAction('lock', 'Laptop Locked!')}
                className="w-full py-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm inline-flex items-center justify-center gap-2"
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
              transferState={transferState}
              receivedFiles={receivedFiles}
              sentFiles={sentFiles}
              errorMsg={errorMsg}
              compact
            />

            <div className="glass-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                <Clipboard className="w-4 h-4" />
                Shared Clipboard
              </div>

              <div className="space-y-2">
                <div className="rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 text-xs font-mono min-h-[56px] break-words">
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
                  className="w-full py-2.5 rounded-xl bg-indigo-600 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  {copiedClip ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedClip ? 'Copied to Phone!' : 'Copy to Phone Clipboard'}
                </button>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <textarea
                  rows={3}
                  value={clipDraft}
                  onChange={(e) => setClipDraft(e.target.value)}
                  placeholder="Paste any link or note to send to laptop..."
                  className="w-full rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 p-2.5 text-xs focus:outline-none focus:border-cyan-500"
                />
                <button
                  onClick={() => {
                    if (!clipDraft.trim()) return;
                    socketRef.current?.emit('clipboard:push', { text: clipDraft.trim() }, () => {
                      flashMessage('Sent to Laptop!');
                      setClipDraft('');
                    });
                  }}
                  className="w-full py-2.5 rounded-xl bg-cyan-600 dark:bg-cyan-500 text-white dark:text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send Text to Laptop
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'camera' && (
          <div className="glass-panel rounded-2xl p-4 space-y-4 flex-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                <Video className="w-4 h-4" />
                Wireless Phone Camera
              </div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {camStreaming ? (facingMode === 'environment' ? 'Back Cam Live' : 'Front Cam Live') : 'Off'}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">
              Use your phone as a wireless webcam or document scanner straight onto your computer screen.
            </p>

            <div className="rounded-xl overflow-hidden bg-slate-900 aspect-video border border-slate-300 dark:border-slate-800 flex items-center justify-center">
              <video
                ref={localVideoRef}
                playsInline
                autoPlay
                muted
                className={`w-full h-full object-cover ${localStream ? 'block' : 'hidden'}`}
              />
              {!localStream && (
                <div className="text-center text-xs text-slate-400 space-y-1 px-4">
                  <VideoOff className="w-6 h-6 mx-auto text-slate-500" />
                  <div>Camera preview appears here</div>
                </div>
              )}
            </div>

            {cameraError && (
              <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2.5">
                {cameraError}
              </div>
            )}

            {!camStreaming ? (
              <button
                onClick={() => startCamera('environment')}
                className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm inline-flex items-center justify-center gap-2"
              >
                <Camera className="w-4 h-4" />
                Start Wireless Camera
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={flipCamera}
                  className="py-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Flip Camera
                </button>
                <button
                  onClick={stopCamera}
                  className="py-3 rounded-xl bg-rose-600 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <VideoOff className="w-3.5 h-3.5" />
                  Stop Stream
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Tab Navigation (safe-area padded for iPhone home indicator) */}
      <nav className="border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 grid grid-cols-4 text-[10px] font-semibold pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <button
          onClick={() => setActiveTab('control')}
          className={`py-3 flex flex-col items-center gap-1 ${
            activeTab === 'control' ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <MousePointer2 className="w-4 h-4" />
          Mouse
        </button>
        <button
          onClick={() => setActiveTab('deck')}
          className={`py-3 flex flex-col items-center gap-1 ${
            activeTab === 'deck' ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Presentation className="w-4 h-4" />
          Slides/Lock
        </button>
        <button
          onClick={() => setActiveTab('share')}
          className={`py-3 flex flex-col items-center gap-1 ${
            activeTab === 'share' ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <FileUp className="w-4 h-4" />
          Files/Clip
        </button>
        <button
          onClick={() => setActiveTab('camera')}
          className={`py-3 flex flex-col items-center gap-1 ${
            activeTab === 'camera' ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Video className="w-4 h-4" />
          Camera
        </button>
      </nav>
    </div>
  );
}
