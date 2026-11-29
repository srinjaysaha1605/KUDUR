export const PHI = (1 + Math.sqrt(5)) / 2;
export const PHI_SQUARED = PHI * PHI;
export const GOLDEN_ANGLE = (2 * Math.PI) / PHI_SQUARED;
export const FRACTAL_BRANCH_ANGLE = Math.PI / PHI;
export const FRACTAL_SCALE = 1 / PHI_SQUARED;
export const CURVE_OFFSET_RATIO = 0.35 / PHI_SQUARED;

export interface GoldenLayers {
  readonly r0: number; // Base construction radius R
  readonly r1: number; // R / phi
  readonly r2: number; // R / phi^2
}

/**
 * Computes the three proportional Golden Ratio construction layers.
 */
export function computeGoldenLayers(baseRadius: number): GoldenLayers {
  return {
    r0: baseRadius,
    r1: baseRadius / PHI,
    r2: baseRadius / PHI_SQUARED,
  };
}
