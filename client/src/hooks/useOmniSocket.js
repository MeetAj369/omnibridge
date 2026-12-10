import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { SERVER_BASE_URL } from '../config/env';

export function useOmniSocket() {
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [rttMs, setRttMs] = useState(null);
  const [rttHistory, setRttHistory] = useState([]);
  const [snapshot, setSnapshot] = useState({
    code: null,
    devices: [],
    logs: [],
    rules: [],
    clipboard: null,
    mobileTelemetry: null,
    hostAgent: { connected: false }
  });
  const [gyroPose, setGyroPose] = useState({ alpha: 0, beta: 0, gamma: 0, clutchActive: false });
  const [telemetry, setTelemetry] = useState(null);
  const [mobileTelemetry, setMobileTelemetry] = useState(null);
  const [activeAlert, setActiveAlert] = useState(null);

  useEffect(() => {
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
      if (data.mobileTelemetry) {
        setMobileTelemetry(data.mobileTelemetry);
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

    socket.on('mobile:telemetry_update', (entry) => {
      setMobileTelemetry(entry);
    });

    socket.on('rule:alert', (alert) => {
      setActiveAlert(alert);
      setTimeout(() => setActiveAlert(null), 6000);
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
        const sample = Math.round(performance.now() - start);
        setRttMs(sample);
        setRttHistory((prev) => [...prev.slice(-29), sample]);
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
    rttHistory,
    snapshot,
    gyroPose,
    telemetry,
    mobileTelemetry,
    activeAlert
  };
}
