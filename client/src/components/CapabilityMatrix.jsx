import { useState } from 'react';
import { CheckCircle2, Lock, AlertTriangle, ShieldCheck, Smartphone, Laptop, Code2 } from 'lucide-react';

function Badge({ ok, label, warn }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
        ok
          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
          : warn
            ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
            : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25'
      }`}
    >
      {ok ? <CheckCircle2 className="w-3 h-3" /> : warn ? <AlertTriangle className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
      {label}
    </span>
  );
}

export function CapabilityMatrix({ devices = [], hostAgent }) {
  const [showTechSpecs, setShowTechSpecs] = useState(false);

  return (
    <div className="glass-panel rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Connected Devices
          </h3>
        </div>

        <button
          onClick={() => setShowTechSpecs((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
        >
          <Code2 className="w-3.5 h-3.5" />
          {showTechSpecs ? 'Simple View' : 'Tech Details'}
        </button>
      </div>

      {devices.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Waiting for devices to join...
        </p>
      ) : (
        <div className="space-y-2.5">
          {devices.map((dev) => {
            const caps = dev.capabilities || {};
            const isMobile = dev.role === 'mobile-remote';
            return (
              <div
                key={dev.deviceId}
                className="rounded-xl border border-slate-200 dark:border-slate-800/90 bg-slate-50 dark:bg-slate-900/70 p-3 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {isMobile ? (
                      <Smartphone className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                    ) : (
                      <Laptop className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    )}
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        {dev.name}
                        <span
                          className={`inline-block w-2 h-2 rounded-full ${
                            dev.online ? 'bg-emerald-500 shadow-[0_0_8px_#34d399]' : 'bg-slate-400'
                          }`}
                        />
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {dev.os} · {dev.browser}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {isMobile ? 'Phone Remote' : 'This Computer'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Badge ok={true} label="Touchpad & Slides" />
                  <Badge
                    ok={Boolean(caps.gyroAirMouse)}
                    warn={!caps.gyroAirMouse}
                    label={caps.gyroAirMouse ? 'Air-Mouse Ready' : 'Air-Mouse (HTTPS needed)'}
                  />
                  <Badge
                    ok={Boolean(hostAgent?.connected)}
                    warn={!hostAgent?.connected}
                    label={hostAgent?.connected ? 'Laptop Helper Ready' : 'Helper Needed for Mouse'}
                  />
                  {showTechSpecs && (
                    <>
                      <Badge ok={Boolean(caps.webrtcP2P)} label="WebRTC P2P" />
                      <Badge ok={Boolean(caps.webBluetooth)} label={caps.webBluetooth ? 'WebBluetooth' : 'BLE Sandboxed'} />
                    </>
                  )}
                </div>

                {showTechSpecs && caps.sandboxNotes && (
                  <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-800">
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
