import { Compass } from 'lucide-react';

export function DeviceTwin3D({ gyroPose }) {
  const { alpha = 0, beta = 0, gamma = 0, clutchActive = false } = gyroPose || {};

  const rotX = Math.max(-65, Math.min(65, (beta - 35) * 0.8));
  const rotY = Math.max(-65, Math.min(65, gamma * 0.9));
  const rotZ = ((alpha % 360) - 180) * 0.15;

  return (
    <div className="glass-panel rounded-xl p-5 flex flex-col justify-between min-h-[250px]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-stone-500 dark:text-zinc-400" />
          <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
            Air-Mouse Orientation
          </h3>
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
          className={`relative w-28 h-52 rounded-[24px] border-2 transition-transform duration-75 ease-out flex flex-col items-center justify-between p-3 bg-[#18181b] ${
            clutchActive
              ? 'border-orange-500 shadow-lg'
              : 'border-stone-300 dark:border-zinc-700 shadow-md'
          }`}
          style={{
            transform: `rotateX(${rotX}deg) rotateY(${rotY}deg) rotateZ(${rotZ}deg)`
          }}
        >
          <div className="w-10 h-1 rounded-full bg-zinc-700" />
          <div className="text-center space-y-1">
            <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-medium">
              Gyro
            </div>
            <div className="text-[11px] font-mono text-zinc-200">Turn {Math.round(alpha)}°</div>
            <div className="text-[11px] font-mono text-zinc-200">Tilt {Math.round(beta)}°</div>
            <div className="text-[11px] font-mono text-zinc-200">Roll {Math.round(gamma)}°</div>
          </div>
          <div className={`w-8 h-1 rounded-full ${clutchActive ? 'bg-orange-500' : 'bg-zinc-700'}`} />
        </div>
      </div>

      <p className="text-xs text-stone-500 dark:text-zinc-400 text-center">
        Hold Air-Mouse on your phone to steer the cursor.
      </p>
    </div>
  );
}
