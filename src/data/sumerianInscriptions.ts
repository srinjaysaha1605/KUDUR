export type KudurPhase = 'landing' | 'entering' | 'name-entry' | 'manifestation' | 'reveal';

/**
 * Historically verified Sumerian cuneiform signs (Noto Sans Cuneiform / Unicode U+12000..U+123FF).
 * Never transliterates the modern brand name KUDUR into pseudo-cuneiform.
 */
export const LANDING_TOP_INSCRIPTION = {
  cuneiform: '𒀭𒆠 · 𒈨',
  transliteration: 'AN-KI · ME',
  meaning: 'Heaven and Earth · Cosmic Decree',
} as const;

export const LANDING_ACTION_INSCRIPTION = {
  cuneiform: '𒅅 𒈬',
  transliteration: 'IG MU',
  meaning: 'Open the Name Ritual',
} as const;

export const RETURN_INSCRIPTION = {
  cuneiform: '𒄀',
  transliteration: 'GI',
  meaning: 'Return to Name Entry',
} as const;

export function resolveInitialPhase(search: string): KudurPhase {
  const params = new URLSearchParams(search);
  return params.get('autostart') === '1' ? 'name-entry' : 'landing';
}

export function isValidCuneiformRange(glyph: string): boolean {
  const code = glyph.codePointAt(0);
  if (code === undefined) return false;
  return code >= 0x12000 && code <= 0x123ff;
}
