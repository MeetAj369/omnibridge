/**
 * Wraps angle deltas across the 0 <-> 360 degree seam into [-180, +180]
 * so spinning past north never causes cursor teleport spikes.
 */
export function unwrapAngleDelta(current, previous) {
  let delta = current - previous;
  while (delta > 180) delta -= 360;
  while (delta < -180) delta += 360;
  return delta;
}

/**
 * Stateful 60Hz Gyroscope-to-Cursor filter with noise deadzone,
 * exponential smoothing, and sensitivity curve.
 */
export class GyroCursorFilter {
  constructor(options = {}) {
    this.sensitivity = options.sensitivity ?? 19;
    this.deadZoneDeg = options.deadZoneDeg ?? 0.08;
    this.smoothing = options.smoothing ?? 0.55;
    this.prevAlpha = null;
    this.prevBeta = null;
    this.vx = 0;
    this.vy = 0;
  }

  reset() {
    this.prevAlpha = null;
    this.prevBeta = null;
    this.vx = 0;
    this.vy = 0;
  }

  setSensitivity(value) {
    this.sensitivity = Number(value) || 19;
  }

  process(alpha, beta) {
    if (alpha == null || beta == null) return { dx: 0, dy: 0 };

    if (this.prevAlpha === null || this.prevBeta === null) {
      this.prevAlpha = alpha;
      this.prevBeta = beta;
      return { dx: 0, dy: 0 };
    }

    // Yaw left increases alpha -> move cursor left (negative dx)
    let rawYaw = -unwrapAngleDelta(alpha, this.prevAlpha);
    // Pitch up increases beta -> move cursor up (negative dy)
    let rawPitch = -(beta - this.prevBeta);

    this.prevAlpha = alpha;
    this.prevBeta = beta;

    if (Math.abs(rawYaw) < this.deadZoneDeg) rawYaw = 0;
    if (Math.abs(rawPitch) < this.deadZoneDeg) rawPitch = 0;

    // Clamp single-frame spikes
    rawYaw = Math.max(-25, Math.min(25, rawYaw));
    rawPitch = Math.max(-25, Math.min(25, rawPitch));

    const targetX = rawYaw * this.sensitivity;
    const targetY = rawPitch * this.sensitivity;

    this.vx = this.vx * (1 - this.smoothing) + targetX * this.smoothing;
    this.vy = this.vy * (1 - this.smoothing) + targetY * this.smoothing;

    return {
      dx: Math.round(this.vx),
      dy: Math.round(this.vy)
    };
  }

  /**
   * Direct gyroscope rate fallback (deg/s) for Android devices lacking a compass sensor.
   */
  processRate(yawDegPerSec, pitchDegPerSec, dtSec = 0.016) {
    if (yawDegPerSec == null || pitchDegPerSec == null) return { dx: 0, dy: 0 };
    const dt = Math.max(0.004, Math.min(0.08, dtSec));
    let rawYaw = -yawDegPerSec * dt * 1.45;
    let rawPitch = -pitchDegPerSec * dt * 1.45;

    if (Math.abs(rawYaw) < this.deadZoneDeg * 0.6) rawYaw = 0;
    if (Math.abs(rawPitch) < this.deadZoneDeg * 0.6) rawPitch = 0;

    rawYaw = Math.max(-20, Math.min(20, rawYaw));
    rawPitch = Math.max(-20, Math.min(20, rawPitch));

    const targetX = rawYaw * this.sensitivity;
    const targetY = rawPitch * this.sensitivity;

    this.vx = this.vx * (1 - this.smoothing) + targetX * this.smoothing;
    this.vy = this.vy * (1 - this.smoothing) + targetY * this.smoothing;

    return {
      dx: Math.round(this.vx),
      dy: Math.round(this.vy)
    };
  }
}
