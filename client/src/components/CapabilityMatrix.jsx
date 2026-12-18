import { useState } from 'react';
import { CheckCircle2, Lock, AlertTriangle, ShieldCheck, Smartphone, Laptop, Code2 } from 'lucide-react';

function Badge({ ok, label, warn }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
        ok
          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
          : warn
            ? 'surface-well text-stone-600 dark:text-zinc-400'
            : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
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
    <div className="glass-panel rounded-2xl p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="card-icon-badge">
            <ShieldCheck className="w-4 h-4" />
          </span>
          <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
            Connected Devices
          </h3>
        </div>

        <button
          onClick={() => setShowTechSpecs((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500 dark:text-zinc-400 hover:text-stone-800 dark:hover:text-zinc-200 cursor-pointer"
        >
          <Code2 className="w-3.5 h-3.5" />
          {showTechSpecs ? 'Simple' : 'Details'}
        </button>
      </div>

      {devices.length === 0 ? (
        <p className="text-xs text-stone-500 dark:text-zinc-400">
          No devices connected.
        </p>
      ) : (
        <div className="space-y-2.5">
          {devices.map((dev) => {
            const caps = dev.capabilities || {};
            const isMobile = dev.role === 'mobile-remote';
            return (
              <div
                key={dev.deviceId}
                className="rounded-lg surface-well p-3 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {isMobile ? (
                      <Smartphone className="w-4 h-4 text-stone-500 dark:text-zinc-400" />
                    ) : (
                      <Laptop className="w-4 h-4 text-stone-500 dark:text-zinc-400" />
                    )}
                    <div>
                      <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                        {dev.name}
                        <span
                          className={`inline-block w-2 h-2 rounded-full ${
                            dev.online ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        />
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                        {dev.os} · {dev.browser}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-stone-200/70 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300">
                    {isMobile ? 'Phone' : 'Computer'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Badge ok={true} label="Touchpad & Slides" />
                  <Badge
                    ok={Boolean(caps.gyroAirMouse)}
                    warn={!caps.gyroAirMouse}
                    label={caps.gyroAirMouse ? 'Air-Mouse' : 'Air-Mouse (HTTPS)'}
                  />
                  <Badge
                    ok={Boolean(hostAgent?.connected)}
                    label={hostAgent?.connected ? 'Helper Connected' : 'Helper Offline'}
                  />
                  {showTechSpecs && (
                    <>
                      <Badge ok={Boolean(caps.webrtcP2P)} label="WebRTC P2P" />
                      <Badge ok={Boolean(caps.webBluetooth)} label={caps.webBluetooth ? 'WebBluetooth' : 'BLE Sandboxed'} />
                    </>
                  )}
                </div>

                {showTechSpecs && caps.sandboxNotes && (
                  <p className="text-[11px] leading-relaxed text-stone-500 dark:text-zinc-400 pt-1 border-t border-stone-200 dark:border-zinc-800">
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
