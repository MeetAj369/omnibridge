export const CAMERA_QUALITY_PRESETS = [
  { id: '144p', label: '144p', tag: 'Ultra Low Data', width: 256, height: 144, fps: 15, relayWidth: 256, maxBitrate: 180_000, bitrateLabel: '~180 kbps' },
  { id: '240p', label: '240p', tag: 'Low Bandwidth', width: 426, height: 240, fps: 24, relayWidth: 360, maxBitrate: 400_000, bitrateLabel: '~400 kbps' },
  { id: '360p', label: '360p', tag: 'Data Saver', width: 640, height: 360, fps: 30, relayWidth: 480, maxBitrate: 800_000, bitrateLabel: '~800 kbps' },
  { id: '480p', label: '480p', tag: 'SD Standard', width: 854, height: 480, fps: 30, relayWidth: 640, maxBitrate: 1_500_000, bitrateLabel: '~1.5 Mbps' },
  { id: '720p', label: '720p HD', tag: 'Recommended', width: 1280, height: 720, fps: 30, relayWidth: 720, maxBitrate: 3_000_000, bitrateLabel: '~3 Mbps' },
  { id: '1080p', label: '1080p FHD', tag: 'Full HD', width: 1920, height: 1080, fps: 30, relayWidth: 960, maxBitrate: 6_000_000, bitrateLabel: '~6 Mbps' },
  { id: '1440p', label: '1440p 2K', tag: 'QHD Sharp', width: 2560, height: 1440, fps: 30, relayWidth: 1080, maxBitrate: 10_000_000, bitrateLabel: '~10 Mbps' },
  { id: '2160p', label: '4K UHD', tag: 'Max Quality', width: 3840, height: 2160, fps: 30, relayWidth: 1280, maxBitrate: 18_000_000, bitrateLabel: '~18 Mbps' }
];

export function getCameraPreset(id) {
  return CAMERA_QUALITY_PRESETS.find((p) => p.id === id) || CAMERA_QUALITY_PRESETS[4]; // default 720p
}

export function classifyActualResolution(width, height) {
  const maxDim = Math.max(width || 0, height || 0);
  const minDim = Math.min(width || 0, height || 0);
  if (minDim >= 2100 || maxDim >= 3800) return '4K UHD';
  if (minDim >= 1400 || maxDim >= 2500) return '2K QHD';
  if (minDim >= 1000 || maxDim >= 1900) return '1080p FHD';
  if (minDim >= 700 || maxDim >= 1200) return '720p HD';
  if (minDim >= 460) return '480p SD';
  if (minDim >= 340) return '360p';
  if (minDim >= 220) return '240p';
  if (minDim > 0) return '144p';
  return '--';
}
