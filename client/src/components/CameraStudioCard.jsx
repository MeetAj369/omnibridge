import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Info,
  PictureInPicture2,
  RefreshCw,
  Video,
  VideoOff,
  X
} from 'lucide-react';
import { CAMERA_QUALITY_PRESETS, classifyActualResolution, getCameraPreset } from '../utils/cameraPresets';

export function CameraStudioCard({
  streaming,
  remoteStream,
  relayFrameUrl,
  qualityId,
  transport,
  streamMeta,
  onChangeQuality,
  onReconnect
}) {
  const videoRef = useRef(null);
  const relayPipCanvasRef = useRef(null);
  const relayPipVideoRef = useRef(null);
  const miniPipVideoRef = useRef(null);

  const [liveDims, setLiveDims] = useState({ w: 0, h: 0 });
  const [measuredFps, setMeasuredFps] = useState(0);
  const [miniPipOpen, setMiniPipOpen] = useState(false);
  const [pipNotice, setPipNotice] = useState('');

  const hasVideo = Boolean(remoteStream);
  const hasRelay = Boolean(relayFrameUrl) && !hasVideo;
  const isLive = streaming && (hasVideo || hasRelay);

  // Attach WebRTC stream to main & mini-PiP video elements
  useEffect(() => {
    const el = videoRef.current;
    if (el) {
      if (remoteStream) {
        el.srcObject = remoteStream;
        el.play().catch(() => {});
      } else {
        el.srcObject = null;
        setLiveDims({ w: 0, h: 0 });
      }
    }
    const mini = miniPipVideoRef.current;
    if (mini) {
      if (remoteStream) {
        mini.srcObject = remoteStream;
        mini.play().catch(() => {});
      } else {
        mini.srcObject = null;
      }
    }
  }, [remoteStream, miniPipOpen]);

  // Measure live WebRTC FPS
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !remoteStream) {
      setMeasuredFps(0);
      return;
    }

    let frames = 0;
    let rafId = null;
    let lastTick = performance.now();

    function countFrame() {
      frames += 1;
      const now = performance.now();
      if (now - lastTick >= 1000) {
        setMeasuredFps(frames);
        frames = 0;
        lastTick = now;
      }
      if (video.requestVideoFrameCallback) {
        rafId = video.requestVideoFrameCallback(countFrame);
      } else {
        rafId = requestAnimationFrame(countFrame);
      }
    }

    if (video.requestVideoFrameCallback) {
      rafId = video.requestVideoFrameCallback(countFrame);
    } else {
      rafId = requestAnimationFrame(countFrame);
    }

    return () => {
      if (video.cancelVideoFrameCallback && rafId) {
        video.cancelVideoFrameCallback(rafId);
      } else if (rafId) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [remoteStream]);

  // Paint Relay frames onto hidden canvas so native PiP also works in Relay mode where supported
  useEffect(() => {
    if (!hasRelay || !relayFrameUrl) return;
    const canvas = relayPipCanvasRef.current;
    if (!canvas) return;
    const img = new Image();
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
    };
    img.src = relayFrameUrl;
  }, [hasRelay, relayFrameUrl]);

  function captureSnapshot() {
    const canvas = document.createElement('canvas');
    if (hasVideo && videoRef.current?.videoWidth) {
      const v = videoRef.current;
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      canvas.getContext('2d').drawImage(v, 0, 0, canvas.width, canvas.height);
    } else if (hasRelay && relayPipCanvasRef.current?.width) {
      const c = relayPipCanvasRef.current;
      canvas.width = c.width;
      canvas.height = c.height;
      canvas.getContext('2d').drawImage(c, 0, 0);
    } else {
      return;
    }
    const link = document.createElement('a');
    link.download = `omnibridge-photo-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  /**
   * Universal PiP: tries native OS Picture-in-Picture (Chrome, Edge, Android, Safari/iOS),
   * and falls back cleanly to an in-app Floating Mini-PiP window across ALL browsers.
   */
  async function toggleUniversalPiP() {
    setPipNotice('');
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        return;
      }

      const targetVideo = hasVideo ? videoRef.current : relayPipVideoRef.current;
      if (!hasVideo && relayPipCanvasRef.current && targetVideo && relayPipCanvasRef.current.captureStream) {
        if (!targetVideo.srcObject) {
          targetVideo.srcObject = relayPipCanvasRef.current.captureStream(12);
          await targetVideo.play().catch(() => {});
        }
      }

      if (targetVideo) {
        if (document.pictureInPictureEnabled && typeof targetVideo.requestPictureInPicture === 'function') {
          await targetVideo.requestPictureInPicture();
          return;
        }
        if (
          typeof targetVideo.webkitSupportsPresentationMode === 'function' &&
          targetVideo.webkitSupportsPresentationMode('picture-in-picture')
        ) {
          targetVideo.webkitSetPresentationMode('picture-in-picture');
          return;
        }
      }
    } catch {
      // Fallback gracefully to in-app floating Mini-PiP
    }

    setMiniPipOpen((prev) => !prev);
    setPipNotice('Using built-in Floating Mini-PiP window (works on all browsers).');
    setTimeout(() => setPipNotice(''), 3000);
  }

  const preset = getCameraPreset(qualityId);
  const actualW = hasVideo ? liveDims.w || streamMeta?.width : streamMeta?.width;
  const actualH = hasVideo ? liveDims.h || streamMeta?.height : streamMeta?.height;
  const actualTier = actualW ? classifyActualResolution(actualW, actualH) : preset.label;
  const displayFps = hasVideo ? measuredFps || streamMeta?.fps || preset.fps : streamMeta?.fps || 12;

  return (
    <>
      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Video className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Wireless Phone Camera
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onReconnect}
              title="Refresh camera link"
              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <span
              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                isLive
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              {isLive ? `Live · ${actualTier}` : 'Standby'}
            </span>
          </div>
        </div>

        {/* 144p to 4K Quality Selector */}
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-600 dark:text-slate-400 font-medium">Quality (144p–4K):</span>
          <select
            value={qualityId}
            onChange={(e) => onChangeQuality(e.target.value)}
            className="rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500 cursor-pointer"
          >
            {CAMERA_QUALITY_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} ({p.width}×{p.height} · {p.tag})
              </option>
            ))}
          </select>
        </div>

        {/* Video / Relay Preview Frame */}
        <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-video border border-slate-200 dark:border-slate-800 flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            autoPlay
            muted
            onLoadedMetadata={() => {
              if (videoRef.current?.videoWidth) {
                setLiveDims({
                  w: videoRef.current.videoWidth,
                  h: videoRef.current.videoHeight
                });
              }
            }}
            className={`w-full h-full object-cover ${hasVideo ? 'block' : 'hidden'}`}
          />

          {hasRelay && (
            <img
              src={relayFrameUrl}
              alt="Live phone camera relay"
              className="w-full h-full object-cover"
            />
          )}

          {!isLive && (
            <div className="text-center px-4 space-y-1.5">
              <VideoOff className="w-7 h-7 text-slate-500 mx-auto" />
              <div className="text-xs font-medium text-slate-300">No camera stream active</div>
              <p className="text-[11px] text-slate-400">
                Open the <strong>Camera</strong> tab on your phone, pick <strong>144p to 4K</strong>, and tap Start.
              </p>
            </div>
          )}

          {/* Hidden helpers for Relay PiP */}
          <canvas ref={relayPipCanvasRef} className="hidden" />
          <video ref={relayPipVideoRef} playsInline muted className="hidden" />
        </div>

        {/* Live 144p-4K Stream Information Bar */}
        <div className="rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 px-3 py-2 text-[11px] space-y-1">
          <div className="flex items-center justify-between text-slate-700 dark:text-slate-300 font-medium">
            <span className="inline-flex items-center gap-1">
              <Info className="w-3.5 h-3.5 text-amber-500" />
              {isLive
                ? `${actualW}×${actualH} (${actualTier}) · ${displayFps} FPS`
                : `Target: ${preset.width}×${preset.height} (${preset.label}) · ${preset.fps} FPS`}
            </span>
            <span className="font-mono text-amber-700 dark:text-amber-300">
              {preset.bitrateLabel}
            </span>
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>
              Mode: {transport === 'relay' ? 'Relay Fallback 🔒 (NAT safe)' : 'Direct WebRTC P2P ⚡'}
            </span>
            <span>Supports 144p – 4K UHD</span>
          </div>
        </div>

        {pipNotice && (
          <div className="text-[11px] text-amber-700 dark:text-amber-300 text-center">
            {pipNotice}
          </div>
        )}

        {isLive && (
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={toggleUniversalPiP}
              className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PictureInPicture2 className="w-4 h-4 text-amber-400" />
              {miniPipOpen ? 'Close PiP' : 'Float PiP'}
            </button>

            <button
              onClick={captureSnapshot}
              className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              Snapshot
              <Download className="w-3.5 h-3.5 opacity-80" />
            </button>
          </div>
        )}
      </div>

      {/* Universal In-App Floating Mini-PiP Window (Works on ALL Browsers & Devices) */}
      {miniPipOpen && isLive && (
        <div className="fixed bottom-4 right-4 z-50 w-72 rounded-2xl overflow-hidden shadow-2xl border-2 border-amber-500/70 bg-slate-950">
          <div className="px-3 py-1.5 bg-slate-900/95 flex items-center justify-between text-[11px] text-slate-200">
            <span className="font-semibold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              PiP · {actualTier}
            </span>
            <button
              onClick={() => setMiniPipOpen(false)}
              className="p-0.5 rounded hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="aspect-video bg-black">
            {hasVideo ? (
              <video ref={miniPipVideoRef} playsInline autoPlay muted className="w-full h-full object-cover" />
            ) : (
              <img src={relayFrameUrl} alt="Mini PiP stream" className="w-full h-full object-cover" />
            )}
          </div>
        </div>
      )}
    </>
  );
}
