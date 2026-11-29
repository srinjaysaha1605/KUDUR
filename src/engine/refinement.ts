import type { SymmetrySystem } from './designParameters';
import type { Point2D } from './fibonacci';
import type { GoldenLayers } from './goldenRatio';
import type { PrimitiveRole } from './primitives';
import type { AnchorDot, ConstructionGuideData, QuadraticSegment } from './vectorPaths';

export const SIGIL_VIEWBOX_SIZE = 800;
export const SIGIL_VIEWBOX_PADDING = 88;

export interface RefinedCurvePath {
  readonly id: string;
  readonly role: PrimitiveRole;
  readonly d: string;
  readonly p0: Point2D;
  readonly control: Point2D;
  readonly p1: Point2D;
  readonly strokeWidth: number;
  readonly opacity: number;
  readonly approxLength: number;
}

export interface RefinedNode {
  readonly id: string;
  readonly role: PrimitiveRole;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface RefinedGuides {
  readonly center: Point2D;
  readonly verticalAxis: { readonly top: Point2D; readonly bottom: Point2D };
  readonly symmetryAxes: readonly { readonly from: Point2D; readonly to: Point2D }[];
  readonly radii: GoldenLayers;
  readonly radialSpokes: readonly { readonly from: Point2D; readonly to: Point2D; readonly char: string }[];
  readonly controlTangents: readonly { readonly anchor: Point2D; readonly control: Point2D }[];
}

export interface BoundingBox {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly width: number;
  readonly height: number;
}

export interface RefinedGeometry {
  readonly viewBoxSize: number;
  readonly paths: readonly RefinedCurvePath[];
  readonly nodes: readonly RefinedNode[];
  readonly guides: RefinedGuides;
  readonly bounds: BoundingBox;
  readonly scaleFactor: number;
  readonly removedDuplicates: number;
}

function formatCoord(n: number): string {
  return (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, '');
}

function sampleQuadraticBounds(
  p0: Point2D,
  control: Point2D,
  p1: Point2D,
  acc: { minX: number; minY: number; maxX: number; maxY: number },
): void {
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * p0.x + 2 * u * t * control.x + t * t * p1.x;
    const y = u * u * p0.y + 2 * u * t * control.y + t * t * p1.y;
    if (x < acc.minX) acc.minX = x;
    if (y < acc.minY) acc.minY = y;
    if (x > acc.maxX) acc.maxX = x;
    if (y > acc.maxY) acc.maxY = y;
  }
}

function approximateQuadraticLength(p0: Point2D, control: Point2D, p1: Point2D): number {
  let len = 0;
  let prevX = p0.x;
  let prevY = p0.y;
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * p0.x + 2 * u * t * control.x + t * t * p1.x;
    const y = u * u * p0.y + 2 * u * t * control.y + t * t * p1.y;
    len += Math.hypot(x - prevX, y - prevY);
    prevX = x;
    prevY = y;
  }
  return len;
}

function roundKey(pt: Point2D): string {
  return `${Math.round(pt.x * 4)}:${Math.round(pt.y * 4)}`;
}

function makeSegmentDedupeKey(p0: Point2D, control: Point2D, p1: Point2D): string {
  const a = roundKey(p0);
  const b = roundKey(p1);
  const c = roundKey(control);
  return a <= b ? `${a}|${c}|${b}` : `${b}|${c}|${a}`;
}

function styleForRole(role: PrimitiveRole): {
  strokeWidth: number;
  opacity: number;
} {
  switch (role) {
    case 'primary':
      return { strokeWidth: 3.15, opacity: 0.98 };
    case 'secondary':
      return { strokeWidth: 1.85, opacity: 0.88 };
    case 'ornament':
      return { strokeWidth: 1.05, opacity: 0.72 };
  }
}

/**
 * Phase 6 — Geometric Refinement:
 * Proportionally centers and scales the sigil inside the 800x800 SVG viewBox while preserving
 * exact symmetry origin/axes for bilateral, multi-axis, radial, and rotational systems.
 */
export function refineSigilGeometry(
  baseSegments: readonly QuadraticSegment[],
  ornamentSegments: readonly QuadraticSegment[],
  anchors: readonly AnchorDot[],
  accentAnchors: readonly AnchorDot[],
  guides: ConstructionGuideData,
  symmetrySystem: SymmetrySystem = 'bilateral-vertical',
): RefinedGeometry {
  const seenKeys = new Set<string>();
  let removedDuplicates = 0;

  const rawItems: QuadraticSegment[] = [];

  for (const seg of [...baseSegments, ...ornamentSegments]) {
    if (Math.hypot(seg.p1.x - seg.p0.x, seg.p1.y - seg.p0.y) < 1.0) {
      removedDuplicates++;
      continue;
    }
    const key = makeSegmentDedupeKey(seg.p0, seg.control, seg.p1);
    if (seenKeys.has(key)) {
      removedDuplicates++;
      continue;
    }
    seenKeys.add(key);
    rawItems.push(seg);
  }

  const acc = {
    minX: Infinity,
    minY: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
  };

  for (const item of rawItems) {
    sampleQuadraticBounds(item.p0, item.control, item.p1, acc);
  }
  const allAnchors = [...anchors, ...accentAnchors];
  for (const a of allAnchors) {
    if (a.x < acc.minX) acc.minX = a.x;
    if (a.y < acc.minY) acc.minY = a.y;
    if (a.x > acc.maxX) acc.maxX = a.x;
    if (a.y > acc.maxY) acc.maxY = a.y;
  }

  const r0 = guides.goldenLayers.r0;
  if (-r0 < acc.minX) acc.minX = -r0;
  if (-r0 < acc.minY) acc.minY = -r0;
  if (r0 > acc.maxX) acc.maxX = r0;
  if (r0 > acc.maxY) acc.maxY = r0;

  const lockOriginY = symmetrySystem !== 'bilateral-vertical';
  const maxHalfX = Math.max(Math.abs(acc.minX), Math.abs(acc.maxX));
  const maxHalfY = Math.max(Math.abs(acc.minY), Math.abs(acc.maxY));
  const rawWidth = Math.max(1, maxHalfX * 2);
  const rawHeight = lockOriginY ? Math.max(1, maxHalfY * 2) : Math.max(1, acc.maxY - acc.minY);
  const targetSpan = SIGIL_VIEWBOX_SIZE - SIGIL_VIEWBOX_PADDING * 2;
  const scaleFactor = Math.min(targetSpan / rawWidth, targetSpan / rawHeight);

  const rawCenterY = lockOriginY ? 0 : (acc.minY + acc.maxY) * 0.5;
  const viewCenter = SIGIL_VIEWBOX_SIZE * 0.5;

  const mapPoint = (pt: Point2D): Point2D => ({
    x: viewCenter + pt.x * scaleFactor,
    y: viewCenter + (pt.y - rawCenterY) * scaleFactor,
  });

  const paths: RefinedCurvePath[] = rawItems.map((item) => {
    const p0 = mapPoint(item.p0);
    const control = mapPoint(item.control);
    const p1 = mapPoint(item.p1);
    const style = styleForRole(item.role);
    const d = `M ${formatCoord(p0.x)} ${formatCoord(p0.y)} Q ${formatCoord(control.x)} ${formatCoord(control.y)} ${formatCoord(p1.x)} ${formatCoord(p1.y)}`;
    return {
      id: item.id,
      role: item.role,
      d,
      p0,
      control,
      p1,
      strokeWidth: style.strokeWidth,
      opacity: style.opacity,
      approxLength: approximateQuadraticLength(p0, control, p1),
    };
  });

  const seenNodeKeys = new Set<string>();
  const nodes: RefinedNode[] = [];
  for (const a of allAnchors) {
    const mapped = mapPoint({ x: a.x, y: a.y });
    const nk = `${Math.round(mapped.x * 2)}:${Math.round(mapped.y * 2)}:${a.role}`;
    if (seenNodeKeys.has(nk)) continue;
    seenNodeKeys.add(nk);
    nodes.push({
      id: a.id,
      role: a.role,
      x: mapped.x,
      y: mapped.y,
      radius: a.radius,
    });
  }

  const refinedOrigin = mapPoint({ x: 0, y: 0 });
  const refinedGuides: RefinedGuides = {
    center: refinedOrigin,
    verticalAxis: {
      top: mapPoint(guides.verticalAxis.top),
      bottom: mapPoint(guides.verticalAxis.bottom),
    },
    symmetryAxes: guides.symmetryAxes.map((ax) => ({
      from: mapPoint(ax.from),
      to: mapPoint(ax.to),
    })),
    radii: {
      r0: guides.goldenLayers.r0 * scaleFactor,
      r1: guides.goldenLayers.r1 * scaleFactor,
      r2: guides.goldenLayers.r2 * scaleFactor,
    },
    radialSpokes: guides.radialSpokes.map((sp) => ({
      from: mapPoint(sp.from),
      to: mapPoint(sp.to),
      char: sp.char,
    })),
    controlTangents: guides.controlTangents.map((ct) => ({
      anchor: mapPoint(ct.anchor),
      control: mapPoint(ct.control),
    })),
  };

  const finalBoundsAcc = {
    minX: Infinity,
    minY: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
  };
  for (const p of paths) {
    sampleQuadraticBounds(p.p0, p.control, p.p1, finalBoundsAcc);
  }
  for (const n of nodes) {
    if (n.x < finalBoundsAcc.minX) finalBoundsAcc.minX = n.x;
    if (n.y < finalBoundsAcc.minY) finalBoundsAcc.minY = n.y;
    if (n.x > finalBoundsAcc.maxX) finalBoundsAcc.maxX = n.x;
    if (n.y > finalBoundsAcc.maxY) finalBoundsAcc.maxY = n.y;
  }

  return {
    viewBoxSize: SIGIL_VIEWBOX_SIZE,
    paths,
    nodes,
    guides: refinedGuides,
    bounds: {
      minX: finalBoundsAcc.minX,
      minY: finalBoundsAcc.minY,
      maxX: finalBoundsAcc.maxX,
      maxY: finalBoundsAcc.maxY,
      width: finalBoundsAcc.maxX - finalBoundsAcc.minX,
      height: finalBoundsAcc.maxY - finalBoundsAcc.minY,
    },
    scaleFactor,
    removedDuplicates,
  };
}
