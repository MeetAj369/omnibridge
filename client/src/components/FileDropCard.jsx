import { useRef, useState } from 'react';
import { CheckCircle2, Download, FileUp, ShieldCheck, Upload } from 'lucide-react';

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function transportLabel(transport) {
  if (transport === 'webrtc-p2p') return 'Direct P2P';
  if (transport === 'relay') return 'Cloud Relay';
  return 'Connecting';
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
      className={`glass-panel rounded-2xl p-5 space-y-3.5 transition ${
        dragOver ? 'ring-2 ring-orange-500 border-orange-500' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="card-icon-badge">
            <FileUp className="w-4 h-4" />
          </span>
          <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 truncate">
            File Transfer
          </h3>
        </div>
        <span className="text-[11px] text-stone-500 dark:text-zinc-400 whitespace-nowrap shrink-0">
          {directionLabel} · 100 MB
        </span>
      </div>

      <p className="text-xs text-stone-600 dark:text-zinc-400">
        Drop or choose any file type (.apk, .exe, .zip, video, PDF, photos) with SHA-256 checksums.
      </p>

      <input ref={inputRef} type="file" multiple onChange={handlePick} className="hidden" />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={`w-full py-3 px-4 rounded-lg border border-dashed text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition ${
          dragOver
            ? 'border-orange-500 bg-orange-500/10 text-orange-700 dark:text-orange-300'
            : 'border-stone-300 dark:border-zinc-700 surface-well hover:border-stone-400 dark:hover:border-zinc-600 text-stone-800 dark:text-zinc-200'
        }`}
      >
        <Upload className="w-4 h-4 text-[#ea580c] dark:text-[#fb923c]" />
        {transferState
          ? `Add to queue (${queueCount > 0 ? `${queueCount} waiting` : 'sending'})`
          : 'Choose or Drop Files'}
      </button>

      {errorMsg && (
        <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2.5">
          {errorMsg}
        </div>
      )}

      {transferState && (
        <div className="rounded-lg surface-well p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium truncate max-w-[180px]">{transferState.fileName}</span>
            <span className="font-mono text-stone-700 dark:text-zinc-300">
              {transferState.percent}% · {transportLabel(transferState.transport)}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-stone-200 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-[#ea580c] dark:bg-[#f97316] transition-all duration-150"
              style={{ width: `${transferState.percent}%` }}
            />
          </div>
        </div>
      )}

      {receivedFiles.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-medium text-stone-500 dark:text-zinc-400">
            Received
          </div>
          <div className={`space-y-2 ${compact ? 'max-h-40' : 'max-h-48'} overflow-y-auto`}>
            {receivedFiles.map((item) => (
              <div
                key={item.transferId}
                className="rounded-lg surface-well p-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate text-stone-900 dark:text-zinc-100">
                    {item.name}
                  </div>
                  <div className="text-[10px] text-stone-500 dark:text-zinc-400 flex flex-wrap items-center gap-1.5 mt-0.5">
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
                  className="shrink-0 px-2.5 py-1.5 rounded-md bg-[#171614] hover:bg-stone-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-950 text-[11px] font-semibold inline-flex items-center gap-1"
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
        <div className="text-[11px] text-stone-500 dark:text-zinc-400 flex items-center justify-between pt-2 border-t border-stone-200 dark:border-zinc-800">
          <span className="truncate">Last sent: {sentFiles[0].name}</span>
          <span className="font-mono shrink-0">{sentFiles[0].speedMbps} MB/s</span>
        </div>
      )}
    </div>
  );
}
