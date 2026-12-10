import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clipboard,
  Compass,
  Copy,
  Lock,
  Monitor,
  MousePointer2,
  Play,
  Presentation,
  RotateCcw,
  Send,
  ShieldAlert,
  Volume2,
  VolumeX,
  Wifi
} from 'lucide-react';
import { detectDeviceProfile, getOrCreateDeviceId } from '../utils/capabilities';
import { GyroCursorFilter } from '../utils/gyroMath';

export function MobileRemote({ initialCode, socketRef, connected, rttMs, snapshot, onSwitchToDesktop }) {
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

  const touchStateRef = useRef({ lastX: 0, lastY: 0, startX: 0, startY: 0, startTime: 0, moved: false });
  const scrollStateRef = useRef({ lastY: 0 });
  const gyroFilterRef = useRef(new GyroCursorFilter({ sensitivity: 19 }));
  const clutchRef = useRef(false);

  useEffect(() => {
    gyroFilterRef.current.setSensitivity(gyroSensitivity);
  }, [gyroSensitivity]);

  useEffect(() => {
    clutchRef.current = clutchActive;
    if (clutchActive) {
      gyroFilterRef.current.reset();
    }
  }, [clutchActive]);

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
          name: `${profile.os} Mobile`,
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
          setJoinError(res?.error || 'Could not pair with room code');
        }
      }
    );
  }

  useEffect(() => {
    if (connected && initialCode && !joinedCode) {
      joinRoom(initialCode);
    }
  }, [connected, initialCode]);

  // 60Hz Gyroscope stream when unlocked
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
          flashMessage('60Hz Gyroscope Unlocked!');
        } else {
          flashMessage('Motion permission denied in Safari');
        }
      } else {
        setGyroReady(true);
      }
    } catch {
      flashMessage('HTTPS required for Gyroscope');
    }
  }

  function flashMessage(msg) {
    setActionFeedback(msg);
    setTimeout(() => setActionFeedback(''), 2000);
  }

  function sendOsAction(action, label) {
    socketRef.current?.emit('spatial:os_action', { action }, (res) => {
      if (res?.ok) flashMessage(label || `Sent ${action}`);
      else flashMessage(res?.reason || 'Host Agent offline');
    });
  }

  // Touchpad Handlers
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

  // Dedicated Right-Edge Scroll Strip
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
      <div className="min-h-screen cyber-grid flex items-center justify-center p-5">
        <div className="glass-panel rounded-3xl p-6 w-full max-w-sm space-y-5">
          <div className="text-center space-y-1">
            <div className="text-xs font-mono uppercase tracking-widest text-cyan-400">
              OmniBridge Remote
            </div>
            <h2 className="text-xl font-bold text-white">Pair With Laptop Hub</h2>
            <p className="text-xs text-slate-400">
              Detected: {profile.os} · {profile.browser}
            </p>
          </div>

          <div className="space-y-2">
            <input
              type="text"
              maxLength={6}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="ENTER 6-CHAR CODE"
              className="w-full text-center font-mono text-2xl tracking-[0.25em] rounded-2xl bg-slate-900 border border-slate-700 py-3 text-cyan-300 focus:outline-none focus:border-cyan-400"
            />
            {joinError && <p className="text-xs text-rose-400 text-center">{joinError}</p>}
          </div>

          <button
            onClick={() => joinRoom(codeInput)}
            disabled={!connected || codeInput.trim().length < 6}
            className="w-full py-3 rounded-2xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-bold text-sm cursor-pointer"
          >
            {connected ? 'Connect Spatial Remote' : 'Connecting to Server...'}
          </button>

          <button
            onClick={onSwitchToDesktop}
            className="w-full py-2 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            Switch back to Desktop Hub
          </button>
        </div>
      </div>
    );
  }

  const hostOnline = snapshot.hostAgent?.connected;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col select-none">
      {/* Compact Status Bar */}
      <header className="px-4 py-2.5 border-b border-slate-800/90 bg-slate-900/90 flex items-center justify-between">
        <div>
          <div className="text-xs font-bold text-white flex items-center gap-2">
            OmniBridge
            <span className="font-mono text-[11px] text-cyan-300 bg-cyan-500/15 px-2 py-0.5 rounded">
              {joinedCode}
            </span>
          </div>
          <div className="text-[10px] text-slate-400">
            {hostOnline ? `Linked: ${snapshot.hostAgent.name}` : 'Host Agent Offline (Run host-agent)'}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-emerald-300 inline-flex items-center gap-1 bg-emerald-500/10 px-2 py-0.5 rounded-full">
            <Wifi className="w-3 h-3" />
            {rttMs != null ? `${rttMs}ms` : '--'}
          </span>
          <button
            onClick={onSwitchToDesktop}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
            title="Desktop Hub"
          >
            <Monitor className="w-4 h-4" />
          </button>
        </div>
      </header>

      {actionFeedback && (
        <div className="bg-cyan-500/20 border-b border-cyan-500/30 text-cyan-200 text-xs text-center py-1.5 font-medium">
          {actionFeedback}
        </div>
      )}

      {/* Main Controller Body */}
      <div className="flex-1 p-3 flex flex-col gap-3 max-w-md w-full mx-auto">
        {activeTab === 'control' && (
          <>
            {/* Precision Touchpad + Scroll Strip */}
            <div className="flex gap-2 flex-1 min-h-[260px]">
              <div
                onPointerDown={onPadPointerDown}
                onPointerMove={onPadPointerMove}
                onPointerUp={onPadPointerUp}
                style={{ touchAction: 'none' }}
                className="flex-1 rounded-2xl glass-panel border border-cyan-500/25 flex flex-col items-center justify-center p-4 active:border-cyan-400"
              >
                <MousePointer2 className="w-7 h-7 text-cyan-400/70 mb-2" />
                <div className="text-xs font-semibold text-slate-200">Precision Touchpad</div>
                <div className="text-[11px] text-slate-400 text-center mt-1">
                  Slide to move Windows cursor · Tap to click
                </div>
              </div>

              <div
                onPointerDown={onScrollDown}
                onPointerMove={onScrollMove}
                style={{ touchAction: 'none' }}
                className="w-12 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center text-[10px] text-slate-400 tracking-wider"
              >
                <span>▲</span>
                <span className="my-2 [writing-mode:vertical-rl]">SCROLL</span>
                <span>▼</span>
              </div>
            </div>

            {/* Left & Right Mouse Buttons */}
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => socketRef.current?.emit('spatial:mouse_click', { button: 'left' })}
                className="py-3 rounded-xl bg-slate-900 active:bg-cyan-500/20 border border-slate-700 text-xs font-semibold"
              >
                Left Click
              </button>
              <button
                onClick={() => socketRef.current?.emit('spatial:mouse_click', { button: 'double' })}
                className="py-3 rounded-xl bg-slate-900 active:bg-cyan-500/20 border border-slate-700 text-xs font-semibold"
              >
                Double
              </button>
              <button
                onClick={() => socketRef.current?.emit('spatial:mouse_click', { button: 'right' })}
                className="py-3 rounded-xl bg-slate-900 active:bg-cyan-500/20 border border-slate-700 text-xs font-semibold"
              >
                Right Click
              </button>
            </div>

            {/* 60Hz Gyro Air-Mouse Section */}
            <div className="glass-panel rounded-2xl p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                  <Compass className="w-4 h-4 text-cyan-400" />
                  60Hz Gyro Air-Mouse
                </div>
                <button
                  onClick={() => gyroFilterRef.current.reset()}
                  className="text-[11px] text-slate-400 inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Recenter
                </button>
              </div>

              {!window.isSecureContext ? (
                <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5">
                  Touchpad works 100% now! To unlock phone Gyroscope sensors, open via an HTTPS tunnel URL.
                </div>
              ) : !gyroReady ? (
                <button
                  onClick={requestIosMotionPermission}
                  className="w-full py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold"
                >
                  Tap to Unlock Motion Sensors (iOS / Mobile)
                </button>
              ) : (
                <>
                  <button
                    onPointerDown={() => setClutchActive(true)}
                    onPointerUp={() => setClutchActive(false)}
                    onPointerCancel={() => setClutchActive(false)}
                    onPointerLeave={() => setClutchActive(false)}
                    style={{ touchAction: 'none' }}
                    className={`w-full py-4 rounded-xl font-bold text-sm transition-all border ${
                      clutchActive
                        ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-[0_0_25px_rgba(34,211,238,0.45)]'
                        : 'bg-slate-900 text-cyan-300 border-cyan-500/40'
                    }`}
                  >
                    {clutchActive ? 'AIMING ACTIVE — MOVE PHONE IN AIR' : 'HOLD TO AIM (AIR-MOUSE CLUTCH)'}
                  </button>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 gap-3">
                    <span>Air Sensitivity</span>
                    <input
                      type="range"
                      min="8"
                      max="36"
                      value={gyroSensitivity}
                      onChange={(e) => setGyroSensitivity(Number(e.target.value))}
                      className="flex-1 accent-cyan-400"
                    />
                    <span className="font-mono w-6 text-right">{gyroSensitivity}</span>
                  </div>
                </>
              )}

              <div className="flex items-center justify-between text-[11px] text-slate-400 gap-3">
                <span>Touch Speed</span>
                <input
                  type="range"
                  min="1"
                  max="4.5"
                  step="0.2"
                  value={sensitivity}
                  onChange={(e) => setSensitivity(Number(e.target.value))}
                  className="flex-1 accent-indigo-400"
                />
                <span className="font-mono w-6 text-right">{sensitivity}x</span>
              </div>
            </div>
          </>
        )}

        {activeTab === 'deck' && (
          <div className="space-y-3 flex-1">
            <div className="glass-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                <Presentation className="w-4 h-4" />
                Presentation Deck Controller
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => sendOsAction('slide_prev', 'Previous Slide')}
                  className="py-7 rounded-2xl bg-slate-900 active:bg-slate-800 border border-slate-700 flex flex-col items-center gap-1.5 text-sm font-bold"
                >
                  <ArrowLeft className="w-6 h-6 text-cyan-400" />
                  PREV
                </button>
                <button
                  onClick={() => sendOsAction('slide_next', 'Next Slide')}
                  className="py-7 rounded-2xl bg-cyan-500/15 active:bg-cyan-500/30 border border-cyan-500/40 flex flex-col items-center gap-1.5 text-sm font-bold text-cyan-200"
                >
                  <ArrowRight className="w-6 h-6 text-cyan-300" />
                  NEXT
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  onClick={() => sendOsAction('slide_start', 'Started Slideshow (F5)')}
                  className="py-2.5 rounded-xl bg-slate-900 border border-slate-700 font-semibold"
                >
                  Start (F5)
                </button>
                <button
                  onClick={() => sendOsAction('slide_exit', 'Exited Slideshow (ESC)')}
                  className="py-2.5 rounded-xl bg-slate-900 border border-slate-700 font-semibold"
                >
                  Exit (ESC)
                </button>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
                <Volume2 className="w-4 h-4" />
                System Media & Audio
              </div>
              <div className="grid grid-cols-4 gap-2 text-xs">
                <button
                  onClick={() => sendOsAction('vol_down', 'Volume -')}
                  className="py-3 rounded-xl bg-slate-900 border border-slate-700 font-semibold"
                >
                  Vol -
                </button>
                <button
                  onClick={() => sendOsAction('play_pause', 'Play/Pause')}
                  className="py-3 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center"
                >
                  <Play className="w-4 h-4 text-cyan-400" />
                </button>
                <button
                  onClick={() => sendOsAction('vol_mute', 'Mute Toggled')}
                  className="py-3 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center"
                >
                  <VolumeX className="w-4 h-4 text-amber-400" />
                </button>
                <button
                  onClick={() => sendOsAction('vol_up', 'Volume +')}
                  className="py-3 rounded-xl bg-slate-900 border border-slate-700 font-semibold"
                >
                  Vol +
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-rose-950/35 border border-rose-500/40 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-300">
                <ShieldAlert className="w-4 h-4" />
                Instant Privacy Lock
              </div>
              <button
                onClick={() => sendOsAction('lock', 'Windows Screen Locked!')}
                className="w-full py-3.5 rounded-xl bg-rose-500 active:bg-rose-400 text-white font-bold text-sm inline-flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" />
                LOCK LAPTOP SCREEN NOW
              </button>
            </div>
          </div>
        )}

        {activeTab === 'clipboard' && (
          <div className="glass-panel rounded-2xl p-4 space-y-4 flex-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
              <Clipboard className="w-4 h-4" />
              Universal Clipboard Teleport
            </div>

            <div className="space-y-2">
              <div className="text-[11px] text-slate-400">Latest Shared Clipboard</div>
              <div className="rounded-xl bg-slate-900 border border-slate-800 p-3 text-xs font-mono text-slate-200 min-h-[84px] break-words">
                {snapshot.clipboard?.text || 'Nothing synced yet.'}
              </div>
              <button
                onClick={() => {
                  if (!snapshot.clipboard?.text) return;
                  navigator.clipboard.writeText(snapshot.clipboard.text);
                  setCopiedClip(true);
                  setTimeout(() => setCopiedClip(false), 1800);
                }}
                disabled={!snapshot.clipboard?.text}
                className="w-full py-2.5 rounded-xl bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                {copiedClip ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedClip ? 'Copied to Phone!' : '1-Tap Copy to Phone'}
              </button>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-800">
              <div className="text-[11px] text-slate-400">Push Text to Laptop Windows Clipboard</div>
              <textarea
                rows={4}
                value={clipDraft}
                onChange={(e) => setClipDraft(e.target.value)}
                placeholder="Paste link, code snippet, or note..."
                className="w-full rounded-xl bg-slate-900 border border-slate-700 p-3 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
              />
              <button
                onClick={() => {
                  if (!clipDraft.trim()) return;
                  socketRef.current?.emit('clipboard:push', { text: clipDraft.trim() }, () => {
                    flashMessage('Sent to Laptop OS Clipboard!');
                    setClipDraft('');
                  });
                }}
                className="w-full py-3 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                Teleport to Laptop
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Tab Navigation */}
      <nav className="border-t border-slate-800 bg-slate-900/95 grid grid-cols-3 text-[11px] font-semibold">
        <button
          onClick={() => setActiveTab('control')}
          className={`py-3 flex flex-col items-center gap-1 ${
            activeTab === 'control' ? 'text-cyan-400' : 'text-slate-400'
          }`}
        >
          <MousePointer2 className="w-4 h-4" />
          Air-Mouse
        </button>
        <button
          onClick={() => setActiveTab('deck')}
          className={`py-3 flex flex-col items-center gap-1 ${
            activeTab === 'deck' ? 'text-cyan-400' : 'text-slate-400'
          }`}
        >
          <Presentation className="w-4 h-4" />
          Deck & Lock
        </button>
        <button
          onClick={() => setActiveTab('clipboard')}
          className={`py-3 flex flex-col items-center gap-1 ${
            activeTab === 'clipboard' ? 'text-cyan-400' : 'text-slate-400'
          }`}
        >
          <Clipboard className="w-4 h-4" />
          Clipboard
        </button>
      </nav>
    </div>
  );
}
