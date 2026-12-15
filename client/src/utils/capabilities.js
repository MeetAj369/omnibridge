/**
 * Detects real runtime OS, browser engine, and hardware API availability
 * so OmniBridge renders an honest Capability & Sandbox Matrix per device.
 */
export function detectDeviceProfile() {
  const ua = navigator.userAgent || '';
  const isSecureContext = window.isSecureContext === true;

  let os = 'Desktop';
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    os = 'iOS / iPadOS';
  } else if (/Android/i.test(ua)) {
    os = 'Android';
  } else if (/Windows/i.test(ua)) {
    os = 'Windows';
  } else if (/Mac OS X/i.test(ua)) {
    os = 'macOS';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  }

  let browser = 'Browser';
  if (/CriOS|Chrome/i.test(ua) && !/Edg/i.test(ua)) browser = os === 'iOS / iPadOS' ? 'Chrome (WebKit)' : 'Chrome';
  else if (/Edg/i.test(ua)) browser = 'Edge';
  else if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari (WebKit)';
  else if (/Firefox|FxiOS/i.test(ua)) browser = 'Firefox';

  const isAppleMobile = os === 'iOS / iPadOS';
  const hasWebRTC = typeof window.RTCPeerConnection !== 'undefined';
  const hasWebBluetooth = !isAppleMobile && typeof navigator.bluetooth !== 'undefined';
  const hasDeviceOrientation = typeof window.DeviceOrientationEvent !== 'undefined';
  const needsMotionGesture =
    hasDeviceOrientation && typeof window.DeviceOrientationEvent.requestPermission === 'function';
  const hasCamera = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  const capabilities = {
    touchpad: true,
    secureContext: isSecureContext,
    gyroAirMouse: hasDeviceOrientation && isSecureContext,
    gyroNeedsPermissionTap: needsMotionGesture,
    webrtcP2P: hasWebRTC,
    continuityCamera: hasCamera && isSecureContext,
    webBluetooth: hasWebBluetooth,
    clipboardInApp: true,
    sandboxNotes: isAppleMobile
      ? 'Apple WebKit enforces HTTPS + gesture tap for Gyro/Camera and blocks Web Bluetooth; OS mouse/lock runs via Laptop Host Agent.'
      : isSecureContext
        ? 'Full browser sensor & WebRTC stack unlocked.'
        : 'Running over non-HTTPS LAN IP: Touchpad, Keys, OS Lock & Clipboard work; HTTPS tunnel unlocks Gyro & Camera.'
  };

  return { os, browser, isAppleMobile, capabilities };
}

export function getOrCreateDeviceId(prefix = 'dev') {
  const storageKey = `omnibridge_device_id_${prefix}`;
  let existing = localStorage.getItem(storageKey);
  if (!existing) {
    existing = `${prefix}-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
    localStorage.setItem(storageKey, existing);
  }
  return existing;
}
