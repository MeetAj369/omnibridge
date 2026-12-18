import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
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
import { StepHelpModal } from '../components/StepHelpModal';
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
    name: 'Sync phone clipboard to PC',
    description: 'Automatically copy text pushed from your phone to the Windows clipboard.'
  },
  disconnect_auto_lock: {
    name: 'Auto-lock on disconnect',
    description: 'Lock your screen 15 seconds after your paired phone disconnects.'
  },
  low_battery_alert: {
    name: 'Low-battery alert',
    description: 'Show a desktop notice when phone battery drops below 20%.'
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
  { id: 'all', label: 'All' },
  { id: 'media', label: 'Camera & Files' },
  { id: 'controls', label: 'Controls' },
  { id: 'devices', label: 'Devices & Logs' }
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
  const [helpStep, setHelpStep] = useState(null);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [benchmarksOpen, setBenchmarksOpen] = useState(false);
  const [viewFilter, setViewFilter] = useState(
    () => sessionStorage.getItem('omnibridge_desktop_tab') || 'all'
  );

  function selectViewFilter(tabId) {
    setViewFilter(tabId);
    sessionStorage.setItem('omnibridge_desktop_tab', tabId);
  }

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        setSetupOpen(false);
        setHelpStep(null);
        setFeaturesOpen(false);
        setBenchmarksOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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
  const isRemoteBrowser = !/^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
  const qrBaseUrl = isRemoteBrowser
    ? window.location.origin
    : networkInfo?.publicClientUrl || networkInfo?.suggestedClientUrl || window.location.origin;
  const pairUrl = roomCode ? `${qrBaseUrl}/?pair=${roomCode}` : qrBaseUrl;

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
    <div className="min-h-screen app-bg text-stone-900 dark:text-zinc-100">
      <SetupGuideModal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        serverOrigin={window.location.origin}
        roomCode={roomCode}
        hostOnline={hostOnline}
      />

      <StepHelpModal
        step={helpStep}
        onClose={() => setHelpStep(null)}
        roomCode={roomCode}
        pairUrl={pairUrl}
        hostOnline={hostOnline}
        phoneOnline={phoneOnline}
        onOpenHelperSetup={() => setSetupOpen(true)}
        onSelectStep={(nextStep) => setHelpStep(nextStep)}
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
      <header className="border-b border-[#e5e3dc] dark:border-[#27272a] bg-white dark:bg-[#161618] sticky top-0 z-20">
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
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/35 text-rose-700 dark:text-rose-300'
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
                ? 'Disconnected'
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

            <button
              onClick={() => setFeaturesOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-pill hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-700 dark:text-zinc-200 font-medium cursor-pointer transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-stone-500 dark:text-zinc-400" />
              Features
            </button>

            <button
              onClick={() => setBenchmarksOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-pill hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-700 dark:text-zinc-200 font-medium cursor-pointer transition"
            >
              <Gauge className="w-3.5 h-3.5 text-stone-500 dark:text-zinc-400" />
              Benchmarks
            </button>

            <button
              onClick={() => setSetupOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-pill hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-700 dark:text-zinc-200 font-medium cursor-pointer transition"
            >
              <HelpCircle className="w-3.5 h-3.5 text-stone-500 dark:text-zinc-400" />
              Setup Guide
            </button>

            <button
              onClick={() => onSwitchToMobile(roomCode)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#171614] hover:bg-stone-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-950 font-semibold cursor-pointer transition"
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

      {/* Setup Checklist & View Tabs */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 space-y-3.5">
        <div className="glass-panel rounded-2xl p-2.5 grid grid-cols-1 md:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setSetupOpen(true)}
            className={`flex items-center justify-between gap-3 text-left rounded-xl px-3.5 py-2.5 border transition cursor-pointer ${
              hostOnline
                ? 'border-transparent hover:bg-stone-100/70 dark:hover:bg-zinc-800/50'
                : 'surface-well hover:border-[#ea580c]/50'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              {hostOnline ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              ) : (
                <span className="w-6 h-6 rounded-full bg-rose-500/12 border border-rose-500/35 text-rose-600 dark:text-rose-400 text-[11px] font-bold flex items-center justify-center shrink-0">
                  1
                </span>
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                  1. Start OmniBridge Helper
                </div>
                <div className="text-[11px] text-stone-600 dark:text-zinc-400 truncate">
                  {hostOnline
                    ? `Connected (${snapshot.hostAgent?.name || 'PC'})`
                    : 'Waiting for OmniBridge Helper — click to download'}
                </div>
              </div>
            </div>
            {!hostOnline && (
              <span className="shrink-0 text-[10px] font-semibold px-2.5 py-1 rounded-full bg-[#ea580c] text-white">
                Get Helper
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setHelpStep(2)}
            className={`flex items-center justify-between gap-3 text-left rounded-xl px-3.5 py-2.5 border transition cursor-pointer ${
              phoneOnline
                ? 'border-transparent hover:bg-stone-100/70 dark:hover:bg-zinc-800/50'
                : 'surface-well hover:border-[#ea580c]/50'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              {phoneOnline ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              ) : (
                <span className="w-6 h-6 rounded-full bg-rose-500/12 border border-rose-500/35 text-rose-600 dark:text-rose-400 text-[11px] font-bold flex items-center justify-center shrink-0">
                  2
                </span>
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                  2. Scan QR on Your Phone
                </div>
                <div
                  className={`text-[11px] ${
                    phoneOnline && !hostOnline
                      ? 'text-[#ea580c] dark:text-[#fb923c] font-medium'
                      : 'text-stone-600 dark:text-zinc-400'
                  }`}
                >
                  {phoneOnline
                    ? hostOnline
                      ? directActive
                        ? 'Phone paired · Direct P2P active'
                        : 'Phone paired · Ready'
                      : 'Phone scanned QR · Waiting for OmniBridge Helper to connect'
                    : 'Not connected — tap to view QR steps'}
                </div>
              </div>
            </div>
            {!phoneOnline && (
              <span className="shrink-0 text-[10px] font-semibold px-2.5 py-1 rounded-full glass-pill text-stone-700 dark:text-zinc-200">
                Show QR
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setHelpStep(3)}
            className={`flex items-center justify-between gap-3 text-left rounded-xl px-3.5 py-2.5 border transition cursor-pointer ${
              hostOnline && phoneOnline
                ? 'border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10'
                : 'surface-well hover:border-[#ea580c]/50'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              {hostOnline && phoneOnline ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              ) : (
                <span className="w-6 h-6 rounded-full bg-rose-500/12 border border-rose-500/35 text-rose-600 dark:text-rose-400 text-[11px] font-bold flex items-center justify-center shrink-0">
                  3
                </span>
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                  3. Ready to Control
                </div>
                <div className="text-[11px] text-stone-600 dark:text-zinc-400">
                  {hostOnline && phoneOnline
                    ? 'Mouse, keyboard, files and camera ready'
                    : phoneOnline && !hostOnline
                      ? 'Waiting for OmniBridge Helper to connect — tap for steps'
                      : 'Remaining steps — tap to see what to do'}
                </div>
              </div>
            </div>
            {!(hostOnline && phoneOnline) && (
              <span className="shrink-0 text-[10px] font-semibold px-2.5 py-1 rounded-full glass-pill text-stone-700 dark:text-zinc-200">
                What&apos;s left
              </span>
            )}
          </button>
        </div>

        {/* Clean Section Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="surface-well rounded-full p-1 inline-flex flex-wrap items-center gap-1">
            {VIEW_TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => selectViewFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                  viewFilter === tab.id
                    ? 'bg-[#171614] text-white shadow-xs dark:bg-zinc-100 dark:text-zinc-950'
                    : 'text-stone-600 dark:text-zinc-300 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-stone-500 dark:text-zinc-400 hidden sm:inline">
            Files, Clipboard &amp; Camera work even before running the PC Helper.
          </span>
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
                  <div className="flex items-center gap-2.5">
                    <span className="card-icon-badge">
                      <Clipboard className="w-4 h-4" />
                    </span>
                    <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                      Clipboard Sync
                    </h3>
                  </div>
                  <span className="text-[11px] font-medium text-stone-500 dark:text-zinc-400">
                    PC ↔ Phone
                  </span>
                </div>

                {snapshot.clipboard?.text ? (
                  <div className="rounded-lg surface-well p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-stone-600 dark:text-zinc-400 font-medium">
                        From {snapshot.clipboard.fromDevice}
                      </span>
                      <button
                        onClick={copyReceivedClipboard}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-800 dark:text-zinc-200 hover:underline cursor-pointer"
                      >
                        {copiedClip ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        {copiedClip ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <div className="text-xs font-mono text-stone-800 dark:text-zinc-200 break-words max-h-24 overflow-y-auto">
                      {snapshot.clipboard.text}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-stone-500 dark:text-zinc-400 rounded-lg surface-well p-3 text-center">
                    Send a link or note below to copy it onto your phone.
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={clipInput}
                    onChange={(e) => setClipInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && sendClipboard()}
                    placeholder="Paste text to send to phone..."
                    className="flex-1 rounded-lg surface-well px-3 py-2 text-xs text-stone-900 dark:text-zinc-100 placeholder:text-stone-400 focus:outline-none focus:border-orange-500"
                  />
                  <button
                    onClick={sendClipboard}
                    className="px-3.5 py-2 rounded-lg bg-[#171614] hover:bg-stone-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-950 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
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
                  <div className="flex items-center gap-2.5">
                    <span className="card-icon-badge">
                      <Volume2 className="w-4 h-4" />
                    </span>
                    <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                      Playback &amp; Lock
                    </h3>
                  </div>
                  {!hostOnline && (
                    <button
                      onClick={() => setSetupOpen(true)}
                      className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      Helper offline
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-medium">
                  <button
                    onClick={() => triggerOsAction('slide_prev')}
                    className="py-2.5 px-3 rounded-lg surface-well hover:bg-stone-200/60 dark:hover:bg-zinc-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 text-stone-500 dark:text-zinc-400" />
                    Prev Slide
                  </button>
                  <button
                    onClick={() => triggerOsAction('slide_next')}
                    className="py-2.5 px-3 rounded-lg surface-well hover:bg-stone-200/60 dark:hover:bg-zinc-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowRight className="w-3.5 h-3.5 text-stone-500 dark:text-zinc-400" />
                    Next Slide
                  </button>
                  <button
                    onClick={() => triggerOsAction('vol_down')}
                    className="py-2.5 px-3 rounded-lg surface-well hover:bg-stone-200/60 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Vol -
                  </button>
                  <button
                    onClick={() => triggerOsAction('vol_up')}
                    className="py-2.5 px-3 rounded-lg surface-well hover:bg-stone-200/60 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Vol +
                  </button>
                  <button
                    onClick={() => triggerOsAction('play_pause')}
                    className="py-2.5 px-3 rounded-lg surface-well hover:bg-stone-200/60 dark:hover:bg-zinc-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 text-stone-500 dark:text-zinc-400" />
                    Play / Pause
                  </button>
                  <button
                    onClick={() => triggerOsAction('vol_mute')}
                    className="py-2.5 px-3 rounded-lg surface-well hover:bg-stone-200/60 dark:hover:bg-zinc-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <VolumeX className="w-3.5 h-3.5 text-stone-500 dark:text-zinc-400" />
                    Mute Sound
                  </button>
                  <button
                    onClick={() => triggerOsAction('lock')}
                    className="col-span-2 py-2.5 px-3 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-rose-700 dark:text-rose-300 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Lock Screen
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
                  <div className="flex items-center gap-2.5">
                    <span className="card-icon-badge">
                      <Sparkles className="w-4 h-4" />
                    </span>
                    <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                      Automation
                    </h3>
                  </div>

                  <div className="space-y-2.5">
                    {(snapshot.rules || []).map((rule) => {
                      const friendly = FRIENDLY_RULE_LABELS[rule.ruleKey] || rule;
                      return (
                        <label
                          key={rule.ruleKey}
                          className="flex items-start justify-between gap-3 rounded-lg surface-well p-3 cursor-pointer"
                        >
                          <div>
                            <div className="text-xs font-medium text-stone-900 dark:text-zinc-100">
                              {friendly.name}
                            </div>
                            <div className="text-[11px] text-stone-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                              {friendly.description}
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            checked={Boolean(rule.enabled)}
                            onChange={(e) => handleRuleToggle(rule.ruleKey, e.target.checked)}
                            className="mt-1 h-4 w-4 accent-[#ea580c] cursor-pointer"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="glass-panel rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="card-icon-badge">
                      <Terminal className="w-4 h-4" />
                    </span>
                    <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                      Activity Log
                    </h3>
                  </div>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                    {(snapshot.logs || []).length === 0 ? (
                      <p className="text-xs text-stone-500 dark:text-zinc-400">No activity yet.</p>
                    ) : (
                      snapshot.logs.map((log, idx) => (
                        <div
                          key={log._id || idx}
                          className="text-[11px] rounded-lg surface-well px-3 py-2 flex items-start justify-between gap-2"
                        >
                          <span className="text-stone-700 dark:text-zinc-300">
                            <span className="text-stone-500 dark:text-zinc-400 font-medium mr-1.5">
                              {KIND_LABELS[log.kind] || 'Event'}:
                            </span>
                            {log.summary}
                          </span>
                          <span className="text-[10px] text-stone-500 shrink-0 font-mono">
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
