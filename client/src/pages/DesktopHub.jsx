import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Clipboard,
  Copy,
  Database,
  Gauge,
  HelpCircle,
  Loader2,
  Lock,
  Play,
  Send,
  Smartphone,
  Sparkles,
  Terminal,
  Volume2,
  VolumeX,
  Zap
} from 'lucide-react';
import { QrPairingCard } from '../components/QrPairingCard';
import { DeviceTwin3D } from '../components/DeviceTwin3D';
import { TelemetryPanel } from '../components/TelemetryPanel';
import { CapabilityMatrix } from '../components/CapabilityMatrix';
import { ThemeToggle } from '../components/ThemeToggle';
import { SetupGuideModal } from '../components/SetupGuideModal';
import { FeatureShowcaseModal } from '../components/FeatureShowcaseModal';
import { FileDropCard } from '../components/FileDropCard';
import { CameraStudioCard } from '../components/CameraStudioCard';
import { BenchmarksModal } from '../components/BenchmarksModal';
import { useFileTeleport } from '../hooks/useFileTeleport';
import { useContinuityCamera } from '../hooks/useContinuityCamera';
import { useDirectControl } from '../hooks/useDirectControl';
import { detectDeviceProfile, getOrCreateDeviceId } from '../utils/capabilities';
import { apiUrl } from '../config/env';

const FRIENDLY_RULE_LABELS = {
  clipboard_os_sync: {
    name: 'Auto-Paste Phone Text to Laptop',
    description: 'Anything you send from your phone copies onto your laptop clipboard.'
  },
  disconnect_auto_lock: {
    name: 'Auto-Lock When Phone Walks Away',
    description: 'Locks your Windows screen 15 seconds after your phone disconnects.'
  },
  low_battery_alert: {
    name: 'Phone Low-Battery Alert',
    description: 'Shows an alert here when your connected phone drops below 20%.'
  }
};

const KIND_LABELS = {
  pairing: 'Device',
  clipboard: 'Clipboard',
  os_action: 'Control',
  file: 'File',
  camera: 'Camera',
  alert: 'Alert'
};

const VIEW_TABS = [
  { id: 'all', label: 'All Features' },
  { id: 'media', label: 'Camera & Files' },
  { id: 'controls', label: 'Mouse & Controls' },
  { id: 'devices', label: 'Devices & Activity' }
];

export function DesktopHub({
  socketRef,
  connected,
  connectingSeconds,
  rttMs,
  rttHistory,
  snapshot,
  gyroPose,
  telemetry,
  mobileTelemetry,
  activeAlert,
  theme,
  onToggleTheme,
  onSwitchToMobile
}) {
  const [roomCode, setRoomCode] = useState(() => sessionStorage.getItem('omnibridge_room_code') || '');
  const [networkInfo, setNetworkInfo] = useState(null);
  const [health, setHealth] = useState(null);
  const [clipInput, setClipInput] = useState('');
  const [copiedClip, setCopiedClip] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [benchmarksOpen, setBenchmarksOpen] = useState(false);
  const [viewFilter, setViewFilter] = useState('all');

  const { sendFile, sendFiles, queueCount, transferState, receivedFiles, sentFiles, errorMsg } = useFileTeleport(
    socketRef,
    connected
  );
  const {
    streaming: cameraStreaming,
    qualityId,
    transport: cameraTransport,
    streamMeta,
    remoteStream,
    relayFrameUrl,
    changeQuality,
    requestReconnect
  } = useContinuityCamera(socketRef, connected, 'receiver');

  // Direct WebRTC UDP <-> localhost:5179 bridge for sub-10ms phone mouse control
  const { directActive } = useDirectControl(socketRef, connected, 'hub', Boolean(roomCode));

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

  function copyReceivedClipboard() {
    if (!snapshot.clipboard?.text) return;
    navigator.clipboard.writeText(snapshot.clipboard.text);
    setCopiedClip(true);
    setTimeout(() => setCopiedClip(false), 1800);
  }

  function triggerOsAction(action) {
    socketRef.current?.emit('spatial:os_action', { action });
  }

  function handleRuleToggle(ruleKey, nextVal) {
    socketRef.current?.emit('rule:toggle', { ruleKey, enabled: nextVal });
  }

  const dbConnected = health?.database?.connected;
  const hostOnline = Boolean(snapshot.hostAgent?.connected);
  const phoneOnline = (snapshot.devices || []).some(
    (d) => d.role === 'mobile-remote' && d.online
  );
  const devicesPaired = connected && phoneOnline;

  const showQr = viewFilter === 'all' || viewFilter === 'devices';
  const showCamera = viewFilter === 'all' || viewFilter === 'media';
  const showFiles = viewFilter === 'all' || viewFilter === 'media';
  const showClipboard = viewFilter === 'all' || viewFilter === 'media' || viewFilter === 'controls';
  const showTwin = viewFilter === 'all' || viewFilter === 'controls';
  const showControls = viewFilter === 'all' || viewFilter === 'controls';
  const showDevices = viewFilter === 'all' || viewFilter === 'devices';
  const showTelemetry = viewFilter === 'all' || viewFilter === 'devices' || viewFilter === 'controls';
  const showRulesAndLogs = viewFilter === 'all' || viewFilter === 'devices';

  return (
    <div className="min-h-screen app-bg text-slate-900 dark:text-slate-100">
      <SetupGuideModal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        serverOrigin={window.location.origin}
        roomCode={roomCode}
        hostOnline={hostOnline}
      />

      <FeatureShowcaseModal
        open={featuresOpen}
        onClose={() => setFeaturesOpen(false)}
      />

      <BenchmarksModal
        open={benchmarksOpen}
        onClose={() => setBenchmarksOpen(false)}
        rttHistory={rttHistory}
        logs={snapshot.logs}
        telemetry={telemetry}
        mobileTelemetry={mobileTelemetry}
      />

      {/* Top Navigation Bar */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0d1017]/95 md:backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={theme === 'dark' ? '/brand/logo-dark.png?v=3' : '/brand/logo-light.png?v=3'}
              alt="OmniBridge"
              className="h-9 sm:h-10 w-auto object-contain select-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-semibold ${
                devicesPaired
                  ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/12 border-rose-500/35 text-rose-700 dark:text-rose-300'
              }`}
            >
              {!connected ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <span
                  className={`w-2 h-2 rounded-full ${
                    devicesPaired ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
              )}
              {!connected
                ? 'Disconnected · Waking Server'
                : devicesPaired
                  ? hostOnline
                    ? 'Connected · Phone & PC Ready'
                    : 'Connected · Phone Paired'
                  : 'Not Connected · Waiting for Phone'}
            </span>

            {directActive && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-semibold">
                <Zap className="w-3 h-3" />
                Direct P2P
              </span>
            )}

            <span
              className={`hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border ${
                dbConnected
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'glass-pill text-slate-600 dark:text-slate-300'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              {dbConnected ? 'Cloud Synced' : 'Live Session'}
            </span>

            <button
              onClick={() => setFeaturesOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-pill hover:border-amber-500/50 text-slate-700 dark:text-slate-100 font-semibold cursor-pointer transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              Features
            </button>

            <button
              onClick={() => setBenchmarksOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-pill hover:border-amber-500/50 text-slate-700 dark:text-slate-200 font-medium cursor-pointer transition"
            >
              <Gauge className="w-3.5 h-3.5 text-amber-500" />
              Benchmarks
            </button>

            <button
              onClick={() => setSetupOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-pill hover:border-amber-500/50 text-slate-700 dark:text-slate-200 font-medium cursor-pointer transition"
            >
              <HelpCircle className="w-3.5 h-3.5 text-amber-500" />
              Setup Guide
            </button>

            <button
              onClick={() => onSwitchToMobile(roomCode)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer shadow-sm transition"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Phone Remote
            </button>

            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </div>
      </header>

      {!connected && connectingSeconds >= 2 && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
          <div className="rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-900 dark:text-amber-200 px-4 py-2.5 text-xs font-medium flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            Waking up the free Render server ({connectingSeconds}s) — first visit after sleep takes ~25–40 seconds.
          </div>
        </div>
      )}

      {activeAlert && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
          <div className="rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-200 px-4 py-2.5 text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {activeAlert.message}
          </div>
        </div>
      )}

      {/* Overview & Setup Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 space-y-3">
        <div className="glass-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
              Remote mouse, keyboard, camera and file transfer for your computer
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Works across iPhone, Android, Windows and Mac over QR pairing with no phone app install.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {[
              { label: 'Mouse & Keyboard', tab: 'controls' },
              { label: 'Front/Back 4K Cam + PiP', tab: 'media' },
              { label: '100 MB File Drop', tab: 'media' },
              { label: 'Overview', modal: true }
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => (chip.modal ? setFeaturesOpen(true) : setViewFilter(chip.tab))}
                className="px-2.5 py-1 rounded-full glass-pill hover:border-amber-500/50 text-slate-700 dark:text-slate-200 font-medium cursor-pointer transition"
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 grid grid-cols-1 md:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setSetupOpen(true)}
            className="flex items-center gap-3 text-left rounded-xl px-3 py-2 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 transition cursor-pointer"
          >
            {hostOnline ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
            ) : (
              <Circle className="w-5 h-5 text-rose-500 shrink-0" />
            )}
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                1. Start Laptop Helper
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">
                {hostOnline
                  ? 'Connected to this room'
                  : 'Not connected — click to download PC helper'}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-3 rounded-xl px-3 py-2">
            {phoneOnline ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
            ) : (
              <Circle className="w-5 h-5 text-rose-500 shrink-0" />
            )}
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                2. Scan QR on Your Phone
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">
                {phoneOnline
                  ? directActive
                    ? 'Connected · Direct P2P link active'
                    : 'Phone connected to workspace'
                  : 'Not connected — scan QR code below'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl px-3 py-2">
            {hostOnline && phoneOnline ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
            ) : (
              <Circle className="w-5 h-5 text-rose-500 shrink-0" />
            )}
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                3. Ready to Control
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">
                {hostOnline && phoneOnline
                  ? 'Mouse, keyboard, files and camera ready'
                  : 'Complete steps 1 and 2 to link devices'}
              </div>
            </div>
          </div>
        </div>

        {/* Clean Section Filter Bar */}
        <div className="flex flex-wrap items-center gap-2">
          {VIEW_TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setViewFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                viewFilter === tab.id
                  ? 'bg-amber-500 border-amber-500 text-slate-950 shadow-sm'
                  : 'bg-white/80 dark:bg-slate-900/70 border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Column 1 */}
        {(showQr || showCamera || showDevices) && (
          <div className="lg:col-span-4 space-y-5">
            {showQr && (
              <QrPairingCard
                code={roomCode}
                networkInfo={networkInfo}
                onRotateCode={() => {
                  sessionStorage.removeItem('omnibridge_room_code');
                  initRoom('');
                }}
              />
            )}
            {showCamera && (
              <CameraStudioCard
                streaming={cameraStreaming}
                remoteStream={remoteStream}
                relayFrameUrl={relayFrameUrl}
                qualityId={qualityId}
                transport={cameraTransport}
                streamMeta={streamMeta}
                onChangeQuality={changeQuality}
                onReconnect={requestReconnect}
              />
            )}
            {showDevices && (
              <CapabilityMatrix devices={snapshot.devices} hostAgent={snapshot.hostAgent} />
            )}
          </div>
        )}

        {/* Column 2 */}
        {(showTwin || showFiles || showClipboard || showControls) && (
          <div className="lg:col-span-4 space-y-5">
            {showTwin && <DeviceTwin3D gyroPose={gyroPose} />}

            {showFiles && (
              <FileDropCard
                onSendFile={sendFile}
                onSendFiles={sendFiles}
                queueCount={queueCount}
                transferState={transferState}
                receivedFiles={receivedFiles}
                sentFiles={sentFiles}
                errorMsg={errorMsg}
                directionLabel="PC ↔ Phone"
              />
            )}

            {showClipboard && (
              <div className="glass-panel rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clipboard className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Shared Clipboard (PC ↔ Phone)
                    </h3>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Instant
                  </span>
                </div>

                {snapshot.clipboard?.text ? (
                  <div className="rounded-xl bg-slate-100 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-amber-700 dark:text-amber-400 font-semibold">
                        From {snapshot.clipboard.fromDevice}
                      </span>
                      <button
                        onClick={copyReceivedClipboard}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-300 hover:underline cursor-pointer"
                      >
                        {copiedClip ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedClip ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                    <div className="text-xs font-mono text-slate-800 dark:text-slate-200 break-words max-h-24 overflow-y-auto">
                      {snapshot.clipboard.text}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 dark:text-slate-400 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 p-3 text-center">
                    Type a link or note below to copy it onto your phone!
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={clipInput}
                    onChange={(e) => setClipInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && sendClipboard()}
                    placeholder="Type link or note to send to phone..."
                    className="flex-1 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700/80 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    onClick={sendClipboard}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send
                  </button>
                </div>
              </div>
            )}

            {showControls && (
              <div className="glass-panel rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Quick Laptop Controls
                    </h3>
                  </div>
                  {!hostOnline && (
                    <button
                      onClick={() => setSetupOpen(true)}
                      className="text-[11px] font-medium text-amber-600 dark:text-amber-300 hover:underline cursor-pointer"
                    >
                      Needs Helper
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-medium">
                  <button
                    onClick={() => triggerOsAction('slide_prev')}
                    className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 text-amber-500" />
                    Prev Slide
                  </button>
                  <button
                    onClick={() => triggerOsAction('slide_next')}
                    className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowRight className="w-3.5 h-3.5 text-amber-500" />
                    Next Slide
                  </button>
                  <button
                    onClick={() => triggerOsAction('vol_down')}
                    className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    Vol -
                  </button>
                  <button
                    onClick={() => triggerOsAction('vol_up')}
                    className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    Vol +
                  </button>
                  <button
                    onClick={() => triggerOsAction('play_pause')}
                    className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 text-emerald-500" />
                    Play / Pause
                  </button>
                  <button
                    onClick={() => triggerOsAction('vol_mute')}
                    className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <VolumeX className="w-3.5 h-3.5 text-amber-500" />
                    Mute Sound
                  </button>
                  <button
                    onClick={() => triggerOsAction('lock')}
                    className="col-span-2 py-2.5 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-rose-700 dark:text-rose-300 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Lock Laptop Screen
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Column 3 */}
        {(showTelemetry || showRulesAndLogs) && (
          <div className="lg:col-span-4 space-y-5">
            {showTelemetry && (
              <TelemetryPanel
                hostAgent={snapshot.hostAgent}
                telemetry={telemetry}
                rttMs={rttMs}
                onOpenSetup={() => setSetupOpen(true)}
              />
            )}

            {showRulesAndLogs && (
              <>
                <div className="glass-panel rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Smart Auto-Actions
                    </h3>
                  </div>

                  <div className="space-y-2.5">
                    {(snapshot.rules || []).map((rule) => {
                      const friendly = FRIENDLY_RULE_LABELS[rule.ruleKey] || rule;
                      return (
                        <label
                          key={rule.ruleKey}
                          className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-3 cursor-pointer"
                        >
                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {friendly.name}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                              {friendly.description}
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            checked={Boolean(rule.enabled)}
                            onChange={(e) => handleRuleToggle(rule.ruleKey, e.target.checked)}
                            className="mt-1 h-4 w-4 accent-amber-500 cursor-pointer"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="glass-panel rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-amber-500" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Recent Activity
                    </h3>
                  </div>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                    {(snapshot.logs || []).length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">No activity yet.</p>
                    ) : (
                      snapshot.logs.map((log, idx) => (
                        <div
                          key={log._id || idx}
                          className="text-[11px] rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800/80 px-3 py-2 flex items-start justify-between gap-2"
                        >
                          <span className="text-slate-700 dark:text-slate-300">
                            <span className="text-amber-600 dark:text-amber-400 font-semibold mr-1.5">
                              {KIND_LABELS[log.kind] || 'Event'}:
                            </span>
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
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
