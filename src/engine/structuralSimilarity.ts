import type { SigilDesignParameters, SymmetrySystem } from './designParameters';
import type { RefinedGeometry } from './refinement';

export interface StructuralSignature {
  readonly radialProfile: readonly number[];      // 6 normalized concentric density bins
  readonly sectorProfile: readonly number[];      // 8 angular density bins around center
  readonly orientationProfile: readonly number[]; // 6 segment angle bins [0..PI)
  readonly curvatureRatio: number;                // fraction of non-linear curved segments
  readonly centerOccupancy: number;               // fraction of ink inside inner r < 95px
  readonly symmetrySystem: SymmetrySystem;
  readonly family: string;
  readonly centerMode: string;
  readonly symmetryFold: number;
  readonly featureVector: readonly number[];
}

function l2Normalize(vec: number[]): number[] {
  const norm = Math.sqrt(vec.reduce((acc, v) => acc + v * v, 0));
  if (norm < 1e-6) return vec.map(() => 0);
  return vec.map((v) => v / norm);
}

/**
 * Extracts a pure geometric structural fingerprint directly from the rendered 800x800 curves
 * (radial mass distribution, angular occupancy, tangent orientations, curvature, and inner core density).
 */
export function extractStructuralSignature(
  geometry: RefinedGeometry,
  params: SigilDesignParameters,
): StructuralSignature {
  const cx = geometry.viewBoxSize * 0.5;
  const cy = geometry.viewBoxSize * 0.5;
  const maxR = 320;

  const radialBins = new Array<number>(6).fill(0);
  const sectorBins = new Array<number>(8).fill(0);
  const orientBins = new Array<number>(6).fill(0);

  let totalWeight = 0;
  let curvedWeight = 0;
  let centerWeight = 0;

  for (const p of geometry.paths) {
    // Sample 4 sub-points along each quadratic Bezier curve
    const steps = 4;
    const wPerStep = (p.approxLength * p.strokeWidth) / steps;

    // Measure deviation of control point from chord midpoint to detect true curvature
    const midX = (p.p0.x + p.p1.x) * 0.5;
    const midY = (p.p0.y + p.p1.y) * 0.5;
    const chord = Math.max(1, Math.hypot(p.p1.x - p.p0.x, p.p1.y - p.p0.y));
    const bowRatio = Math.hypot(p.control.x - midX, p.control.y - midY) / chord;
    if (bowRatio > 0.06) {
      curvedWeight += p.approxLength * p.strokeWidth;
    }

    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps;
      const u = 1 - t;
      const x = u * u * p.p0.x + 2 * u * t * p.control.x + t * t * p.p1.x;
      const y = u * u * p.p0.y + 2 * u * t * p.control.y + t * t * p.p1.y;

      const dx = x - cx;
      const dy = y - cy;
      const r = Math.hypot(dx, dy);

      const rIdx = Math.min(5, Math.floor((r / maxR) * 6));
      radialBins[rIdx] += wPerStep;
      if (r < 95) centerWeight += wPerStep;

      const angle = (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2);
      const sIdx = Math.min(7, Math.floor((angle / (Math.PI * 2)) * 8));
      sectorBins[sIdx] += wPerStep;

      const tx = 2 * (1 - t) * (p.control.x - p.p0.x) + 2 * t * (p.p1.x - p.control.x);
      const ty = 2 * (1 - t) * (p.control.y - p.p0.y) + 2 * t * (p.p1.y - p.control.y);
      const ori = (Math.atan2(ty, tx) + Math.PI) % Math.PI;
      const oIdx = Math.min(5, Math.floor((ori / Math.PI) * 6));
      orientBins[oIdx] += wPerStep;

      totalWeight += wPerStep;
    }
  }

  const radialProfile = l2Normalize(radialBins);
  const sectorProfile = l2Normalize(sectorBins);
  const orientationProfile = l2Normalize(orientBins);
  const curvatureRatio = totalWeight > 0 ? curvedWeight / totalWeight : 0;
  const centerOccupancy = totalWeight > 0 ? centerWeight / totalWeight : 0;

  const featureVector = l2Normalize([
    ...radialProfile.map((v) => v * 1.4),
    ...sectorProfile.map((v) => v * 0.9),
    ...orientationProfile.map((v) => v * 1.1),
    curvatureRatio * 1.3,
    centerOccupancy * 1.5,
  ]);

  return {
    radialProfile,
    sectorProfile,
    orientationProfile,
    curvatureRatio,
    centerOccupancy,
    symmetrySystem: params.symmetrySystem,
    family: params.family,
    centerMode: params.centerMode,
    symmetryFold: params.symmetryFold,
    featureVector,
  };
}

/**
 * Returns a [0, 1] geometric similarity score comparing actual rendered radial/angular/orientation
 * structures between two sigils (1 = nearly identical geometry, < 0.80 = clearly distinct).
 */
export function computeStructuralSimilarity(
  a: StructuralSignature,
  b: StructuralSignature,
): number {
  let dot = 0;
  for (let i = 0; i < a.featureVector.length; i++) {
    dot += a.featureVector[i] * b.featureVector[i];
  }
  const geometricCosine = Math.max(0, Math.min(1, dot));

  // Architectural overlap penalty/boost so structurally matching families count higher
  let structuralBonus = 0;
  if (a.symmetrySystem === b.symmetrySystem) structuralBonus += 0.04;
  if (a.family === b.family) structuralBonus += 0.05;
  if (a.centerMode === b.centerMode) structuralBonus += 0.05;

  return Math.min(1, geometricCosine * 0.86 + structuralBonus);
}

export function areCompositionsTooSimilar(
  a: StructuralSignature,
  b: StructuralSignature,
): boolean {
  const sim = computeStructuralSimilarity(a, b);
  const sameArchetypeTuple =
    a.family === b.family &&
    a.centerMode === b.centerMode &&
    a.symmetrySystem === b.symmetrySystem;
  return sameArchetypeTuple || sim > 0.88;
}
