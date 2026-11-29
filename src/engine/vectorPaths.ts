import type { SigilDesignParameters } from './designParameters';
import type { EulerCoordinate } from './euler';
import type { FibonacciPoint, Point2D } from './fibonacci';
import type { GoldenLayers } from './goldenRatio';
import {
  createAnchoredButtressRibsPrimitive,
  createChordPolygonPrimitive,
  createClosedDiamondLozengePrimitive,
  createConcentricArcPrimitive,
  createCrescentPrimitive,
  createCuspedCrownPrimitive,
  createEulerTrajectoryPrimitive,
  createFlowingContourPrimitive,
  createInterlockingLoopPrimitive,
  createMandalaRosettePrimitive,
  createMultiAxisMotifPrimitive,
  createPetalLensPrimitive,
  createPolygonPrimitive,
  createRadialSpokesPrimitive,
  createRotationalArrayPrimitive,
  createSpiralBladePrimitive,
  getAlignedRingSteps,
  mirrorPointX,
  mirrorPointY,
  PrimitiveOutput,
  PrimitiveRole,
  rotatePoint,
} from './primitives';

export interface QuadraticSegment {
  readonly id: string;
  readonly role: PrimitiveRole;
  readonly p0: Point2D;
  readonly control: Point2D;
  readonly p1: Point2D;
  readonly chordLength: number;
}

export interface AnchorDot {
  readonly id: string;
  readonly role: PrimitiveRole;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface ConstructionGuideData {
  readonly goldenLayers: GoldenLayers;
  readonly verticalAxis: { readonly top: Point2D; readonly bottom: Point2D };
  readonly symmetryAxes: readonly { readonly from: Point2D; readonly to: Point2D }[];
  readonly radialSpokes: readonly { readonly from: Point2D; readonly to: Point2D; readonly char: string }[];
  readonly controlTangents: readonly { readonly anchor: Point2D; readonly control: Point2D }[];
}

export interface VectorGeometryResult {
  readonly segments: readonly QuadraticSegment[];
  readonly anchors: readonly AnchorDot[];
  readonly guides: ConstructionGuideData;
}

export function evaluateQuadraticBezier(
  seg: Pick<QuadraticSegment, 'p0' | 'control' | 'p1'>,
  t: number,
): Point2D {
  const u = 1 - t;
  return {
    x: u * u * seg.p0.x + 2 * u * t * seg.control.x + t * t * seg.p1.x,
    y: u * u * seg.p0.y + 2 * u * t * seg.control.y + t * t * seg.p1.y,
  };
}

export function evaluateQuadraticTangent(
  seg: Pick<QuadraticSegment, 'p0' | 'control' | 'p1'>,
  t: number,
): Point2D {
  return {
    x: 2 * (1 - t) * (seg.control.x - seg.p0.x) + 2 * t * (seg.p1.x - seg.control.x),
    y: 2 * (1 - t) * (seg.control.y - seg.p0.y) + 2 * t * (seg.p1.y - seg.control.y),
  };
}

function appendPrimitive(
  out: PrimitiveOutput,
  segments: QuadraticSegment[],
  anchors: AnchorDot[],
): void {
  for (const s of out.segments) {
    const len = Math.hypot(s.p1.x - s.p0.x, s.p1.y - s.p0.y);
    if (len < 1) continue;
    segments.push({
      id: s.id,
      role: s.role,
      p0: s.p0,
      control: s.control,
      p1: s.p1,
      chordLength: len,
    });
  }
  for (const d of out.dots) {
    anchors.push({
      id: d.id,
      role: d.role,
      x: d.x,
      y: d.y,
      radius: d.radius,
    });
  }
}

/**
 * Ensures any dot maintains the active symmetry system invariance cleanly.
 */
function symmetrizeAnchors(
  anchors: readonly AnchorDot[],
  params: SigilDesignParameters,
): AnchorDot[] {
  const result: AnchorDot[] = [];
  const seen = new Set<string>();
  const add = (id: string, role: PrimitiveRole, x: number, y: number, radius: number) => {
    const key = `${Math.round(x * 8)}:${Math.round(y * 8)}:${role}`;
    if (seen.has(key)) return;
    seen.add(key);
    result.push({ id, role, x, y, radius });
  };

  for (const a of anchors) {
    add(a.id, a.role, a.x, a.y, a.radius);
    if (params.symmetrySystem === 'rotational-chiral' || params.symmetrySystem === 'radial-dihedral') {
      const fold = params.symmetryFold;
      for (let k = 1; k < fold; k++) {
        const rp = rotatePoint(a, (k * Math.PI * 2) / fold);
        add(`${a.id}-rot${k}`, a.role, rp.x, rp.y, a.radius);
      }
      if (params.symmetrySystem === 'radial-dihedral' && Math.abs(a.x) > 0.5) {
        const mp = mirrorPointX(a);
        add(`${a.id}-mx`, a.role, mp.x, mp.y, a.radius);
        for (let k = 1; k < fold; k++) {
          const rmp = rotatePoint(mp, (k * Math.PI * 2) / fold);
          add(`${a.id}-mxrot${k}`, a.role, rmp.x, rmp.y, a.radius);
        }
      }
    } else if (params.symmetrySystem === 'multi-axis') {
      const mx = mirrorPointX(a);
      const my = mirrorPointY(a);
      const mxy = mirrorPointY(mx);
      add(`${a.id}-mx`, a.role, mx.x, mx.y, a.radius);
      add(`${a.id}-my`, a.role, my.x, my.y, a.radius);
      add(`${a.id}-mxy`, a.role, mxy.x, mxy.y, a.radius);
    } else if (Math.abs(a.x) > 0.5) {
      const mp = mirrorPointX(a);
      add(`${a.id}-M`, a.role, mp.x, mp.y, a.radius);
    }
  }
  return result;
}

function buildPrimaryFrame(
  params: SigilDesignParameters,
  segments: QuadraticSegment[],
  anchors: AnchorDot[],
): void {
  const {
    symmetrySystem,
    family,
    secondaryFamily,
    frameVariant,
    layers,
    symmetryFold,
    polygonSides,
    starStep,
    aspectX,
    aspectY,
    edgeCurvature,
    loopWaistPinch,
    spiralSweepAngle,
    crescentOrientation,
    hashSlots,
  } = params;

  const rOuter = layers.r0 * 0.96;
  const rMid = layers.r1 * 1.06;

  // 1. Pure Cn Rotational-Chiral Architectures (all blade tips & roots anchored to closed rings)
  if (symmetrySystem === 'rotational-chiral') {
    const fold = symmetryFold >= 3 ? symmetryFold : 4;
    const chiralSteps = getAlignedRingSteps(fold);
    const innerR = params.centerMode === 'open-void' ? layers.r1 * 0.78 : layers.r2 * 0.68;
    const dir = spiralSweepAngle >= 0 ? 1 : -1;
    const sector = (Math.PI * 2) / fold;

    // Outer continuous chiral halo & inner anchor ring so zero tips hang loose
    appendPrimitive(
      createConcentricArcPrimitive({
        idPrefix: 'p-chiral-outer-ring',
        role: 'primary',
        radius: rOuter * 0.96,
        startAngle: -Math.PI / 2,
        endAngle: (Math.PI * 3) / 2,
        steps: chiralSteps,
      }),
      segments,
      anchors,
    );

    if (frameVariant === 0) {
      appendPrimitive(
        createSpiralBladePrimitive({
          idPrefix: 'p-chiral-blades',
          role: 'primary',
          fold,
          innerRadius: innerR,
          outerRadius: rOuter * 0.96,
          sweepAngle: spiralSweepAngle,
          flare: 0.26,
          doubleEdge: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 'p-chiral-inner-collar',
          role: 'secondary',
          radius: innerR,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: chiralSteps,
        }),
        segments,
        anchors,
      );
      // Chiral counter-swept secondary buttress ribs snapped directly onto ring vertices
      appendPrimitive(
        createAnchoredButtressRibsPrimitive({
          idPrefix: 's-chiral-buttress',
          role: 'secondary',
          fold,
          innerRadius: innerR,
          outerRadius: rOuter * 0.96,
          twistAngle: -dir * sector * 0.5,
          bowRatio: 0.22 * dir,
        }),
        segments,
        anchors,
      );
    } else if (frameVariant === 1) {
      const p0: Point2D = { x: 0, y: -rOuter * 0.96 };
      const pJoin: Point2D = rotatePoint({ x: 0, y: -rOuter * 0.96 }, dir * sector);
      const ctrlOuter: Point2D = rotatePoint({ x: 0, y: -rOuter * 1.07 }, dir * sector * 0.48);
      const pInner: Point2D = rotatePoint({ x: 0, y: -rMid * 0.78 }, dir * sector * 0.82);
      const ctrlInner: Point2D = rotatePoint({ x: 0, y: -rOuter * 0.72 }, dir * sector * 0.38);
      const ctrlBack: Point2D = rotatePoint({ x: 0, y: -rMid * 0.88 }, dir * sector * 0.4);
      const pOriginInner: Point2D = { x: 0, y: -rMid * 0.78 };
      appendPrimitive(
        createRotationalArrayPrimitive({
          idPrefix: 'p-chiral-turbine',
          role: 'primary',
          fold,
          baseSegments: [
            { p0, control: ctrlOuter, p1: pJoin },
            { p0, control: ctrlInner, p1: pInner },
            { p0: pOriginInner, control: ctrlBack, p1: pInner },
          ],
          baseDots: [
            { x: p0.x, y: p0.y, radius: 2.9 },
            { x: pInner.x, y: pInner.y, radius: 2.0 },
          ],
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createCuspedCrownPrimitive({
          idPrefix: 's-chiral-cusp-halo',
          role: 'secondary',
          fold,
          outerRadius: rOuter * 1.03,
          cuspRadius: rOuter * 0.88,
          rotation: -Math.PI / 2 + dir * sector * 0.18,
          bowRatio: -0.14,
        }),
        segments,
        anchors,
      );
    } else {
      const pApex: Point2D = { x: 0, y: -rOuter * 0.96 };
      const pNextShoulder: Point2D = rotatePoint({ x: 0, y: -rMid * 0.78 }, dir * sector * 0.5);
      const ctrlSweep: Point2D = rotatePoint({ x: 0, y: -rOuter * 0.92 }, dir * sector * 0.28);
      const pBridge: Point2D = rotatePoint({ x: 0, y: -rOuter * 0.96 }, dir * sector);
      const ctrlRim: Point2D = rotatePoint({ x: 0, y: -rOuter * 0.74 }, dir * sector * 0.72);

      appendPrimitive(
        createRotationalArrayPrimitive({
          idPrefix: 'p-chiral-pinwheel',
          role: 'primary',
          fold,
          baseSegments: [
            { p0: pApex, control: ctrlSweep, p1: pNextShoulder },
            { p0: pNextShoulder, control: ctrlRim, p1: pBridge },
          ],
          baseDots: [
            { x: pApex.x, y: pApex.y, radius: 2.8 },
            { x: pNextShoulder.x, y: pNextShoulder.y, radius: 2.1 },
          ],
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-chiral-shoulder-ring',
          role: 'secondary',
          radius: rMid * 0.78,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: chiralSteps,
        }),
        segments,
        anchors,
      );
    }
    return;
  }

  // 2. Multi-Axis 4-Quadrant Architectures (D2 Symmetry across X=0 and Y=0)
  if (symmetrySystem === 'multi-axis') {
    if (family === 'angular' || family === 'nested') {
      // Crisp straight-edged faceted Mesopotamian D2 shield + counter-diamond
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 'p-d2-ang-outer',
          role: 'primary',
          sides: 4,
          radius: rOuter * 0.98,
          aspectX,
          aspectY,
          edgeBow: frameVariant === 2 ? -0.1 : 0,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 'p-d2-ang-counter',
          role: 'primary',
          sides: 4,
          radius: rOuter * 0.86,
          rotation: -Math.PI / 4,
          aspectX,
          aspectY,
          edgeBow: 0,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 's-d2-ang-bevel',
          role: 'secondary',
          sides: 4,
          radius: rOuter * 0.72,
          aspectX,
          aspectY,
          edgeBow: 0,
        }),
        segments,
        anchors,
      );
    } else if (family === 'interlocking') {
      // D2 4-quadrant Mesopotamian {8/3} braided octagram weave + flowing cardinal arches
      appendPrimitive(
        createChordPolygonPrimitive({
          idPrefix: 'p-d2-braid-octagram',
          role: 'primary',
          vertices: 8,
          step: 3,
          radius: rOuter * 0.95,
          curveInward: -0.04,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createMultiAxisMotifPrimitive({
          idPrefix: 'p-d2-braid-outer',
          role: 'primary',
          p0: { x: 0, y: -rOuter * 0.95 },
          control: { x: -rOuter * 0.92, y: -rOuter * 0.92 },
          p1: { x: -rOuter * 0.95, y: 0 },
          includeDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 's-d2-braid-collar',
          role: 'secondary',
          sides: 8,
          radius: rOuter * 0.72,
          rotation: -Math.PI / 2 + Math.PI / 8,
          edgeBow: -0.1,
        }),
        segments,
        anchors,
      );
    } else if (family === 'branching') {
      // D2 4-way Botanical Tree Vaults + diagonal corner lotus leaves
      appendPrimitive(
        createMultiAxisMotifPrimitive({
          idPrefix: 'p-d2-tree-vault',
          role: 'primary',
          p0: { x: 0, y: -rOuter * 0.96 * aspectY },
          control: { x: -rOuter * 0.28 * aspectX, y: -rOuter * 0.32 * aspectY },
          p1: { x: -rOuter * 0.94 * aspectX, y: 0 },
          includeDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createMultiAxisMotifPrimitive({
          idPrefix: 'p-d2-tree-arch',
          role: 'primary',
          p0: { x: 0, y: -rOuter * 0.96 * aspectY },
          control: { x: -rOuter * 0.86 * aspectX, y: -rOuter * 0.86 * aspectY },
          p1: { x: -rOuter * 0.94 * aspectX, y: 0 },
        }),
        segments,
        anchors,
      );
      const leaf = createPetalLensPrimitive({
        idPrefix: 's-d2-leaf-tmpl',
        role: 'secondary',
        cx: -rOuter * 0.54 * aspectX,
        cy: -rOuter * 0.54 * aspectY,
        length: rOuter * 0.52,
        width: rOuter * 0.14,
        angle: -Math.PI * 0.75,
      });
      for (const s of leaf.segments) {
        appendPrimitive(
          createMultiAxisMotifPrimitive({
            idPrefix: `s-d2-leaf-${s.id}`,
            role: 'secondary',
            p0: s.p0,
            control: s.control,
            p1: s.p1,
          }),
          segments,
          anchors,
        );
      }
    } else if (frameVariant === 0) {
      appendPrimitive(
        createMultiAxisMotifPrimitive({
          idPrefix: 'p-d2-shell',
          role: 'primary',
          p0: { x: 0, y: -rOuter * 0.96 * aspectY },
          control: { x: -rOuter * 0.56 * aspectX, y: -rOuter * 0.56 * aspectY + edgeCurvature * 90 },
          p1: { x: -rOuter * 0.94 * aspectX, y: 0 },
          includeDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createMultiAxisMotifPrimitive({
          idPrefix: 'p-d2-corner-arch-a',
          role: 'primary',
          p0: { x: 0, y: -rOuter * 0.96 * aspectY },
          control: { x: -rOuter * 0.88 * aspectX, y: -rOuter * 0.88 * aspectY },
          p1: { x: -rOuter * 0.94 * aspectX, y: 0 },
          includeDots: false,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 's-d2-inner-diamond',
          role: 'secondary',
          sides: 4,
          radius: rOuter * 0.78,
          aspectX,
          aspectY,
          edgeBow: -0.14,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
    } else if (frameVariant === 1) {
      appendPrimitive(
        createMultiAxisMotifPrimitive({
          idPrefix: 'p-d2-hourglass',
          role: 'primary',
          p0: { x: 0, y: -rOuter * 0.94 },
          control: { x: -rOuter * 0.88 * aspectX, y: -rOuter * 0.62 },
          p1: { x: -rMid * 0.56, y: 0 },
          includeDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 'p-d2-outer-diamond',
          role: 'primary',
          sides: 4,
          radius: rOuter * 0.94,
          aspectX: Math.max(0.88, aspectX),
          aspectY: 1,
          edgeBow: 0.18,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createMultiAxisMotifPrimitive({
          idPrefix: 's-d2-waist-rib',
          role: 'secondary',
          p0: { x: -rMid * 0.56, y: 0 },
          control: { x: -rOuter * 0.74, y: -rOuter * 0.24 },
          p1: { x: -rOuter * 0.94 * Math.max(0.88, aspectX), y: 0 },
          includeDots: false,
        }),
        segments,
        anchors,
      );
    } else {
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 'p-d2-octa',
          role: 'primary',
          sides: 4,
          radius: rOuter * 0.96,
          rotation: -Math.PI / 4,
          aspectX,
          aspectY,
          edgeBow: -0.2,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 'p-d2-cardinal-diamond',
          role: 'primary',
          sides: 4,
          radius: rOuter * 0.96,
          rotation: -Math.PI / 2,
          aspectX,
          aspectY,
          edgeBow: 0.12,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 's-d2-inner-octa',
          role: 'secondary',
          sides: 8,
          radius: rOuter * 0.78,
          rotation: -Math.PI / 2 + Math.PI / 8,
          edgeBow: -0.08,
          includeVertexDots: false,
        }),
        segments,
        anchors,
      );
    }
    return;
  }

  // 3. Radial-Dihedral (Dn) Multi-Family Architectures (exact 2*PI/fold + X=0 mirror invariance)
  if (symmetrySystem === 'radial-dihedral' && family !== 'nested' && family !== 'radial') {
    const fold = Math.max(3, symmetryFold);
    const dnSteps = getAlignedRingSteps(fold);
    const sector = (Math.PI * 2) / fold;

    if (family === 'interlocking') {
      // N-fold braided lancet wreath + inner woven collar
      const pPeak: Point2D = { x: 0, y: -rOuter * 0.96 };
      const pNext: Point2D = rotatePoint(pPeak, sector);
      const pInnerL: Point2D = rotatePoint({ x: 0, y: -rMid * 0.88 }, sector * 0.5);
      const cA: Point2D = rotatePoint({ x: 0, y: -rOuter * 1.06 }, sector * 0.26);
      const cB: Point2D = rotatePoint({ x: 0, y: -rOuter * 0.78 }, sector * 0.24);
      appendPrimitive(
        createRotationalArrayPrimitive({
          idPrefix: 'p-dn-braid',
          role: 'primary',
          fold,
          baseSegments: [
            { p0: pPeak, control: cA, p1: pInnerL },
            { p0: pInnerL, control: rotatePoint({ x: 0, y: -rOuter * 1.06 }, sector * 0.74), p1: pNext },
            { p0: pPeak, control: cB, p1: rotatePoint({ x: 0, y: -rOuter * 0.96 }, sector * 0.5) },
            {
              p0: rotatePoint({ x: 0, y: -rOuter * 0.96 }, sector * 0.5),
              control: rotatePoint({ x: 0, y: -rOuter * 0.78 }, sector * 0.76),
              p1: pNext,
            },
          ],
          baseDots: [{ x: pPeak.x, y: pPeak.y, radius: 2.9 }],
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-dn-braid-collar',
          role: 'secondary',
          radius: rMid * 0.88,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: dnSteps,
        }),
        segments,
        anchors,
      );
      return;
    }

    if (family === 'branching') {
      const innerHub = params.centerMode === 'open-void' ? layers.r1 * 0.78 : layers.r1 * 0.72;
      appendPrimitive(
        createMandalaRosettePrimitive({
          idPrefix: 'p-dn-botanic-rosette',
          role: 'primary',
          petals: fold,
          innerRadius: innerHub,
          outerRadius: rOuter * 0.98,
          petalWidth: rOuter * (frameVariant === 0 ? 0.23 : 0.18),
          includeHubRing: true,
          includeTipDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createCuspedCrownPrimitive({
          idPrefix: 's-dn-botanic-crown',
          role: 'secondary',
          fold,
          outerRadius: rOuter * 0.98,
          cuspRadius: rOuter * 0.78,
          rotation: -Math.PI / 2 + Math.PI / fold,
          bowRatio: -0.14,
        }),
        segments,
        anchors,
      );
      if (frameVariant !== 0) {
        appendPrimitive(
          createAnchoredButtressRibsPrimitive({
            idPrefix: 's-dn-botanic-ribs',
            role: 'secondary',
            fold,
            innerRadius: innerHub,
            outerRadius: rOuter * 0.98,
            twistAngle: Math.PI / fold,
            bowRatio: 0.18,
            mirrorPair: true,
          }),
          segments,
          anchors,
        );
      }
      return;
    }

    if (family === 'angular') {
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 'p-dn-ang-outer',
          role: 'primary',
          sides: fold,
          radius: rOuter * 0.98,
          edgeBow: frameVariant === 2 ? -0.16 : -0.04,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 's-dn-ang-bevel',
          role: 'secondary',
          sides: fold,
          radius: rOuter * 0.85,
          edgeBow: 0,
        }),
        segments,
        anchors,
      );
      const spear = createClosedDiamondLozengePrimitive({
        idPrefix: 'p-dn-ang-spear-tmpl',
        role: 'primary',
        cx: 0,
        cy: -rOuter * 0.74,
        length: rOuter * 0.44,
        width: rOuter * 0.2,
        bow: -0.06,
      });
      appendPrimitive(
        createRotationalArrayPrimitive({
          idPrefix: 'p-dn-ang-spears',
          role: 'primary',
          fold,
          baseSegments: spear.segments.map((s) => ({ p0: s.p0, control: s.control, p1: s.p1 })),
          baseDots: spear.dots.map((d) => ({ x: d.x, y: d.y, radius: d.radius })),
          baseAngleOffset: frameVariant === 1 ? sector * 0.5 : 0,
        }),
        segments,
        anchors,
      );
      return;
    }

    if (family === 'organic') {
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 'p-dn-org-lotus',
          role: 'primary',
          sides: fold,
          radius: rOuter * 0.96,
          edgeBow: 0.26,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      const cres = createCrescentPrimitive({
        idPrefix: 'p-dn-org-cres-tmpl',
        role: 'primary',
        cx: 0,
        cy: -rOuter * 0.64,
        radius: rOuter * 0.3,
        orientationAngle: -Math.PI / 2,
        spanAngle: Math.PI * 1.18,
        innerBulgeRatio: 0.46,
      });
      appendPrimitive(
        createRotationalArrayPrimitive({
          idPrefix: 'p-dn-org-crescents',
          role: 'primary',
          fold,
          baseSegments: cres.segments.map((s) => ({ p0: s.p0, control: s.control, p1: s.p1 })),
          baseDots: cres.dots.map((d) => ({ x: d.x, y: d.y, radius: d.radius })),
          baseAngleOffset: frameVariant === 1 ? sector * 0.5 : 0,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createCuspedCrownPrimitive({
          idPrefix: 's-dn-org-cradle',
          role: 'secondary',
          fold,
          outerRadius: rOuter * 0.96,
          cuspRadius: rOuter * 0.74,
          rotation: -Math.PI / 2 + Math.PI / fold,
          bowRatio: 0.14,
        }),
        segments,
        anchors,
      );
      return;
    }

    // hybrid (Dn) with clear variant contrast
    if (frameVariant === 1) {
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 'p-dn-hyb-star',
          role: 'primary',
          sides: fold,
          radius: rOuter * 0.98,
          edgeBow: -0.2,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      const spear = createClosedDiamondLozengePrimitive({
        idPrefix: 'p-dn-hyb-spear-tmpl',
        role: 'primary',
        cx: 0,
        cy: -rOuter * 0.76,
        length: rOuter * 0.4,
        width: rOuter * 0.16,
        bow: 0,
      });
      appendPrimitive(
        createRotationalArrayPrimitive({
          idPrefix: 'p-dn-hyb-spears',
          role: 'primary',
          fold,
          baseSegments: spear.segments.map((s) => ({ p0: s.p0, control: s.control, p1: s.p1 })),
          baseDots: spear.dots.map((d) => ({ x: d.x, y: d.y, radius: d.radius })),
          baseAngleOffset: sector * 0.5,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 's-dn-hyb-bevel',
          role: 'secondary',
          sides: fold,
          radius: rOuter * 0.82,
          edgeBow: 0,
        }),
        segments,
        anchors,
      );
    } else if (frameVariant === 2) {
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 'p-dn-hyb-twin-a',
          role: 'primary',
          sides: fold,
          radius: rOuter * 0.97,
          edgeBow: 0,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 'p-dn-hyb-twin-b',
          role: 'primary',
          sides: fold,
          radius: rOuter * 0.92,
          rotation: -Math.PI / 2 + Math.PI / fold,
          edgeBow: 0,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createAnchoredButtressRibsPrimitive({
          idPrefix: 's-dn-hyb-ribs',
          role: 'secondary',
          fold,
          innerRadius: layers.r1 * 0.85,
          outerRadius: rOuter * 0.97,
          twistAngle: Math.PI / fold,
          bowRatio: 0.14,
          mirrorPair: true,
        }),
        segments,
        anchors,
      );
    } else {
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 'p-dn-hyb-shell',
          role: 'primary',
          sides: fold,
          radius: rOuter * 0.97,
          edgeBow: 0.14,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createChordPolygonPrimitive({
          idPrefix: 'p-dn-hyb-chord',
          role: 'primary',
          vertices: fold,
          step: fold >= 5 ? 2 : 1,
          radius: rOuter * 0.86,
          curveInward: 0.16,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createCuspedCrownPrimitive({
          idPrefix: 's-dn-hyb-crown',
          role: 'secondary',
          fold,
          outerRadius: rOuter * 0.97,
          cuspRadius: rOuter * 0.8,
          rotation: -Math.PI / 2 + Math.PI / fold,
          bowRatio: -0.14,
        }),
        segments,
        anchors,
      );
    }
    return;
  }

  // 4. Bilateral-Vertical (D1) & Radial-Dihedral Nested/Radial Multi-Tiered Families
  switch (family) {
    case 'nested': {
      const sides = symmetrySystem === 'radial-dihedral' ? Math.max(3, symmetryFold) : polygonSides;
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 'p-nested-outer',
          role: 'primary',
          sides,
          radius: rOuter,
          aspectX,
          aspectY,
          edgeBow: frameVariant === 2 ? -0.18 : edgeCurvature * 0.78,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      // Inner architectural bevel molding echoing outer contour
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 's-nested-bevel',
          role: 'secondary',
          sides,
          radius: rOuter * 0.87,
          aspectX,
          aspectY,
          edgeBow: frameVariant === 2 ? -0.14 : edgeCurvature * 0.65,
          includeVertexDots: false,
        }),
        segments,
        anchors,
      );
      if (sides >= 5) {
        appendPrimitive(
          createChordPolygonPrimitive({
            idPrefix: 'p-nested-star',
            role: 'primary',
            vertices: sides,
            step: starStep,
            radius: rOuter * 0.96,
            curveInward: Math.max(-0.08, edgeCurvature * 0.35),
          }),
          segments,
          anchors,
        );
      }
      if (frameVariant === 2 || sides <= 4) {
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 'p-nested-counter',
            role: 'primary',
            sides,
            radius: rOuter * 0.92,
            rotation: -Math.PI / 2 + Math.PI / sides,
            edgeBow: Math.max(0.04, edgeCurvature * 0.5),
            includeVertexDots: true,
          }),
          segments,
          anchors,
        );
      }
      break;
    }

    case 'radial': {
      const fold = symmetryFold >= 3 ? symmetryFold : Math.max(4, polygonSides);
      const radSteps = getAlignedRingSteps(fold);
      const innerStart = params.centerMode === 'open-void' ? layers.r1 * 0.76 : layers.r2 * 0.66;

      // Continuous unbroken outer cusped crown + inner hub collar
      appendPrimitive(
        createCuspedCrownPrimitive({
          idPrefix: 'p-rad-crown',
          role: 'primary',
          fold,
          outerRadius: rOuter,
          cuspRadius: rOuter * (frameVariant === 1 ? 0.74 : 0.84),
          bowRatio: frameVariant === 2 ? -0.22 : -0.14,
          includePeakDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-rad-inner-ring',
          role: 'secondary',
          radius: innerStart,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: radSteps,
        }),
        segments,
        anchors,
      );

      if (frameVariant === 0) {
        appendPrimitive(
          createRadialSpokesPrimitive({
            idPrefix: 'p-rad-spokes',
            role: 'primary',
            count: fold,
            innerRadius: innerStart,
            outerRadius: rOuter,
            flareWidth: 8 + hashSlots[4] * 5,
            includeTipDots: true,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createChordPolygonPrimitive({
            idPrefix: 's-rad-chord',
            role: 'secondary',
            vertices: fold,
            step: fold >= 5 ? 2 : 1,
            radius: rOuter * 0.84,
            rotation: -Math.PI / 2 + Math.PI / fold,
            curveInward: 0.14,
          }),
          segments,
          anchors,
        );
      } else if (frameVariant === 1) {
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 'p-rad-poly-outer',
            role: 'primary',
            sides: fold,
            radius: rOuter * 0.88,
            rotation: -Math.PI / 2 + Math.PI / fold,
            edgeBow: -0.14,
            includeVertexDots: true,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createAnchoredButtressRibsPrimitive({
            idPrefix: 's-rad-vault-ribs',
            role: 'secondary',
            fold,
            innerRadius: innerStart,
            outerRadius: rOuter,
            twistAngle: Math.PI / fold,
            bowRatio: 0.18,
            mirrorPair: true,
          }),
          segments,
          anchors,
        );
      } else {
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 'p-rad-concave',
            role: 'primary',
            sides: fold,
            radius: rOuter * 0.96,
            edgeBow: -0.22,
            includeVertexDots: true,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createRadialSpokesPrimitive({
            idPrefix: 'p-rad-spears',
            role: 'primary',
            count: fold,
            innerRadius: innerStart,
            outerRadius: rOuter * 0.84,
            rotation: -Math.PI / 2 + Math.PI / fold,
            flareWidth: 4.5,
            includeTipDots: true,
          }),
          segments,
          anchors,
        );
      }
      break;
    }

    case 'interlocking': {
      const width = rOuter * 0.82 * aspectX;
      const topY = -rOuter * 0.94 * aspectY;
      const botY = rOuter * 0.94 * aspectY;
      const isVoid = params.centerMode === 'open-void';
      const openVoidWaist = Math.max(layers.r2 * 0.84, Math.abs(loopWaistPinch) * rOuter);
      const waist = isVoid ? -openVoidWaist : rOuter * loopWaistPinch;

      appendPrimitive(
        createInterlockingLoopPrimitive({
          idPrefix: 'p-braid-main',
          role: 'primary',
          topY,
          bottomY: botY,
          lobeWidth: width,
          waistPinch: waist,
          crossAxis: !isVoid && waist < 0,
        }),
        segments,
        anchors,
      );
      if (frameVariant === 0) {
        if (isVoid) {
          // Concave 4-point sanctuary frame contrasting the flowing outer braid without crowding the void
          appendPrimitive(
            createPolygonPrimitive({
              idPrefix: 'p-braid-void-diamond',
              role: 'primary',
              sides: 4,
              radius: rOuter * 0.94,
              aspectX,
              aspectY,
              edgeBow: 0,
              includeVertexDots: true,
            }),
            segments,
            anchors,
          );
        } else {
          // Counter-braided inner weave + outer enclosing mandorla arch closing cleanly at zenith & nadir
          appendPrimitive(
            createInterlockingLoopPrimitive({
              idPrefix: 'p-braid-counter',
              role: 'primary',
              topY: topY * 0.86,
              bottomY: botY * 0.86,
              lobeWidth: width * 0.68,
              waistPinch: -rOuter * loopWaistPinch * 0.82,
              crossAxis: true,
            }),
            segments,
            anchors,
          );
        }
        appendPrimitive(
          createFlowingContourPrimitive({
            idPrefix: 's-braid-mandorla',
            role: 'secondary',
            p0: { x: 0, y: topY },
            c1: { x: -width * 1.12, y: topY * 0.46 },
            c2: { x: -width * 1.12, y: botY * 0.46 },
            p3: { x: 0, y: botY },
            mirrorX: true,
          }),
          segments,
          anchors,
        );
      } else if (frameVariant === 1) {
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 'p-braid-shield',
            role: 'primary',
            sides: 4,
            radius: rOuter * 0.94,
            aspectX,
            aspectY,
            edgeBow: -0.08,
            includeVertexDots: true,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createClosedDiamondLozengePrimitive({
            idPrefix: 's-braid-waist-gem',
            role: 'secondary',
            cx: 0,
            cy: 0,
            length: rOuter * 1.38 * aspectY,
            width: rOuter * 0.86 * aspectX,
            bow: 0.06,
          }),
          segments,
          anchors,
        );
      } else {
        appendPrimitive(
          createFlowingContourPrimitive({
            idPrefix: 'p-braid-wing',
            role: 'primary',
            p0: { x: 0, y: topY * 0.9 },
            c1: { x: -width * 1.15, y: topY * 0.45 },
            c2: { x: -width * 1.15, y: botY * 0.45 },
            p3: { x: 0, y: botY * 0.9 },
            mirrorX: true,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createFlowingContourPrimitive({
            idPrefix: 'p-braid-cross',
            role: 'primary',
            p0: { x: -width * 0.96, y: 0 },
            c1: { x: -width * 0.54, y: topY * 1.04 },
            c2: { x: width * 0.54, y: topY * 1.04 },
            p3: { x: width * 0.96, y: 0 },
            mirrorX: false,
            mirrorY: true,
          }),
          segments,
          anchors,
        );
      }
      anchors.push(
        { id: 'p-braid-zenith', role: 'primary', x: 0, y: topY, radius: 3.1 },
        { id: 'p-braid-nadir', role: 'primary', x: 0, y: botY, radius: 3.1 },
      );
      break;
    }

    case 'branching': {
      // Closed Sacred Botanical Vaults: every bough arches cleanly into a unified outer sanctuary
      const zenith: Point2D = { x: 0, y: -rOuter * 0.94 };
      const nadir: Point2D = { x: 0, y: rOuter * 0.94 };
      const shoulderX = rOuter * 0.78 * aspectX;
      const shoulderY = -rOuter * 0.22;

      if (frameVariant === 0) {
        // Ascending Botanical Mandorla with arched twin crown vaults
        appendPrimitive(
          createFlowingContourPrimitive({
            idPrefix: 'p-tree-arch-outer',
            role: 'primary',
            p0: zenith,
            c1: { x: -shoulderX * 1.16, y: -rOuter * 0.58 },
            c2: { x: -shoulderX * 1.04, y: rOuter * 0.46 },
            p3: nadir,
            mirrorX: true,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createFlowingContourPrimitive({
            idPrefix: 'p-tree-bough-inner',
            role: 'primary',
            p0: nadir,
            c1: { x: -rOuter * 0.14, y: rOuter * 0.18 },
            c2: { x: -shoulderX * 0.88, y: shoulderY },
            p3: zenith,
            mirrorX: true,
          }),
          segments,
          anchors,
        );
        // Closed lateral leaf-lenses anchored to main boughs
        for (const side of [-1, 1]) {
          appendPrimitive(
            createPetalLensPrimitive({
              idPrefix: `s-tree-leaf-${side < 0 ? 'L' : 'R'}`,
              role: 'secondary',
              cx: side * rOuter * 0.44 * aspectX,
              cy: -rOuter * 0.28,
              length: rOuter * 0.52,
              width: rOuter * 0.14,
              angle: side < 0 ? -Math.PI * 0.34 : -Math.PI * 0.66,
              includeTipDots: true,
            }),
            segments,
            anchors,
          );
        }
      } else if (frameVariant === 1) {
        // Twin Candelabra Cathedral Vaults (closed arches & side lancets)
        appendPrimitive(
          createFlowingContourPrimitive({
            idPrefix: 'p-cand-vault',
            role: 'primary',
            p0: zenith,
            c1: { x: -shoulderX * 1.2, y: -rOuter * 0.44 },
            c2: { x: -shoulderX * 0.92, y: rOuter * 0.56 },
            p3: nadir,
            mirrorX: true,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createFlowingContourPrimitive({
            idPrefix: 'p-cand-rib',
            role: 'primary',
            p0: zenith,
            c1: { x: -rOuter * 0.24, y: -rOuter * 0.36 },
            c2: { x: -shoulderX * 0.92, y: rOuter * 0.08 },
            p3: nadir,
            mirrorX: true,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createClosedDiamondLozengePrimitive({
            idPrefix: 's-cand-zenith-gem',
            role: 'secondary',
            cx: 0,
            cy: -rOuter * 0.72,
            length: rOuter * 0.44,
            width: rOuter * 0.18,
          }),
          segments,
          anchors,
        );
      } else {
        // N-fold closed lotus rosette sanctuary
        const fold = symmetryFold >= 3 ? symmetryFold : 6;
        appendPrimitive(
          createMandalaRosettePrimitive({
            idPrefix: 'p-botanic-rosette',
            role: 'primary',
            petals: fold,
            innerRadius: layers.r1 * 0.72,
            outerRadius: rOuter * 0.98,
            petalWidth: rOuter * 0.24,
            includeHubRing: true,
            includeTipDots: true,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createCuspedCrownPrimitive({
            idPrefix: 's-botanic-crown',
            role: 'secondary',
            fold,
            outerRadius: rOuter * 0.98,
            cuspRadius: rOuter * 0.76,
            bowRatio: -0.14,
          }),
          segments,
          anchors,
        );
      }
      anchors.push(
        { id: 'p-tree-zenith', role: 'primary', x: zenith.x, y: zenith.y, radius: 3.1 },
        { id: 'p-tree-nadir', role: 'primary', x: nadir.x, y: nadir.y, radius: 3.1 },
      );
      break;
    }

    case 'angular': {
      if (frameVariant === 0) {
        const shieldSides = polygonSides === 3 || polygonSides === 6 ? polygonSides : 4;
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 'p-ang-frame',
            role: 'primary',
            sides: shieldSides,
            radius: rOuter,
            aspectX,
            aspectY,
            edgeBow: Math.min(0.02, edgeCurvature),
            includeVertexDots: true,
          }),
          segments,
          anchors,
        );
        // Closed cuneiform ziggurat diamond nested inside frame
        appendPrimitive(
          createClosedDiamondLozengePrimitive({
            idPrefix: 'p-ang-ziggurat-outer',
            role: 'primary',
            cx: 0,
            cy: 0,
            length: rOuter * 1.54 * aspectY,
            width: rOuter * 0.92 * aspectX,
            bow: -0.06,
            includeCenterDot: false,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 's-ang-bevel',
            role: 'secondary',
            sides: shieldSides,
            radius: rOuter * 0.86,
            aspectX,
            aspectY,
            edgeBow: 0,
          }),
          segments,
          anchors,
        );
      } else if (frameVariant === 1) {
        // Closed stepped temple pylon inside faceted octagonal/hexagonal shield
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 'p-ang-pylon-shield',
            role: 'primary',
            sides: 6,
            radius: rOuter * 0.98,
            aspectX: Math.max(0.86, aspectX),
            aspectY,
            edgeBow: -0.06,
            includeVertexDots: true,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createClosedDiamondLozengePrimitive({
            idPrefix: 'p-ang-pylon-spire',
            role: 'primary',
            cx: 0,
            cy: 0,
            length: rOuter * 1.88 * aspectY,
            width: rOuter * 1.12 * aspectX,
            bow: -0.08,
            includeCenterDot: false,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createChordPolygonPrimitive({
            idPrefix: 's-ang-pylon-chord',
            role: 'secondary',
            vertices: 6,
            step: 2,
            radius: rOuter * 0.84,
          }),
          segments,
          anchors,
        );
      } else {
        // Sacred hexagram + inscribed hexagon + outer beveled hexagon
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 'p-ang-tri-up',
            role: 'primary',
            sides: 3,
            radius: rOuter * 0.96,
            rotation: -Math.PI / 2,
            edgeBow: 0,
            includeVertexDots: true,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 'p-ang-tri-dn',
            role: 'primary',
            sides: 3,
            radius: rOuter * 0.96,
            rotation: Math.PI / 2,
            edgeBow: 0,
            includeVertexDots: true,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 's-ang-hex-halo',
            role: 'secondary',
            sides: 6,
            radius: rOuter * 1.03,
            rotation: -Math.PI / 2,
            edgeBow: 0.08,
            includeVertexDots: false,
          }),
          segments,
          anchors,
        );
      }
      break;
    }

    case 'organic': {
      const orientationAngle = crescentOrientation === 'down' ? Math.PI / 2 : -Math.PI / 2;
      if (frameVariant === 0) {
        appendPrimitive(
          createCrescentPrimitive({
            idPrefix: 'p-org-crescent',
            role: 'primary',
            radius: rOuter * 0.96,
            orientationAngle,
            spanAngle: Math.PI * (1.2 + 0.2 * hashSlots[1]),
            innerBulgeRatio: 0.44 + 0.14 * hashSlots[2],
          }),
          segments,
          anchors,
        );
        // Complete symmetric outer embrace meeting cleanly at zenith & nadir
        appendPrimitive(
          createFlowingContourPrimitive({
            idPrefix: 'p-org-flow',
            role: 'primary',
            p0: { x: 0, y: -rOuter * 0.96 },
            c1: { x: -rOuter * 0.88 * aspectX, y: -rOuter * 0.66 },
            c2: { x: -rOuter * 0.96 * aspectX, y: rOuter * 0.42 },
            p3: { x: 0, y: rOuter * 0.96 },
            mirrorX: true,
          }),
          segments,
          anchors,
        );
      } else if (frameVariant === 1) {
        appendPrimitive(
          createFlowingContourPrimitive({
            idPrefix: 'p-org-chalice',
            role: 'primary',
            p0: { x: 0, y: -rOuter * 0.94 },
            c1: { x: -rOuter * 1.06 * aspectX, y: -rOuter * 0.32 },
            c2: { x: -rOuter * 0.72 * aspectX, y: rOuter * 0.56 },
            p3: { x: 0, y: rOuter * 0.94 },
            mirrorX: true,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createCrescentPrimitive({
            idPrefix: 'p-org-crown',
            role: 'primary',
            cy: -rOuter * 0.12,
            radius: rOuter * 0.76,
            orientationAngle: -Math.PI / 2,
            spanAngle: Math.PI * 1.16,
            innerBulgeRatio: 0.48,
          }),
          segments,
          anchors,
        );
      } else {
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 'p-org-quatrefoil',
            role: 'primary',
            sides: 4,
            radius: rOuter * 0.94,
            rotation: -Math.PI / 4,
            edgeBow: 0.3,
            includeVertexDots: true,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 'p-org-quatrefoil-rot',
            role: 'primary',
            sides: 4,
            radius: rOuter * 0.9,
            rotation: -Math.PI / 2,
            edgeBow: 0.24,
            includeVertexDots: true,
          }),
          segments,
          anchors,
        );
      }
      break;
    }

    case 'hybrid': {
      const outerSides = polygonSides >= 5 ? polygonSides : 6;
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 'p-hyb-shell',
          role: 'primary',
          sides: outerSides,
          radius: rOuter * 0.96,
          aspectX,
          aspectY,
          edgeBow: frameVariant === 2 ? -0.14 : edgeCurvature * 0.65,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 's-hyb-inner-rail',
          role: 'secondary',
          sides: outerSides,
          radius: rOuter * 0.85,
          aspectX,
          aspectY,
          edgeBow: frameVariant === 2 ? -0.1 : edgeCurvature * 0.5,
        }),
        segments,
        anchors,
      );
      if (secondaryFamily === 'interlocking' || frameVariant === 0) {
        appendPrimitive(
          createInterlockingLoopPrimitive({
            idPrefix: 'p-hyb-braid',
            role: 'primary',
            topY: -rMid * 1.18,
            bottomY: rMid * 1.18,
            lobeWidth: rMid * 0.72,
            waistPinch: -rMid * 0.22,
          }),
          segments,
          anchors,
        );
      } else if (secondaryFamily === 'angular' || frameVariant === 1) {
        appendPrimitive(
          createClosedDiamondLozengePrimitive({
            idPrefix: 'p-hyb-lozenge',
            role: 'primary',
            cx: 0,
            cy: 0,
            length: rMid * 2.1,
            width: rMid * 1.12,
            bow: -0.06,
          }),
          segments,
          anchors,
        );
      } else {
        appendPrimitive(
          createFlowingContourPrimitive({
            idPrefix: 'p-hyb-arch',
            role: 'primary',
            p0: { x: 0, y: -rOuter * 0.94 },
            c1: { x: -rOuter * 0.86, y: -rOuter * 0.28 },
            c2: { x: -rOuter * 0.68, y: rOuter * 0.66 },
            p3: { x: 0, y: rOuter * 0.94 },
            mirrorX: true,
          }),
          segments,
          anchors,
        );
      }
      break;
    }
  }
}

function buildInteriorStructure(
  params: SigilDesignParameters,
  eulerCoords: readonly EulerCoordinate[],
  fibPoints: readonly FibonacciPoint[],
  segments: QuadraticSegment[],
  anchors: AnchorDot[],
): void {
  const {
    symmetrySystem,
    centerMode,
    centerVariant,
    layers,
    polygonSides,
    symmetryFold,
    starStep,
    edgeCurvature,
    spiralSweepAngle,
    crescentOrientation,
    interiorLayers,
    profile,
    wordCount,
  } = params;

  const r1 = layers.r1;
  const r2 = layers.r2;
  const alignedFold =
    symmetrySystem === 'rotational-chiral' || symmetrySystem === 'radial-dihedral'
      ? Math.max(3, symmetryFold)
      : symmetrySystem === 'multi-axis'
        ? 4
        : Math.max(4, polygonSides);
  const alignedSteps = getAlignedRingSteps(alignedFold);

  // 1. Pure Cn Rotational-Chiral Interior Sanctuary
  if (symmetrySystem === 'rotational-chiral') {
    const fold = symmetryFold >= 3 ? symmetryFold : 4;
    const chiralSteps = getAlignedRingSteps(fold);
    const dir = spiralSweepAngle >= 0 ? 1 : -1;
    const sector = (Math.PI * 2) / fold;

    if (centerMode === 'open-void') {
      // Preserve clean inner central sanctuary r < r2*0.72 while enriching surrounding chamber
      appendPrimitive(
        createCuspedCrownPrimitive({
          idPrefix: 's-chiral-void-crown',
          role: 'secondary',
          fold,
          outerRadius: r1 * 0.98,
          cuspRadius: r2 * 0.82,
          rotation: -Math.PI / 2 + dir * 0.2,
          bowRatio: -0.15,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-chiral-void-collar',
          role: 'secondary',
          radius: r2 * 0.82,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: chiralSteps,
        }),
        segments,
        anchors,
      );
    } else if (centerMode === 'cross-lattice') {
      const outerLatR = r1 * 0.86;
      const innerLatR = r2 * 0.56;
      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-chiral-lat-outer',
          role: 'secondary',
          radius: outerLatR,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: chiralSteps,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-chiral-lat-inner',
          role: 'secondary',
          radius: innerLatR,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: chiralSteps,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createEulerTrajectoryPrimitive({
          idPrefix: 's-chiral-traj',
          role: 'secondary',
          angles: eulerCoords.map((c) => c.theta),
          radii: fibPoints.map((_, idx) => (idx % 2 === 0 ? outerLatR : innerLatR)),
          fold,
          mirror: false,
          bowRatio: 0.18 * dir,
          outerAnchorRadius: outerLatR,
          innerAnchorRadius: innerLatR,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 's-chiral-lat-core',
          role: 'secondary',
          sides: fold,
          radius: innerLatR * 0.82,
          edgeBow: -0.16,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
    } else if (centerMode === 'nested-polygon') {
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 's-chiral-poly',
          role: 'secondary',
          sides: fold as 3 | 4 | 5 | 6 | 8,
          radius: r1 * 0.86,
          rotation: -Math.PI / 2 + dir * (Math.PI / (fold * 2)),
          edgeBow: -0.14,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createMandalaRosettePrimitive({
          idPrefix: 's-chiral-rosette',
          role: 'secondary',
          petals: fold,
          innerRadius: r2 * 0.36,
          outerRadius: r1 * 0.72,
          petalWidth: r2 * 0.2,
          rotation: -Math.PI / 2 + dir * (Math.PI / (fold * 2)),
          includeHubRing: true,
          includeTipDots: false,
        }),
        segments,
        anchors,
      );
    } else if (centerMode === 'dual-crescent') {
      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-chiral-cres-ring',
          role: 'secondary',
          radius: r1 * 0.88,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: chiralSteps,
        }),
        segments,
        anchors,
      );
      const p0 = rotatePoint({ x: 0, y: -r1 * 0.88 }, -dir * 0.25);
      const p1 = rotatePoint({ x: 0, y: -r2 * 0.44 }, dir * (sector * 0.42));
      const ctrl = rotatePoint({ x: 0, y: -r2 * 0.95 }, dir * (sector * 0.35));
      appendPrimitive(
        createRotationalArrayPrimitive({
          idPrefix: 's-chiral-crescents',
          role: 'secondary',
          fold,
          baseSegments: [
            { p0, control: ctrl, p1 },
            { p0, control: rotatePoint(ctrl, -dir * 0.42), p1 },
          ],
          baseDots: [{ x: p1.x, y: p1.y, radius: 1.9 }],
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-chiral-cres-core',
          role: 'secondary',
          radius: r2 * 0.44,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: chiralSteps,
        }),
        segments,
        anchors,
      );
    } else {
      appendPrimitive(
        createSpiralBladePrimitive({
          idPrefix: 's-chiral-core',
          role: 'secondary',
          fold,
          innerRadius: r2 * 0.34,
          outerRadius: r1 * 0.78,
          sweepAngle: -spiralSweepAngle * 0.85,
          flare: 0.22,
          doubleEdge: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-chiral-hub',
          role: 'secondary',
          radius: r2 * 0.34,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: chiralSteps,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-chiral-rim',
          role: 'secondary',
          radius: r1 * 0.78,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: chiralSteps,
        }),
        segments,
        anchors,
      );
    }
    return;
  }

  // 2. Bilateral, Multi-Axis & Radial-Dihedral Interior Chambers
  switch (centerMode) {
    case 'open-void': {
      // Strictly keep inner central sanctuary (r < r2 * 0.72) clear,
      // while weaving rich closed cusped collars and petal bezels around r1..r2!
      const voidCollarR = r2 * 0.82;
      const chamberR = r1 * 1.06;
      const fold =
        symmetrySystem === 'multi-axis'
          ? 4
          : symmetrySystem === 'radial-dihedral'
            ? Math.max(3, symmetryFold)
            : Math.max(4, polygonSides);

      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-void-inner-ring',
          role: 'secondary',
          radius: voidCollarR,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: getAlignedRingSteps(fold),
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createCuspedCrownPrimitive({
          idPrefix: 's-void-cusp-collar',
          role: 'secondary',
          fold,
          outerRadius: chamberR,
          cuspRadius: voidCollarR,
          bowRatio: centerVariant === 1 ? -0.18 : -0.1,
          includePeakDots: true,
        }),
        segments,
        anchors,
      );
      if (centerVariant !== 1) {
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 's-void-outer-poly',
            role: 'secondary',
            sides: fold,
            radius: chamberR,
            rotation: -Math.PI / 2 + Math.PI / fold,
            edgeBow: -0.08,
          }),
          segments,
          anchors,
        );
      }
      break;
    }

    case 'nested-polygon': {
      const innerSides =
        symmetrySystem === 'multi-axis'
          ? 4
          : symmetrySystem === 'radial-dihedral'
            ? Math.max(3, symmetryFold)
            : polygonSides;
      const rot = -Math.PI / 2 + (centerVariant === 1 ? 0 : Math.PI / innerSides);
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 's-poly-inner',
          role: 'secondary',
          sides: innerSides,
          radius: r1 * 0.88,
          rotation: rot,
          edgeBow: centerVariant === 2 ? -0.18 : -edgeCurvature * 0.5,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 's-poly-core',
          role: 'secondary',
          sides: innerSides,
          radius: r2 * 0.78,
          rotation: -Math.PI / 2,
          edgeBow: 0.06,
          includeVertexDots: true,
        }),
        segments,
        anchors,
      );
      if (innerSides >= 5) {
        appendPrimitive(
          createChordPolygonPrimitive({
            idPrefix: 's-poly-chord',
            role: 'secondary',
            vertices: innerSides,
            step: starStep,
            radius: r1 * 0.88,
            rotation: rot,
          }),
          segments,
          anchors,
        );
      }
      if (symmetrySystem === 'radial-dihedral') {
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 's-poly-dn-heart',
            role: 'secondary',
            sides: innerSides,
            radius: r2 * 0.42,
            rotation: -Math.PI / 2 + Math.PI / innerSides,
            edgeBow: 0.12,
          }),
          segments,
          anchors,
        );
      } else {
        appendPrimitive(
          createClosedDiamondLozengePrimitive({
            idPrefix: 's-poly-heart',
            role: 'secondary',
            cx: 0,
            cy: 0,
            length: r2 * 0.58,
            width: symmetrySystem === 'multi-axis' ? r2 * 0.58 : r2 * 0.34,
            bow: 0.08,
          }),
          segments,
          anchors,
        );
      }
      break;
    }

    case 'converging-apex': {
      // Anchored inner chamber ring + closed cuneiform spear lozenges + central bezel
      const chamberR = r1 * 0.92;
      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-apex-ring',
          role: 'secondary',
          radius: chamberR,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: alignedSteps,
        }),
        segments,
        anchors,
      );

      if (symmetrySystem === 'radial-dihedral') {
        const fold = Math.max(3, symmetryFold);
        const spear = createClosedDiamondLozengePrimitive({
          idPrefix: 's-apex-dn-spear-tmpl',
          role: 'secondary',
          cx: 0,
          cy: -chamberR * 0.56,
          length: chamberR * 0.78,
          width: chamberR * 0.38,
          bow: -0.06,
        });
        appendPrimitive(
          createRotationalArrayPrimitive({
            idPrefix: 's-apex-dn-spears',
            role: 'secondary',
            fold,
            baseSegments: spear.segments.map((s) => ({ p0: s.p0, control: s.control, p1: s.p1 })),
            baseDots: spear.dots.map((d) => ({ x: d.x, y: d.y, radius: d.radius })),
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 's-apex-dn-core',
            role: 'secondary',
            sides: fold,
            radius: r2 * 0.36,
            edgeBow: 0.14,
          }),
          segments,
          anchors,
        );
      } else {
        appendPrimitive(
          createClosedDiamondLozengePrimitive({
            idPrefix: 's-apex-upper-spear',
            role: 'secondary',
            cx: 0,
            cy: -chamberR * 0.54,
            length: chamberR * 0.88,
            width: chamberR * 0.52,
            bow: -0.06,
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createClosedDiamondLozengePrimitive({
            idPrefix: 's-apex-lower-spear',
            role: 'secondary',
            cx: 0,
            cy: chamberR * 0.54,
            length: chamberR * 0.88,
            width: chamberR * 0.52,
            bow: -0.06,
          }),
          segments,
          anchors,
        );
        if (interiorLayers >= 2 || symmetrySystem === 'multi-axis') {
          appendPrimitive(
            createClosedDiamondLozengePrimitive({
              idPrefix: 's-apex-left-spear',
              role: 'secondary',
              cx: -chamberR * 0.54,
              cy: 0,
              length: chamberR * 0.72,
              width: chamberR * 0.36,
              angle: 0,
              bow: -0.05,
            }),
            segments,
            anchors,
          );
          appendPrimitive(
            createClosedDiamondLozengePrimitive({
              idPrefix: 's-apex-right-spear',
              role: 'secondary',
              cx: chamberR * 0.54,
              cy: 0,
              length: chamberR * 0.72,
              width: chamberR * 0.36,
              angle: 0,
              bow: -0.05,
            }),
            segments,
            anchors,
          );
        }
        appendPrimitive(
          createClosedDiamondLozengePrimitive({
            idPrefix: 's-apex-core',
            role: 'secondary',
            cx: 0,
            cy: 0,
            length: r2 * 0.54,
            width: r2 * 0.54,
            bow: 0.14,
          }),
          segments,
          anchors,
        );
      }
      break;
    }

    case 'dual-crescent': {
      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-dcres-ring',
          role: 'secondary',
          radius: r1 * 0.9,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: alignedSteps,
        }),
        segments,
        anchors,
      );
      if (symmetrySystem === 'radial-dihedral') {
        const fold = Math.max(3, symmetryFold);
        const cres = createCrescentPrimitive({
          idPrefix: 's-dcres-dn-tmpl',
          role: 'secondary',
          cx: 0,
          cy: -r2 * 0.62,
          radius: r2 * 0.66,
          orientationAngle: -Math.PI / 2,
          spanAngle: Math.PI * 1.18,
          innerBulgeRatio: 0.46,
        });
        appendPrimitive(
          createRotationalArrayPrimitive({
            idPrefix: 's-dcres-dn-arr',
            role: 'secondary',
            fold,
            baseSegments: cres.segments.map((s) => ({ p0: s.p0, control: s.control, p1: s.p1 })),
            baseDots: cres.dots.map((d) => ({ x: d.x, y: d.y, radius: d.radius })),
          }),
          segments,
          anchors,
        );
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 's-dcres-dn-core',
            role: 'secondary',
            sides: fold,
            radius: r2 * 0.34,
            edgeBow: 0.14,
          }),
          segments,
          anchors,
        );
      } else {
        if (crescentOrientation === 'opposing-horizontal' || symmetrySystem === 'multi-axis') {
          const offset = r2 * 0.68;
          appendPrimitive(
            createCrescentPrimitive({
              idPrefix: 's-dcres-L',
              role: 'secondary',
              cx: -offset,
              cy: 0,
              radius: r2 * 0.8,
              orientationAngle: Math.PI,
              spanAngle: Math.PI * 1.18,
              innerBulgeRatio: 0.45,
            }),
            segments,
            anchors,
          );
          appendPrimitive(
            createCrescentPrimitive({
              idPrefix: 's-dcres-R',
              role: 'secondary',
              cx: offset,
              cy: 0,
              radius: r2 * 0.8,
              orientationAngle: 0,
              spanAngle: Math.PI * 1.18,
              innerBulgeRatio: 0.45,
            }),
            segments,
            anchors,
          );
        } else {
          const offset = r2 * 0.6;
          appendPrimitive(
            createCrescentPrimitive({
              idPrefix: 's-dcres-top',
              role: 'secondary',
              cx: 0,
              cy: -offset,
              radius: r2 * 0.82,
              orientationAngle: -Math.PI / 2,
              spanAngle: Math.PI * 1.24,
              innerBulgeRatio: 0.46,
            }),
            segments,
            anchors,
          );
          appendPrimitive(
            createCrescentPrimitive({
              idPrefix: 's-dcres-bot',
              role: 'secondary',
              cx: 0,
              cy: offset,
              radius: r2 * 0.82,
              orientationAngle: Math.PI / 2,
              spanAngle: Math.PI * 1.24,
              innerBulgeRatio: 0.46,
            }),
            segments,
            anchors,
          );
        }
        appendPrimitive(
          createClosedDiamondLozengePrimitive({
            idPrefix: 's-dcres-center',
            role: 'secondary',
            cx: 0,
            cy: 0,
            length: r2 * 0.48,
            width: symmetrySystem === 'multi-axis' ? r2 * 0.48 : r2 * 0.34,
            bow: 0.16,
          }),
          segments,
          anchors,
        );
      }
      break;
    }

    case 'occupied-star': {
      const rays =
        symmetrySystem === 'multi-axis'
          ? 4
          : symmetrySystem === 'radial-dihedral'
            ? Math.max(3, symmetryFold)
            : polygonSides >= 4
              ? polygonSides
              : 6;
      const hubR = r2 * 0.32;
      const rimR = r1 * 0.88;

      appendPrimitive(
        createMandalaRosettePrimitive({
          idPrefix: 's-star-rosette',
          role: 'secondary',
          petals: rays,
          innerRadius: hubR,
          outerRadius: rimR,
          petalWidth: r2 * (centerVariant === 0 ? 0.14 : 0.22),
          includeHubRing: true,
          includeTipDots: true,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-star-outer-ring',
          role: 'secondary',
          radius: rimR,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: getAlignedRingSteps(rays),
        }),
        segments,
        anchors,
      );
      if (rays >= 5) {
        appendPrimitive(
          createChordPolygonPrimitive({
            idPrefix: 's-star-lattice',
            role: 'secondary',
            vertices: rays,
            step: 2,
            radius: rimR,
          }),
          segments,
          anchors,
        );
      }
      break;
    }

    case 'cross-lattice': {
      // Name's Euler-Fibonacci vector lattice bounded cleanly between two closed concentric astrolabe rings
      const fold =
        symmetrySystem === 'radial-dihedral'
          ? Math.max(3, symmetryFold)
          : symmetrySystem === 'multi-axis'
            ? 2
            : 1;
      const latSteps = fold >= 3 ? getAlignedRingSteps(fold) : 8;
      const outerLatR = r1 * 0.88;
      const innerLatR = r2 * 0.56;

      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-lat-outer-ring',
          role: 'secondary',
          radius: outerLatR,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: latSteps,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 's-lat-inner-ring',
          role: 'secondary',
          radius: innerLatR,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: latSteps,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createEulerTrajectoryPrimitive({
          idPrefix: 's-euler-lattice',
          role: 'secondary',
          angles: eulerCoords.map((c) => c.theta),
          radii: fibPoints.map((_, idx) => (idx % 2 === 0 ? outerLatR : innerLatR)),
          fold,
          mirror: fold <= 2 || symmetrySystem === 'radial-dihedral',
          bowRatio: edgeCurvature * 0.65,
          outerAnchorRadius: outerLatR,
          innerAnchorRadius: innerLatR,
        }),
        segments,
        anchors,
      );
      if (symmetrySystem === 'radial-dihedral') {
        appendPrimitive(
          createPolygonPrimitive({
            idPrefix: 's-lat-dn-core',
            role: 'secondary',
            sides: fold,
            radius: innerLatR * 0.78,
            edgeBow: 0.1,
          }),
          segments,
          anchors,
        );
      } else {
        appendPrimitive(
          createClosedDiamondLozengePrimitive({
            idPrefix: 's-lat-core-bezel',
            role: 'secondary',
            cx: 0,
            cy: 0,
            length: innerLatR * 1.4,
            width: symmetrySystem === 'multi-axis' ? innerLatR * 1.4 : innerLatR * 0.88,
            bow: 0.1,
          }),
          segments,
          anchors,
        );
      }
      break;
    }
  }

  // Adjacent repeated-letter signature -> closed inner meridian petals/ribs anchored to r1 ring
  if (profile.adjacentRepeats >= 1 && centerMode !== 'open-void') {
    const twinR = r2 * 0.64;
    if (symmetrySystem === 'radial-dihedral') {
      const fold = Math.max(3, symmetryFold);
      const petal = createPetalLensPrimitive({
        idPrefix: 's-double-letter-dn-tmpl',
        role: 'secondary',
        cx: 0,
        cy: -twinR,
        length: r2 * 0.72,
        width: r2 * 0.14,
        angle: -Math.PI / 2,
      });
      appendPrimitive(
        createRotationalArrayPrimitive({
          idPrefix: 's-double-letter-dn',
          role: 'secondary',
          fold,
          baseSegments: petal.segments.map((s) => ({ p0: s.p0, control: s.control, p1: s.p1 })),
        }),
        segments,
        anchors,
      );
    } else if (symmetrySystem === 'multi-axis') {
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 's-double-letter-d2',
          role: 'secondary',
          sides: 4,
          radius: twinR,
          rotation: -Math.PI / 4,
          edgeBow: 0.22,
        }),
        segments,
        anchors,
      );
    } else if (symmetrySystem === 'bilateral-vertical') {
      appendPrimitive(
        createPetalLensPrimitive({
          idPrefix: 's-double-letter-L',
          role: 'secondary',
          cx: -r2 * 0.56,
          cy: 0,
          length: r1 * 0.92,
          width: r2 * 0.16,
          angle: Math.PI / 2,
        }),
        segments,
        anchors,
      );
      appendPrimitive(
        createPetalLensPrimitive({
          idPrefix: 's-double-letter-R',
          role: 'secondary',
          cx: r2 * 0.56,
          cy: 0,
          length: r1 * 0.92,
          width: r2 * 0.16,
          angle: Math.PI / 2,
        }),
        segments,
        anchors,
      );
    }
  }

  // Multi-word harmonic tier -> closed concentric astrolabe ring or cusped harmonic collar
  if (wordCount >= 2) {
    const tierRadius = r1 * 1.24;
    appendPrimitive(
      createConcentricArcPrimitive({
        idPrefix: 's-word-tier-ring',
        role: 'secondary',
        radius: tierRadius,
        startAngle: -Math.PI / 2,
        endAngle: (Math.PI * 3) / 2,
        steps: alignedSteps,
      }),
      segments,
      anchors,
    );
    if (wordCount >= 3 && centerMode !== 'open-void') {
      appendPrimitive(
        createPolygonPrimitive({
          idPrefix: 's-word-tier-poly',
          role: 'secondary',
          sides:
            symmetrySystem === 'multi-axis'
              ? 4
              : symmetrySystem === 'radial-dihedral'
                ? Math.max(3, symmetryFold)
                : Math.max(4, polygonSides),
          radius: tierRadius,
          edgeBow: -0.1,
        }),
        segments,
        anchors,
      );
    }
  }
}

function buildSymmetryAxesGuides(params: SigilDesignParameters): Array<{ from: Point2D; to: Point2D }> {
  const R = params.layers.r0 * 1.06;
  if (params.symmetrySystem === 'multi-axis') {
    return [
      { from: { x: 0, y: -R }, to: { x: 0, y: R } },
      { from: { x: -R, y: 0 }, to: { x: R, y: 0 } },
    ];
  }
  if (params.symmetrySystem === 'radial-dihedral' || params.symmetrySystem === 'rotational-chiral') {
    const fold = Math.max(3, params.symmetryFold);
    const axes: Array<{ from: Point2D; to: Point2D }> = [];
    for (let i = 0; i < fold; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / fold;
      axes.push({
        from: { x: 0, y: 0 },
        to: { x: Math.cos(a) * R, y: Math.sin(a) * R },
      });
    }
    return axes;
  }
  return [{ from: { x: 0, y: -R }, to: { x: 0, y: R } }];
}

/**
 * Multi-System Compositional Sigil Builder:
 * Constructs diverse, non-template architectural geometry across bilateral, multi-axis,
 * radial-dihedral, and pure rotational-chiral symmetry systems.
 */
export function buildArchitecturalComposition(
  params: SigilDesignParameters,
  eulerCoords: readonly EulerCoordinate[],
  fibPoints: readonly FibonacciPoint[],
  _hashBytes: Uint8Array,
): VectorGeometryResult {
  const segments: QuadraticSegment[] = [];
  const anchors: AnchorDot[] = [];

  buildPrimaryFrame(params, segments, anchors);
  buildInteriorStructure(params, eulerCoords, fibPoints, segments, anchors);

  const radialSpokes = fibPoints.map((pt) => ({
    from: { x: 0, y: 0 },
    to: pt.point,
    char: pt.letter.char,
  }));

  const controlTangents = segments
    .filter((_, idx) => idx % 2 === 0)
    .slice(0, 16)
    .map((seg) => ({
      anchor: {
        x: (seg.p0.x + seg.p1.x) * 0.5,
        y: (seg.p0.y + seg.p1.y) * 0.5,
      },
      control: seg.control,
    }));

  return {
    segments,
    anchors: symmetrizeAnchors(anchors, params),
    guides: {
      goldenLayers: params.layers,
      verticalAxis: {
        top: { x: 0, y: -params.layers.r0 * 1.06 },
        bottom: { x: 0, y: params.layers.r0 * 1.06 },
      },
      symmetryAxes: buildSymmetryAxesGuides(params),
      radialSpokes,
      controlTangents,
    },
  };
}
