import { Compass } from 'lucide-react';

/**
 * Interactive 3D-perspective spatial twin that tilts and rotates live
 * in response to the connected smartphone's IMU gyroscope telemetry.
 */
export function DeviceTwin3D({ gyroPose }) {
  const { alpha = 0, beta = 0, gamma = 0, clutchActive = false } = gyroPose || {};

  // Constrain CSS 3D angles cleanly so the virtual phone stays intuitive on screen
  const rotX = Math.max(-65, Math.min(65, (beta - 35) * 0.8));
  const rotY = Math.max(-65, Math.min(65, gamma * 0.9));
  const rotZ = ((alpha % 360) - 180) * 0.15;

  return (
    <div className="glass-panel rounded-2xl p-4 flex flex-col justify-between min-h-[260px]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-cyan-400" />
          <h3 className="text-sm font-semibold text-slate-100">Live 3D Spatial Phone Twin</h3>
        </div>
        <span
          className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
            clutchActive
              ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200 animate-pulse'
              : 'bg-slate-800/80 border-slate-700 text-slate-400'
          }`}
        >
          {clutchActive ? 'AIR-MOUSE ACTIVE' : 'STANDBY'}
        </span>
      </div>

      <div className="flex-1 flex items-center justify-center py-4" style={{ perspective: '900px' }}>
        <div
          className="relative w-28 h-52 rounded-[26px] border-2 transition-transform duration-75 ease-out flex flex-col items-center justify-between p-3"
          style={{
            transform: `rotateX(${rotX}deg) rotateY(${rotY}deg) rotateZ(${rotZ}deg)`,
            borderColor: clutchActive ? 'rgba(34, 211, 238, 0.9)' : 'rgba(99, 102, 241, 0.5)',
            background: 'linear-gradient(160deg, rgba(15,23,42,0.95), rgba(30,41,59,0.85))',
            boxShadow: clutchActive
              ? '0 0 36px rgba(34, 211, 238, 0.35), inset 0 0 18px rgba(34, 211, 238, 0.15)'
              : '0 22px 35px rgba(0,0,0,0.65)'
          }}
        >
          <div className="w-10 h-1.5 rounded-full bg-slate-700" />
          <div className="text-center space-y-1">
            <div className="text-[10px] uppercase tracking-widest text-cyan-400 font-semibold">
              IMU LINK
            </div>
            <div className="text-xs font-mono text-slate-300">α {Math.round(alpha)}°</div>
            <div className="text-xs font-mono text-slate-300">β {Math.round(beta)}°</div>
            <div className="text-xs font-mono text-slate-300">γ {Math.round(gamma)}°</div>
          </div>
          <div className="w-8 h-1 rounded-full bg-cyan-500/40" />
        </div>
      </div>

      <div className="text-[11px] text-slate-400 text-center">
        Tilt or aim your paired phone with the Air-Mouse clutch held to drive the Windows cursor & 3D twin.
      </div>
    </div>
  );
}
