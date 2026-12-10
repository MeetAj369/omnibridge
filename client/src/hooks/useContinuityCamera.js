import { useEffect, useRef, useState } from 'react';

const ICE_CONFIG = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
};

/**
 * Manages WebRTC video streaming for Wireless Continuity Camera.
 * Works cleanly across Android Chrome and iOS Safari (over HTTPS).
 */
export function useContinuityCamera(socketRef, connected, role = 'receiver') {
  const [streaming, setStreaming] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [cameraError, setCameraError] = useState('');
  const [remoteStream, setRemoteStream] = useState(null);
  const [localStream, setLocalStream] = useState(null);

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const pendingIceRef = useRef([]);

  function cleanupPeer() {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    pendingIceRef.current = [];
  }

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !connected) return;

    async function handleSignal(pkt) {
      if (pkt.channel !== 'camera') return;

      if (pkt.type === 'offer' && role === 'receiver') {
        cleanupPeer();
        const pc = new RTCPeerConnection(ICE_CONFIG);
        pcRef.current = pc;

        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            socket.emit('webrtc:signal', {
              channel: 'camera',
              type: 'ice',
              targetSocketId: pkt.fromSocketId,
              candidate: ev.candidate
            });
          }
        };

        pc.ontrack = (ev) => {
          const [stream] = ev.streams;
          if (stream) {
            setRemoteStream(stream);
            setStreaming(true);
          }
        };

        pc.onconnectionstatechange = () => {
          if (['disconnected', 'failed', 'closed'].includes(pc.connectionState)) {
            setStreaming(false);
            setRemoteStream(null);
          }
        };

        await pc.setRemoteDescription(new RTCSessionDescription(pkt.sdp));
        for (const cand of pendingIceRef.current) {
          await pc.addIceCandidate(cand).catch(() => {});
        }
        pendingIceRef.current = [];

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:signal', {
          channel: 'camera',
          type: 'answer',
          targetSocketId: pkt.fromSocketId,
          sdp: answer
        });
      } else if (pkt.type === 'answer' && role === 'sender' && pcRef.current) {
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(pkt.sdp)).catch(() => {});
      } else if (pkt.type === 'ice' && pkt.candidate) {
        if (pcRef.current && pcRef.current.remoteDescription) {
          await pcRef.current.addIceCandidate(pkt.candidate).catch(() => {});
        } else {
          pendingIceRef.current.push(pkt.candidate);
        }
      }
    }

    function onCameraStatus(status) {
      if (role === 'receiver' && !status.active) {
        cleanupPeer();
        setStreaming(false);
        setRemoteStream(null);
      }
    }

    socket.on('webrtc:signal', handleSignal);
    socket.on('camera:status', onCameraStatus);

    return () => {
      socket.off('webrtc:signal', handleSignal);
      socket.off('camera:status', onCameraStatus);
    };
  }, [connected, role, socketRef]);

  async function startCamera(nextFacing = facingMode) {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    setCameraError('');

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access requires HTTPS (like your Render link).');
      return;
    }

    try {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      cleanupPeer();

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });

      localStreamRef.current = stream;
      setLocalStream(stream);
      setFacingMode(nextFacing);
      setStreaming(true);

      const pc = new RTCPeerConnection(ICE_CONFIG);
      pcRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          socket.emit('webrtc:signal', {
            channel: 'camera',
            type: 'ice',
            candidate: ev.candidate
          });
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('camera:status', { active: true });
      socket.emit('webrtc:signal', {
        channel: 'camera',
        type: 'offer',
        sdp: offer
      });
    } catch (err) {
      setCameraError(err.message || 'Could not open phone camera.');
      setStreaming(false);
    }
  }

  function stopCamera() {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    cleanupPeer();
    setStreaming(false);
    socketRef.current?.emit('camera:status', { active: false });
  }

  function flipCamera() {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    startCamera(next);
  }

  return {
    streaming,
    facingMode,
    cameraError,
    localStream,
    remoteStream,
    startCamera,
    stopCamera,
    flipCamera
  };
}
