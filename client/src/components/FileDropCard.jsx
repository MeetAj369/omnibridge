import { useRef, useState } from 'react';
import { CheckCircle2, Download, FileUp, ShieldCheck, Upload, Zap } from 'lucide-react';

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function transportLabel(transport) {
  if (transport === 'webrtc-p2p') return 'Direct P2P ⚡';
  if (transport === 'relay') return 'Cloud Relay 🔒';
  return 'Connecting...';
}

export function FileDropCard({
  onSendFile,
  onSendFiles,
  queueCount = 0,
  transferState,
  receivedFiles = [],
  sentFiles = [],
  errorMsg,
  directionLabel = 'PC ↔ Phone',
  compact = false
}) {
  const inputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);

  function dispatchFiles(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (files.length === 0) return;
    if (onSendFiles) {
      onSendFiles(files);
    } else if (onSendFile) {
      files.forEach((f) => onSendFile(f));
    }
  }

  function handlePick(e) {
    dispatchFiles(e.target.files);
    e.target.value = '';
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragOver(false);
    dispatchFiles(e.dataTransfer?.files);
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={`glass-panel rounded-2xl p-5 space-y-3.5 transition-all ${
        dragOver ? 'ring-2 ring-amber-500 border-amber-500 bg-amber-500/5' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileUp className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Send Files ({directionLabel})
          </h3>
        </div>
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          All Types · 100 MB Relay / Unlimited P2P
        </span>
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-400">
        Send any file (.apk, .exe, .zip, video, PDF, photos, docs) in batches with SHA-256 verification.
      </p>

      <input ref={inputRef} type="file" multiple onChange={handlePick} className="hidden" />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={`w-full py-3 px-4 rounded-xl border-2 border-dashed text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition ${
          dragOver
            ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200'
            : 'border-amber-500/45 hover:border-amber-500 bg-amber-500/5 hover:bg-amber-500/10 text-amber-700 dark:text-amber-300'
        }`}
      >
        <Upload className="w-4 h-4" />
        {transferState
          ? `Add More to Queue (${queueCount > 0 ? `${queueCount} waiting` : 'Sending...'})`
          : 'Choose or Drop Any Files'}
      </button>

      {errorMsg && (
        <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2.5">
          {errorMsg}
        </div>
      )}

      {transferState && (
        <div className="rounded-xl bg-slate-100 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold truncate max-w-[180px]">{transferState.fileName}</span>
            <span className="font-mono text-cyan-700 dark:text-cyan-300">
              {transferState.percent}% · {transportLabel(transferState.transport)}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-500 to-indigo-500 transition-all duration-150"
              style={{ width: `${transferState.percent}%` }}
            />
          </div>
        </div>
      )}

      {receivedFiles.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Received Files
          </div>
          <div className={`space-y-2 ${compact ? 'max-h-40' : 'max-h-48'} overflow-y-auto`}>
            {receivedFiles.map((item) => (
              <div
                key={item.transferId}
                className="rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate text-slate-900 dark:text-slate-100">
                    {item.name}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span>{formatBytes(item.size)}</span>
                    <span>·</span>
                    <span>{transportLabel(item.transport)}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 font-medium">
                      {item.verified ? <CheckCircle2 className="w-3 h-3" /> : <ShieldCheck className="w-3 h-3" />}
                      {item.verified ? 'Verified' : 'Checked'}
                    </span>
                  </div>
                </div>

                <a
                  href={item.url}
                  download={item.name}
                  className="shrink-0 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1"
                >
                  <Download className="w-3 h-3" />
                  Save
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {sentFiles.length > 0 && (
        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-800">
          <span className="inline-flex items-center gap-1">
            <Zap className="w-3 h-3 text-emerald-500" />
            Last sent: {sentFiles[0].name}
          </span>
          <span className="font-mono">{sentFiles[0].speedMbps} MB/s</span>
        </div>
      )}
    </div>
  );
}
