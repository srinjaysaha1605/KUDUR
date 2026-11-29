import { GOLDEN_ANGLE } from './goldenRatio';
import type { NormalizedLetter } from './normalize';

export interface EulerCoordinate {
  readonly letter: NormalizedLetter;
  readonly theta: number; // Angle in radians
  readonly unitX: number; // cos(theta)
  readonly unitY: number; // sin(theta)
}

/**
 * System 1 — Euler's Formula:
 * e^(i * theta_k) = cos(theta_k) + i * sin(theta_k)
 * theta_k = alpha + (2*pi*(a_k - 1)/26) + k * (2*pi / phi^2)
 */
export function computeEulerCoordinates(
  letters: readonly NormalizedLetter[],
  alpha: number,
): EulerCoordinate[] {
  return letters.map((letter) => {
    const alphabetOffset = (2 * Math.PI * (letter.alphabetValue - 1)) / 26;
    const goldenRotation = letter.index * GOLDEN_ANGLE;
    const theta = alpha + alphabetOffset + goldenRotation;
    return {
      letter,
      theta,
      unitX: Math.cos(theta),
      unitY: Math.sin(theta),
    };
  });
}
