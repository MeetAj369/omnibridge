import { useEffect, useRef, useState } from 'react';
import { Camera, Download, Video, VideoOff } from 'lucide-react';

export function CameraStudioCard({ streaming, remoteStream }) {
  const videoRef = useRef(null);
  const [resolution, setResolution] = useState('');

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (remoteStream) {
      el.srcObject = remoteStream;
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
      setResolution('');
    }
  }, [remoteStream]);

  function captureSnapshot() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const link = document.createElement('a');
    link.download = `omnibridge-photo-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  return (
    <div className="glass-panel rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Video className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Wireless Phone Camera
          </h3>
        </div>
        <span
          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
            streaming && remoteStream
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
          }`}
        >
          {streaming && remoteStream ? `Live${resolution ? ` · ${resolution}` : ''}` : 'Standby'}
        </span>
      </div>

      <div className="relative rounded-xl overflow-hidden bg-slate-900 aspect-video border border-slate-200 dark:border-slate-800 flex items-center justify-center">
        <video
          ref={videoRef}
          playsInline
          autoPlay
          muted
          onLoadedMetadata={() => {
            if (videoRef.current?.videoWidth) {
              setResolution(`${videoRef.current.videoWidth}×${videoRef.current.videoHeight}`);
            }
          }}
          className={`w-full h-full object-cover ${remoteStream ? 'block' : 'hidden'}`}
        />

        {!remoteStream && (
          <div className="text-center px-4 space-y-1.5">
            <VideoOff className="w-7 h-7 text-slate-500 mx-auto" />
            <div className="text-xs font-medium text-slate-300">No camera stream active</div>
            <p className="text-[11px] text-slate-400">
              Open the <strong>Camera</strong> tab on your phone to use it as a wireless webcam or document scanner.
            </p>
          </div>
        )}
      </div>

      {remoteStream && (
        <button
          onClick={captureSnapshot}
          className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Camera className="w-4 h-4" />
          Take Snapshot (Save PNG)
          <Download className="w-3.5 h-3.5 opacity-80" />
        </button>
      )}
    </div>
  );
}
