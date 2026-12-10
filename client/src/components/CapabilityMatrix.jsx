import { CheckCircle2, Lock, AlertTriangle, ShieldCheck, Smartphone, Laptop } from 'lucide-react';

function Badge({ ok, label, warn }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
        ok
          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
          : warn
            ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
            : 'bg-rose-500/10 text-rose-300 border-rose-500/25'
      }`}
    >
      {ok ? <CheckCircle2 className="w-3 h-3" /> : warn ? <AlertTriangle className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
      {label}
    </span>
  );
}

export function CapabilityMatrix({ devices = [], hostAgent }) {
  return (
    <div className="glass-panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-cyan-400" />
          <h3 className="text-sm font-semibold tracking-wide text-slate-100">
            Live OS Sandbox & Capability Matrix
          </h3>
        </div>
        <span className="text-[11px] text-slate-400">{devices.length} registered</span>
      </div>

      {devices.length === 0 ? (
        <p className="text-xs text-slate-400">Waiting for devices to join the mesh...</p>
      ) : (
        <div className="space-y-2.5">
          {devices.map((dev) => {
            const caps = dev.capabilities || {};
            const isMobile = dev.role === 'mobile-remote';
            return (
              <div
                key={dev.deviceId}
                className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {isMobile ? (
                      <Smartphone className="w-4 h-4 text-cyan-400" />
                    ) : (
                      <Laptop className="w-4 h-4 text-indigo-400" />
                    )}
                    <div>
                      <div className="text-xs font-semibold text-slate-100 flex items-center gap-2">
                        {dev.name}
                        <span
                          className={`inline-block w-2 h-2 rounded-full ${
                            dev.online ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-600'
                          }`}
                        />
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {dev.os} · {dev.browser}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                    {isMobile ? 'Remote' : 'Hub'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Badge ok={true} label="Touchpad / Keys" />
                  <Badge ok={Boolean(caps.gyroAirMouse)} warn={!caps.gyroAirMouse} label={caps.gyroAirMouse ? '60Hz Gyro' : 'Gyro (HTTPS req)'} />
                  <Badge ok={Boolean(caps.webrtcP2P)} label="WebRTC P2P" />
                  <Badge ok={Boolean(caps.webBluetooth)} label={caps.webBluetooth ? 'WebBluetooth' : 'BLE Sandboxed'} />
                  <Badge ok={Boolean(hostAgent?.connected)} warn={!hostAgent?.connected} label={hostAgent?.connected ? 'OS Host Bridge' : 'OS Bridge Offline'} />
                </div>

                {caps.sandboxNotes && (
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    {caps.sandboxNotes}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
