import type { SymmetrySystem } from './designParameters';
import type { Point2D } from './fibonacci';
import { analyzeTopology } from './organicClosure';
import type { RefinedCurvePath, RefinedGeometry } from './refinement';

export interface GeometricQualityReport {
  readonly passed: boolean;
  readonly symmetrySystem: SymmetrySystem;
  readonly symmetryErrorPx: number;
  readonly leftRightBalanceRatio: number;
  readonly intersectionCount: number;
  readonly overlapCount: number;
  readonly openEndpointCount: number;
  readonly isolatedFragmentCount: number;
  readonly closureCoverageRatio: number;
  readonly silhouetteSpanPx: number;
  readonly centerOffsetPx: number;
  readonly issues: readonly string[];
}

function samplePolyline(p: RefinedCurvePath, steps = 10): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    pts.push({
      x: u * u * p.p0.x + 2 * u * t * p.control.x + t * t * p.p1.x,
      y: u * u * p.p0.y + 2 * u * t * p.control.y + t * t * p.p1.y,
    });
  }
  return pts;
}

function segmentsIntersectStrict(a0: Point2D, a1: Point2D, b0: Point2D, b1: Point2D): boolean {
  if (
    Math.hypot(a0.x - b0.x, a0.y - b0.y) < 1.5 ||
    Math.hypot(a0.x - b1.x, a0.y - b1.y) < 1.5 ||
    Math.hypot(a1.x - b0.x, a1.y - b0.y) < 1.5 ||
    Math.hypot(a1.x - b1.x, a1.y - b1.y) < 1.5
  ) {
    return false;
  }
  const ccw = (p1: Point2D, p2: Point2D, p3: Point2D) =>
    (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
  return ccw(a0, b0, b1) !== ccw(a1, b0, b1) && ccw(a0, a1, b0) !== ccw(a0, a1, b1);
}

function rotateAround(pt: Point2D, center: Point2D, angleRad: number): Point2D {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const dx = pt.x - center.x;
  const dy = pt.y - center.y;
  return {
    x: center.x + dx * c - dy * s,
    y: center.y + dx * s + dy * c,
  };
}

function findBestTransformedMatchError(
  p: RefinedCurvePath,
  tp0: Point2D,
  tCtrl: Point2D,
  tp1: Point2D,
  candidates: readonly RefinedCurvePath[],
): number {
  let bestErr = Infinity;
  for (const q of candidates) {
    if (q.role !== p.role) continue;
    const forwardErr =
      Math.hypot(q.p0.x - tp0.x, q.p0.y - tp0.y) +
      Math.hypot(q.control.x - tCtrl.x, q.control.y - tCtrl.y) +
      Math.hypot(q.p1.x - tp1.x, q.p1.y - tp1.y);
    const reverseErr =
      Math.hypot(q.p0.x - tp1.x, q.p0.y - tp1.y) +
      Math.hypot(q.control.x - tCtrl.x, q.control.y - tCtrl.y) +
      Math.hypot(q.p1.x - tp0.x, q.p1.y - tp0.y);
    const err = Math.min(forwardErr, reverseErr);
    if (err < bestErr) bestErr = err;
  }
  return bestErr;
}

/**
 * Evaluates a refined sigil against its declared symmetry system
 * (bilateral-vertical, multi-axis, radial-dihedral, or rotational-chiral),
 * ink balance, stroke hierarchy, silhouette clarity, controlled crossings, smoothness, and bounds.
 */
export function validateSigilQuality(
  geometry: RefinedGeometry,
  symmetrySystem: SymmetrySystem = 'bilateral-vertical',
  symmetryFold = 1,
): GeometricQualityReport {
  const issues: string[] = [];
  const axisX = geometry.viewBoxSize * 0.5;
  const origin = geometry.guides.center;

  // 1. Verify exact mathematical invariance for the active symmetry system
  let maxSymmetryErrorPx = 0;

  if (symmetrySystem === 'bilateral-vertical' || symmetrySystem === 'multi-axis') {
    for (const p of geometry.paths) {
      const errX = findBestTransformedMatchError(
        p,
        { x: axisX * 2 - p.p0.x, y: p.p0.y },
        { x: axisX * 2 - p.control.x, y: p.control.y },
        { x: axisX * 2 - p.p1.x, y: p.p1.y },
        geometry.paths,
      );
      if (errX > maxSymmetryErrorPx) maxSymmetryErrorPx = errX;

      if (symmetrySystem === 'multi-axis') {
        const axisY = origin.y;
        const errY = findBestTransformedMatchError(
          p,
          { x: p.p0.x, y: axisY * 2 - p.p0.y },
          { x: p.control.x, y: axisY * 2 - p.control.y },
          { x: p.p1.x, y: axisY * 2 - p.p1.y },
          geometry.paths,
        );
        if (errY > maxSymmetryErrorPx) maxSymmetryErrorPx = errY;
      }
    }
  } else {
    // radial-dihedral or rotational-chiral: verify exact 2*PI/fold rotational invariance
    const stepAngle = (Math.PI * 2) / Math.max(3, symmetryFold);
    for (const p of geometry.paths) {
      const errRot = findBestTransformedMatchError(
        p,
        rotateAround(p.p0, origin, stepAngle),
        rotateAround(p.control, origin, stepAngle),
        rotateAround(p.p1, origin, stepAngle),
        geometry.paths,
      );
      if (errRot > maxSymmetryErrorPx) maxSymmetryErrorPx = errRot;
    }
  }

  if (maxSymmetryErrorPx > 0.75) {
    issues.push(
      `${symmetrySystem} symmetry drift exceeded tolerance (${maxSymmetryErrorPx.toFixed(2)}px).`,
    );
  }

  // 2. Visual ink balance & 2D centroid check
  let leftWeight = 0;
  let rightWeight = 0;
  let totalWeight = 0;
  let weightedX = 0;
  let weightedY = 0;

  const polylines = geometry.paths.map((p) => ({
    path: p,
    pts: samplePolyline(p, 8),
  }));

  for (const { path, pts } of polylines) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      const midX = (a.x + b.x) * 0.5;
      const midY = (a.y + b.y) * 0.5;
      const weight = segLen * path.strokeWidth;
      totalWeight += weight;
      weightedX += midX * weight;
      weightedY += midY * weight;
      if (midX < axisX - 0.5) leftWeight += weight;
      else if (midX > axisX + 0.5) rightWeight += weight;
    }
  }

  const leftRightBalanceRatio = rightWeight > 0 ? leftWeight / rightWeight : 1;
  if (symmetrySystem !== 'rotational-chiral') {
    if (leftRightBalanceRatio < 0.97 || leftRightBalanceRatio > 1.03) {
      issues.push(`Left/right weight imbalance (${leftRightBalanceRatio.toFixed(3)}).`);
    }
  }

  // 2D center of mass check for rotational/radial/multi-axis systems
  const centroidX = totalWeight > 0 ? weightedX / totalWeight : axisX;
  const centroidY = totalWeight > 0 ? weightedY / totalWeight : origin.y;
  const centerOffsetPx =
    symmetrySystem === 'bilateral-vertical'
      ? Math.abs((geometry.bounds.minX + geometry.bounds.maxX) * 0.5 - axisX)
      : Math.hypot(centroidX - origin.x, centroidY - origin.y);

  if (centerOffsetPx > 3.5) {
    issues.push(`Center alignment shifted by ${centerOffsetPx.toFixed(2)}px.`);
  }

  // 3 & 4. Clear primary silhouette & 3-tier stroke hierarchy
  const primaryPaths = geometry.paths.filter((p) => p.role === 'primary');
  const secondaryPaths = geometry.paths.filter((p) => p.role === 'secondary');
  const ornamentPaths = geometry.paths.filter((p) => p.role === 'ornament');

  const silhouetteSpanPx = Math.max(geometry.bounds.width, geometry.bounds.height);
  if (primaryPaths.length < 3 || silhouetteSpanPx < 260) {
    issues.push('Primary silhouette lacks outer presence.');
  }

  const minPrimaryStroke = primaryPaths.reduce((m, p) => Math.min(m, p.strokeWidth), Infinity);
  const maxSecondaryStroke = secondaryPaths.reduce((m, p) => Math.max(m, p.strokeWidth), 0);
  const maxOrnamentStroke = ornamentPaths.reduce((m, p) => Math.max(m, p.strokeWidth), 0);
  if (
    (secondaryPaths.length > 0 && minPrimaryStroke <= maxSecondaryStroke) ||
    (ornamentPaths.length > 0 && maxSecondaryStroke <= maxOrnamentStroke)
  ) {
    issues.push('Stroke hierarchy across primary, secondary, and ornament roles is indistinct.');
  }

  // 5 & 7. Controlled intersections & no accidental collinear overlaps
  let intersectionCount = 0;
  let overlapCount = 0;
  for (let i = 0; i < polylines.length; i++) {
    for (let j = i + 1; j < polylines.length; j++) {
      const a = polylines[i];
      const b = polylines[j];

      const aMid = a.pts[4];
      const bMid = b.pts[4];
      if (Math.hypot(aMid.x - bMid.x, aMid.y - bMid.y) < 3.5) {
        const ax = a.path.p1.x - a.path.p0.x;
        const ay = a.path.p1.y - a.path.p0.y;
        const bx = b.path.p1.x - b.path.p0.x;
        const by = b.path.p1.y - b.path.p0.y;
        const aLen = Math.max(1e-3, Math.hypot(ax, ay));
        const bLen = Math.max(1e-3, Math.hypot(bx, by));
        const sinAngle = Math.abs((ax * by - ay * bx) / (aLen * bLen));
        if (sinAngle < 0.22) {
          overlapCount++;
        }
      }

      let crossed = false;
      for (let sa = 1; sa < a.pts.length - 2 && !crossed; sa++) {
        for (let sb = 1; sb < b.pts.length - 2 && !crossed; sb++) {
          if (segmentsIntersectStrict(a.pts[sa], a.pts[sa + 1], b.pts[sb], b.pts[sb + 1])) {
            intersectionCount++;
            crossed = true;
          }
        }
      }
    }
  }

  if (intersectionCount > 220) {
    issues.push(`Too many internal curve crossings (${intersectionCount}).`);
  }
  if (overlapCount > 6) {
    issues.push(`Overlapping curves detected (${overlapCount}).`);
  }

  // 6. Smoothness / no micro-scribbles
  const tinyPaths = geometry.paths.filter((p) => p.approxLength < 4);
  if (tinyPaths.length > 0) {
    issues.push(`Found ${tinyPaths.length} degenerate micro-segments.`);
  }

  // 8. Margin safety inside 800x800
  if (
    geometry.bounds.minX < 40 ||
    geometry.bounds.minY < 40 ||
    geometry.bounds.maxX > geometry.viewBoxSize - 40 ||
    geometry.bounds.maxY > geometry.viewBoxSize - 40
  ) {
    issues.push('Sigil bounds encroach on viewBox margin.');
  }

  // 9. Recognizability aspect check
  const aspect =
    Math.min(geometry.bounds.width, geometry.bounds.height) /
    Math.max(1, Math.max(geometry.bounds.width, geometry.bounds.height));
  if (aspect < 0.42) {
    issues.push(`Aspect ratio too narrow for small-size legibility (${aspect.toFixed(2)}).`);
  }

  // 10. Complete Organic Closure & Topology validation (zero loose ends, zero detached fragments)
  const topology = analyzeTopology(
    geometry.paths.map((p) => ({
      role: p.role,
      p0: p.p0,
      control: p.control,
      p1: p.p1,
      chordLength: Math.hypot(p.p1.x - p.p0.x, p.p1.y - p.p0.y),
    })),
    5.0,
  );
  if (topology.openEndpoints.length > 0) {
    issues.push(`Detected ${topology.openEndpoints.length} unclosed loose endpoints.`);
  }
  if (topology.isolatedFragmentCount > 0) {
    issues.push(
      `Detected ${topology.isolatedFragmentCount} detached architectural fragments.`,
    );
  }

  return {
    passed: issues.length === 0,
    symmetrySystem,
    symmetryErrorPx: Math.round(maxSymmetryErrorPx * 1000) / 1000,
    leftRightBalanceRatio: Math.round(leftRightBalanceRatio * 1000) / 1000,
    intersectionCount,
    overlapCount,
    openEndpointCount: topology.openEndpoints.length,
    isolatedFragmentCount: topology.isolatedFragmentCount,
    closureCoverageRatio: topology.closureCoverageRatio,
    silhouetteSpanPx: Math.round(silhouetteSpanPx),
    centerOffsetPx: Math.round(centerOffsetPx * 100) / 100,
    issues,
  };
}
