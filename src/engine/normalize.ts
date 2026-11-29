export interface NormalizedLetter {
  readonly char: string;
  readonly alphabetValue: number; // A=1..Z=26
  readonly index: number; // k starting at 0 across complete normalized name
  readonly wordIndex: number;
  readonly letterIndexInWord: number;
}

export interface NormalizedNameSuccess {
  readonly valid: true;
  readonly raw: string;
  readonly normalized: string; // Uppercase, diacritics stripped, single-space word boundaries
  readonly words: readonly string[];
  readonly letters: readonly NormalizedLetter[];
}

export interface NormalizedNameError {
  readonly valid: false;
  readonly raw: string;
  readonly reason: 'empty' | 'unsupported' | 'too_long';
  readonly unsupportedChars: readonly string[];
  readonly message: string;
}

export type NameNormalizationResult = NormalizedNameSuccess | NormalizedNameError;

const MAX_LETTERS = 64;

/**
 * Normalizes a person's name to uppercase Latin A-Z while removing diacritics
 * and preserving word boundaries. Explicitly reports unsupported characters
 * rather than silently discarding them.
 */
export function normalizeName(rawInput: string): NameNormalizationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      raw: rawInput,
      reason: 'empty',
      unsupportedChars: [],
      message: 'Enter a name using letters A–Z to begin.',
    };
  }

  // Decompose Unicode characters so accented Latin letters (é, ü, ñ, ç) map cleanly to A-Z
  const decomposed = trimmed.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const upperCollapsed = decomposed.toUpperCase().replace(/\s+/g, ' ');

  const unsupportedSet = new Set<string>();
  for (const ch of Array.from(upperCollapsed)) {
    if (ch !== ' ' && (ch < 'A' || ch > 'Z')) {
      unsupportedSet.add(ch);
    }
  }

  if (unsupportedSet.size > 0) {
    const unsupportedChars = Array.from(unsupportedSet);
    return {
      valid: false,
      raw: rawInput,
      reason: 'unsupported',
      unsupportedChars,
      message: `Unsupported character${unsupportedChars.length > 1 ? 's' : ''} (${unsupportedChars.join(' ')}). Please use only letters A–Z and spaces.`,
    };
  }

  const words = upperCollapsed.split(' ').filter((w) => w.length > 0);
  const letters: NormalizedLetter[] = [];
  let globalIndex = 0;

  for (let wIdx = 0; wIdx < words.length; wIdx++) {
    const word = words[wIdx];
    for (let lIdx = 0; lIdx < word.length; lIdx++) {
      const ch = word[lIdx];
      letters.push({
        char: ch,
        alphabetValue: ch.charCodeAt(0) - 64, // A=1..Z=26
        index: globalIndex,
        wordIndex: wIdx,
        letterIndexInWord: lIdx,
      });
      globalIndex++;
    }
  }

  if (letters.length === 0) {
    return {
      valid: false,
      raw: rawInput,
      reason: 'empty',
      unsupportedChars: [],
      message: 'Enter a name using letters A–Z to begin.',
    };
  }

  if (letters.length > MAX_LETTERS) {
    return {
      valid: false,
      raw: rawInput,
      reason: 'too_long',
      unsupportedChars: [],
      message: `Names are limited to ${MAX_LETTERS} letters so the seal remains clear.`,
    };
  }

  return {
    valid: true,
    raw: rawInput,
    normalized: words.join(' '),
    words,
    letters,
  };
}
