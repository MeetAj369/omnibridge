import { useState } from 'react';
import { DesktopHub } from './pages/DesktopHub';
import { MobileRemote } from './pages/MobileRemote';
import { useOmniSocket } from './hooks/useOmniSocket';

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const pairParam = (params.get('pair') || '').trim().toUpperCase();

  const [mode, setMode] = useState(() => (pairParam ? 'mobile' : 'desktop'));
  const [manualCode, setManualCode] = useState(pairParam);

  const { socketRef, connected, rttMs, snapshot, gyroPose, telemetry } = useOmniSocket();

  if (mode === 'mobile') {
    return (
      <MobileRemote
        initialCode={manualCode}
        socketRef={socketRef}
        connected={connected}
        rttMs={rttMs}
        snapshot={snapshot}
        onSwitchToDesktop={() => setMode('desktop')}
      />
    );
  }

  return (
    <DesktopHub
      socketRef={socketRef}
      connected={connected}
      rttMs={rttMs}
      snapshot={snapshot}
      gyroPose={gyroPose}
      telemetry={telemetry}
      onSwitchToMobile={(code) => {
        if (code) setManualCode(code);
        setMode('mobile');
      }}
    />
  );
}
