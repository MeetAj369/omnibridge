import { useEffect, useRef, useState } from 'react';
import { classifyActualResolution, getCameraPreset } from '../utils/cameraPresets';

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ]
};

/**
 * Continuity Camera hook supporting:
 * - 144p to 4K UHD resolution presets
 * - Live remote quality switching
 * - Automatic WebRTC P2P -> Socket JPEG Frame Relay fallback across strict NATs
 * - Late-joiner offer recovery
 */
export function useContinuityCamera(socketRef, connected, role = 'receiver') {
  const [streaming, setStreaming] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [qualityId, setQualityId] = useState('720p');
  const [transport, setTransport] = useState('webrtc-p2p');
  const [cameraError, setCameraError] = useState('');
  const [remoteStream, setRemoteStream] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [relayFrameUrl, setRelayFrameUrl] = useState('');
  const [streamMeta, setStreamMeta] = useState({
    width: 0,
    height: 0,
    fps: 0,
    tier: '--',
    bitrateLabel: '--'
  });

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const pendingIceRef = useRef([]);
  const relayTimerRef = useRef(null);
  const relayVideoRef = useRef(null);
  const fallbackTimerRef = useRef(null);
  const qualityRef = useRef(qualityId);
  const streamingRef = useRef(false);
  const facingRef = useRef(facingMode);

  useEffect(() => {
    qualityRef.current = qualityId;
  }, [qualityId]);

  useEffect(() => {
    streamingRef.current = streaming;
  }, [streaming]);

  useEffect(() => {
    facingRef.current = facingMode;
  }, [facingMode]);

  function stopRelaySender() {
    if (relayTimerRef.current) {
      clearInterval(relayTimerRef.current);
      relayTimerRef.current = null;
    }
    if (relayVideoRef.current) {
      try {
        relayVideoRef.current.pause();
        relayVideoRef.current.srcObject = null;
        if (relayVideoRef.current.parentNode) {
          relayVideoRef.current.parentNode.removeChild(relayVideoRef.current);
        }
      } catch {}
      relayVideoRef.current = null;
    }
  }

  function cleanupPeer() {
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    pendingIceRef.current = [];
  }

  function startRelaySender(stream, presetId) {
    stopRelaySender();
    const socket = socketRef.current;
    if (!socket || !stream) return;

    setTransport('relay');
    const preset = getCameraPreset(presetId);
    const hiddenVideo = document.createElement('video');
    hiddenVideo.muted = true;
    hiddenVideo.playsInline = true;
    hiddenVideo.autoplay = true;
    hiddenVideo.setAttribute('playsinline', '');
    hiddenVideo.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:2px;height:2px;opacity:0.01;pointer-events:none;';
    document.body.appendChild(hiddenVideo);
    hiddenVideo.srcObject = stream;
    relayVideoRef.current = hiddenVideo;
    hiddenVideo.play().catch(() => {});

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const targetFps = Math.min(12, preset.fps || 12);

    socket.emit('camera:status', {
      active: true,
      quality: preset.id,
      transport: 'relay'
    });

    relayTimerRef.current = setInterval(() => {
      if (!socket.connected || !hiddenVideo.videoWidth) return;
      const vw = hiddenVideo.videoWidth;
      const vh = hiddenVideo.videoHeight;
      const scale = Math.min(1, preset.relayWidth / vw);
      const cw = Math.max(160, Math.round(vw * scale));
      const ch = Math.max(90, Math.round(vh * scale));
      canvas.width = cw;
      canvas.height = ch;
      ctx.drawImage(hiddenVideo, 0, 0, cw, ch);

      let dataUrl = canvas.toDataURL('image/jpeg', 0.62);
      if (dataUrl.length > 480000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.42);
      }
      socket.volatile.emit('camera:relay_frame', {
        dataUrl,
        width: vw,
        height: vh,
        fps: targetFps,
        quality: preset.id,
        ts: Date.now()
      });
      setStreamMeta({
        width: vw,
        height: vh,
        fps: targetFps,
        tier: classifyActualResolution(vw, vh),
        bitrateLabel: preset.bitrateLabel
      });
    }, Math.round(1000 / targetFps));
  }

  async function sendCameraOffer(stream, targetSocketId = null) {
    const socket = socketRef.current;
    if (!socket || !socket.connected || !stream) return;
    cleanupPeer();
    stopRelaySender();
    setTransport('webrtc-p2p');

    const preset = getCameraPreset(qualityRef.current);
    const pc = new RTCPeerConnection(ICE_CONFIG);
    pcRef.current = pc;

    stream.getTracks().forEach((track) => {
      if (track.kind === 'video' && 'contentHint' in track) {
        try {
          track.contentHint = 'detail';
        } catch {}
      }
      const sender = pc.addTrack(track, stream);
      // Prevent WebRTC congestion control from silently halving resolution (e.g. 1080p -> 540p)
      if (track.kind === 'video' && typeof sender?.getParameters === 'function') {
        try {
          const params = sender.getParameters() || {};
          params.degradationPreference = 'maintain-resolution';
          if (!params.encodings || params.encodings.length === 0) {
            params.encodings = [{}];
          }
          params.encodings[0].maxBitrate = preset.maxBitrate || 6_000_000;
          params.encodings[0].maxFramerate = preset.fps || 30;
          sender.setParameters(params).catch(() => {});
        } catch {}
      }
    });

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        socket.emit('webrtc:signal', {
          channel: 'camera',
          type: 'ice',
          targetSocketId,
          candidate: ev.candidate
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (['failed', 'disconnected'].includes(pc.iceConnectionState)) {
        if (streamingRef.current && localStreamRef.current) {
          startRelaySender(localStreamRef.current, qualityRef.current);
        }
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        if (fallbackTimerRef.current) {
          clearTimeout(fallbackTimerRef.current);
          fallbackTimerRef.current = null;
        }
        setTransport('webrtc-p2p');
      } else if (['failed', 'disconnected'].includes(pc.connectionState)) {
        if (streamingRef.current && localStreamRef.current) {
          startRelaySender(localStreamRef.current, qualityRef.current);
        }
      }
    };

    // If WebRTC P2P cannot connect across NAT within 2.5s, fall back to Relay Frames automatically
    fallbackTimerRef.current = setTimeout(() => {
      if (
        streamingRef.current &&
        localStreamRef.current &&
        pcRef.current &&
        pcRef.current.connectionState !== 'connected'
      ) {
        startRelaySender(localStreamRef.current, qualityRef.current);
      }
    }, 2500);

    const track = stream.getVideoTracks()[0];
    const settings = track?.getSettings?.() || {};
    const actualW = settings.width || preset.width;
    const actualH = settings.height || preset.height;
    const actualFps = Math.round(settings.frameRate || preset.fps);
    const meta = {
      width: actualW,
      height: actualH,
      fps: actualFps,
      tier: classifyActualResolution(actualW, actualH),
      bitrateLabel: preset.bitrateLabel,
      quality: preset.id
    };
    setStreamMeta(meta);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit('camera:status', { active: true, quality: preset.id, transport: 'webrtc-p2p' });
    socket.emit('camera:meta', meta);
    socket.emit('webrtc:signal', {
      channel: 'camera',
      type: 'offer',
      targetSocketId,
      sdp: offer
    });
  }

  useEffect(() => {
    const socket = socketRef.current;
    if (!connected && role === 'receiver') {
      cleanupPeer();
      setStreaming(false);
      setRemoteStream(null);
      setRelayFrameUrl('');
    }
    if (!socket || !connected) return;

    if (role === 'receiver') {
      socket.emit('camera:request_offer');
    }

    async function handleSignal(pkt) {
      if (pkt.channel !== 'camera') return;

      if (pkt.type === 'offer' && role === 'receiver') {
        cleanupPeer();
        setRelayFrameUrl('');
        setTransport('webrtc-p2p');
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
            setRelayFrameUrl('');
          }
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            setTransport('webrtc-p2p');
          } else if (['failed', 'closed'].includes(pc.connectionState)) {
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
      if (role !== 'receiver') return;
      if (!status.active) {
        cleanupPeer();
        setStreaming(false);
        setRemoteStream(null);
        setRelayFrameUrl('');
        setStreamMeta({ width: 0, height: 0, fps: 0, tier: '--', bitrateLabel: '--' });
      } else {
        if (status.quality) setQualityId(status.quality);
        if (status.transport) setTransport(status.transport);
      }
    }

    function onCameraMeta(meta) {
      if (role === 'receiver' && meta) {
        if (meta.quality) setQualityId(meta.quality);
        setStreamMeta(meta);
      }
    }

    function onRelayFrame(frame) {
      if (role !== 'receiver' || !frame?.dataUrl) return;
      setStreaming(true);
      setTransport('relay');
      setRelayFrameUrl(frame.dataUrl);
      if (frame.quality) setQualityId(frame.quality);
      const preset = getCameraPreset(frame.quality || qualityRef.current);
      setStreamMeta({
        width: frame.width || preset.width,
        height: frame.height || preset.height,
        fps: frame.fps || 12,
        tier: classifyActualResolution(frame.width, frame.height),
        bitrateLabel: preset.bitrateLabel
      });
    }

    function onRequestOffer(req) {
      if (role === 'sender' && streamingRef.current && localStreamRef.current) {
        sendCameraOffer(localStreamRef.current, req?.fromSocketId || null);
      }
    }

    function onRemoteSetQuality(payload) {
      if (role === 'sender' && payload?.quality) {
        setQualityId(payload.quality);
        if (streamingRef.current) {
          startCamera(facingRef.current, payload.quality);
        }
      }
    }

    socket.on('webrtc:signal', handleSignal);
    socket.on('camera:status', onCameraStatus);
    socket.on('camera:meta', onCameraMeta);
    socket.on('camera:relay_frame', onRelayFrame);
    socket.on('camera:request_offer', onRequestOffer);
    socket.on('camera:set_quality', onRemoteSetQuality);

    return () => {
      socket.off('webrtc:signal', handleSignal);
      socket.off('camera:status', onCameraStatus);
      socket.off('camera:meta', onCameraMeta);
      socket.off('camera:relay_frame', onRelayFrame);
      socket.off('camera:request_offer', onRequestOffer);
      socket.off('camera:set_quality', onRemoteSetQuality);
    };
  }, [connected, role, socketRef]);

  async function startCamera(nextFacing = facingRef.current, nextQuality = qualityRef.current) {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    setCameraError('');

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access requires HTTPS (like your Render link).');
      return;
    }

    const preset = getCameraPreset(nextQuality);

    try {
      stopRelaySender();
      const hadStream = Boolean(localStreamRef.current);
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      cleanupPeer();
      if (hadStream) {
        // Give Android Camera2 HAL a brief moment to release lens lock before switching
        await new Promise((r) => setTimeout(r, 150));
      }

      const isPortraitPhone =
        typeof window !== 'undefined' && window.innerHeight > window.innerWidth;
      const reqW = isPortraitPhone ? preset.height : preset.width;
      const reqH = isPortraitPhone ? preset.width : preset.height;

      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: nextFacing },
            width: { ideal: reqW },
            height: { ideal: reqH },
            frameRate: { ideal: preset.fps }
          },
          audio: false
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: nextFacing } },
            audio: false
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
      }

      localStreamRef.current = stream;
      setLocalStream(stream);
      setFacingMode(nextFacing);
      setQualityId(preset.id);
      setStreaming(true);

      await sendCameraOffer(stream, null);
    } catch (err) {
      setCameraError(err.message || 'Could not open phone camera.');
      setStreaming(false);
    }
  }

  function stopCamera() {
    stopRelaySender();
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
    const next = facingRef.current === 'environment' ? 'user' : 'environment';
    startCamera(next, qualityRef.current);
  }

  function changeQuality(newQualityId) {
    setQualityId(newQualityId);
    if (role === 'sender' && streamingRef.current) {
      startCamera(facingRef.current, newQualityId);
    } else if (role === 'receiver') {
      socketRef.current?.emit('camera:set_quality', { quality: newQualityId });
    }
  }

  function requestReconnect() {
    if (role === 'receiver') {
      socketRef.current?.emit('camera:request_offer');
    }
  }

  function forceRelayMode() {
    if (role === 'sender' && localStreamRef.current) {
      cleanupPeer();
      startRelaySender(localStreamRef.current, qualityRef.current);
    }
  }

  // Ensure camera hardware tracks release cleanly when switching away from MobileRemote
  useEffect(() => {
    return () => {
      stopRelaySender();
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      cleanupPeer();
      if (streamingRef.current && socketRef.current?.connected) {
        socketRef.current.emit('camera:status', { active: false });
      }
    };
  }, []);

  return {
    streaming,
    facingMode,
    qualityId,
    transport,
    streamMeta,
    cameraError,
    localStream,
    remoteStream,
    relayFrameUrl,
    startCamera,
    stopCamera,
    flipCamera,
    changeQuality,
    requestReconnect,
    forceRelayMode
  };
}
