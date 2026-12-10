import { useEffect, useState } from 'react';
import {
  Clipboard,
  Database,
  Lock,
  Send,
  Smartphone,
  Sparkles,
  Terminal,
  Volume2,
  Zap
} from 'lucide-react';
import { QrPairingCard } from '../components/QrPairingCard';
import { DeviceTwin3D } from '../components/DeviceTwin3D';
import { TelemetryPanel } from '../components/TelemetryPanel';
import { CapabilityMatrix } from '../components/CapabilityMatrix';
import { detectDeviceProfile, getOrCreateDeviceId } from '../utils/capabilities';
import { apiUrl } from '../config/env';

export function DesktopHub({ socketRef, connected, rttMs, snapshot, gyroPose, telemetry, onSwitchToMobile }) {
  const [roomCode, setRoomCode] = useState(() => sessionStorage.getItem('omnibridge_room_code') || '');
  const [networkInfo, setNetworkInfo] = useState(null);
  const [health, setHealth] = useState(null);
  const [clipInput, setClipInput] = useState('');

  useEffect(() => {
    fetch(apiUrl('/api/network-info'))
      .then((r) => r.json())
      .then(setNetworkInfo)
      .catch(() => {});
    fetch(apiUrl('/api/health'))
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => {});
  }, []);

  function initRoom(preferredCode = '') {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    const profile = detectDeviceProfile();
    socket.emit(
      'room:create',
      {
        preferredCode,
        device: {
          deviceId: getOrCreateDeviceId('hub'),
          name: `${profile.os} Desktop Hub`,
          role: 'desktop-hub',
          os: profile.os,
          browser: profile.browser,
          capabilities: profile.capabilities
        }
      },
      (res) => {
        if (res?.ok) {
          setRoomCode(res.code);
          sessionStorage.setItem('omnibridge_room_code', res.code);
        }
      }
    );
  }

  useEffect(() => {
    if (connected) {
      initRoom(sessionStorage.getItem('omnibridge_room_code') || '');
    }
  }, [connected]);

  function sendClipboard() {
    if (!clipInput.trim() || !socketRef.current) return;
    socketRef.current.emit('clipboard:push', { text: clipInput.trim() });
    setClipInput('');
  }

  function triggerOsAction(action) {
    socketRef.current?.emit('spatial:os_action', { action });
  }

  function handleRuleToggle(ruleKey, nextVal) {
    socketRef.current?.emit('rule:toggle', { ruleKey, enabled: nextVal });
  }

  const dbConnected = health?.database?.connected;

  return (
    <div className="min-h-screen cyber-grid text-slate-100">
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-500 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Zap className="w-5 h-5 text-slate-950" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-white flex items-center gap-2">
                OmniBridge
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  Continuity Mesh v1
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                Cross-OS Gadget Ecosystem · Windows / macOS / Android / iPhone
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border ${
                connected
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-rose-400'}`} />
              {connected ? 'Mesh Online' : 'Connecting...'}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border ${
                dbConnected
                  ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-300'
                  : 'bg-slate-800/90 border-slate-700 text-slate-300'
              }`}
              title={health?.database?.error || 'MongoDB status'}
            >
              <Database className="w-3.5 h-3.5" />
              {dbConnected ? 'MongoDB Active' : 'Local Memory Mode'}
            </span>

            <button
              onClick={() => onSwitchToMobile(roomCode)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5 text-cyan-400" />
              Open Mobile View
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: QR Pairing + Capability Matrix */}
        <div className="lg:col-span-4 space-y-5">
          <QrPairingCard
            code={roomCode}
            networkInfo={networkInfo}
            onRotateCode={() => {
              sessionStorage.removeItem('omnibridge_room_code');
              initRoom('');
            }}
          />
          <CapabilityMatrix devices={snapshot.devices} hostAgent={snapshot.hostAgent} />
        </div>

        {/* Center Column: 3D Phone Twin + Clipboard + OS Quick Controls */}
        <div className="lg:col-span-4 space-y-5">
          <DeviceTwin3D gyroPose={gyroPose} />

          <div className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clipboard className="w-4 h-4 text-indigo-400" />
                <h3 className="text-sm font-semibold text-slate-100">Universal Clipboard Bridge</h3>
              </div>
              <span className="text-[11px] text-slate-400">OS Sync</span>
            </div>

            {snapshot.clipboard?.text ? (
              <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 space-y-1">
                <div className="text-[10px] text-cyan-400 font-medium">
                  From {snapshot.clipboard.fromDevice}
                </div>
                <div className="text-xs font-mono text-slate-200 break-words max-h-24 overflow-y-auto">
                  {snapshot.clipboard.text}
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 rounded-xl border border-dashed border-slate-800 p-3 text-center">
                Copy text on Windows or send from your phone to sync instantly across devices.
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="text"
                value={clipInput}
                onChange={(e) => setClipInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && sendClipboard()}
                placeholder="Push text or URL to paired phone..."
                className="flex-1 rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                onClick={sendClipboard}
                className="px-3 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-100">Host OS Bridge Actions</h3>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                onClick={() => triggerOsAction('play_pause')}
                className="py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
              >
                Play / Pause Media
              </button>
              <button
                onClick={() => triggerOsAction('vol_mute')}
                className="py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
              >
                Mute / Unmute
              </button>
              <button
                onClick={() => triggerOsAction('slide_next')}
                className="py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
              >
                Test Next Slide
              </button>
              <button
                onClick={() => triggerOsAction('lock')}
                className="py-2 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Lock Windows
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Telemetry + Automation Rules + Mesh Log */}
        <div className="lg:col-span-4 space-y-5">
          <TelemetryPanel hostAgent={snapshot.hostAgent} telemetry={telemetry} rttMs={rttMs} />

          <div className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-slate-100">Continuity Automation Rules</h3>
            </div>

            <div className="space-y-2.5">
              {(snapshot.rules || []).map((rule) => (
                <label
                  key={rule.ruleKey}
                  className="flex items-start justify-between gap-3 rounded-xl bg-slate-900/70 border border-slate-800 p-3 cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-100">{rule.name}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{rule.description}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(rule.enabled)}
                    onChange={(e) => handleRuleToggle(rule.ruleKey, e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-cyan-400 cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-100">Real-Time Mesh Activity</h3>
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {(snapshot.logs || []).length === 0 ? (
                <p className="text-xs text-slate-500">No events logged yet.</p>
              ) : (
                snapshot.logs.map((log, idx) => (
                  <div
                    key={log._id || idx}
                    className="text-[11px] rounded-lg bg-slate-900/80 border border-slate-800/80 px-2.5 py-1.5 flex items-start justify-between gap-2"
                  >
                    <span className="text-slate-300">
                      <span className="text-cyan-400 font-mono uppercase mr-1.5">[{log.kind}]</span>
                      {log.summary}
                    </span>
                    <span className="text-[10px] text-slate-500 shrink-0 font-mono">
                      {log.createdAt ? new Date(log.createdAt).toLocaleTimeString() : ''}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
