import { Activity, Battery, Cpu, Gauge, ShieldCheck, X, Zap } from 'lucide-react';

function calcStats(samples) {
  if (!samples.length) return { current: '--', avg: '--', min: '--', p95: '--' };
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = samples.reduce((a, b) => a + b, 0);
  const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return {
    current: `${samples[samples.length - 1]} ms`,
    avg: `${Math.round(sum / samples.length)} ms`,
    min: `${sorted[0]} ms`,
    p95: `${sorted[p95Idx]} ms`
  };
}

export function BenchmarksModal({
  open,
  onClose,
  rttHistory = [],
  logs = [],
  telemetry,
  mobileTelemetry
}) {
  if (!open) return null;

  const stats = calcStats(rttHistory);
  const maxSample = Math.max(100, ...rttHistory);
  const fileLogs = logs.filter((l) => l.kind === 'file');

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel rounded-2xl max-w-2xl w-full p-6 space-y-5 text-stone-900 dark:text-zinc-100 max-h-[90vh] overflow-y-auto cursor-default"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <Gauge className="w-5 h-5 text-stone-500 dark:text-zinc-400" />
            <div>
              <h2 className="text-base font-semibold">Connection Benchmarks</h2>
              <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
                Live round-trip latency, transfer throughput, and hardware metrics.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg glass-pill hover:bg-stone-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl surface-well p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-emerald-500" />
              WebSocket Latency
            </span>
            <span className="text-[11px] text-stone-500 dark:text-zinc-400">{rttHistory.length} samples</span>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              ['Current', stats.current],
              ['Average', stats.avg],
              ['Best', stats.min],
              ['p95', stats.p95]
            ].map(([lbl, val]) => (
              <div
                key={lbl}
                className="rounded-lg glass-panel py-2"
              >
                <div className="text-[10px] text-stone-500 dark:text-zinc-400">{lbl}</div>
                <div className="text-sm font-mono font-semibold text-stone-900 dark:text-zinc-100">{val}</div>
              </div>
            ))}
          </div>

          <div className="h-20 flex items-end gap-1 pt-2 px-1 rounded-lg glass-panel">
            {rttHistory.length === 0 ? (
              <div className="w-full text-center text-xs text-stone-400 self-center">
                Collecting ping samples...
              </div>
            ) : (
              rttHistory.map((val, i) => (
                <div
                  key={i}
                  title={`${val} ms`}
                  className="flex-1 rounded-t bg-[#ea580c] dark:bg-[#f97316] transition-all"
                  style={{ height: `${Math.max(10, Math.round((val / maxSample) * 100))}%` }}
                />
              ))
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl surface-well p-4 space-y-1.5">
            <div className="font-semibold flex items-center gap-1.5 text-stone-800 dark:text-zinc-200">
              <Cpu className="w-4 h-4 text-stone-500" /> Computer Hardware
            </div>
            <div className="text-stone-600 dark:text-zinc-400">
              CPU: <strong className="text-stone-900 dark:text-zinc-100">{telemetry?.cpuModel || 'Offline'}</strong>
            </div>
            <div className="text-stone-600 dark:text-zinc-400">
              Load / RAM:{' '}
              <strong className="text-stone-900 dark:text-zinc-100">
                {telemetry ? `${telemetry.cpuLoad}% CPU · ${telemetry.memPercent}% RAM` : '--'}
              </strong>
            </div>
            <div className="text-stone-600 dark:text-zinc-400">
              Display: <strong className="text-stone-900 dark:text-zinc-100">{telemetry?.screen || '--'}</strong>
            </div>
          </div>

          <div className="rounded-xl surface-well p-4 space-y-1.5">
            <div className="font-semibold flex items-center gap-1.5 text-stone-800 dark:text-zinc-200">
              <Battery className="w-4 h-4 text-stone-500" /> Phone Telemetry
            </div>
            <div className="text-stone-600 dark:text-zinc-400">
              Battery:{' '}
              <strong className="text-stone-900 dark:text-zinc-100">
                {mobileTelemetry?.batteryPercent != null
                  ? `${mobileTelemetry.batteryPercent}%${mobileTelemetry.isCharging ? ' (Charging)' : ''}`
                  : 'Not exposed by browser'}
              </strong>
            </div>
            <div className="text-stone-600 dark:text-zinc-400">
              Network: <strong className="text-stone-900 dark:text-zinc-100">{mobileTelemetry?.networkType || '--'}</strong>
            </div>
          </div>
        </div>

        <div className="rounded-xl surface-well p-4 space-y-2.5">
          <div className="text-xs font-semibold flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-stone-500" />
            Recent File Transfers
          </div>

          {fileLogs.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              No file transfers recorded in this session yet.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {fileLogs.map((log, i) => (
                <div
                  key={log._id || i}
                  className="text-[11px] rounded-lg glass-panel px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="truncate">{log.summary}</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 shrink-0">
                    {log.speedMbps ? `${log.speedMbps} MB/s` : 'Verified'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl surface-well p-3.5 text-[11px] text-stone-600 dark:text-zinc-400 space-y-1">
          <div className="font-semibold flex items-center gap-1.5 text-stone-800 dark:text-zinc-200">
            <ShieldCheck className="w-4 h-4 text-stone-500" />
            Architecture
          </div>
          <p className="leading-relaxed">
            Peer-to-peer WebRTC channels handle low-latency input, files, and video on local networks with automatic encrypted cloud relay fallback across strict NATs.
          </p>
        </div>
      </div>
    </div>
  );
}
