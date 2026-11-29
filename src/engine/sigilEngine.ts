import {
  ArchitecturalFamily,
  CenterTreatment,
  deriveSigilDesignParameters,
  OrnamentStrategy,
  SigilDesignParameters,
} from './designParameters';
import { computeEulerCoordinates, EulerCoordinate } from './euler';
import { applyFibonacciRadialGrowth, FibonacciPoint } from './fibonacci';
import { buildCompositionalOrnaments } from './fractal';
import { computeGoldenLayers, GoldenLayers } from './goldenRatio';
import { deriveDeterministicIdentity } from './hash';
import { NormalizedNameError, NormalizedNameSuccess, normalizeName } from './normalize';
import { applyOrganicClosure, OrganicClosureResult } from './organicClosure';
import { GeometricQualityReport, validateSigilQuality } from './qualityValidator';
import { RefinedGeometry, refineSigilGeometry } from './refinement';
import { buildSigilSvgString } from './sigilSvg';
import {
  areCompositionsTooSimilar,
  extractStructuralSignature,
  StructuralSignature,
} from './structuralSimilarity';
import { buildArchitecturalComposition } from './vectorPaths';

export const ENGINE_BASE_RADIUS = 240;

const FAMILY_LABELS: Record<ArchitecturalFamily, string> = {
  nested: 'Nested Polygonal Seal',
  radial: 'Radial Sacred Star',
  interlocking: 'Interlocking Braided Frame',
  branching: 'Botanical Tree Architecture',
  angular: 'Angular Ziggurat Crown',
  organic: 'Sculptural Crescent Contour',
  hybrid: 'Hybrid Sanctuary Synthesis',
};

const CENTER_LABELS: Record<CenterTreatment, string> = {
  'open-void': 'Open Negative-Space Sanctuary',
  'nested-polygon': 'Inscribed Counter-Polygon',
  'converging-apex': 'Converging Chevron Apex',
  'dual-crescent': 'Opposing Crescent Chamber',
  'occupied-star': 'Radiant Focal Rosette',
  'cross-lattice': 'Euler-Fibonacci Harmonic Lattice',
};

const ORNAMENT_LABELS: Record<OrnamentStrategy, string> = {
  'fractal-branches': 'Tangent Fractal Branches',
  'fibonacci-notches': 'Fibonacci Orbital Notches',
  'golden-echo-arcs': 'Golden Ratio Echo Arcs',
  'axial-jewels': 'Celestial Jewel Cadence',
};

export interface FiveSystemBreakdown {
  readonly euler: {
    readonly alphaDegrees: number;
    readonly meanAngleDegrees: number;
    readonly resultantMagnitude: number;
    readonly pointCount: number;
    readonly summary: string;
  };
  readonly fibonacci: {
    readonly minFibonacci: number;
    readonly maxFibonacci: number;
    readonly cadence: 3 | 5 | 8;
    readonly summary: string;
  };
  readonly goldenRatio: {
    readonly layers: GoldenLayers;
    readonly summary: string;
  };
  readonly vectorGeometry: {
    readonly familyLabel: string;
    readonly centerLabel: string;
    readonly primaryCount: number;
    readonly secondaryCount: number;
    readonly summary: string;
  };
  readonly fractal: {
    readonly ornamentLabel: string;
    readonly segmentCount: number;
    readonly maxGeneration: number;
    readonly summary: string;
  };
}

export interface KudurSigil {
  readonly rawInput: string;
  readonly normalizedName: string;
  readonly words: readonly string[];
  readonly letterCount: number;
  readonly sigilCode: string;
  readonly algorithmVersion: string;
  readonly hashHex: string;
  readonly alphaRadians: number;
  readonly designParameters: SigilDesignParameters;
  readonly closure: OrganicClosureResult;
  readonly geometry: RefinedGeometry;
  readonly quality: GeometricQualityReport;
  readonly structuralSignature: StructuralSignature;
  readonly svgClean: string;
  readonly svgWithConstruction: string;
  readonly breakdown: FiveSystemBreakdown;
}

export type SigilGenerationResult =
  | { readonly ok: true; readonly sigil: KudurSigil }
  | { readonly ok: false; readonly error: NormalizedNameError };

function assembleAndRefine(
  params: SigilDesignParameters,
  eulerCoords: readonly EulerCoordinate[],
  fibPoints: readonly FibonacciPoint[],
  hashBytes: Uint8Array,
  maxBranchParents: number,
) {
  const architectural = buildArchitecturalComposition(params, eulerCoords, fibPoints, hashBytes);
  const closure = applyOrganicClosure(architectural.segments, params, hashBytes);
  const unifiedBase = [...closure.prunedBaseSegments, ...closure.closureSegments];
  const ornament = buildCompositionalOrnaments(
    unifiedBase,
    params,
    hashBytes,
    maxBranchParents,
  );
  const geometry = refineSigilGeometry(
    unifiedBase,
    [...ornament.segments, ...closure.enclosureSegments],
    architectural.anchors,
    [...ornament.accentAnchors, ...closure.accentDots],
    architectural.guides,
    params.symmetrySystem,
  );
  const quality = validateSigilQuality(geometry, params.symmetrySystem, params.symmetryFold);
  const structuralSignature = extractStructuralSignature(geometry, params);
  return { architectural, closure, ornament, geometry, quality, structuralSignature };
}

async function buildAttemptZeroSignatureForComparison(
  rawNormalized: string,
  layers: GoldenLayers,
): Promise<StructuralSignature | null> {
  const norm = normalizeName(rawNormalized);
  if (!norm.valid) return null;
  const id = await deriveDeterministicIdentity(norm.normalized);
  const euler = computeEulerCoordinates(norm.letters, id.alpha);
  const fib = applyFibonacciRadialGrowth(euler, layers.r0);
  const params = deriveSigilDesignParameters(norm, euler, fib, layers, id.hashBytes, 0);
  const built = assembleAndRefine(params, euler, fib, id.hashBytes, 2);
  return built.structuralSignature;
}

async function collectBaselineComparisonSignatures(
  normalizedResult: NormalizedNameSuccess,
  layers: GoldenLayers,
): Promise<StructuralSignature[]> {
  const comparisons: StructuralSignature[] = [];
  const compact = normalizedResult.normalized;

  // 1. Anagram / reversal baseline: if reversed name is lexicographically smaller,
  //    ensure this name never converges to a similar geometry as its mirror permutation.
  const reversed = Array.from(compact).reverse().join('');
  if (reversed !== compact && reversed < compact) {
    const revSig = await buildAttemptZeroSignatureForComparison(reversed, layers);
    if (revSig) comparisons.push(revSig);
  }

  // 2. Prefix root baseline (for longer or multi-word names >= 6 letters):
  //    ensure extended names diverge structurally from their root prefix.
  if (normalizedResult.letters.length >= 6) {
    const prefixRoot = normalizedResult.words[0].slice(0, 4);
    if (prefixRoot.length >= 3 && prefixRoot !== compact) {
      const rootSig = await buildAttemptZeroSignatureForComparison(prefixRoot, layers);
      if (rootSig) comparisons.push(rootSig);
    }
  }

  return comparisons;
}

/**
 * Generates one definitive, geometrically validated KUDUR personal sigil from a name.
 * Combines SHA-256, Euler's formula, Fibonacci sequences, Golden Ratio proportions,
 * Quadratic Bézier architecture across bilateral, multi-axis, radial, and rotational symmetry systems,
 * and deterministic structural similarity resolution.
 */
export async function generateKudurSigil(rawInput: string): Promise<SigilGenerationResult> {
  const normalizedResult = normalizeName(rawInput);
  if (!normalizedResult.valid) {
    return { ok: false, error: normalizedResult };
  }

  const identity = await deriveDeterministicIdentity(normalizedResult.normalized);
  const layers = computeGoldenLayers(ENGINE_BASE_RADIUS);

  const eulerCoords = computeEulerCoordinates(normalizedResult.letters, identity.alpha);
  const fibPoints = applyFibonacciRadialGrowth(eulerCoords, layers.r0);

  const baselineComparisons = await collectBaselineComparisonSignatures(normalizedResult, layers);

  let chosenParams = deriveSigilDesignParameters(
    normalizedResult,
    eulerCoords,
    fibPoints,
    layers,
    identity.hashBytes,
    0,
  );
  let built = assembleAndRefine(chosenParams, eulerCoords, fibPoints, identity.hashBytes, 2);

  // Structural Similarity & Quality Gate Loop:
  // If attempt 0 collides structurally with its anagram/prefix baseline or fails quality,
  // deterministically step through alternative symmetry/family compositions derived from the name's identity.
  for (let attempt = 1; attempt <= 5; attempt++) {
    const tooSimilar = baselineComparisons.some((base) =>
      areCompositionsTooSimilar(built.structuralSignature, base),
    );
    if (built.quality.passed && !tooSimilar) {
      break;
    }
    const candidateParams = deriveSigilDesignParameters(
      normalizedResult,
      eulerCoords,
      fibPoints,
      layers,
      identity.hashBytes,
      attempt,
    );
    const candidateBuilt = assembleAndRefine(
      candidateParams,
      eulerCoords,
      fibPoints,
      identity.hashBytes,
      2,
    );
    const candidateSimilar = baselineComparisons.some((base) =>
      areCompositionsTooSimilar(candidateBuilt.structuralSignature, base),
    );
    if (candidateBuilt.quality.passed && (!candidateSimilar || !built.quality.passed)) {
      chosenParams = candidateParams;
      built = candidateBuilt;
      if (!candidateSimilar) break;
    }
  }

  // Final density restraint pass if any geometric quality metric still failed
  if (!built.quality.passed) {
    chosenParams = {
      ...chosenParams,
      interiorLayers: 1,
      branchGenerations: 1,
      openContour: true,
    };
    const refinedPass = assembleAndRefine(
      chosenParams,
      eulerCoords,
      fibPoints,
      identity.hashBytes,
      1,
    );
    if (refinedPass.quality.passed || refinedPass.quality.issues.length < built.quality.issues.length) {
      built = refinedPass;
    }
  }

  const { closure, ornament, geometry, quality, structuralSignature } = built;

  const svgClean = buildSigilSvgString(geometry, {
    includeConstruction: false,
    includeGlow: true,
    normalizedName: normalizedResult.normalized,
    sigilCode: identity.sigilCode,
  });
  const svgWithConstruction = buildSigilSvgString(geometry, {
    includeConstruction: true,
    includeGlow: true,
    normalizedName: normalizedResult.normalized,
    sigilCode: identity.sigilCode,
  });

  const fibValues = fibPoints.map((p) => p.fibonacciValue);
  const minFib = Math.min(...fibValues);
  const maxFib = Math.max(...fibValues);
  const alphaDeg = Math.round(((identity.alpha * 180) / Math.PI) * 10) / 10;

  const primaryCount = geometry.paths.filter((p) => p.role === 'primary').length;
  const secondaryCount = geometry.paths.filter((p) => p.role === 'secondary').length;

  const familyLabel = FAMILY_LABELS[chosenParams.family];
  const centerLabel = CENTER_LABELS[chosenParams.centerMode];
  const ornamentLabel = ORNAMENT_LABELS[chosenParams.ornamentStrategy];

  const breakdown: FiveSystemBreakdown = {
    euler: {
      alphaDegrees: alphaDeg,
      meanAngleDegrees: chosenParams.eulerMeanAngleDeg,
      resultantMagnitude: Math.round(chosenParams.eulerResultantMagnitude * 100) / 100,
      pointCount: fibPoints.length,
      summary: `${fibPoints.length} letter vector${fibPoints.length === 1 ? '' : 's'} at α = ${alphaDeg}° governing proportion and fold.`,
    },
    fibonacci: {
      minFibonacci: minFib,
      maxFibonacci: maxFib,
      cadence: chosenParams.fibonacciCadence,
      summary: `Fibonacci values ${minFib} to ${maxFib} setting ${chosenParams.fibonacciCadence}-point harmonic cadence.`,
    },
    goldenRatio: {
      layers: geometry.guides.radii,
      summary: `Three φ-scaled shells structuring outer frame, inner chamber, and negative space.`,
    },
    vectorGeometry: {
      familyLabel,
      centerLabel,
      primaryCount,
      secondaryCount,
      summary: `${familyLabel} · ${centerLabel} (${chosenParams.symmetrySystem}).`,
    },
    fractal: {
      ornamentLabel,
      segmentCount: ornament.segments.length,
      maxGeneration: ornament.maxGeneration,
      summary: `${ornamentLabel} across ${ornament.segments.length} refined stroke${ornament.segments.length === 1 ? '' : 's'}.`,
    },
  };

  return {
    ok: true,
    sigil: {
      rawInput,
      normalizedName: normalizedResult.normalized,
      words: normalizedResult.words,
      letterCount: normalizedResult.letters.length,
      sigilCode: identity.sigilCode,
      algorithmVersion: identity.algorithmVersion,
      hashHex: identity.hashHex,
      alphaRadians: identity.alpha,
      designParameters: chosenParams,
      closure,
      geometry,
      quality,
      structuralSignature,
      svgClean,
      svgWithConstruction,
      breakdown,
    },
  };
}
