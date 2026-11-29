export interface WaveEnvelope {
  readonly active: boolean;
  readonly progress: number;
  readonly radius: number;
  readonly intensity: number;
}

/**
 * Smooth frame-rate independent exponential damping.
 */
export function dampValue(
  current: number,
  target: number,
  lambda: number,
  deltaSeconds: number,
): number {
  const clampedDelta = Math.max(0, Math.min(deltaSeconds, 0.1));
  const factor = 1 - Math.exp(-lambda * clampedDelta);
  return current + (target - current) * factor;
}

/**
 * Slow, organic breathing cycle for the floating molten amber orb.
 * Returns a multiplier centered near 1.0 within [1 - amplitude, 1 + amplitude].
 */
export function computeBreathingScale(
  elapsedSeconds: number,
  periodSeconds = 6.4,
  amplitude = 0.022,
): number {
  const primary = Math.sin((elapsedSeconds / periodSeconds) * Math.PI * 2);
  const harmonic = Math.sin((elapsedSeconds / (periodSeconds * 0.5)) * Math.PI * 2) * 0.22;
  return 1 + (primary + harmonic) * (amplitude / 1.22);
}

/**
 * Computes the luminous golden energy wave expansion envelope.
 * Duration defaults to 1.35 seconds for a dramatic yet crisp transition.
 */
export function evaluateEnergyWave(
  elapsedSinceTrigger: number,
  durationSeconds = 1.35,
): WaveEnvelope {
  if (elapsedSinceTrigger < 0 || elapsedSinceTrigger >= durationSeconds) {
    return {
      active: false,
      progress: elapsedSinceTrigger >= durationSeconds ? 1 : 0,
      radius: 1,
      intensity: 0,
    };
  }

  const t = elapsedSinceTrigger / durationSeconds;
  // Ease out cubic for expansion radius
  const eased = 1 - Math.pow(1 - t, 3);
  const radius = 1.0 + eased * 6.5;
  // Fast surge followed by graceful celestial fade
  const attack = Math.min(1, t / 0.14);
  const decay = Math.pow(1 - t, 1.55);
  const intensity = attack * decay;

  return {
    active: true,
    progress: t,
    radius,
    intensity,
  };
}

/**
 * Generates deterministic unit-sphere surface coordinates using a Fibonacci lattice
 * so golden filament particles distribute evenly without polar bunching.
 */
export function generateFibonacciSpherePoints(count: number): Float32Array {
  const positions = new Float32Array(count * 3);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    const y = 1 - (i / Math.max(1, count - 1)) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;

    positions[i * 3] = Math.cos(theta) * radiusAtY;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(theta) * radiusAtY;
  }

  return positions;
}
