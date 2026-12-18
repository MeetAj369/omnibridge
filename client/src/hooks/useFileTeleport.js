import { useEffect, useRef, useState } from 'react';
import { computeSha256Hex } from '../utils/sha256';

const ICE_CONFIG = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
};
const P2P_CHUNK_SIZE = 16 * 1024;
const RELAY_CHUNK_SIZE = 64 * 1024;

function toUint8Array(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return new Uint8Array(data);
}

function emitWithAck(socket, event, payload, timeoutMs = 10000) {
  return new Promise((resolve) => {
    if (!socket || !socket.connected) {
      resolve({ ok: false, error: 'Connection lost' });
      return;
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve({ ok: false, error: 'Transfer timed out' });
      }
    }, timeoutMs);
    socket.emit(event, payload, (res) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(res || { ok: true });
      }
    });
  });
}

/**
 * Hybrid WebRTC DataChannel file transfer with automatic encrypted Socket Relay fallback
 * and end-to-end SHA-256 verification.
 */
export function useFileTeleport(socketRef, connected) {
  const [transferState, setTransferState] = useState(null);
  const [receivedFiles, setReceivedFiles] = useState([]);
  const [sentFiles, setSentFiles] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [queueCount, setQueueCount] = useState(0);

  const incomingRtcRef = useRef(new Map());
  const incomingRelayRef = useRef(new Map());
  const activeSenderPcRef = useRef(null);
  const receiverPcsRef = useRef(new Map());
  const pendingIceRef = useRef(new Map());
  const sendQueueRef = useRef([]);
  const processingQueueRef = useRef(false);
  const objectUrlsRef = useRef([]);

  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {}
      });
      objectUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !connected) return;

    async function finalizeReceivedFile({ transferId, meta, chunks, transport, startedAt, fromDevice }) {
      const totalLength = chunks.reduce((sum, c) => sum + c.byteLength, 0);
      const merged = new Uint8Array(totalLength);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }

      const actualSha = await computeSha256Hex(merged.buffer);
      const verified = Boolean(meta.sha256) && actualSha === meta.sha256;
      const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
      const speedMbps = Number(((totalLength / (1024 * 1024)) / (durationMs / 1000)).toFixed(2));
      const blob = new Blob([merged], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      objectUrlsRef.current.push(url);

      setReceivedFiles((prev) => [
        {
          transferId,
          name: meta.name,
          size: totalLength,
          mime: meta.mime || 'application/octet-stream',
          url,
          sha256: actualSha,
          verified,
          transport,
          speedMbps,
          fromDevice: fromDevice || 'Paired Device',
          receivedAt: new Date().toLocaleTimeString()
        },
        ...prev.slice(0, 14)
      ]);
      setTransferState(null);
    }

    async function handleFileSignal(pkt) {
      if (pkt.channel !== 'file') return;
      const senderId = pkt.fromSocketId;

      if (pkt.type === 'offer') {
        const pc = new RTCPeerConnection(ICE_CONFIG);
        receiverPcsRef.current.set(senderId, pc);

        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            socket.emit('webrtc:signal', {
              channel: 'file',
              type: 'ice',
              targetSocketId: senderId,
              candidate: ev.candidate
            });
          }
        };

        pc.ondatachannel = (ev) => {
          const dc = ev.channel;
          dc.binaryType = 'arraybuffer';
          let currentMeta = pkt.meta || null;
          let chunks = [];
          let receivedBytes = 0;
          let startedAt = performance.now();

          dc.onmessage = async (msg) => {
            if (typeof msg.data === 'string') {
              const ctrl = JSON.parse(msg.data);
              if (ctrl.type === 'meta') {
                currentMeta = ctrl.meta;
                chunks = [];
                receivedBytes = 0;
                startedAt = performance.now();
              } else if (ctrl.type === 'eof' && currentMeta) {
                await finalizeReceivedFile({
                  transferId: currentMeta.transferId,
                  meta: currentMeta,
                  chunks,
                  transport: 'webrtc-p2p',
                  startedAt,
                  fromDevice: pkt.fromDevice
                });
                pc.close();
                receiverPcsRef.current.delete(senderId);
              }
              return;
            }

            const arr = toUint8Array(msg.data);
            chunks.push(arr);
            receivedBytes += arr.byteLength;
            if (currentMeta?.size) {
              setTransferState({
                direction: 'receiving',
                fileName: currentMeta.name,
                percent: Math.min(99, Math.round((receivedBytes / currentMeta.size) * 100)),
                transport: 'webrtc-p2p'
              });
            }
          };
          incomingRtcRef.current.set(senderId, dc);
        };

        await pc.setRemoteDescription(new RTCSessionDescription(pkt.sdp));
        const buffered = pendingIceRef.current.get(senderId) || [];
        for (const cand of buffered) {
          await pc.addIceCandidate(cand).catch(() => {});
        }
        pendingIceRef.current.delete(senderId);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:signal', {
          channel: 'file',
          type: 'answer',
          targetSocketId: senderId,
          sdp: answer
        });
      } else if (pkt.type === 'answer') {
        const pc = activeSenderPcRef.current;
        if (pc && pc.signalingState !== 'closed') {
          await pc.setRemoteDescription(new RTCSessionDescription(pkt.sdp)).catch(() => {});
        }
      } else if (pkt.type === 'ice' && pkt.candidate) {
        const pc = receiverPcsRef.current.get(senderId) || activeSenderPcRef.current;
        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(pkt.candidate).catch(() => {});
        } else {
          const list = pendingIceRef.current.get(senderId) || [];
          list.push(pkt.candidate);
          pendingIceRef.current.set(senderId, list);
        }
      }
    }

    function onRelayStart(meta) {
      incomingRelayRef.current.set(meta.transferId, {
        meta,
        chunks: [],
        receivedBytes: 0,
        startedAt: performance.now(),
        fromDevice: meta.fromDevice
      });
      setTransferState({
        direction: 'receiving',
        fileName: meta.name,
        percent: 0,
        transport: 'relay'
      });
    }

    function onRelayChunk(payload) {
      const entry = incomingRelayRef.current.get(payload.transferId);
      if (!entry) return;
      const arr = toUint8Array(payload.chunk);
      entry.chunks.push(arr);
      entry.receivedBytes += arr.byteLength;
      setTransferState({
        direction: 'receiving',
        fileName: entry.meta.name,
        percent: Math.min(99, Math.round((entry.receivedBytes / Math.max(1, entry.meta.size)) * 100)),
        transport: 'relay'
      });
    }

    async function onRelayEnd(payload) {
      const entry = incomingRelayRef.current.get(payload.transferId);
      if (!entry) return;
      incomingRelayRef.current.delete(payload.transferId);
      await finalizeReceivedFile({
        transferId: payload.transferId,
        meta: entry.meta,
        chunks: entry.chunks,
        transport: 'relay',
        startedAt: entry.startedAt,
        fromDevice: entry.fromDevice
      });
    }

    socket.on('webrtc:signal', handleFileSignal);
    socket.on('file:relay_start', onRelayStart);
    socket.on('file:relay_chunk', onRelayChunk);
    socket.on('file:relay_end', onRelayEnd);

    return () => {
      socket.off('webrtc:signal', handleFileSignal);
      socket.off('file:relay_start', onRelayStart);
      socket.off('file:relay_chunk', onRelayChunk);
      socket.off('file:relay_end', onRelayEnd);
    };
  }, [connected, socketRef]);

  async function transferSingleFile(file) {
    const socket = socketRef.current;
    if (!file || !socket || !socket.connected) return;
    setErrorMsg('');

    const transferId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const buffer = await file.arrayBuffer();
    const sha256 = await computeSha256Hex(buffer);
    const meta = {
      transferId,
      name: file.name,
      size: buffer.byteLength,
      mime: file.type || 'application/octet-stream',
      sha256
    };

    setTransferState({
      direction: 'sending',
      fileName: file.name,
      percent: 1,
      transport: 'trying-p2p'
    });

    const bytes = new Uint8Array(buffer);
    const startedAt = performance.now();

    const sendViaRelay = async () => {
      const startRes = await emitWithAck(socket, 'file:relay_start', meta);
      if (!startRes?.ok) {
        setErrorMsg(startRes?.error || 'Relay rejected file');
        setTransferState(null);
        return;
      }

      let offset = 0;
      let index = 0;
      while (offset < bytes.byteLength) {
        const slice = bytes.slice(offset, offset + RELAY_CHUNK_SIZE);
        const chunkRes = await emitWithAck(socket, 'file:relay_chunk', {
          transferId,
          index,
          chunk: slice
        });
        if (!chunkRes?.ok) {
          setErrorMsg(chunkRes?.error || 'Connection interrupted during transfer');
          setTransferState(null);
          return;
        }
        offset += slice.byteLength;
        index += 1;
        setTransferState({
          direction: 'sending',
          fileName: file.name,
          percent: Math.round((offset / Math.max(1, bytes.byteLength)) * 100),
          transport: 'relay'
        });
      }

      await emitWithAck(socket, 'file:relay_end', { transferId });
      const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
      socket.emit('transfer:complete', {
        fileName: file.name,
        bytes: bytes.byteLength,
        durationMs,
        transport: 'relay',
        sha256
      });
      setSentFiles((prev) => [
        {
          transferId,
          name: file.name,
          size: bytes.byteLength,
          sha256,
          transport: 'relay',
          speedMbps: Number(((bytes.byteLength / (1024 * 1024)) / (durationMs / 1000)).toFixed(2))
        },
        ...prev.slice(0, 9)
      ]);
      setTransferState(null);
    };

    await new Promise((resolveDone) => {
      let settled = false;
      const finish = () => {
        if (!settled) {
          settled = true;
          resolveDone();
        }
      };

      const runFallback = async () => {
        try {
          await sendViaRelay();
        } finally {
          finish();
        }
      };

      try {
        const pc = new RTCPeerConnection(ICE_CONFIG);
        activeSenderPcRef.current = pc;
        const dc = pc.createDataChannel('omnibridge-file', { ordered: true });
        dc.binaryType = 'arraybuffer';
        dc.bufferedAmountLowThreshold = 128 * 1024;

        let switchedToRelay = false;
        const fallbackTimer = setTimeout(() => {
          if (dc.readyState !== 'open') {
            switchedToRelay = true;
            pc.close();
            activeSenderPcRef.current = null;
            runFallback();
          }
        }, 3500);

        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            socket.emit('webrtc:signal', {
              channel: 'file',
              type: 'ice',
              candidate: ev.candidate
            });
          }
        };

        pc.oniceconnectionstatechange = () => {
          if (!switchedToRelay && ['failed', 'disconnected'].includes(pc.iceConnectionState)) {
            clearTimeout(fallbackTimer);
            switchedToRelay = true;
            pc.close();
            activeSenderPcRef.current = null;
            runFallback();
          }
        };

        dc.onopen = async () => {
          if (switchedToRelay) return;
          clearTimeout(fallbackTimer);
          try {
            dc.send(JSON.stringify({ type: 'meta', meta }));

            let offset = 0;
            while (offset < bytes.byteLength) {
              if (dc.readyState !== 'open') throw new Error('DataChannel closed');
              if (dc.bufferedAmount > 256 * 1024) {
                await new Promise((res, rej) => {
                  const clean = () => {
                    dc.onbufferedamountlow = null;
                    dc.removeEventListener('close', onDrop);
                  };
                  const onDrop = () => {
                    clean();
                    rej(new Error('DataChannel closed'));
                  };
                  dc.onbufferedamountlow = () => {
                    clean();
                    res();
                  };
                  dc.addEventListener('close', onDrop);
                });
              }
              const slice = bytes.slice(offset, offset + P2P_CHUNK_SIZE);
              dc.send(slice);
              offset += slice.byteLength;
              setTransferState({
                direction: 'sending',
                fileName: file.name,
                percent: Math.round((offset / Math.max(1, bytes.byteLength)) * 100),
                transport: 'webrtc-p2p'
              });
            }

            dc.send(JSON.stringify({ type: 'eof', transferId }));
          } catch {
            if (!switchedToRelay) {
              switchedToRelay = true;
              try { pc.close(); } catch {}
              activeSenderPcRef.current = null;
              await runFallback();
            }
            return;
          }
          const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
          socket.emit('transfer:complete', {
            fileName: file.name,
            bytes: bytes.byteLength,
            durationMs,
            transport: 'webrtc-p2p',
            sha256
          });
          setSentFiles((prev) => [
            {
              transferId,
              name: file.name,
              size: bytes.byteLength,
              sha256,
              transport: 'webrtc-p2p',
              speedMbps: Number(((bytes.byteLength / (1024 * 1024)) / (durationMs / 1000)).toFixed(2))
            },
            ...prev.slice(0, 9)
          ]);
          setTransferState(null);
          setTimeout(() => {
            pc.close();
            activeSenderPcRef.current = null;
          }, 500);
          finish();
        };

        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer).then(() => offer))
          .then((offer) => {
            socket.emit('webrtc:signal', {
              channel: 'file',
              type: 'offer',
              meta,
              sdp: offer
            });
          })
          .catch(() => {
            clearTimeout(fallbackTimer);
            switchedToRelay = true;
            pc.close();
            activeSenderPcRef.current = null;
            runFallback();
          });
      } catch {
        runFallback();
      }
    });
  }

  async function processQueue() {
    if (processingQueueRef.current) return;
    processingQueueRef.current = true;
    try {
      while (sendQueueRef.current.length > 0) {
        const nextFile = sendQueueRef.current.shift();
        setQueueCount(sendQueueRef.current.length);
        await transferSingleFile(nextFile);
      }
    } finally {
      processingQueueRef.current = false;
      setQueueCount(0);
    }
  }

  function sendFiles(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (files.length === 0) return;
    sendQueueRef.current.push(...files);
    setQueueCount(sendQueueRef.current.length);
    processQueue();
  }

  function sendFile(file) {
    if (file) sendFiles([file]);
  }

  return {
    sendFile,
    sendFiles,
    queueCount,
    transferState,
    receivedFiles,
    sentFiles,
    errorMsg
  };
}
