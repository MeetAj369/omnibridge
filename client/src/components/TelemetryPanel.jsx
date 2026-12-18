import { Activity, BatteryCharging, Cpu, HardDrive, HelpCircle, Wifi } from 'lucide-react';

function StatBox({ icon: Icon, label, value, sub }) {
  return (
    <div className="rounded-lg surface-well p-3 space-y-1 min-w-0">
      <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-stone-500 dark:text-zinc-400">
        <span className="truncate">{label}</span>
        <Icon className="w-3.5 h-3.5 text-stone-400 dark:text-zinc-500 shrink-0" />
      </div>
      <div className="text-base sm:text-lg font-mono font-semibold text-stone-900 dark:text-zinc-100 whitespace-nowrap truncate">
        {value}
      </div>
      {sub && <div className="text-[10px] text-stone-500 dark:text-zinc-500 truncate">{sub}</div>}
    </div>
  );
}

function formatSpeedLabel(rttMs) {
  if (rttMs == null) return 'Waiting';
  if (rttMs < 80) return 'Low latency';
  if (rttMs < 220) return 'Normal';
  return 'Cloud route';
}

export function TelemetryPanel({ hostAgent, telemetry, rttMs, onOpenSetup }) {
  const connected = Boolean(hostAgent?.connected);

  return (
    <div className="glass-panel rounded-2xl p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="card-icon-badge">
            <Activity className="w-4 h-4" />
          </span>
          <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 truncate">
            PC Telemetry
          </h3>
        </div>
        {connected ? (
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 shrink-0 whitespace-nowrap">
            {hostAgent.name} · Connected
          </span>
        ) : (
          <button
            onClick={onOpenSetup}
            className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border bg-rose-500/10 hover:bg-rose-500/15 border-rose-500/35 text-rose-700 dark:text-rose-300 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <HelpCircle className="w-3 h-3" />
            Not Connected
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <StatBox
          icon={Cpu}
          label="CPU Load"
          value={telemetry?.cpuLoad != null ? `${telemetry.cpuLoad}%` : '--'}
          sub={telemetry?.cpuModel || 'Requires helper'}
        />
        <StatBox
          icon={HardDrive}
          label="Memory"
          value={telemetry?.memPercent != null ? `${telemetry.memPercent}%` : '--'}
          sub={
            telemetry?.memUsedGb != null
              ? `${telemetry.memUsedGb} / ${telemetry.memTotalGb} GB`
              : 'Requires helper'
          }
        />
        <StatBox
          icon={BatteryCharging}
          label="Battery"
          value={
            telemetry?.batteryPercent != null ? `${telemetry.batteryPercent}%` : 'AC Power'
          }
          sub={telemetry?.isCharging ? 'Charging' : 'Power monitor'}
        />
        <StatBox
          icon={Wifi}
          label="Latency"
          value={rttMs != null ? `${rttMs} ms` : '--'}
          sub={formatSpeedLabel(rttMs)}
        />
      </div>
    </div>
  );
}
