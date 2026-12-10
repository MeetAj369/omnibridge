import { Activity, BatteryCharging, Cpu, HardDrive, Wifi } from 'lucide-react';

function StatBox({ icon: Icon, label, value, sub, tone = 'cyan' }) {
  const colorMap = {
    cyan: 'text-cyan-400',
    indigo: 'text-indigo-400',
    emerald: 'text-emerald-400',
    amber: 'text-amber-400'
  };

  return (
    <div className="rounded-xl bg-slate-900/75 border border-slate-800/90 p-3 space-y-1">
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span>{label}</span>
        <Icon className={`w-3.5 h-3.5 ${colorMap[tone]}`} />
      </div>
      <div className="text-lg font-mono font-bold text-slate-100">{value}</div>
      {sub && <div className="text-[10px] text-slate-500 truncate">{sub}</div>}
    </div>
  );
}

export function TelemetryPanel({ hostAgent, telemetry, rttMs }) {
  const connected = Boolean(hostAgent?.connected);

  return (
    <div className="glass-panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-slate-100">Host Hardware Telemetry</h3>
        </div>
        <span
          className={`text-[11px] px-2.5 py-0.5 rounded-full border ${
            connected
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
          }`}
        >
          {connected ? `${hostAgent.name} · Online` : 'Host Agent Not Running'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <StatBox
          icon={Cpu}
          label="CPU Load"
          value={telemetry?.cpuLoad != null ? `${telemetry.cpuLoad}%` : '--'}
          sub={telemetry?.cpuModel || 'Start host-agent'}
          tone="cyan"
        />
        <StatBox
          icon={HardDrive}
          label="Memory Used"
          value={telemetry?.memPercent != null ? `${telemetry.memPercent}%` : '--'}
          sub={
            telemetry?.memUsedGb != null
              ? `${telemetry.memUsedGb} / ${telemetry.memTotalGb} GB`
              : 'RAM stats'
          }
          tone="indigo"
        />
        <StatBox
          icon={BatteryCharging}
          label="Battery"
          value={
            telemetry?.batteryPercent != null ? `${telemetry.batteryPercent}%` : 'AC / N/A'
          }
          sub={telemetry?.isCharging ? 'Charging' : 'On Battery / Desktop'}
          tone="emerald"
        />
        <StatBox
          icon={Wifi}
          label="Mesh RTT"
          value={rttMs != null ? `${rttMs} ms` : '--'}
          sub="WebSocket Control Latency"
          tone="amber"
        />
      </div>
    </div>
  );
}
