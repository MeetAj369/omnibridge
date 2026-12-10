import { Compass } from 'lucide-react';

/**
 * Friendly live 3D phone tilt preview synced to the phone's motion sensors.
 */
export function DeviceTwin3D({ gyroPose }) {
  const { alpha = 0, beta = 0, gamma = 0, clutchActive = false } = gyroPose || {};

  const rotX = Math.max(-65, Math.min(65, (beta - 35) * 0.8));
  const rotY = Math.max(-65, Math.min(65, gamma * 0.9));
  const rotZ = ((alpha % 360) - 180) * 0.15;

  return (
    <div className="glass-panel rounded-2xl p-5 flex flex-col justify-between min-h-[260px]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Live Phone Tilt View
          </h3>
        </div>
        <span
          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
            clutchActive
              ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-700 dark:text-cyan-200 animate-pulse'
              : 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
          }`}
        >
          {clutchActive ? 'Moving Cursor' : 'Ready to Aim'}
        </span>
      </div>

      <div className="flex-1 flex items-center justify-center py-4" style={{ perspective: '900px' }}>
        <div
          className={`relative w-28 h-52 rounded-[26px] border-2 transition-transform duration-75 ease-out flex flex-col items-center justify-between p-3 ${
            clutchActive
              ? 'border-cyan-500 bg-gradient-to-br from-slate-800 to-slate-900 shadow-[0_0_32px_rgba(34,211,238,0.35)]'
              : 'border-indigo-400/70 dark:border-indigo-500/50 bg-gradient-to-br from-slate-800 to-slate-950 shadow-xl'
          }`}
          style={{
            transform: `rotateX(${rotX}deg) rotateY(${rotY}deg) rotateZ(${rotZ}deg)`
          }}
        >
          <div className="w-10 h-1.5 rounded-full bg-slate-600" />
          <div className="text-center space-y-1">
            <div className="text-[10px] uppercase tracking-widest text-cyan-300 font-semibold">
              Phone Tilt
            </div>
            <div className="text-[11px] font-mono text-slate-300">Turn {Math.round(alpha)}°</div>
            <div className="text-[11px] font-mono text-slate-300">Up/Dn {Math.round(beta)}°</div>
            <div className="text-[11px] font-mono text-slate-300">Side {Math.round(gamma)}°</div>
          </div>
          <div className="w-8 h-1 rounded-full bg-cyan-400/50" />
        </div>
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-400 text-center leading-relaxed">
        Hold the <strong>Air-Mouse</strong> button on your phone and wave it in the air to point like a TV remote.
      </p>
    </div>
  );
}
