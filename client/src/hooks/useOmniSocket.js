import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { SERVER_BASE_URL } from '../config/env';

export function useOmniSocket() {
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [rttMs, setRttMs] = useState(null);
  const [snapshot, setSnapshot] = useState({
    code: null,
    devices: [],
    logs: [],
    rules: [],
    clipboard: null,
    hostAgent: { connected: false }
  });
  const [gyroPose, setGyroPose] = useState({ alpha: 0, beta: 0, gamma: 0, clutchActive: false });
  const [telemetry, setTelemetry] = useState(null);

  useEffect(() => {
    // Connects to SERVER_BASE_URL if set, or same-origin (Render single deploy / Vite dev proxy)
    const socket = io(SERVER_BASE_URL || undefined, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 20,
      reconnectionDelay: 1000
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('room:snapshot', (data) => {
      setSnapshot(data);
      if (data.hostAgent?.telemetry) {
        setTelemetry(data.hostAgent.telemetry);
      }
    });

    socket.on('host:status', (hostAgent) => {
      setSnapshot((prev) => ({ ...prev, hostAgent }));
    });

    socket.on('host:telemetry_update', (payload) => {
      if (payload.hostAgent) {
        setSnapshot((prev) => ({ ...prev, hostAgent: payload.hostAgent }));
      }
      if (payload.telemetry) {
        setTelemetry(payload.telemetry);
      }
    });

    socket.on('clipboard:sync', (entry) => {
      setSnapshot((prev) => ({ ...prev, clipboard: entry }));
    });

    socket.on('twin:gyro_pose', (pose) => {
      setGyroPose(pose);
    });

    const pingInterval = setInterval(() => {
      if (!socket.connected) return;
      const start = performance.now();
      socket.emit('ping:probe', start, () => {
        setRttMs(Math.round(performance.now() - start));
      });
    }, 3000);

    return () => {
      clearInterval(pingInterval);
      socket.disconnect();
    };
  }, []);

  return {
    socket: socketRef.current,
    socketRef,
    connected,
    rttMs,
    snapshot,
    gyroPose,
    telemetry
  };
}
