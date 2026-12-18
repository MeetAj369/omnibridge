import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Download,
  ExternalLink,
  Info,
  Maximize2,
  Move,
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
  const [miniPipLarge, setMiniPipLarge] = useState(false);
  const [osPipActive, setOsPipActive] = useState(false);
  const [pipNotice, setPipNotice] = useState('');

  // Draggable coordinates for Floating Mini-PiP
  const [pipPos, setPipPos] = useState({ x: null, y: null });
  const dragRef = useRef({ active: false, offsetX: 0, offsetY: 0 });

  const hasVideo = Boolean(remoteStream);
  const hasRelay = Boolean(relayFrameUrl) && !hasVideo;
  const isLive = streaming && (hasVideo || hasRelay);

  const supportsNativeOsPip =
    typeof document !== 'undefined' &&
    (Boolean(document.pictureInPictureEnabled) ||
      (typeof HTMLVideoElement !== 'undefined' &&
        'webkitSupportsPresentationMode' in HTMLVideoElement.prototype));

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
    if (!isLive && relayPipVideoRef.current?.srcObject) {
      relayPipVideoRef.current.srcObject = null;
    }
  }, [remoteStream, isLive]);

  // Keep Mini-PiP video cleanly synced using a cloned stream so main preview never freezes on Safari
  useEffect(() => {
    const mini = miniPipVideoRef.current;
    if (!mini) return;
    let cloned = null;
    if (miniPipOpen && remoteStream) {
      cloned = remoteStream.clone();
      mini.srcObject = cloned;
      mini.play().catch(() => {});
    } else {
      mini.srcObject = null;
    }
    return () => {
      if (cloned) {
        cloned.getTracks().forEach((t) => t.stop());
      }
    };
  }, [remoteStream, miniPipOpen]);

  // Track native OS PiP events cleanly
  useEffect(() => {
    const v = videoRef.current;
    const rv = relayPipVideoRef.current;
    const onEnter = () => setOsPipActive(true);
    const onLeave = () => setOsPipActive(false);

    v?.addEventListener('enterpictureinpicture', onEnter);
    v?.addEventListener('leavepictureinpicture', onLeave);
    rv?.addEventListener('enterpictureinpicture', onEnter);
    rv?.addEventListener('leavepictureinpicture', onLeave);

    return () => {
      v?.removeEventListener('enterpictureinpicture', onEnter);
      v?.removeEventListener('leavepictureinpicture', onLeave);
      rv?.removeEventListener('enterpictureinpicture', onEnter);
      rv?.removeEventListener('leavepictureinpicture', onLeave);
    };
  }, []);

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

  async function toggleBrowserOsPip() {
    setPipNotice('');
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        setOsPipActive(false);
        return;
      }

      const targetVideo = hasVideo ? videoRef.current : relayPipVideoRef.current;
      if (!hasVideo && relayPipCanvasRef.current && targetVideo?.captureStream) {
        if (!targetVideo.srcObject) {
          targetVideo.srcObject = relayPipCanvasRef.current.captureStream(12);
        }
        await targetVideo.play().catch(() => {});
      }

      if (targetVideo) {
        await targetVideo.play().catch(() => {});
        if (document.pictureInPictureEnabled && typeof targetVideo.requestPictureInPicture === 'function') {
          await targetVideo.requestPictureInPicture();
          setOsPipActive(true);
          return;
        }
        if (
          typeof targetVideo.webkitSupportsPresentationMode === 'function' &&
          targetVideo.webkitSupportsPresentationMode('picture-in-picture')
        ) {
          targetVideo.webkitSetPresentationMode('picture-in-picture');
          setOsPipActive(true);
          return;
        }
      }
    } catch {
      // Fall back to in-app floating PiP cleanly
    }

    setMiniPipOpen(true);
    setPipNotice('Browser blocked OS pop-out — opened Floating Mini-PiP instead.');
    setTimeout(() => setPipNotice(''), 3000);
  }

  function startDrag(e) {
    const rect = e.currentTarget.parentElement.getBoundingClientRect();
    dragRef.current = {
      active: true,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  }

  function onDragMove(e) {
    if (!dragRef.current.active) return;
    const x = Math.max(8, Math.min(window.innerWidth - 220, e.clientX - dragRef.current.offsetX));
    const y = Math.max(8, Math.min(window.innerHeight - 150, e.clientY - dragRef.current.offsetY));
    setPipPos({ x, y });
  }

  function stopDrag() {
    dragRef.current.active = false;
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
              title="Refresh camera stream"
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

          {/* Rendered non-hidden (1x1 transparent) so Relay OS Picture-in-Picture works across Chrome/Edge */}
          <canvas ref={relayPipCanvasRef} className="w-px h-px opacity-0 pointer-events-none absolute -z-10" />
          <video ref={relayPipVideoRef} playsInline muted className="w-px h-px opacity-0 pointer-events-none absolute -z-10" />
        </div>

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
              Mode: {transport === 'relay' ? 'Relay Fallback (NAT safe)' : 'Direct WebRTC P2P'}
            </span>
            <span>Front &amp; Back Cam · 144p–4K UHD</span>
          </div>
        </div>

        {pipNotice && (
          <div className="text-[11px] text-amber-700 dark:text-amber-300 text-center">
            {pipNotice}
          </div>
        )}

        {isLive && (
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => setMiniPipOpen((v) => !v)}
              className="py-2.5 px-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <PictureInPicture2 className="w-3.5 h-3.5 text-amber-400" />
              {miniPipOpen ? 'Hide Float' : 'Float Mini'}
            </button>

            {supportsNativeOsPip && (
              <button
                onClick={toggleBrowserOsPip}
                className="py-2.5 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-amber-500" />
                {osPipActive ? 'Exit Pop' : 'Pop-Out'}
              </button>
            )}

            <button
              onClick={captureSnapshot}
              className={`${supportsNativeOsPip ? '' : 'col-span-2'} py-2.5 px-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer`}
            >
              <Camera className="w-3.5 h-3.5" />
              Snapshot
              <Download className="w-3 h-3 opacity-80" />
            </button>
          </div>
        )}
      </div>

      {/* Draggable & Resizable Floating Mini-PiP (Guaranteed across ALL devices & browsers) */}
      {miniPipOpen && isLive && (
        <div
          style={
            pipPos.x !== null
              ? { left: `${pipPos.x}px`, top: `${pipPos.y}px` }
              : { right: '16px', bottom: '16px' }
          }
          className={`fixed z-50 rounded-2xl overflow-hidden shadow-2xl border-2 border-amber-500/80 bg-slate-950 transition-[width] ${
            miniPipLarge ? 'w-96' : 'w-64'
          }`}
        >
          <div
            onPointerDown={startDrag}
            onPointerMove={onDragMove}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
            style={{ touchAction: 'none' }}
            className="px-3 py-1.5 bg-slate-900/95 flex items-center justify-between text-[11px] text-slate-200 cursor-grab active:cursor-grabbing"
          >
            <span className="font-semibold flex items-center gap-1.5">
              <Move className="w-3 h-3 text-amber-400" />
              PiP · {actualTier}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMiniPipLarge((v) => !v);
                }}
                className="p-0.5 rounded hover:bg-slate-800 cursor-pointer"
                title="Resize PiP"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMiniPipOpen(false);
                }}
                className="p-0.5 rounded hover:bg-slate-800 cursor-pointer"
                title="Close PiP"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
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
