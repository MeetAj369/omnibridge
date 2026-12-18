import { Compass } from 'lucide-react';

export function DeviceTwin3D({ gyroPose }) {
  const { alpha = 0, beta = 0, gamma = 0, clutchActive = false } = gyroPose || {};

  const rotX = Math.max(-65, Math.min(65, (beta - 35) * 0.8));
  const rotY = Math.max(-65, Math.min(65, gamma * 0.9));
  const rotZ = ((alpha % 360) - 180) * 0.15;

  return (
    <div className="glass-panel rounded-2xl p-5 flex flex-col justify-between min-h-[258px]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="card-icon-badge">
            <Compass className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 leading-tight">
              Air-Mouse Motion
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-zinc-400">
              Live 3D phone tilt preview
            </p>
          </div>
        </div>
        <span
          className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
            clutchActive
              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
              : 'surface-well text-stone-600 dark:text-zinc-400'
          }`}
        >
          {clutchActive ? 'Tracking' : 'Standby'}
        </span>
      </div>

      <div className="flex-1 flex items-center justify-center py-4" style={{ perspective: '900px' }}>
        <div
          className={`relative w-28 h-48 rounded-[26px] border-2 transition-transform duration-75 ease-out flex flex-col items-center justify-between p-3 bg-gradient-to-b from-[#1e1e22] to-[#121215] ${
            clutchActive
              ? 'border-[#ea580c] shadow-[0_12px_28px_-6px_rgba(234,88,12,0.35)]'
              : 'border-stone-300 dark:border-zinc-700 shadow-md'
          }`}
          style={{
            transform: `rotateX(${rotX}deg) rotateY(${rotY}deg) rotateZ(${rotZ}deg)`
          }}
        >
          <div className="w-11 h-3 rounded-full bg-black/75 border border-zinc-800 flex items-center justify-end px-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-zinc-700" />
          </div>
          <div className="text-center space-y-1">
            <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-medium">
              {clutchActive ? 'Aiming' : 'Gyro'}
            </div>
            <div className="text-[11px] font-mono text-zinc-100">Turn {Math.round(alpha)}°</div>
            <div className="text-[11px] font-mono text-zinc-300">Tilt {Math.round(beta)}°</div>
            <div className="text-[11px] font-mono text-zinc-300">Roll {Math.round(gamma)}°</div>
          </div>
          <div className={`w-9 h-1 rounded-full ${clutchActive ? 'bg-[#ea580c]' : 'bg-zinc-700'}`} />
        </div>
      </div>

      <p className="text-xs text-stone-500 dark:text-zinc-400 text-center">
        Turn on <strong>Aim Lock</strong> or hold the Air-Mouse button on your phone.
      </p>
    </div>
  );
}
