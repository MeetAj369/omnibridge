import { useEffect, useRef, useState } from 'react';

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ]
};

/**
 * Low-latency WebRTC UDP control channel (Phone <-> Laptop Hub <-> local ws://127.0.0.1:5179).
 * Bypasses cloud round-trips on Wi-Fi (< 10ms mouse/click latency) while falling back cleanly to Socket.io.
 */
export function useDirectControl(socketRef, connected, role = 'hub', roomReady = false) {
  const [p2pOpen, setP2pOpen] = useState(false);
  const [localBridgeOpen, setLocalBridgeOpen] = useState(false);

  const pcRef = useRef(null);
  const dcRef = useRef(null);
  const localWsRef = useRef(null);
  const pendingIceRef = useRef([]);

  // Laptop Hub maintains a direct localhost WebSocket to host-agent (127.0.0.1:5179)
  useEffect(() => {
    if (role !== 'hub') return;
    let closed = false;
    let retryTimer = null;

    function connectLocalBridge() {
      if (closed) return;
      try {
        const ws = new WebSocket('ws://127.0.0.1:5179');
        localWsRef.current = ws;

        ws.onopen = () => {
          if (!closed) setLocalBridgeOpen(true);
        };
        ws.onclose = () => {
          if (!closed) {
            setLocalBridgeOpen(false);
            retryTimer = setTimeout(connectLocalBridge, 4000);
          }
        };
        ws.onerror = () => {
          ws.close();
        };
      } catch {
        retryTimer = setTimeout(connectLocalBridge, 4000);
      }
    }

    connectLocalBridge();
    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (localWsRef.current) localWsRef.current.close();
    };
  }, [role]);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !connected || !roomReady) {
      setP2pOpen(false);
      return;
    }

    let reconnectTimer = null;

    function cleanupPeer() {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (dcRef.current) {
        try {
          dcRef.current.close();
        } catch {}
        dcRef.current = null;
      }
      if (pcRef.current) {
        try {
          pcRef.current.close();
        } catch {}
        pcRef.current = null;
      }
      pendingIceRef.current = [];
      setP2pOpen(false);
    }

    function forwardToHost(rawStr) {
      const ws = localWsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(rawStr);
        return;
      }
      // Fallback if localhost bridge blocked or offline
      try {
        const msg = JSON.parse(rawStr);
        if (msg.t === 'm') socket.volatile.emit('spatial:mouse_move', { dx: msg.dx, dy: msg.dy });
        else if (msg.t === 'c') socket.emit('spatial:mouse_click', { button: msg.b });
        else if (msg.t === 'd') socket.emit('spatial:mouse_drag', { state: msg.state });
        else if (msg.t === 's') socket.volatile.emit('spatial:mouse_scroll', { dy: msg.dy });
        else if (msg.t === 'k') socket.emit('spatial:keyboard', { text: msg.text, key: msg.key });
        else if (msg.t === 'a') socket.emit('spatial:os_action', { action: msg.action });
      } catch {}
    }

    async function initiateOffer(targetSocketId = null) {
      if (role !== 'remote') return;
      cleanupPeer();
      const pc = new RTCPeerConnection(ICE_CONFIG);
      pcRef.current = pc;

      // Unordered unreliable UDP DataChannel for zero head-of-line blocking on cursor moves
      const dc = pc.createDataChannel('omnibridge-ctrl', {
        ordered: false,
        maxRetransmits: 0
      });
      dcRef.current = dc;
      dc.onopen = () => setP2pOpen(true);
      dc.onclose = () => setP2pOpen(false);

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          socket.emit('webrtc:signal', {
            channel: 'control',
            type: 'ice',
            targetSocketId,
            candidate: ev.candidate
          });
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (['failed', 'closed', 'disconnected'].includes(pc.iceConnectionState)) {
          setP2pOpen(false);
          if (pc.iceConnectionState === 'failed' && !reconnectTimer) {
            reconnectTimer = setTimeout(() => {
              reconnectTimer = null;
              if (socket.connected) initiateOffer(targetSocketId);
            }, 1500);
          }
        }
      };

      const offer = await pc.createOffer();
      if (pc.signalingState === 'closed') return;
      await pc.setLocalDescription(offer);
      if (pc.signalingState === 'closed') return;
      socket.emit('webrtc:signal', {
        channel: 'control',
        type: 'offer',
        targetSocketId,
        sdp: offer
      });
    }

    async function handleSignal(pkt) {
      if (pkt.channel !== 'control') return;

      if (pkt.type === 'offer' && role === 'hub') {
        cleanupPeer();
        const pc = new RTCPeerConnection(ICE_CONFIG);
        pcRef.current = pc;

        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            socket.emit('webrtc:signal', {
              channel: 'control',
              type: 'ice',
              targetSocketId: pkt.fromSocketId,
              candidate: ev.candidate
            });
          }
        };

        pc.ondatachannel = (ev) => {
          const dc = ev.channel;
          dcRef.current = dc;
          dc.onopen = () => setP2pOpen(true);
          dc.onclose = () => setP2pOpen(false);
          dc.onmessage = (msg) => {
            if (typeof msg.data === 'string') {
              forwardToHost(msg.data);
            }
          };
        };

        if (pc.signalingState === 'closed') return;
        await pc.setRemoteDescription(new RTCSessionDescription(pkt.sdp));
        for (const cand of pendingIceRef.current) {
          await pc.addIceCandidate(cand).catch(() => {});
        }
        pendingIceRef.current = [];

        if (pc.signalingState === 'closed') return;
        const answer = await pc.createAnswer();
        if (pc.signalingState === 'closed') return;
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:signal', {
          channel: 'control',
          type: 'answer',
          targetSocketId: pkt.fromSocketId,
          sdp: answer
        });
      } else if (pkt.type === 'answer' && role === 'remote' && pcRef.current) {
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(pkt.sdp)).catch(() => {});
      } else if (pkt.type === 'ice' && pkt.candidate) {
        if (pcRef.current && pcRef.current.remoteDescription) {
          await pcRef.current.addIceCandidate(pkt.candidate).catch(() => {});
        } else {
          pendingIceRef.current.push(pkt.candidate);
        }
      }
    }

    function onRequestOffer(req) {
      if (role === 'remote') {
        initiateOffer(req?.fromSocketId || null);
      }
    }

    socket.on('webrtc:signal', handleSignal);
    socket.on('control:request_offer', onRequestOffer);

    if (role === 'remote') {
      initiateOffer(null);
    } else if (role === 'hub') {
      socket.emit('control:request_offer');
    }

    return () => {
      socket.off('webrtc:signal', handleSignal);
      socket.off('control:request_offer', onRequestOffer);
      cleanupPeer();
    };
  }, [connected, role, roomReady, socketRef]);

  function sendDirect(packet) {
    const dc = dcRef.current;
    if (dc && dc.readyState === 'open') {
      try {
        dc.send(JSON.stringify(packet));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  return {
    directActive: p2pOpen && (role === 'remote' || localBridgeOpen),
    p2pOpen,
    localBridgeOpen,
    sendDirect
  };
}
