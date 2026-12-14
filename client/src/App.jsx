import { useState } from 'react';
import { DesktopHub } from './pages/DesktopHub';
import { MobileRemote } from './pages/MobileRemote';
import { useOmniSocket } from './hooks/useOmniSocket';
import { useTheme } from './components/ThemeToggle';

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const pairParam = (params.get('pair') || '').trim().toUpperCase();

  const [mode, setMode] = useState(() => (pairParam ? 'mobile' : 'desktop'));
  const [manualCode, setManualCode] = useState(pairParam);

  const { theme, toggleTheme } = useTheme();
  const {
    socketRef,
    connected,
    connectingSeconds,
    rttMs,
    rttHistory,
    snapshot,
    gyroPose,
    telemetry,
    mobileTelemetry,
    activeAlert
  } = useOmniSocket();

  if (mode === 'mobile') {
    return (
      <MobileRemote
        initialCode={manualCode}
        socketRef={socketRef}
        connected={connected}
        connectingSeconds={connectingSeconds}
        rttMs={rttMs}
        snapshot={snapshot}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSwitchToDesktop={() => setMode('desktop')}
      />
    );
  }

  return (
    <DesktopHub
      socketRef={socketRef}
      connected={connected}
      connectingSeconds={connectingSeconds}
      rttMs={rttMs}
      rttHistory={rttHistory}
      snapshot={snapshot}
      gyroPose={gyroPose}
      telemetry={telemetry}
      mobileTelemetry={mobileTelemetry}
      activeAlert={activeAlert}
      theme={theme}
      onToggleTheme={toggleTheme}
      onSwitchToMobile={(code) => {
        if (code) setManualCode(code);
        setMode('mobile');
      }}
    />
  );
}
