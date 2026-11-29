import type { EulerCoordinate } from './euler';

export const FIBONACCI_SEQUENCE = [1, 1, 2, 3, 5, 8, 13, 21] as const;

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface FibonacciPoint extends EulerCoordinate {
  readonly fibonacciIndex: number; // j_k = (a_k - 1 + 3k) mod 8
  readonly fibonacciValue: number; // F_{j_k}
  readonly radius: number; // r_k = R * (0.68 + 0.32 * (F_{j_k} / 21))
  readonly point: Point2D;
}

/**
 * System 2 — Fibonacci Radial Growth:
 * Introduces controlled radial modulation around base radius R.
 */
export function applyFibonacciRadialGrowth(
  eulerCoords: readonly EulerCoordinate[],
  baseRadius: number,
): FibonacciPoint[] {
  return eulerCoords.map((coord) => {
    const j = (coord.letter.alphabetValue - 1 + 3 * coord.letter.index) % 8;
    const fVal = FIBONACCI_SEQUENCE[j];
    const radius = baseRadius * (0.68 + 0.32 * (fVal / 21));
    return {
      ...coord,
      fibonacciIndex: j,
      fibonacciValue: fVal,
      radius,
      point: {
        x: radius * coord.unitX,
        y: radius * coord.unitY,
      },
    };
  });
}
