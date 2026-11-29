import type { EulerCoordinate } from './euler';
import type { FibonacciPoint } from './fibonacci';
import { GoldenLayers, PHI } from './goldenRatio';
import { hashUnitFloat } from './hash';
import type { NormalizedNameSuccess } from './normalize';

export type SymmetrySystem =
  | 'bilateral-vertical'
  | 'radial-dihedral'
  | 'rotational-chiral'
  | 'multi-axis';

export type ArchitecturalFamily =
  | 'nested'
  | 'radial'
  | 'interlocking'
  | 'branching'
  | 'angular'
  | 'organic'
  | 'hybrid';

export type CenterTreatment =
  | 'open-void'
  | 'nested-polygon'
  | 'converging-apex'
  | 'dual-crescent'
  | 'occupied-star'
  | 'cross-lattice';

export type OrnamentStrategy =
  | 'fractal-branches'
  | 'fibonacci-notches'
  | 'golden-echo-arcs'
  | 'axial-jewels';

export interface NameStructuralProfile {
  readonly vowelRatio: number;
  readonly consonantClusterMax: number;
  readonly adjacentRepeats: number;
  readonly repetitionRatio: number;
  readonly palindromeScore: number;
  readonly directionalMomentum: number; // [-1, +1] rising vs falling letter order
  readonly turnVolatility: number;      // [0, 1] jaggedness of letter transitions
  readonly vowelAlternation: number;    // [0, 1] how often vowel/consonant switches
}

export interface SigilDesignParameters {
  readonly symmetrySystem: SymmetrySystem;
  readonly family: ArchitecturalFamily;
  readonly secondaryFamily: ArchitecturalFamily;
  readonly centerMode: CenterTreatment;
  readonly ornamentStrategy: OrnamentStrategy;
  readonly frameVariant: 0 | 1 | 2;
  readonly centerVariant: 0 | 1 | 2;
  readonly layers: GoldenLayers;
  readonly symmetryFold: 1 | 2 | 3 | 4 | 5 | 6 | 8;
  readonly polygonSides: 3 | 4 | 5 | 6 | 8;
  readonly starStep: 2 | 3;
  readonly aspectX: number;
  readonly aspectY: number;
  readonly edgeCurvature: number;
  readonly openContour: boolean;
  readonly crescentOrientation: 'up' | 'down' | 'opposing-vertical' | 'opposing-horizontal';
  readonly loopWaistPinch: number;
  readonly spiralSweepAngle: number; // positive clockwise, negative counter-clockwise
  readonly branchGenerations: 1 | 2;
  readonly branchSpreadAngle: number;
  readonly interiorLayers: 1 | 2 | 3;
  readonly fibonacciCadence: 3 | 5 | 8;
  readonly eulerResultantMagnitude: number;
  readonly eulerMeanAngleDeg: number;
  readonly profile: NameStructuralProfile;
  readonly wordCount: number;
  readonly letterCount: number;
  readonly hashSlots: readonly number[];
  readonly attemptIndex: number;
}

const SYMMETRY_SYSTEMS: readonly SymmetrySystem[] = [
  'bilateral-vertical',
  'radial-dihedral',
  'rotational-chiral',
  'multi-axis',
];

const FAMILIES: readonly ArchitecturalFamily[] = [
  'nested',
  'radial',
  'interlocking',
  'branching',
  'angular',
  'organic',
  'hybrid',
];

const CENTER_MODES: readonly CenterTreatment[] = [
  'open-void',
  'nested-polygon',
  'converging-apex',
  'dual-crescent',
  'occupied-star',
  'cross-lattice',
];

const ORNAMENT_STRATEGIES: readonly OrnamentStrategy[] = [
  'fractal-branches',
  'fibonacci-notches',
  'golden-echo-arcs',
  'axial-jewels',
];

const VOWELS = new Set(['A', 'E', 'I', 'O', 'U', 'Y']);

export function analyzeNameStructure(normalized: NormalizedNameSuccess): NameStructuralProfile {
  const letters = normalized.letters;
  const n = Math.max(1, letters.length);
  const uniqueChars = new Set<string>();

  let vowelCount = 0;
  let currentCluster = 0;
  let consonantClusterMax = 0;
  let adjacentRepeats = 0;
  let alternations = 0;
  let signedTransitionSum = 0;
  let absTransitionSum = 0;

  for (let i = 0; i < n; i++) {
    const ch = letters[i].char;
    const isVowel = VOWELS.has(ch);
    uniqueChars.add(ch);
    if (isVowel) {
      vowelCount++;
      currentCluster = 0;
    } else {
      currentCluster++;
      if (currentCluster > consonantClusterMax) consonantClusterMax = currentCluster;
    }

    if (i > 0) {
      const prev = letters[i - 1];
      if (prev.char === ch) adjacentRepeats++;
      if (VOWELS.has(prev.char) !== isVowel) alternations++;
      const diff = letters[i].alphabetValue - prev.alphabetValue;
      // Weight later transitions subtly so anagrams diverge cleanly
      const weight = 0.7 + (i / n) * 0.6;
      signedTransitionSum += diff * weight;
      absTransitionSum += Math.abs(diff);
    }
  }

  let palMatches = 0;
  const half = Math.floor(n / 2);
  for (let i = 0; i < half; i++) {
    if (letters[i].char === letters[n - 1 - i].char) palMatches++;
  }
  const palindromeScore = half > 0 ? palMatches / half : 1;

  const denom = Math.max(1, n - 1) * 25;
  const directionalMomentum = Math.max(-1, Math.min(1, signedTransitionSum / denom));
  const turnVolatility = Math.min(1, absTransitionSum / (Math.max(1, n - 1) * 16));
  const vowelAlternation = n > 1 ? alternations / (n - 1) : 0.5;
  const repetitionRatio = 1 - uniqueChars.size / n;

  return {
    vowelRatio: vowelCount / n,
    consonantClusterMax,
    adjacentRepeats,
    repetitionRatio,
    palindromeScore,
    directionalMomentum,
    turnVolatility,
    vowelAlternation,
  };
}

/**
 * Name Identity & Symmetry Engine:
 * Combines letter sequence invariants (order momentum, consonant clusters, repetition,
 * vowel cadence, palindrome symmetry) with Euler resultant, Fibonacci progression,
 * Golden Ratio proportions, and SHA-256 determinism.
 * Supports deterministic `attemptIndex > 0` for structural collision avoidance.
 */
export function deriveSigilDesignParameters(
  normalized: NormalizedNameSuccess,
  eulerCoords: readonly EulerCoordinate[],
  fibPoints: readonly FibonacciPoint[],
  layers: GoldenLayers,
  hashBytes: Uint8Array,
  attemptIndex = 0,
): SigilDesignParameters {
  const n = Math.max(1, eulerCoords.length);
  const profile = analyzeNameStructure(normalized);

  // 1. Euler vector resultant & angular dispersion
  let sumX = 0;
  let sumY = 0;
  for (const c of eulerCoords) {
    sumX += c.unitX;
    sumY += c.unitY;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  const eulerResultantMagnitude = Math.min(1, Math.hypot(meanX, meanY));
  const eulerMeanAngleDeg =
    Math.round((((Math.atan2(meanY, meanX) * 180) / Math.PI + 360) % 360) * 10) / 10;

  let fibSum = 0;
  for (let i = 0; i < n; i++) {
    fibSum += fibPoints[i]?.fibonacciValue ?? 1;
  }
  const fibMean = (fibSum / n - 1) / 20;

  const hashSlots: number[] = [];
  for (let i = 0; i < 16; i++) {
    hashSlots.push(hashUnitFloat(hashBytes, 4 + i * 2));
  }

  // Deterministic order-sensitive signature from actual letter values & indices
  let sequenceSignature = 0;
  for (let i = 0; i < n; i++) {
    const val = normalized.letters[i].alphabetValue;
    sequenceSignature += val * (i + 1) * 7 + (fibPoints[i]?.fibonacciValue ?? 1) * (i + 3);
  }
  const firstLetter = normalized.letters[0].alphabetValue;
  const lastLetter = normalized.letters[n - 1].alphabetValue;
  const orderDelta = lastLetter - firstLetter;

  // 2. Symmetry System Selection driven by name structure + attempt offset
  let preferredSymmetryIdx: number;
  if (
    profile.palindromeScore >= 0.6 ||
    (profile.adjacentRepeats >= 1 && n % 2 === 0 && Math.abs(profile.directionalMomentum) < 0.22)
  ) {
    preferredSymmetryIdx = 3; // multi-axis
  } else if (Math.abs(profile.directionalMomentum) >= 0.32 && profile.repetitionRatio < 0.25) {
    preferredSymmetryIdx = 2; // rotational-chiral (strongly ascending/descending letter progression)
  } else if (profile.repetitionRatio >= 0.28 || eulerResultantMagnitude < 0.28) {
    preferredSymmetryIdx = 1; // radial-dihedral (high letter recurrence or tight Euler equilibrium)
  } else if (
    profile.turnVolatility < 0.48 ||
    (profile.consonantClusterMax <= 2 && profile.vowelAlternation >= 0.55)
  ) {
    preferredSymmetryIdx = 0; // bilateral-vertical (crisp vocalic/consonant cadence)
  } else {
    preferredSymmetryIdx = (hashBytes[3] + sequenceSignature) % 4;
  }
  const symmetrySystem =
    SYMMETRY_SYSTEMS[(preferredSymmetryIdx + attemptIndex) % SYMMETRY_SYSTEMS.length];

  // 3. Architectural Family Selection influenced by vowel/consonant structure + sequence signature
  let familyBiasIdx = 0;
  if (symmetrySystem === 'rotational-chiral') {
    const chiralFamilies: readonly ArchitecturalFamily[] = ['radial', 'organic', 'interlocking', 'hybrid'];
    const idx =
      (Math.abs(orderDelta) + Math.round(profile.turnVolatility * 11) + hashBytes[4] + attemptIndex * 3) %
      chiralFamilies.length;
    familyBiasIdx = FAMILIES.indexOf(chiralFamilies[idx]);
  } else if (profile.consonantClusterMax >= 3 && profile.vowelRatio < 0.38) {
    const crispFamilies: readonly ArchitecturalFamily[] = ['angular', 'nested', 'radial', 'hybrid'];
    const idx = (sequenceSignature + hashBytes[5] + attemptIndex * 2) % crispFamilies.length;
    familyBiasIdx = FAMILIES.indexOf(crispFamilies[idx]);
  } else if (profile.vowelRatio >= 0.48) {
    const fluidFamilies: readonly ArchitecturalFamily[] = ['organic', 'interlocking', 'branching', 'hybrid'];
    const idx = (sequenceSignature + hashBytes[6] + attemptIndex * 2) % fluidFamilies.length;
    familyBiasIdx = FAMILIES.indexOf(fluidFamilies[idx]);
  } else {
    familyBiasIdx =
      (sequenceSignature + ((hashBytes[4] << 8) | hashBytes[5]) + attemptIndex * 3) %
      FAMILIES.length;
  }
  const family = FAMILIES[familyBiasIdx];
  const secondaryFamily =
    FAMILIES[(familyBiasIdx + 1 + ((hashBytes[18] + attemptIndex) % (FAMILIES.length - 1))) % FAMILIES.length];

  // 4. Center Treatment (6 distinct modes, strictly modulated by sequence & attempt)
  const centerSeed =
    (Math.abs(orderDelta) * 5 +
      Math.round(profile.repetitionRatio * 17) +
      ((hashBytes[6] << 8) | hashBytes[7]) +
      attemptIndex * 5) %
    CENTER_MODES.length;
  const centerMode = CENTER_MODES[centerSeed];

  // 5. Multi-variant construction indices so even same family+centerMode builds different geometry
  const frameVariant = ((firstLetter + Math.round(profile.vowelAlternation * 7) + hashBytes[12] + attemptIndex) % 3) as 0 | 1 | 2;
  const centerVariant = ((lastLetter + profile.consonantClusterMax + hashBytes[13] + attemptIndex * 2) % 3) as 0 | 1 | 2;

  // 6. Ornament Strategy
  const ornamentSeed =
    (sequenceSignature + ((hashBytes[8] << 8) | hashBytes[9]) + attemptIndex) %
    ORNAMENT_STRATEGIES.length;
  const ornamentStrategy = ORNAMENT_STRATEGIES[ornamentSeed];

  // 7. Symmetry Fold & Polygon Sides
  const radialFolds: readonly (3 | 4 | 5 | 6 | 8)[] = [3, 4, 5, 6, 8];
  const chiralFolds: readonly (3 | 4 | 5 | 6)[] = [3, 4, 5, 6];
  const polyChoices: readonly (3 | 4 | 5 | 6 | 8)[] = [3, 4, 5, 6, 8];
  const polygonSides =
    polyChoices[(firstLetter + lastLetter + ((hashBytes[10] << 8) | hashBytes[11]) + attemptIndex) % polyChoices.length];

  let symmetryFold: 1 | 2 | 3 | 4 | 5 | 6 | 8 = 1;
  if (symmetrySystem === 'rotational-chiral') {
    symmetryFold = chiralFolds[(n + Math.abs(orderDelta) + hashBytes[9] + attemptIndex) % chiralFolds.length];
  } else if (symmetrySystem === 'radial-dihedral') {
    symmetryFold = radialFolds[(n + profile.consonantClusterMax + hashBytes[9] + attemptIndex) % radialFolds.length];
  } else if (symmetrySystem === 'multi-axis') {
    symmetryFold = 2;
  } else {
    symmetryFold = 1;
  }

  // 8. Continuous Geometry Proportions driven by linguistic & mathematical profile
  const baseBow = (profile.vowelRatio - 0.36) * 0.68 + (profile.turnVolatility - 0.5) * 0.24;
  const edgeCurvature =
    family === 'angular'
      ? Math.max(-0.24, Math.min(0.05, baseBow - 0.14))
      : family === 'organic'
        ? Math.max(0.14, Math.min(0.34, Math.abs(baseBow) + 0.16))
        : Math.max(-0.2, Math.min(0.3, baseBow));

  const isRadialLike = symmetrySystem === 'radial-dihedral' || symmetrySystem === 'rotational-chiral';
  const aspectX = isRadialLike
    ? 1.0
    : 0.78 + 0.24 * eulerResultantMagnitude + 0.08 * hashSlots[5];
  const aspectY = isRadialLike
    ? 1.0
    : 0.84 + 0.22 * (1 - fibMean) + 0.08 * hashSlots[6];

  const openContour =
    family === 'branching' || (family !== 'nested' && (profile.vowelAlternation > 0.58 || hashSlots[7] > 0.55));

  const crescentChoices: readonly SigilDesignParameters['crescentOrientation'][] = [
    'up',
    'down',
    'opposing-vertical',
    'opposing-horizontal',
  ];
  const crescentOrientation =
    crescentChoices[(Math.abs(orderDelta) + hashBytes[11] + attemptIndex) % crescentChoices.length];

  const loopWaistPinch =
    family === 'interlocking'
      ? -(0.16 + 0.24 * (0.4 + 0.6 * profile.turnVolatility))
      : 0.14 + 0.2 * hashSlots[8];

  // Signed chiral sweep angle driven by directionalMomentum (positive vs negative order progression!)
  const sweepSign = profile.directionalMomentum >= 0 ? 1 : -1;
  const spiralSweepAngle =
    sweepSign * ((Math.PI / symmetryFold) * (0.65 + 0.45 * Math.abs(profile.directionalMomentum) + 0.2 * hashSlots[3]));

  const branchGenerations: 1 | 2 =
    n >= 5 || profile.turnVolatility > 0.35 ? 2 : 1;
  const branchSpreadAngle = (Math.PI / PHI) * (0.28 + 0.22 * profile.vowelAlternation);

  const interiorLayers: 1 | 2 | 3 =
    normalized.words.length >= 2 || profile.adjacentRepeats >= 1
      ? 3
      : n >= 6
        ? 2
        : 1;

  const fibCadenceChoices: readonly (3 | 5 | 8)[] = [3, 5, 8];
  const fibonacciCadence = fibCadenceChoices[(Math.round(fibSum) + n + attemptIndex) % 3];
  const starStep: 2 | 3 = polygonSides >= 7 ? 3 : 2;

  return {
    symmetrySystem,
    family,
    secondaryFamily,
    centerMode,
    ornamentStrategy,
    frameVariant,
    centerVariant,
    layers,
    symmetryFold,
    polygonSides,
    starStep,
    aspectX,
    aspectY,
    edgeCurvature,
    openContour,
    crescentOrientation,
    loopWaistPinch,
    spiralSweepAngle,
    branchGenerations,
    branchSpreadAngle,
    interiorLayers,
    fibonacciCadence,
    eulerResultantMagnitude,
    eulerMeanAngleDeg,
    profile,
    wordCount: normalized.words.length,
    letterCount: normalized.letters.length,
    hashSlots,
    attemptIndex,
  };
}
