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
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="glass-panel rounded-3xl max-w-2xl w-full p-6 space-y-5 text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Gauge className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
              Live Performance &amp; Architecture Benchmarks
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Real-time network latency, file transfer speeds, and system telemetry.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Latency Stats + Live Sparkline */}
        <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-emerald-500" />
              Control Latency (WebSocket Round-Trip)
            </span>
            <span className="text-[11px] text-slate-500">{rttHistory.length} live samples</span>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              ['Current', stats.current],
              ['Average', stats.avg],
              ['Best', stats.min],
              ['p95 Peak', stats.p95]
            ].map(([lbl, val]) => (
              <div
                key={lbl}
                className="rounded-xl bg-white dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 py-2"
              >
                <div className="text-[10px] text-slate-500">{lbl}</div>
                <div className="text-sm font-mono font-bold text-cyan-700 dark:text-cyan-300">{val}</div>
              </div>
            ))}
          </div>

          {/* Live Bar Chart */}
          <div className="h-20 flex items-end gap-1 pt-2 px-1 rounded-xl bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            {rttHistory.length === 0 ? (
              <div className="w-full text-center text-xs text-slate-400 self-center">
                Collecting ping telemetry...
              </div>
            ) : (
              rttHistory.map((val, i) => (
                <div
                  key={i}
                  title={`${val} ms`}
                  className="flex-1 rounded-t bg-gradient-to-t from-cyan-500 to-indigo-500 transition-all"
                  style={{ height: `${Math.max(10, Math.round((val / maxSample) * 100))}%` }}
                />
              ))
            )}
          </div>
        </div>

        {/* Phone & Laptop Resource Comparison */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
            <div className="font-bold flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
              <Cpu className="w-4 h-4" /> Laptop Host Telemetry
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              CPU: <strong>{telemetry?.cpuModel || 'Offline'}</strong>
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              Load / RAM:{' '}
              <strong>
                {telemetry ? `${telemetry.cpuLoad}% CPU · ${telemetry.memPercent}% RAM` : '--'}
              </strong>
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              Display: <strong>{telemetry?.screen || '--'}</strong>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
            <div className="font-bold flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <Battery className="w-4 h-4" /> Connected Phone Telemetry
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              Battery:{' '}
              <strong>
                {mobileTelemetry?.batteryPercent != null
                  ? `${mobileTelemetry.batteryPercent}%${mobileTelemetry.isCharging ? ' (Charging)' : ''}`
                  : 'Waiting / Not exposed by iOS Safari'}
              </strong>
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              Network Type: <strong>{mobileTelemetry?.networkType || '--'}</strong>
            </div>
          </div>
        </div>

        {/* Transfer Throughput Benchmarks */}
        <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
          <div className="text-xs font-bold flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-amber-500" />
            Verified File Transfer Benchmarks (Direct WebRTC P2P vs. Relay)
          </div>

          {fileLogs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Send any file between your phone and laptop to record real MB/s speed and SHA-256 verification.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {fileLogs.map((log, i) => (
                <div
                  key={log._id || i}
                  className="text-[11px] rounded-xl bg-white dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between gap-2"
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

        {/* Engineering Highlights */}
        <div className="rounded-2xl bg-cyan-500/10 border border-cyan-500/30 p-3.5 text-[11px] text-slate-700 dark:text-slate-300 space-y-1">
          <div className="font-bold flex items-center gap-1.5 text-cyan-800 dark:text-cyan-300">
            <ShieldCheck className="w-4 h-4" />
            Hybrid Architecture &amp; Cross-OS Design
          </div>
          <p className="leading-relaxed">
            OmniBridge pairs browser-native WebRTC (DataChannel P2P + Video), 60Hz DeviceOrientation filtering, and automatic Socket Relay NAT fallback with a local Node.js OS Host Agent so mouse control, screen locking, camera streaming, and verified file transfers work across Windows, macOS, Android, and iPhone.
          </p>
        </div>
      </div>
    </div>
  );
}
