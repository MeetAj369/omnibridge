import { Activity, BatteryCharging, Cpu, HardDrive, HelpCircle, Wifi } from 'lucide-react';

function StatBox({ icon: Icon, label, value, sub, tone = 'cyan' }) {
  const colorMap = {
    cyan: 'text-cyan-600 dark:text-cyan-400',
    indigo: 'text-indigo-600 dark:text-indigo-400',
    emerald: 'text-emerald-600 dark:text-emerald-400',
    amber: 'text-amber-600 dark:text-amber-400'
  };

  return (
    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800/90 p-3 space-y-1">
      <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
        <span>{label}</span>
        <Icon className={`w-3.5 h-3.5 ${colorMap[tone]}`} />
      </div>
      <div className="text-lg font-mono font-bold text-slate-900 dark:text-slate-100">{value}</div>
      {sub && <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{sub}</div>}
    </div>
  );
}

function formatSpeedLabel(rttMs) {
  if (rttMs == null) return 'Measuring...';
  if (rttMs < 80) return 'Super Fast';
  if (rttMs < 220) return 'Smooth';
  return 'Cloud Delay';
}

export function TelemetryPanel({ hostAgent, telemetry, rttMs, onOpenSetup }) {
  const connected = Boolean(hostAgent?.connected);

  return (
    <div className="glass-panel rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Laptop Status &amp; Speed
          </h3>
        </div>
        {connected ? (
          <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full border bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
            {hostAgent.name} · Connected
          </span>
        ) : (
          <button
            onClick={onOpenSetup}
            className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full border bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/30 text-amber-700 dark:text-amber-300 cursor-pointer"
          >
            <HelpCircle className="w-3 h-3" />
            Helper Not Started
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <StatBox
          icon={Cpu}
          label="Processor Usage"
          value={telemetry?.cpuLoad != null ? `${telemetry.cpuLoad}%` : '--'}
          sub={telemetry?.cpuModel || 'Shows once laptop linked'}
          tone="cyan"
        />
        <StatBox
          icon={HardDrive}
          label="Memory (RAM)"
          value={telemetry?.memPercent != null ? `${telemetry.memPercent}%` : '--'}
          sub={
            telemetry?.memUsedGb != null
              ? `${telemetry.memUsedGb} of ${telemetry.memTotalGb} GB used`
              : 'Shows once laptop linked'
          }
          tone="indigo"
        />
        <StatBox
          icon={BatteryCharging}
          label="Laptop Battery"
          value={
            telemetry?.batteryPercent != null ? `${telemetry.batteryPercent}%` : 'Plugged / N/A'
          }
          sub={telemetry?.isCharging ? 'Charging' : 'Battery monitor'}
          tone="emerald"
        />
        <StatBox
          icon={Wifi}
          label="Connection Speed"
          value={rttMs != null ? `${rttMs} ms` : '--'}
          sub={formatSpeedLabel(rttMs)}
          tone="amber"
        />
      </div>
    </div>
  );
}
