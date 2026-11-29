import type { SigilDesignParameters } from './designParameters';
import {
  createAnchoredButtressRibsPrimitive,
  createClosedDiamondLozengePrimitive,
  createConcentricArcPrimitive,
  createCuspedCrownPrimitive,
  createMultiAxisMotifPrimitive,
  createPetalLensPrimitive,
  createPolygonPrimitive,
  createRotationalArrayPrimitive,
  getAlignedRingSteps,
  mirrorPointX,
  PrimitiveOutput,
} from './primitives';
import {
  AnchorDot,
  evaluateQuadraticBezier,
  QuadraticSegment,
} from './vectorPaths';

export interface OrnamentLayerResult {
  readonly segments: readonly QuadraticSegment[];
  readonly accentAnchors: readonly AnchorDot[];
  readonly maxGeneration: 0 | 1 | 2;
}

function collectPrimitive(
  out: PrimitiveOutput,
  segments: QuadraticSegment[],
  anchors: AnchorDot[],
): void {
  for (const s of out.segments) {
    const len = Math.hypot(s.p1.x - s.p0.x, s.p1.y - s.p0.y);
    if (len < 1) continue;
    segments.push({
      id: s.id,
      role: 'ornament',
      p0: s.p0,
      control: s.control,
      p1: s.p1,
      chordLength: len,
    });
  }
  for (const d of out.dots) {
    anchors.push({
      id: d.id,
      role: 'ornament',
      x: d.x,
      y: d.y,
      radius: d.radius,
    });
  }
}

/**
 * Symmetry-Aware Layer 3 Intricate Filigree & Closed-Form Ornamentation:
 * Every ornament is either a closed bezel/halo/rosette or doubly anchored at both endpoints
 * so that ZERO loose ends or floating fragments are ever introduced.
 */
export function buildCompositionalOrnaments(
  baseSegments: readonly QuadraticSegment[],
  params: SigilDesignParameters,
  _hashBytes: Uint8Array,
  maxBranchParents = 2,
): OrnamentLayerResult {
  const segments: QuadraticSegment[] = [];
  const accentAnchors: AnchorDot[] = [];
  let maxGeneration: 0 | 1 | 2 = 1;

  const {
    symmetrySystem,
    symmetryFold,
    ornamentStrategy,
    layers,
    fibonacciCadence,
    branchGenerations,
    polygonSides,
    aspectX,
    aspectY,
    spiralSweepAngle,
    centerMode,
    hashSlots,
  } = params;

  const voidSafeMinR = centerMode === 'open-void' ? layers.r2 * 0.78 : layers.r2 * 0.35;
  const rOuter = layers.r0 * 0.96;

  // 1. Rotational-Chiral (Cn) & Radial-Dihedral (Dn) Closed-Form Filigree
  if (symmetrySystem === 'rotational-chiral' || symmetrySystem === 'radial-dihedral') {
    const fold = Math.max(3, symmetryFold);
    const dir = spiralSweepAngle >= 0 ? 1 : -1;
    const sector = (Math.PI * 2) / fold;

    if (ornamentStrategy === 'fractal-branches') {
      // Closed nested cusp tracery + lancet spandrel leaves anchored along primary radii
      const traceryR = Math.max(voidSafeMinR + 18, layers.r1 * 1.18);
      collectPrimitive(
        createCuspedCrownPrimitive({
          idPrefix: 'orn-rot-tracery',
          role: 'ornament',
          fold,
          outerRadius: rOuter * 0.98,
          cuspRadius: traceryR,
          rotation: -Math.PI / 2 + (symmetrySystem === 'rotational-chiral' ? dir * sector * 0.14 : 0),
          bowRatio: -0.16,
          includePeakDots: true,
        }),
        segments,
        accentAnchors,
      );
      if (branchGenerations === 2 && maxBranchParents >= 2) {
        // Second-tier inscribed spandrel petal lenses
        const leafR = (traceryR + rOuter * 0.95) * 0.5;
        const leafAngle = -Math.PI / 2 + sector * 0.5;
        const leaf = createPetalLensPrimitive({
          idPrefix: 'orn-rot-spandrel-tmpl',
          role: 'ornament',
          cx: Math.cos(leafAngle) * leafR,
          cy: Math.sin(leafAngle) * leafR,
          length: Math.max(24, (rOuter * 0.95 - traceryR) * 0.85),
          width: 9,
          angle: leafAngle,
          includeTipDots: true,
        });
        collectPrimitive(
          createRotationalArrayPrimitive({
            idPrefix: 'orn-rot-spandrel',
            role: 'ornament',
            fold,
            baseSegments: leaf.segments.map((s) => ({ p0: s.p0, control: s.control, p1: s.p1 })),
            baseDots: leaf.dots.map((d) => ({ x: d.x, y: d.y, radius: d.radius })),
          }),
          segments,
          accentAnchors,
        );
        maxGeneration = 2;
      }
    } else if (ornamentStrategy === 'fibonacci-notches') {
      // Closed astrolabe degree ring + seated cuneiform diamond bezels at every fold vertex
      const bezelR = layers.r0 * 1.015;
      collectPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 'orn-rot-astrolabe-rail',
          role: 'ornament',
          radius: bezelR,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: getAlignedRingSteps(fold),
        }),
        segments,
        accentAnchors,
      );
      const bezel = createClosedDiamondLozengePrimitive({
        idPrefix: 'orn-rot-bezel-tmpl',
        role: 'ornament',
        cx: 0,
        cy: -bezelR,
        length: 22,
        width: 12,
        angle: -Math.PI / 2,
        bow: 0.06,
      });
      collectPrimitive(
        createRotationalArrayPrimitive({
          idPrefix: 'orn-rot-bezels',
          role: 'ornament',
          fold,
          baseSegments: bezel.segments.map((s) => ({ p0: s.p0, control: s.control, p1: s.p1 })),
          baseDots: bezel.dots.map((d) => ({ x: d.x, y: d.y, radius: d.radius })),
          baseAngleOffset: symmetrySystem === 'rotational-chiral' ? dir * sector * 0.25 : 0,
        }),
        segments,
        accentAnchors,
      );
    } else if (ornamentStrategy === 'golden-echo-arcs') {
      // Parallel inner/outer harmonic rails + anchored diagonal filigree lattice
      const echoR = layers.r0 * 1.025;
      collectPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 'orn-rot-echo-outer',
          role: 'ornament',
          radius: echoR,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: getAlignedRingSteps(fold),
        }),
        segments,
        accentAnchors,
      );
      collectPrimitive(
        createPolygonPrimitive({
          idPrefix: 'orn-rot-echo-poly',
          role: 'ornament',
          sides: fold,
          radius: echoR,
          rotation: -Math.PI / 2 + (symmetrySystem === 'rotational-chiral' ? dir * sector * 0.2 : sector * 0.5),
          edgeBow: -0.14,
          includeVertexDots: true,
        }),
        segments,
        accentAnchors,
      );
    } else {
      // axial-jewels: Closed lotus-bud clasps + closed harmonic rails anchoring filigree ribs
      const jewelR = layers.r0 * 0.995;
      const innerRibR = Math.max(voidSafeMinR + 10, layers.r1 * 0.96);
      const alignedSteps = getAlignedRingSteps(fold);
      collectPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 'orn-rot-jewel-outer-rail',
          role: 'ornament',
          radius: jewelR,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: alignedSteps,
        }),
        segments,
        accentAnchors,
      );
      collectPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 'orn-rot-jewel-inner-rail',
          role: 'ornament',
          radius: innerRibR,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: alignedSteps,
        }),
        segments,
        accentAnchors,
      );
      const clasp = createClosedDiamondLozengePrimitive({
        idPrefix: 'orn-rot-clasp-tmpl',
        role: 'ornament',
        cx: 0,
        cy: -jewelR,
        length: 24,
        width: 14,
        bow: 0.16,
      });
      collectPrimitive(
        createRotationalArrayPrimitive({
          idPrefix: 'orn-rot-clasps',
          role: 'ornament',
          fold,
          baseSegments: clasp.segments.map((s) => ({ p0: s.p0, control: s.control, p1: s.p1 })),
          baseDots: clasp.dots.map((d) => ({ x: d.x, y: d.y, radius: d.radius })),
        }),
        segments,
        accentAnchors,
      );
      collectPrimitive(
        createAnchoredButtressRibsPrimitive({
          idPrefix: 'orn-rot-filigree-ribs',
          role: 'ornament',
          fold,
          innerRadius: innerRibR,
          outerRadius: jewelR,
          twistAngle: symmetrySystem === 'rotational-chiral' ? dir * sector * 0.5 : 0,
          bowRatio: symmetrySystem === 'rotational-chiral' ? 0.16 * dir : 0.14,
          mirrorPair: symmetrySystem === 'radial-dihedral',
        }),
        segments,
        accentAnchors,
      );
    }

    // Ensure radial-dihedral mirror invariance across X=0
    if (symmetrySystem === 'radial-dihedral') {
      const extraSegments: QuadraticSegment[] = [];
      const seenSeg = new Set(
        segments.map(
          (s) =>
            `${Math.round(s.p0.x * 4)}:${Math.round(s.p0.y * 4)}|${Math.round(s.p1.x * 4)}:${Math.round(s.p1.y * 4)}`,
        ),
      );
      for (const s of segments) {
        const mp0 = mirrorPointX(s.p0);
        const mp1 = mirrorPointX(s.p1);
        const k1 = `${Math.round(mp0.x * 4)}:${Math.round(mp0.y * 4)}|${Math.round(mp1.x * 4)}:${Math.round(mp1.y * 4)}`;
        const k2 = `${Math.round(mp1.x * 4)}:${Math.round(mp1.y * 4)}|${Math.round(mp0.x * 4)}:${Math.round(mp0.y * 4)}`;
        if (!seenSeg.has(k1) && !seenSeg.has(k2)) {
          seenSeg.add(k1);
          extraSegments.push({
            id: `${s.id}-mx`,
            role: 'ornament',
            p0: mp0,
            control: mirrorPointX(s.control),
            p1: mp1,
            chordLength: s.chordLength,
          });
        }
      }
      segments.push(...extraSegments);
    }

    return { segments, accentAnchors, maxGeneration };
  }

  // 2. Multi-Axis (D2) 4-Quadrant Closed Filigree
  if (symmetrySystem === 'multi-axis') {
    const cornerDistX = rOuter * 0.68 * aspectX;
    const cornerDistY = rOuter * 0.68 * aspectY;

    if (ornamentStrategy === 'fractal-branches') {
      // Closed 4-quadrant gothic spandrel arches + corner lancet bezels
      collectPrimitive(
        createMultiAxisMotifPrimitive({
          idPrefix: 'orn-d2-tracery-a',
          role: 'ornament',
          p0: { x: 0, y: -rOuter * 0.96 * aspectY },
          control: { x: -cornerDistX * 0.55, y: -rOuter * 0.96 * aspectY },
          p1: { x: -cornerDistX, y: -cornerDistY },
          includeDots: true,
        }),
        segments,
        accentAnchors,
      );
      collectPrimitive(
        createMultiAxisMotifPrimitive({
          idPrefix: 'orn-d2-tracery-b',
          role: 'ornament',
          p0: { x: -cornerDistX, y: -cornerDistY },
          control: { x: -rOuter * 0.94 * aspectX, y: -cornerDistY * 0.55 },
          p1: { x: -rOuter * 0.94 * aspectX, y: 0 },
          includeDots: false,
        }),
        segments,
        accentAnchors,
      );
      if (branchGenerations === 2) {
        const cornerLens = createPetalLensPrimitive({
          idPrefix: 'orn-d2-corner-leaf',
          role: 'ornament',
          cx: -cornerDistX * 0.86,
          cy: -cornerDistY * 0.86,
          length: 30,
          width: 9,
          angle: -Math.PI * 0.75,
        });
        for (const s of cornerLens.segments) {
          collectPrimitive(
            createMultiAxisMotifPrimitive({
              idPrefix: `orn-d2-leaf-${s.id}`,
              role: 'ornament',
              p0: s.p0,
              control: s.control,
              p1: s.p1,
            }),
            segments,
            accentAnchors,
          );
        }
        maxGeneration = 2;
      }
    } else if (ornamentStrategy === 'fibonacci-notches') {
      // 4-axis astrolabe cardinal clasps + closed inner harmonic octagram rail
      collectPrimitive(
        createPolygonPrimitive({
          idPrefix: 'orn-d2-notch-oct',
          role: 'ornament',
          sides: 8,
          radius: layers.r0 * 1.02,
          aspectX,
          aspectY,
          edgeBow: -0.1,
          includeVertexDots: true,
        }),
        segments,
        accentAnchors,
      );
      const cardinalR = layers.r0 * 0.98;
      for (const ang of [-Math.PI / 2, 0, Math.PI / 2, Math.PI]) {
        collectPrimitive(
          createClosedDiamondLozengePrimitive({
            idPrefix: `orn-d2-bezel-${Math.round(ang * 10)}`,
            role: 'ornament',
            cx: Math.cos(ang) * cardinalR * aspectX,
            cy: Math.sin(ang) * cardinalR * aspectY,
            length: 22,
            width: 12,
            angle: ang,
          }),
          segments,
          accentAnchors,
        );
      }
    } else if (ornamentStrategy === 'golden-echo-arcs') {
      // Closed double-rail diamond + inner harmonic bevel
      collectPrimitive(
        createPolygonPrimitive({
          idPrefix: 'orn-d2-echo-outer',
          role: 'ornament',
          sides: 4,
          radius: layers.r0 * 1.04,
          aspectX,
          aspectY,
          edgeBow: 0.14,
        }),
        segments,
        accentAnchors,
      );
      collectPrimitive(
        createPolygonPrimitive({
          idPrefix: 'orn-d2-echo-inner',
          role: 'ornament',
          sides: 4,
          radius: Math.max(voidSafeMinR + 12, layers.r1 * 0.94),
          rotation: -Math.PI / 4,
          edgeBow: -0.12,
        }),
        segments,
        accentAnchors,
      );
    } else {
      // axial-jewels: Closed cardinal rosettes + quadrant diamond clasps
      const jewel = createClosedDiamondLozengePrimitive({
        idPrefix: 'orn-d2-qjewel-tmpl',
        role: 'ornament',
        cx: -cornerDistX * 0.9,
        cy: -cornerDistY * 0.9,
        length: 26,
        width: 14,
        angle: -Math.PI * 0.75,
        bow: 0.12,
      });
      for (const s of jewel.segments) {
        collectPrimitive(
          createMultiAxisMotifPrimitive({
            idPrefix: `orn-d2-qj-${s.id}`,
            role: 'ornament',
            p0: s.p0,
            control: s.control,
            p1: s.p1,
          }),
          segments,
          accentAnchors,
        );
      }
      collectPrimitive(
        createCuspedCrownPrimitive({
          idPrefix: 'orn-d2-cusp-collar',
          role: 'ornament',
          fold: 4,
          outerRadius: layers.r0 * 1.01,
          cuspRadius: layers.r1 * 1.16,
          bowRatio: -0.12,
        }),
        segments,
        accentAnchors,
      );
    }

    return { segments, accentAnchors, maxGeneration };
  }

  // 3. Bilateral-Vertical (D1) Closed Architectural Filigree
  switch (ornamentStrategy) {
    case 'fractal-branches': {
      // Closed Gothic/Mesopotamian spandrel tracery petals anchored onto primary curve golden points
      const leftCandidates = baseSegments.filter(
        (s) =>
          s.role === 'primary' &&
          s.p0.x < -12 &&
          s.p1.x < -12 &&
          s.chordLength >= 40,
      );
      const picks = leftCandidates.slice(0, Math.min(maxBranchParents, leftCandidates.length));
      for (let i = 0; i < picks.length; i++) {
        const seg = picks[i];
        const pt = evaluateQuadraticBezier(seg, i % 2 === 0 ? 0.382 : 0.618);
        const dist = Math.hypot(pt.x, pt.y);
        if (dist < voidSafeMinR + 12) continue;
        const ang = Math.atan2(pt.y, pt.x);
        const petalLen = Math.max(24, Math.min(44, seg.chordLength * 0.38));
        const leftLeaf = createPetalLensPrimitive({
          idPrefix: `orn-bil-leaf-${i}-L`,
          role: 'ornament',
          cx: pt.x,
          cy: pt.y,
          length: petalLen,
          width: petalLen * 0.28,
          angle: ang + Math.PI * 0.16,
          includeTipDots: true,
        });
        const rightLeaf = createPetalLensPrimitive({
          idPrefix: `orn-bil-leaf-${i}-R`,
          role: 'ornament',
          cx: -pt.x,
          cy: pt.y,
          length: petalLen,
          width: petalLen * 0.28,
          angle: Math.PI - (ang + Math.PI * 0.16),
          includeTipDots: true,
        });
        collectPrimitive(leftLeaf, segments, accentAnchors);
        collectPrimitive(rightLeaf, segments, accentAnchors);
      }
      // Also frame the outer sanctuary with a delicate continuous cusped lace ring
      collectPrimitive(
        createCuspedCrownPrimitive({
          idPrefix: 'orn-bil-tracery-crown',
          role: 'ornament',
          fold: Math.max(6, polygonSides * 2),
          outerRadius: rOuter * 1.02,
          cuspRadius: rOuter * 0.9,
          bowRatio: -0.14,
          includePeakDots: true,
        }),
        segments,
        accentAnchors,
      );
      maxGeneration = branchGenerations === 2 ? 2 : 1;
      break;
    }

    case 'fibonacci-notches': {
      // Closed astrolabe seal rail + Fibonacci-cadence closed diamond bezels seated around it
      const railR = layers.r0 * 1.015;
      const count = fibonacciCadence === 8 ? 8 : fibonacciCadence === 5 ? 6 : 4;
      collectPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 'orn-bil-astro-rail',
          role: 'ornament',
          radius: railR,
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: getAlignedRingSteps(count),
        }),
        segments,
        accentAnchors,
      );
      const bezel = createClosedDiamondLozengePrimitive({
        idPrefix: 'orn-bil-bezel-tmpl',
        role: 'ornament',
        cx: 0,
        cy: -railR,
        length: 22,
        width: 11,
        bow: 0.06,
      });
      collectPrimitive(
        createRotationalArrayPrimitive({
          idPrefix: 'orn-bil-bezels',
          role: 'ornament',
          fold: count,
          baseSegments: bezel.segments.map((s) => ({ p0: s.p0, control: s.control, p1: s.p1 })),
          baseDots: bezel.dots.map((d) => ({ x: d.x, y: d.y, radius: d.radius })),
        }),
        segments,
        accentAnchors,
      );
      break;
    }

    case 'golden-echo-arcs': {
      // Complete inner/outer golden echo frame + vertical zenith/nadir closed finials
      const echoSides = Math.max(4, polygonSides);
      collectPrimitive(
        createPolygonPrimitive({
          idPrefix: 'orn-bil-echo-outer',
          role: 'ornament',
          sides: echoSides,
          radius: layers.r0 * 1.04,
          aspectX,
          aspectY,
          edgeBow: 0.14 + 0.08 * hashSlots[13],
          includeVertexDots: true,
        }),
        segments,
        accentAnchors,
      );
      if (centerMode !== 'open-void') {
        collectPrimitive(
          createPolygonPrimitive({
            idPrefix: 'orn-bil-echo-inner',
            role: 'ornament',
            sides: echoSides,
            radius: layers.r1 * 0.72,
            rotation: -Math.PI / 2 + Math.PI / echoSides,
            edgeBow: -0.1,
          }),
          segments,
          accentAnchors,
        );
      }
      break;
    }

    case 'axial-jewels': {
      // Closed zenith & nadir crown finials + lateral winged lozenge clasps
      const jewelR = layers.r0 * 0.99;
      collectPrimitive(
        createClosedDiamondLozengePrimitive({
          idPrefix: 'orn-bil-zenith-jewel',
          role: 'ornament',
          cx: 0,
          cy: -jewelR,
          length: 26,
          width: 14,
          bow: 0.14,
        }),
        segments,
        accentAnchors,
      );
      collectPrimitive(
        createClosedDiamondLozengePrimitive({
          idPrefix: 'orn-bil-nadir-jewel',
          role: 'ornament',
          cx: 0,
          cy: jewelR,
          length: 26,
          width: 14,
          bow: 0.14,
        }),
        segments,
        accentAnchors,
      );
      for (const side of [-1, 1]) {
        collectPrimitive(
          createPetalLensPrimitive({
            idPrefix: `orn-bil-flank-jewel-${side < 0 ? 'L' : 'R'}`,
            role: 'ornament',
            cx: side * jewelR * 0.92 * aspectX,
            cy: 0,
            length: 28,
            width: 9,
            angle: side < 0 ? Math.PI : 0,
            includeTipDots: true,
          }),
          segments,
          accentAnchors,
        );
      }
      collectPrimitive(
        createConcentricArcPrimitive({
          idPrefix: 'orn-bil-collar',
          role: 'ornament',
          radius: Math.max(voidSafeMinR + 16, layers.r1 * 1.18),
          startAngle: -Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          steps: getAlignedRingSteps(Math.max(4, polygonSides)),
        }),
        segments,
        accentAnchors,
      );
      break;
    }
  }

  // Deduplicate & mirror ornament accent dots cleanly across X=0
  const mirroredDots: AnchorDot[] = [];
  const seen = new Set<string>();
  for (const d of accentAnchors) {
    const k = `${Math.round(d.x * 10)}:${Math.round(d.y * 10)}`;
    if (!seen.has(k)) {
      seen.add(k);
      mirroredDots.push(d);
    }
    if (Math.abs(d.x) > 0.5) {
      const m = mirrorPointX(d);
      const mk = `${Math.round(m.x * 10)}:${Math.round(m.y * 10)}`;
      if (!seen.has(mk)) {
        seen.add(mk);
        mirroredDots.push({ id: `${d.id}-M`, role: 'ornament', x: m.x, y: m.y, radius: d.radius });
      }
    }
  }

  return {
    segments,
    accentAnchors: mirroredDots,
    maxGeneration,
  };
}
