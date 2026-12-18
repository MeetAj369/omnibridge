import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  HelpCircle,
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
  const stageVideoRef = useRef(null);

  const [liveDims, setLiveDims] = useState({ w: 0, h: 0 });
  const [measuredFps, setMeasuredFps] = useState(0);
  const [miniPipOpen, setMiniPipOpen] = useState(false);
  const [miniPipLarge, setMiniPipLarge] = useState(false);
  const [stageViewOpen, setStageViewOpen] = useState(false);
  const [showUsageHelp, setShowUsageHelp] = useState(false);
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

  // Keep Stage View video synced via cloned stream so clean full-window capture works for OBS / Meet
  useEffect(() => {
    const stg = stageVideoRef.current;
    if (!stg) return;
    let cloned = null;
    if (stageViewOpen && remoteStream) {
      cloned = remoteStream.clone();
      stg.srcObject = cloned;
      stg.play().catch(() => {});
    } else {
      stg.srcObject = null;
    }
    return () => {
      if (cloned) cloned.getTracks().forEach((t) => t.stop());
    };
  }, [remoteStream, stageViewOpen]);

  useEffect(() => {
    if (!stageViewOpen) return;
    function onKey(e) {
      if (e.key === 'Escape') setStageViewOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stageViewOpen]);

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
      if (video.videoWidth && video.videoHeight) {
        setLiveDims((prev) =>
          prev.w === video.videoWidth && prev.h === video.videoHeight
            ? prev
            : { w: video.videoWidth, h: video.videoHeight }
        );
      }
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
      <div className="glass-panel rounded-2xl p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="card-icon-badge">
              <Video className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 leading-tight">
                Phone Camera
              </h3>
              <p className="text-[11px] text-stone-500 dark:text-zinc-400">
                144p–4K wireless webcam feed
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onReconnect}
              title="Refresh camera stream"
              className="p-1.5 rounded-lg glass-pill hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-600 dark:text-zinc-300 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <span
              className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                isLive
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                  : 'surface-well text-stone-600 dark:text-zinc-400'
              }`}
            >
              {isLive ? `Live · ${actualTier}` : 'Standby'}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-stone-600 dark:text-zinc-400 font-medium">Quality (144p–4K):</span>
          <select
            value={qualityId}
            onChange={(e) => onChangeQuality(e.target.value)}
            className="rounded-lg surface-well px-2.5 py-1.5 text-xs font-medium text-stone-900 dark:text-zinc-100 focus:outline-none focus:border-orange-500 cursor-pointer"
          >
            {CAMERA_QUALITY_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} ({p.width}×{p.height} · {p.tag})
              </option>
            ))}
          </select>
        </div>

        <div className="relative rounded-lg overflow-hidden bg-zinc-950 aspect-video border border-stone-200 dark:border-zinc-800 flex items-center justify-center">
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
            onResize={() => {
              if (videoRef.current?.videoWidth) {
                setLiveDims({
                  w: videoRef.current.videoWidth,
                  h: videoRef.current.videoHeight
                });
              }
            }}
            className={`w-full h-full object-contain ${hasVideo ? 'block' : 'hidden'}`}
          />

          {hasRelay && (
            <img
              src={relayFrameUrl}
              alt="Live phone camera relay"
              className="w-full h-full object-contain"
            />
          )}

          {!isLive && (
            <div className="text-center px-4 space-y-1.5">
              <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mx-auto">
                <VideoOff className="w-5 h-5 text-zinc-400" />
              </div>
              <div className="text-xs font-medium text-zinc-200">Camera Standby</div>
              <p className="text-[11px] text-zinc-400 max-w-[230px] mx-auto leading-relaxed">
                Open <strong>Camera</strong> on your phone, pick <strong>144p to 4K</strong>, and tap Back or Front Cam.
              </p>
            </div>
          )}

          {/* Rendered non-hidden (1x1 transparent) so Relay OS Picture-in-Picture works across Chrome/Edge */}
          <canvas ref={relayPipCanvasRef} className="w-px h-px opacity-0 pointer-events-none absolute -z-10" />
          <video ref={relayPipVideoRef} playsInline muted className="w-px h-px opacity-0 pointer-events-none absolute -z-10" />
        </div>

        <div className="rounded-lg surface-well px-3 py-2 text-[11px] space-y-1">
          <div className="flex items-center justify-between text-stone-700 dark:text-zinc-300 font-medium">
            <span className="inline-flex items-center gap-1">
              <Info className="w-3.5 h-3.5 text-stone-400 dark:text-zinc-500" />
              {isLive
                ? `${actualW}×${actualH} (${actualTier}) · ${displayFps} FPS`
                : `Target: ${preset.width}×${preset.height} (${preset.label}) · ${preset.fps} FPS`}
            </span>
            <span className="font-mono text-stone-600 dark:text-zinc-300">
              {preset.bitrateLabel}
            </span>
          </div>
          <div className="text-[10px] text-stone-500 dark:text-zinc-500 flex items-center justify-between">
            <span>
              Mode: {transport === 'relay' ? 'Relay Fallback (NAT safe)' : 'Direct WebRTC P2P'}
            </span>
            <span>Front &amp; Back · 144p–4K</span>
          </div>
        </div>

        {pipNotice && (
          <div className="text-[11px] text-amber-700 dark:text-amber-300 text-center">
            {pipNotice}
          </div>
        )}

        {isLive && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              onClick={() => setStageViewOpen(true)}
              className="py-2.5 px-2 rounded-lg surface-well hover:bg-stone-200/70 dark:hover:bg-zinc-800 text-stone-800 dark:text-zinc-100 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition"
              title="Clean borderless view for OBS Virtual Camera or Meet screen sharing"
            >
              <Maximize2 className="w-3.5 h-3.5 text-[#ea580c] dark:text-[#fb923c]" />
              Stage
            </button>

            <button
              onClick={() => setMiniPipOpen((v) => !v)}
              className="py-2.5 px-2 rounded-lg bg-[#171614] hover:bg-stone-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-950 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition"
            >
              <PictureInPicture2 className="w-3.5 h-3.5" />
              {miniPipOpen ? 'Hide Float' : 'Float Mini'}
            </button>

            {supportsNativeOsPip && (
              <button
                onClick={toggleBrowserOsPip}
                className="py-2.5 px-2 rounded-lg surface-well hover:bg-stone-200/70 dark:hover:bg-zinc-800 text-stone-800 dark:text-zinc-100 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#ea580c] dark:text-[#fb923c]" />
                {osPipActive ? 'Exit Pop' : 'Pop-Out'}
              </button>
            )}

            <button
              onClick={captureSnapshot}
              className={`${supportsNativeOsPip ? '' : 'col-span-2'} py-2.5 px-2 rounded-lg bg-[#ea580c] hover:bg-[#c2410c] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition`}
            >
              <Camera className="w-3.5 h-3.5" />
              Snapshot
              <Download className="w-3 h-3 opacity-80" />
            </button>
          </div>
        )}

        <div className="pt-1 border-t border-stone-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setShowUsageHelp((v) => !v)}
            className="w-full flex items-center justify-between text-[11px] font-medium text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-100 py-1 cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5 text-[#ea580c] dark:text-[#fb923c]" />
              How to use in Meet, Zoom, Interviews &amp; Lab Demos
            </span>
            {showUsageHelp ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showUsageHelp && (
            <div className="mt-2 rounded-xl surface-well p-3 space-y-2 text-[11px] text-stone-600 dark:text-zinc-300 leading-relaxed">
              <div>
                <strong className="text-stone-900 dark:text-zinc-100">1. Lab Demos &amp; Whiteboard (Meet / Zoom / Teams):</strong>{' '}
                Tap <strong>Start Back Cam</strong> on your phone → click <strong>Pop-Out</strong> or <strong>Stage</strong> → in your call click <strong>Share Screen / Window</strong> and pick OmniBridge.
              </div>
              <div>
                <strong className="text-stone-900 dark:text-zinc-100">2. Interviews as a Webcam (OBS Virtual Camera):</strong>{' '}
                Open <strong>Stage</strong> for borderless video → in <strong>OBS Studio</strong> add <em>Window Capture</em> → click <strong>Start Virtual Camera</strong> → select <em>OBS Virtual Camera</em> in Zoom, Meet, or Teams.
              </div>
              <div className="text-[10px] text-stone-500 dark:text-zinc-400">
                Tip: Hold your phone sideways for 16:9 landscape; Back Cam unlocks up to 4K while some phone selfie cameras and Wi-Fi links settle at 720p–1080p.
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Clean Borderless Stage View (for OBS Window Capture or Meet/Zoom Screen Share) */}
      {stageViewOpen && isLive && (
        <div
          onClick={() => setStageViewOpen(false)}
          className="fixed inset-0 z-50 bg-black flex items-center justify-center p-2"
        >
          <button
            type="button"
            onClick={() => setStageViewOpen(false)}
            className="fixed top-4 right-4 z-50 px-3 py-1.5 rounded-full bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Exit Stage (ESC)
          </button>
          {hasVideo ? (
            <video
              ref={stageVideoRef}
              onClick={(e) => e.stopPropagation()}
              playsInline
              autoPlay
              muted
              className="max-w-full max-h-full w-full h-full object-contain"
            />
          ) : (
            <img
              src={relayFrameUrl}
              onClick={(e) => e.stopPropagation()}
              alt="Clean Camera Stage View"
              className="max-w-full max-h-full w-full h-full object-contain"
            />
          )}
        </div>
      )}

      {/* Draggable & Resizable Floating Mini-PiP (Guaranteed across ALL devices & browsers) */}
      {miniPipOpen && isLive && (
        <div
          style={
            pipPos.x !== null
              ? { left: `${pipPos.x}px`, top: `${pipPos.y}px` }
              : { right: '16px', bottom: '16px' }
          }
          className={`fixed z-50 rounded-2xl overflow-hidden shadow-2xl border-2 border-[#ea580c] bg-zinc-950 transition-[width] ${
            miniPipLarge ? 'w-96' : 'w-64'
          }`}
        >
          <div
            onPointerDown={startDrag}
            onPointerMove={onDragMove}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
            style={{ touchAction: 'none' }}
            className="px-3 py-1.5 bg-zinc-900 flex items-center justify-between text-[11px] text-zinc-200 cursor-grab active:cursor-grabbing"
          >
            <span className="font-semibold flex items-center gap-1.5">
              <Move className="w-3 h-3 text-[#fb923c]" />
              PiP · {actualTier}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMiniPipLarge((v) => !v);
                }}
                className="p-0.5 rounded hover:bg-zinc-800 cursor-pointer"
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
                className="p-0.5 rounded hover:bg-zinc-800 cursor-pointer"
                title="Close PiP"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="aspect-video bg-black">
            {hasVideo ? (
              <video ref={miniPipVideoRef} playsInline autoPlay muted className="w-full h-full object-contain" />
            ) : (
              <img src={relayFrameUrl} alt="Mini PiP stream" className="w-full h-full object-contain" />
            )}
          </div>
        </div>
      )}
    </>
  );
}
