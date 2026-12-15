import { useEffect, useState } from 'react';
import { DesktopHub } from './pages/DesktopHub';
import { MobileRemote } from './pages/MobileRemote';
import { useOmniSocket } from './hooks/useOmniSocket';
import { useTheme } from './components/ThemeToggle';

function readRouteFromLocation() {
  const params = new URLSearchParams(window.location.search);
  const pairParam = (params.get('pair') || '').trim().toUpperCase();
  const viewParam = (params.get('view') || '').trim().toLowerCase();
  const storedMobileCode = (sessionStorage.getItem('omnibridge_mobile_code') || '').trim().toUpperCase();

  if (pairParam || viewParam === 'remote') {
    return {
      mode: 'mobile',
      code: pairParam || storedMobileCode
    };
  }
  return {
    mode: 'desktop',
    code: ''
  };
}

export default function App() {
  const initialRoute = readRouteFromLocation();
  const [mode, setMode] = useState(initialRoute.mode);
  const [manualCode, setManualCode] = useState(initialRoute.code);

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

  // Sync React state with browser Back / Forward buttons cleanly
  useEffect(() => {
    function handlePopState() {
      const next = readRouteFromLocation();
      setMode(next.mode);
      if (next.code) setManualCode(next.code);
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  function navigateToMobile(code) {
    const clean = String(code || manualCode || '').trim().toUpperCase();
    if (clean) {
      setManualCode(clean);
      sessionStorage.setItem('omnibridge_mobile_code', clean);
    }
    setMode('mobile');
    const targetUrl = clean ? `/?pair=${encodeURIComponent(clean)}` : '/?view=remote';
    if (window.location.pathname + window.location.search !== targetUrl) {
      window.history.pushState({ mode: 'mobile', code: clean }, '', targetUrl);
    }
  }

  function navigateToDesktop() {
    setMode('desktop');
    if (window.location.pathname + window.location.search !== '/') {
      window.history.pushState({ mode: 'desktop' }, '', '/');
    }
  }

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
        onSwitchToDesktop={navigateToDesktop}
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
      onSwitchToMobile={navigateToMobile}
    />
  );
}
