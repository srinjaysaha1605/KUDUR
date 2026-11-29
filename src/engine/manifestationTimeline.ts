export interface ManifestationStage {
  readonly step: number;
  readonly key:
    | 'recognition'
    | 'transformation'
    | 'orbital'
    | 'growth'
    | 'harmony'
    | 'construction'
    | 'manifestation'
    | 'revelation';
  readonly title: string;
  readonly caption: string;
  readonly startMs: number;
  readonly endMs: number;
}

export const MANIFESTATION_STAGES: readonly ManifestationStage[] = [
  {
    step: 1,
    key: 'recognition',
    title: 'Recognition',
    caption: 'Reading the cadence and order of your name.',
    startMs: 0,
    endMs: 650,
  },
  {
    step: 2,
    key: 'transformation',
    title: 'Alignment',
    caption: 'Setting the sacred balance and direction of your seal.',
    startMs: 650,
    endMs: 1350,
  },
  {
    step: 3,
    key: 'orbital',
    title: 'Measure',
    caption: 'Tracing three silent circles of ancient measure.',
    startMs: 1350,
    endMs: 2150,
  },
  {
    step: 4,
    key: 'growth',
    title: 'Form',
    caption: 'Drawing the outer sanctuary of your emblem.',
    startMs: 2150,
    endMs: 3150,
  },
  {
    step: 5,
    key: 'harmony',
    title: 'Harmony',
    caption: 'Weaving quiet symmetry across the inner chamber.',
    startMs: 3150,
    endMs: 4050,
  },
  {
    step: 6,
    key: 'construction',
    title: 'Inscription',
    caption: 'Carving the heart and inner lines of your mark.',
    startMs: 4050,
    endMs: 5000,
  },
  {
    step: 7,
    key: 'manifestation',
    title: 'Adornment',
    caption: 'Setting delicate golden marks along the edges.',
    startMs: 5000,
    endMs: 5850,
  },
  {
    step: 8,
    key: 'revelation',
    title: 'Revelation',
    caption: 'Bringing your personal seal into full light.',
    startMs: 5850,
    endMs: 6500,
  },
] as const;

export const TOTAL_MANIFESTATION_MS = 6500;

export function getStageForElapsedMs(elapsedMs: number): ManifestationStage {
  const clamped = Math.max(0, elapsedMs);
  for (let i = MANIFESTATION_STAGES.length - 1; i >= 0; i--) {
    if (clamped >= MANIFESTATION_STAGES[i].startMs) {
      return MANIFESTATION_STAGES[i];
    }
  }
  return MANIFESTATION_STAGES[0];
}
