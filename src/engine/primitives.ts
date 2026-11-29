import type { Point2D } from './fibonacci';

export type PrimitiveRole = 'primary' | 'secondary' | 'ornament';

export interface PrimitiveSegment {
  readonly id: string;
  readonly role: PrimitiveRole;
  readonly p0: Point2D;
  readonly control: Point2D;
  readonly p1: Point2D;
}

export interface PrimitiveDot {
  readonly id: string;
  readonly role: PrimitiveRole;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface PrimitiveOutput {
  readonly segments: PrimitiveSegment[];
  readonly dots: PrimitiveDot[];
}

export function mirrorPointX(pt: Point2D): Point2D {
  return { x: Math.abs(pt.x) < 1e-6 ? 0 : -pt.x, y: pt.y };
}

export function mirrorPointY(pt: Point2D): Point2D {
  return { x: pt.x, y: Math.abs(pt.y) < 1e-6 ? 0 : -pt.y };
}

export function rotatePoint(pt: Point2D, angleRad: number): Point2D {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return {
    x: pt.x * c - pt.y * s,
    y: pt.x * s + pt.y * c,
  };
}

export function splitCubicToQuadratics(
  p0: Point2D,
  c1: Point2D,
  c2: Point2D,
  p3: Point2D,
): [
  { p0: Point2D; control: Point2D; p1: Point2D },
  { p0: Point2D; control: Point2D; p1: Point2D },
] {
  const q0c = { x: p0.x + (c1.x - p0.x) * 0.75, y: p0.y + (c1.y - p0.y) * 0.75 };
  const q1c = { x: p3.x + (c2.x - p3.x) * 0.75, y: p3.y + (c2.y - p3.y) * 0.75 };
  const mid = { x: (q0c.x + q1c.x) * 0.5, y: (q0c.y + q1c.y) * 0.5 };
  return [
    { p0, control: q0c, p1: mid },
    { p0: mid, control: q1c, p1: p3 },
  ];
}

function makeLineSegment(
  id: string,
  role: PrimitiveRole,
  p0: Point2D,
  p1: Point2D,
): PrimitiveSegment {
  return {
    id,
    role,
    p0,
    control: { x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5 },
    p1,
  };
}

/**
 * Primitive 1: Nested Polygons & Diamonds
 * Builds an N-sided polygon with configurable aspect ratio, rotation, and edge curvature
 * (straight faceted edges, convex ogival arcs, or concave star-facets).
 */
export function createPolygonPrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  sides: number;
  radius: number;
  rotation?: number;
  aspectX?: number;
  aspectY?: number;
  centerY?: number;
  edgeBow?: number; // 0 = straight polygon, >0 = convex arch, <0 = concave star-facet
  includeVertexDots?: boolean;
}): PrimitiveOutput {
  const {
    idPrefix,
    role,
    sides,
    radius,
    rotation = -Math.PI / 2,
    aspectX = 1,
    aspectY = 1,
    centerY = 0,
    edgeBow = 0,
    includeVertexDots = false,
  } = opts;

  const segments: PrimitiveSegment[] = [];
  const dots: PrimitiveDot[] = [];
  const vertices: Point2D[] = [];

  for (let i = 0; i < sides; i++) {
    const theta = rotation + (i * Math.PI * 2) / sides;
    const pt: Point2D = {
      x: Math.cos(theta) * radius * aspectX,
      y: centerY + Math.sin(theta) * radius * aspectY,
    };
    vertices.push(pt);
    if (includeVertexDots) {
      dots.push({
        id: `${idPrefix}-v-${i}`,
        role,
        x: pt.x,
        y: pt.y,
        radius: role === 'primary' ? 3.2 : 2.1,
      });
    }
  }

  for (let i = 0; i < sides; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % sides];
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;
    const dx = mx - 0;
    const dy = my - centerY;
    const dLen = Math.max(1e-3, Math.hypot(dx, dy));
    const nx = dx / dLen;
    const ny = dy / dLen;
    const edgeLen = Math.hypot(b.x - a.x, b.y - a.y);

    segments.push({
      id: `${idPrefix}-e-${i}`,
      role,
      p0: a,
      control: {
        x: mx + nx * edgeLen * edgeBow,
        y: my + ny * edgeLen * edgeBow,
      },
      p1: b,
    });
  }

  return { segments, dots };
}

export function getAlignedRingSteps(fold: number): number {
  const f = Math.max(2, Math.round(fold));
  return Math.max(6, f * 2);
}

/**
 * Primitive 2: Concentric Arcs & Circular Segments
 * Approximates circular arcs cleanly with quadratic Bézier spans (<= 60 deg per segment)
 * and optionally aligns subdivisions to an N-fold rotational symmetry.
 */
export function createConcentricArcPrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  cx?: number;
  cy?: number;
  radius: number;
  startAngle: number;
  endAngle: number;
  steps?: number;
  includeEndDots?: boolean;
}): PrimitiveOutput {
  const {
    idPrefix,
    role,
    cx = 0,
    cy = 0,
    radius,
    startAngle,
    endAngle,
    steps: explicitSteps,
    includeEndDots = false,
  } = opts;

  const segments: PrimitiveSegment[] = [];
  const dots: PrimitiveDot[] = [];
  const totalSpan = endAngle - startAngle;
  const steps = Math.max(
    1,
    explicitSteps ?? Math.ceil(Math.abs(totalSpan) / (Math.PI / 3)),
  );
  const stepAngle = totalSpan / steps;

  for (let i = 0; i < steps; i++) {
    const a0 = startAngle + i * stepAngle;
    const a1 = a0 + stepAngle;
    const aMid = (a0 + a1) * 0.5;
    const half = stepAngle * 0.5;
    const ctrlRadius = radius / Math.max(0.5, Math.cos(half));

    segments.push({
      id: `${idPrefix}-arc-${i}`,
      role,
      p0: { x: cx + Math.cos(a0) * radius, y: cy + Math.sin(a0) * radius },
      control: { x: cx + Math.cos(aMid) * ctrlRadius, y: cy + Math.sin(aMid) * ctrlRadius },
      p1: { x: cx + Math.cos(a1) * radius, y: cy + Math.sin(a1) * radius },
    });
  }

  if (includeEndDots && Math.abs(totalSpan) < Math.PI * 1.98) {
    dots.push(
      {
        id: `${idPrefix}-start`,
        role,
        x: cx + Math.cos(startAngle) * radius,
        y: cy + Math.sin(startAngle) * radius,
        radius: 2.2,
      },
      {
        id: `${idPrefix}-end`,
        role,
        x: cx + Math.cos(endAngle) * radius,
        y: cy + Math.sin(endAngle) * radius,
        radius: 2.2,
      },
    );
  }

  return { segments, dots };
}

/**
 * Primitive 3: Interlocking Braided Loops & Figure-Eight Sweeps
 * Builds smooth mirrored S-braids or infinity-like overlapping contours.
 */
export function createInterlockingLoopPrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  topY: number;
  bottomY: number;
  lobeWidth: number;
  waistPinch: number; // negative crosses axis for braided figure-eight unless crossAxis=false
  centerY?: number;
  crossAxis?: boolean;
}): PrimitiveOutput {
  const {
    idPrefix,
    role,
    topY,
    bottomY,
    lobeWidth,
    waistPinch,
    centerY = 0,
    crossAxis = waistPinch < 0,
  } = opts;
  const segments: PrimitiveSegment[] = [];
  const midY = centerY + (topY + bottomY) * 0.5;

  const pTop: Point2D = { x: 0, y: topY };
  const pMidL: Point2D = { x: waistPinch, y: midY };
  const pBot: Point2D = { x: 0, y: bottomY };

  const [u1, u2] = splitCubicToQuadratics(
    pTop,
    { x: -lobeWidth * 0.88, y: topY + (midY - topY) * 0.16 },
    { x: -lobeWidth * 0.96, y: midY - (midY - topY) * 0.25 },
    pMidL,
  );
  const [l1, l2] = splitCubicToQuadratics(
    pMidL,
    { x: crossAxis ? lobeWidth * 0.65 : -lobeWidth * 0.96, y: midY + (bottomY - midY) * 0.24 },
    { x: -lobeWidth * 0.85, y: bottomY - (bottomY - midY) * 0.18 },
    pBot,
  );

  const leftHalf = [u1, u2, l1, l2];
  leftHalf.forEach((q, idx) => {
    segments.push({
      id: `${idPrefix}-L-${idx}`,
      role,
      p0: q.p0,
      control: q.control,
      p1: q.p1,
    });
    segments.push({
      id: `${idPrefix}-R-${idx}`,
      role,
      p0: mirrorPointX(q.p0),
      control: mirrorPointX(q.control),
      p1: mirrorPointX(q.p1),
    });
  });

  return { segments, dots: [] };
}

/**
 * Primitive 4: Crescent (Outer & Inner Intersecting Arcs)
 * Configurable orientation, radius, span, and inner crescent depth.
 */
export function createCrescentPrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  cx?: number;
  cy?: number;
  radius: number;
  orientationAngle: number; // angle pointing toward the open belly/horns
  spanAngle?: number; // total angular width of crescent horns
  innerBulgeRatio?: number; // [0.2, 0.78]
}): PrimitiveOutput {
  const {
    idPrefix,
    role,
    cx = 0,
    cy = 0,
    radius,
    orientationAngle,
    spanAngle = Math.PI * 1.24,
    innerBulgeRatio = 0.48,
  } = opts;

  const halfSpan = spanAngle * 0.5;
  const a0 = orientationAngle - halfSpan;
  const a1 = orientationAngle + halfSpan;
  const tip0: Point2D = { x: cx + Math.cos(a0) * radius, y: cy + Math.sin(a0) * radius };
  const tip1: Point2D = { x: cx + Math.cos(a1) * radius, y: cy + Math.sin(a1) * radius };

  const outerArc = createConcentricArcPrimitive({
    idPrefix: `${idPrefix}-outer`,
    role,
    cx,
    cy,
    radius,
    startAngle: a0,
    endAngle: a1,
  });

  const innerApexDist = radius * innerBulgeRatio;
  const innerApex: Point2D = {
    x: cx + Math.cos(orientationAngle) * innerApexDist,
    y: cy + Math.sin(orientationAngle) * innerApexDist,
  };
  // Control point shifted slightly further inward so quadratic curve passes smoothly through inner arc
  const midChordX = (tip0.x + tip1.x) * 0.5;
  const midChordY = (tip0.y + tip1.y) * 0.5;
  const ctrl: Point2D = {
    x: innerApex.x * 2 - midChordX,
    y: innerApex.y * 2 - midChordY,
  };

  return {
    segments: [
      ...outerArc.segments,
      {
        id: `${idPrefix}-inner`,
        role,
        p0: tip1,
        control: ctrl,
        p1: tip0,
      },
    ],
    dots: [
      { id: `${idPrefix}-t0`, role, x: tip0.x, y: tip0.y, radius: 2.1 },
      { id: `${idPrefix}-t1`, role, x: tip1.x, y: tip1.y, radius: 2.1 },
    ],
  };
}

/**
 * Primitive 5: Radial Structures & Converging Star Spokes
 */
export function createRadialSpokesPrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  count: number;
  innerRadius: number;
  outerRadius: number;
  rotation?: number;
  centerY?: number;
  flareWidth?: number; // >0 produces tapered kite/blade rays; 0 produces crisp single lines
  includeTipDots?: boolean;
}): PrimitiveOutput {
  const {
    idPrefix,
    role,
    count,
    innerRadius,
    outerRadius,
    rotation = -Math.PI / 2,
    centerY = 0,
    flareWidth = 0,
    includeTipDots = true,
  } = opts;

  const segments: PrimitiveSegment[] = [];
  const dots: PrimitiveDot[] = [];

  for (let i = 0; i < count; i++) {
    const theta = rotation + (i * Math.PI * 2) / count;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const pIn: Point2D = { x: cos * innerRadius, y: centerY + sin * innerRadius };
    const pOut: Point2D = { x: cos * outerRadius, y: centerY + sin * outerRadius };

    if (flareWidth <= 0.5) {
      segments.push(makeLineSegment(`${idPrefix}-ray-${i}`, role, pIn, pOut));
    } else {
      const nx = -sin;
      const ny = cos;
      const midR = innerRadius + (outerRadius - innerRadius) * 0.36;
      const pMidL: Point2D = {
        x: cos * midR + nx * flareWidth,
        y: centerY + sin * midR + ny * flareWidth,
      };
      const pMidR: Point2D = {
        x: cos * midR - nx * flareWidth,
        y: centerY + sin * midR - ny * flareWidth,
      };
      segments.push({
        id: `${idPrefix}-blade-L-${i}`,
        role,
        p0: pIn,
        control: pMidL,
        p1: pOut,
      });
      segments.push({
        id: `${idPrefix}-blade-R-${i}`,
        role,
        p0: pIn,
        control: pMidR,
        p1: pOut,
      });
    }

    if (includeTipDots) {
      dots.push({
        id: `${idPrefix}-tip-${i}`,
        role,
        x: pOut.x,
        y: pOut.y,
        radius: role === 'primary' ? 2.8 : 1.9,
      });
    }
  }

  return { segments, dots };
}

/**
 * Primitive 6: Flowing Mirrored Cubic-Split Contour
 */
export function createFlowingContourPrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  p0: Point2D;
  c1: Point2D;
  c2: Point2D;
  p3: Point2D;
  mirrorX?: boolean;
  mirrorY?: boolean;
}): PrimitiveOutput {
  const { idPrefix, role, p0, c1, c2, p3, mirrorX = true, mirrorY = false } = opts;
  const segments: PrimitiveSegment[] = [];
  const [a, b] = splitCubicToQuadratics(p0, c1, c2, p3);

  const emit = (suffix: string, seg: { p0: Point2D; control: Point2D; p1: Point2D }) => {
    segments.push({ id: `${idPrefix}-${suffix}`, role, ...seg });
  };

  emit('a', a);
  emit('b', b);

  if (mirrorX) {
    emit('a-mx', {
      p0: mirrorPointX(a.p0),
      control: mirrorPointX(a.control),
      p1: mirrorPointX(a.p1),
    });
    emit('b-mx', {
      p0: mirrorPointX(b.p0),
      control: mirrorPointX(b.control),
      p1: mirrorPointX(b.p1),
    });
  }

  if (mirrorY) {
    emit('a-my', {
      p0: mirrorPointY(a.p0),
      control: mirrorPointY(a.control),
      p1: mirrorPointY(a.p1),
    });
    emit('b-my', {
      p0: mirrorPointY(b.p0),
      control: mirrorPointY(b.control),
      p1: mirrorPointY(b.p1),
    });
    if (mirrorX) {
      emit('a-mxy', {
        p0: mirrorPointY(mirrorPointX(a.p0)),
        control: mirrorPointY(mirrorPointX(a.control)),
        p1: mirrorPointY(mirrorPointX(a.p1)),
      });
      emit('b-mxy', {
        p0: mirrorPointY(mirrorPointX(b.p0)),
        control: mirrorPointY(mirrorPointX(b.control)),
        p1: mirrorPointY(mirrorPointX(b.p1)),
      });
    }
  }

  return { segments, dots: [] };
}

/**
 * Primitive 9: Enclosed Geometric Chord Lattice / Sacred Star Polygon
 * Connects N vertices by step K (e.g. {5/2}, {6/2}, {7/2}, {8/3}) with optional curved tension.
 */
export function createChordPolygonPrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  vertices: number;
  step: number;
  radius: number;
  rotation?: number;
  centerY?: number;
  curveInward?: number;
}): PrimitiveOutput {
  const {
    idPrefix,
    role,
    vertices,
    step,
    radius,
    rotation = -Math.PI / 2,
    centerY = 0,
    curveInward = 0,
  } = opts;

  const segments: PrimitiveSegment[] = [];
  const pts: Point2D[] = [];
  for (let i = 0; i < vertices; i++) {
    const a = rotation + (i * Math.PI * 2) / vertices;
    pts.push({ x: Math.cos(a) * radius, y: centerY + Math.sin(a) * radius });
  }

  const seen = new Set<string>();
  for (let i = 0; i < vertices; i++) {
    const j = (i + step) % vertices;
    const key = i < j ? `${i}-${j}` : `${j}-${i}`;
    if (seen.has(key) || i === j) continue;
    seen.add(key);

    const a = pts[i];
    const b = pts[j];
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;
    // Curve slightly toward or away from center (0, centerY)
    const ctrl: Point2D = {
      x: mx * (1 - curveInward),
      y: centerY + (my - centerY) * (1 - curveInward),
    };
    segments.push({ id: `${idPrefix}-ch-${i}`, role, p0: a, control: ctrl, p1: b });
  }

  return { segments, dots: [] };
}

/**
 * Primitive 11: Petal & Lens-Shaped Constructions (oriented at any angle and position)
 */
export function createPetalLensPrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  cx: number;
  cy: number;
  length: number;
  width: number;
  angle: number;
  includeTipDots?: boolean;
}): PrimitiveOutput {
  const { idPrefix, role, cx, cy, length, width, angle, includeTipDots = false } = opts;
  const halfL = length * 0.5;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const nx = -dy;
  const ny = dx;

  const tipA: Point2D = { x: cx - dx * halfL, y: cy - dy * halfL };
  const tipB: Point2D = { x: cx + dx * halfL, y: cy + dy * halfL };
  const ctrlL: Point2D = { x: cx + nx * width, y: cy + ny * width };
  const ctrlR: Point2D = { x: cx - nx * width, y: cy - ny * width };

  const segments: PrimitiveSegment[] = [
    { id: `${idPrefix}-L`, role, p0: tipA, control: ctrlL, p1: tipB },
    { id: `${idPrefix}-R`, role, p0: tipA, control: ctrlR, p1: tipB },
  ];

  const dots: PrimitiveDot[] = includeTipDots
    ? [
        { id: `${idPrefix}-ta`, role, x: tipA.x, y: tipA.y, radius: 2.2 },
        { id: `${idPrefix}-tb`, role, x: tipB.x, y: tipB.y, radius: 2.2 },
      ]
    : [];

  return { segments, dots };
}

/**
 * Primitive 13: Pure N-Fold Rotational Array (Cn Symmetry)
 * Stamps a motif N times around (0, 0) at equal angular intervals without requiring mirror symmetry,
 * enabling chiral vortices, helical crescents, and rotational solar seals.
 */
export function createRotationalArrayPrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  fold: number;
  baseSegments: readonly { p0: Point2D; control: Point2D; p1: Point2D }[];
  baseDots?: readonly { x: number; y: number; radius: number }[];
  baseAngleOffset?: number;
}): PrimitiveOutput {
  const { idPrefix, role, fold, baseSegments, baseDots = [], baseAngleOffset = 0 } = opts;
  const segments: PrimitiveSegment[] = [];
  const dots: PrimitiveDot[] = [];

  for (let k = 0; k < fold; k++) {
    const theta = baseAngleOffset + (k * Math.PI * 2) / fold;
    baseSegments.forEach((seg, idx) => {
      segments.push({
        id: `${idPrefix}-r${k}-s${idx}`,
        role,
        p0: rotatePoint(seg.p0, theta),
        control: rotatePoint(seg.control, theta),
        p1: rotatePoint(seg.p1, theta),
      });
    });
    baseDots.forEach((d, idx) => {
      const rp = rotatePoint({ x: d.x, y: d.y }, theta);
      dots.push({
        id: `${idPrefix}-r${k}-d${idx}`,
        role,
        x: rp.x,
        y: rp.y,
        radius: d.radius,
      });
    });
  }

  return { segments, dots };
}

/**
 * Primitive 14: Multi-Axis 4-Quadrant Reflection (D2 Symmetry)
 * Reflects a curve across both X=0 and Y=0 axes simultaneously.
 */
export function createMultiAxisMotifPrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  p0: Point2D;
  control: Point2D;
  p1: Point2D;
  includeDots?: boolean;
}): PrimitiveOutput {
  const { idPrefix, role, p0, control, p1, includeDots = false } = opts;
  const segments: PrimitiveSegment[] = [];
  const dots: PrimitiveDot[] = [];

  const transforms: Array<{ tag: string; fn: (pt: Point2D) => Point2D }> = [
    { tag: 'q1', fn: (pt) => pt },
    { tag: 'q2', fn: mirrorPointX },
    { tag: 'q3', fn: mirrorPointY },
    { tag: 'q4', fn: (pt) => mirrorPointY(mirrorPointX(pt)) },
  ];

  const seen = new Set<string>();
  for (const t of transforms) {
    const tp0 = t.fn(p0);
    const tctrl = t.fn(control);
    const tp1 = t.fn(p1);
    const key = `${Math.round(tp0.x * 10)}:${Math.round(tp0.y * 10)}|${Math.round(tctrl.x * 10)}:${Math.round(tctrl.y * 10)}|${Math.round(tp1.x * 10)}:${Math.round(tp1.y * 10)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    segments.push({
      id: `${idPrefix}-${t.tag}`,
      role,
      p0: tp0,
      control: tctrl,
      p1: tp1,
    });
    if (includeDots) {
      dots.push({
        id: `${idPrefix}-${t.tag}-dot`,
        role,
        x: tp1.x,
        y: tp1.y,
        radius: role === 'primary' ? 2.6 : 2.0,
      });
    }
  }

  return { segments, dots };
}

/**
 * Primitive 15: Chiral Spiral Blade / Swept Arc Wing (designed for Cn rotational composition)
 */
export function createSpiralBladePrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  fold: number;
  innerRadius: number;
  outerRadius: number;
  sweepAngle: number; // positive = clockwise spiral, negative = counter-clockwise
  flare?: number;
  doubleEdge?: boolean;
}): PrimitiveOutput {
  const {
    idPrefix,
    role,
    fold,
    innerRadius,
    outerRadius,
    sweepAngle,
    flare = 0.24,
    doubleEdge = true,
  } = opts;

  const p0: Point2D = { x: 0, y: -innerRadius };
  const tipAngle = -Math.PI / 2 + sweepAngle;
  const p1: Point2D = {
    x: Math.cos(tipAngle) * outerRadius,
    y: Math.sin(tipAngle) * outerRadius,
  };
  const midR = (innerRadius + outerRadius) * 0.56;
  const midAngle1 = -Math.PI / 2 + sweepAngle * (0.45 - flare);
  const ctrl1: Point2D = {
    x: Math.cos(midAngle1) * midR,
    y: Math.sin(midAngle1) * midR,
  };

  const baseSegments: Array<{ p0: Point2D; control: Point2D; p1: Point2D }> = [
    { p0, control: ctrl1, p1 },
  ];

  if (doubleEdge) {
    const midAngle2 = -Math.PI / 2 + sweepAngle * (0.55 + flare * 0.9);
    const ctrl2: Point2D = {
      x: Math.cos(midAngle2) * (midR * 1.08),
      y: Math.sin(midAngle2) * (midR * 1.08),
    };
    baseSegments.push({ p0, control: ctrl2, p1 });
  }

  return createRotationalArrayPrimitive({
    idPrefix,
    role,
    fold,
    baseSegments,
    baseDots: [{ x: p1.x, y: p1.y, radius: role === 'primary' ? 2.6 : 2.0 }],
  });
}

/**
 * Primitive 16: Euler-Fibonacci Letter Trajectory Lattice
 * Translates the name's actual letter-by-letter angular and Fibonacci radial values
 * into a closed, connected internal lattice with zero dangling endpoints.
 */
export function createEulerTrajectoryPrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  angles: readonly number[];
  radii: readonly number[];
  fold: number;
  mirror: boolean;
  bowRatio: number;
  outerAnchorRadius?: number;
  innerAnchorRadius?: number;
}): PrimitiveOutput {
  const {
    idPrefix,
    role,
    angles,
    radii,
    fold,
    mirror,
    bowRatio,
    outerAnchorRadius,
    innerAnchorRadius,
  } = opts;
  if (angles.length === 0 || radii.length === 0) {
    return { segments: [], dots: [] };
  }

  const effectiveFold = Math.max(1, fold);
  const sector = (Math.PI * 2) / effectiveFold;
  const maxR = outerAnchorRadius ?? Math.max(...radii);
  const minR = innerAnchorRadius ?? Math.min(...radii);
  const midR = (maxR + minR) * 0.5;

  const baseSegments: Array<{ p0: Point2D; control: Point2D; p1: Point2D }> = [];
  const baseDots: Array<{ x: number; y: number; radius: number }> = [];

  const pushArcChord = (a: Point2D, b: Point2D, bow: number) => {
    if (Math.hypot(b.x - a.x, b.y - a.y) < 8) return;
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;
    baseSegments.push({
      p0: a,
      control: { x: mx * (1 - bow), y: my * (1 - bow) },
      p1: b,
    });
  };

  if (mirror) {
    // Build a symmetric left-side polyline anchored to symmetry boundaries so mirroring + rotation closes 100%.
    const halfSpan = effectiveFold === 1 ? Math.PI * 0.85 : effectiveFold === 2 ? Math.PI * 0.5 : sector * 0.5;
    const pStart: Point2D = { x: 0, y: -maxR };
    const pEnd: Point2D =
      effectiveFold === 1
        ? { x: 0, y: minR }
        : effectiveFold === 2
          ? { x: -maxR, y: 0 }
          : {
              x: Math.cos(-Math.PI / 2 - halfSpan) * minR,
              y: Math.sin(-Math.PI / 2 - halfSpan) * minR,
            };

    const wayCount = Math.min(2, Math.max(1, angles.length));
    const chain: Point2D[] = [pStart];
    for (let i = 0; i < wayCount; i++) {
      const aNorm = ((angles[i] % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const frac = 0.25 + 0.5 * (i / Math.max(1, wayCount)) + (aNorm / (Math.PI * 2)) * 0.2;
      const theta = -Math.PI / 2 - Math.min(0.9, Math.max(0.15, frac)) * halfSpan;
      const rVal = midR * (0.86 + 0.28 * ((radii[i] - minR) / Math.max(1, maxR - minR)));
      const pt = { x: Math.cos(theta) * rVal, y: Math.sin(theta) * rVal };
      if (Math.hypot(pt.x - chain[chain.length - 1].x, pt.y - chain[chain.length - 1].y) >= 14) {
        chain.push(pt);
        baseDots.push({ x: pt.x, y: pt.y, radius: 1.9 });
      }
    }
    chain.push(pEnd);

    for (let i = 0; i < chain.length - 1; i++) {
      const a = chain[i];
      const b = chain[i + 1];
      pushArcChord(a, b, bowRatio);
      pushArcChord(mirrorPointX(a), mirrorPointX(b), bowRatio);
    }
  } else {
    // Pure rotational chiral chain spanning one full sector from -PI/2 to -PI/2 + sector so adjacent sectors weld seamlessly.
    const pStart: Point2D = { x: 0, y: -maxR };
    const pNext: Point2D = rotatePoint(pStart, sector);
    const wayCount = Math.min(2, Math.max(1, angles.length));
    const chain: Point2D[] = [pStart];
    for (let i = 0; i < wayCount; i++) {
      const aNorm = ((angles[i] % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const frac = 0.25 + 0.45 * (i / Math.max(1, wayCount)) + (aNorm / (Math.PI * 2)) * 0.18;
      const theta = -Math.PI / 2 + Math.min(0.88, Math.max(0.14, frac)) * sector;
      const rVal = minR + (maxR - minR) * (0.25 + 0.55 * ((i + 1) / (wayCount + 1)));
      const pt = { x: Math.cos(theta) * rVal, y: Math.sin(theta) * rVal };
      chain.push(pt);
      baseDots.push({ x: pt.x, y: pt.y, radius: 1.9 });
    }
    chain.push(pNext);
    for (let i = 0; i < chain.length - 1; i++) {
      pushArcChord(chain[i], chain[i + 1], bowRatio);
    }
  }

  return createRotationalArrayPrimitive({
    idPrefix,
    role,
    fold: effectiveFold,
    baseSegments,
    baseDots,
  });
}

/**
 * Primitive 17: Closed Diamond / Vesica Bezel Lozenge
 * Produces a completely closed 4-segment lancet/diamond jewel bezel with zero loose ends.
 */
export function createClosedDiamondLozengePrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  cx: number;
  cy: number;
  length: number;
  width: number;
  angle?: number;
  bow?: number;
  includeCenterDot?: boolean;
}): PrimitiveOutput {
  const {
    idPrefix,
    role,
    cx,
    cy,
    length,
    width,
    angle = -Math.PI / 2,
    bow = 0.08,
    includeCenterDot = true,
  } = opts;

  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const nx = -dy;
  const ny = dx;
  const halfL = length * 0.5;
  const halfW = width * 0.5;

  const top: Point2D = { x: cx + dx * halfL, y: cy + dy * halfL };
  const bot: Point2D = { x: cx - dx * halfL, y: cy - dy * halfL };
  const right: Point2D = { x: cx + nx * halfW, y: cy + ny * halfW };
  const left: Point2D = { x: cx - nx * halfW, y: cy - ny * halfW };

  const edge = (id: string, a: Point2D, b: Point2D): PrimitiveSegment => {
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;
    const vx = mx - cx;
    const vy = my - cy;
    const vLen = Math.max(1e-3, Math.hypot(vx, vy));
    const chord = Math.hypot(b.x - a.x, b.y - a.y);
    return {
      id,
      role,
      p0: a,
      control: { x: mx + (vx / vLen) * chord * bow, y: my + (vy / vLen) * chord * bow },
      p1: b,
    };
  };

  const segments: PrimitiveSegment[] = [
    edge(`${idPrefix}-tr`, top, right),
    edge(`${idPrefix}-rb`, right, bot),
    edge(`${idPrefix}-bl`, bot, left),
    edge(`${idPrefix}-lt`, left, top),
  ];

  const dots: PrimitiveDot[] = includeCenterDot
    ? [{ id: `${idPrefix}-c`, role, x: cx, y: cy, radius: role === 'primary' ? 2.4 : 1.7 }]
    : [];

  return { segments, dots };
}

/**
 * Primitive 18: Continuous Closed N-Fold Cusped / Scalloped Crown
 * Forms an unbroken scalloped star-halo connecting outer peaks and inner cusps (0 loose ends).
 */
export function createCuspedCrownPrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  fold: number;
  outerRadius: number;
  cuspRadius: number;
  rotation?: number;
  bowRatio?: number;
  includePeakDots?: boolean;
}): PrimitiveOutput {
  const {
    idPrefix,
    role,
    fold,
    outerRadius,
    cuspRadius,
    rotation = -Math.PI / 2,
    bowRatio = -0.18,
    includePeakDots = true,
  } = opts;

  const segments: PrimitiveSegment[] = [];
  const dots: PrimitiveDot[] = [];
  const sector = (Math.PI * 2) / fold;

  for (let i = 0; i < fold; i++) {
    const aPeak0 = rotation + i * sector;
    const aCusp = aPeak0 + sector * 0.5;
    const aPeak1 = rotation + (i + 1) * sector;

    const pPeak0: Point2D = { x: Math.cos(aPeak0) * outerRadius, y: Math.sin(aPeak0) * outerRadius };
    const pCusp: Point2D = { x: Math.cos(aCusp) * cuspRadius, y: Math.sin(aCusp) * cuspRadius };
    const pPeak1: Point2D = { x: Math.cos(aPeak1) * outerRadius, y: Math.sin(aPeak1) * outerRadius };

    const makeArch = (id: string, a: Point2D, b: Point2D, midAngle: number): PrimitiveSegment => {
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const chord = Math.hypot(b.x - a.x, b.y - a.y);
      return {
        id,
        role,
        p0: a,
        control: {
          x: mx + Math.cos(midAngle) * chord * bowRatio,
          y: my + Math.sin(midAngle) * chord * bowRatio,
        },
        p1: b,
      };
    };

    segments.push(makeArch(`${idPrefix}-a-${i}`, pPeak0, pCusp, aPeak0 + sector * 0.25));
    segments.push(makeArch(`${idPrefix}-b-${i}`, pCusp, pPeak1, aCusp + sector * 0.25));

    if (includePeakDots) {
      dots.push({
        id: `${idPrefix}-pk-${i}`,
        role,
        x: pPeak0.x,
        y: pPeak0.y,
        radius: role === 'primary' ? 2.6 : 1.8,
      });
    }
  }

  return { segments, dots };
}

/**
 * Primitive 19: Mandala Rosette (Closed Multi-Petal Ring)
 * Creates N closed vesica petals radiating from an optional closed inner hub ring.
 */
export function createMandalaRosettePrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  petals: number;
  innerRadius: number;
  outerRadius: number;
  petalWidth: number;
  rotation?: number;
  includeHubRing?: boolean;
  includeTipDots?: boolean;
}): PrimitiveOutput {
  const {
    idPrefix,
    role,
    petals,
    innerRadius,
    outerRadius,
    petalWidth,
    rotation = -Math.PI / 2,
    includeHubRing = true,
    includeTipDots = true,
  } = opts;

  const segments: PrimitiveSegment[] = [];
  const dots: PrimitiveDot[] = [];
  const sector = (Math.PI * 2) / petals;

  for (let i = 0; i < petals; i++) {
    const theta = rotation + i * sector;
    const midR = (innerRadius + outerRadius) * 0.5;
    const petal = createPetalLensPrimitive({
      idPrefix: `${idPrefix}-p${i}`,
      role,
      cx: Math.cos(theta) * midR,
      cy: Math.sin(theta) * midR,
      length: outerRadius - innerRadius,
      width: petalWidth,
      angle: theta,
      includeTipDots: false,
    });
    segments.push(...petal.segments);
    if (includeTipDots) {
      dots.push({
        id: `${idPrefix}-tip-${i}`,
        role,
        x: Math.cos(theta) * outerRadius,
        y: Math.sin(theta) * outerRadius,
        radius: role === 'primary' ? 2.4 : 1.7,
      });
    }
  }

  if (includeHubRing && innerRadius >= 12) {
    const hub = createConcentricArcPrimitive({
      idPrefix: `${idPrefix}-hub`,
      role,
      radius: innerRadius,
      startAngle: rotation,
      endAngle: rotation + Math.PI * 2,
      steps: getAlignedRingSteps(petals),
    });
    segments.push(...hub.segments);
  }

  return { segments, dots };
}

/**
 * Primitive 20: Anchored Vault Buttress Ribs
 * Connects an inner closed ring directly to an outer closed ring/polygon via symmetric
 * curved ribs (no dangling endpoints when anchored to existing rings).
 */
export function createAnchoredButtressRibsPrimitive(opts: {
  idPrefix: string;
  role: PrimitiveRole;
  fold: number;
  innerRadius: number;
  outerRadius: number;
  rotation?: number;
  twistAngle?: number;
  bowRatio?: number;
  mirrorPair?: boolean;
}): PrimitiveOutput {
  const {
    idPrefix,
    role,
    fold,
    innerRadius,
    outerRadius,
    rotation = -Math.PI / 2,
    twistAngle = 0,
    bowRatio = 0.16,
    mirrorPair = false,
  } = opts;

  const segments: PrimitiveSegment[] = [];
  const sector = (Math.PI * 2) / fold;

  for (let i = 0; i < fold; i++) {
    const a0 = rotation + i * sector;
    const a1 = a0 + twistAngle;
    const p0: Point2D = { x: Math.cos(a0) * innerRadius, y: Math.sin(a0) * innerRadius };
    const p1: Point2D = { x: Math.cos(a1) * outerRadius, y: Math.sin(a1) * outerRadius };
    const mx = (p0.x + p1.x) * 0.5;
    const my = (p0.y + p1.y) * 0.5;
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const len = Math.max(1e-3, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const ctrl: Point2D = { x: mx + nx * len * bowRatio, y: my + ny * len * bowRatio };

    segments.push({ id: `${idPrefix}-rib-${i}`, role, p0, control: ctrl, p1 });

    if (mirrorPair) {
      const a0m = rotation - i * sector;
      const a1m = a0m - twistAngle;
      const p0m: Point2D = { x: Math.cos(a0m) * innerRadius, y: Math.sin(a0m) * innerRadius };
      const p1m: Point2D = { x: Math.cos(a1m) * outerRadius, y: Math.sin(a1m) * outerRadius };
      const mxm = (p0m.x + p1m.x) * 0.5;
      const mym = (p0m.y + p1m.y) * 0.5;
      const dxm = p1m.x - p0m.x;
      const dym = p1m.y - p0m.y;
      const lenm = Math.max(1e-3, Math.hypot(dxm, dym));
      const nxm = -dym / lenm;
      const nym = dxm / lenm;
      const ctrlm: Point2D = { x: mxm - nxm * lenm * bowRatio, y: mym - nym * lenm * bowRatio };
      segments.push({ id: `${idPrefix}-ribm-${i}`, role, p0: p0m, control: ctrlm, p1: p1m });
    }
  }

  return { segments, dots: [] };
}


