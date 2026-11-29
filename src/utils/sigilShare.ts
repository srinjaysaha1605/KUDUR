import { normalizeName } from '../engine/normalize';
import {
  DEFAULT_SIGIL_COLOR_ID,
  normalizeHexColor,
  resolveSigilColorPalette,
  SIGIL_COLOR_PRESETS,
} from '../engine/sigilColors';

export interface SharedSigilParams {
  readonly name: string;
  readonly color: string;
}

function resolveValidColorParam(rawColor: string | null): string {
  if (!rawColor) return DEFAULT_SIGIL_COLOR_ID;
  const trimmed = rawColor.trim();
  const preset = SIGIL_COLOR_PRESETS.find((p) => p.id === trimmed);
  if (preset) return preset.id;
  const normalizedHex = normalizeHexColor(trimmed);
  if (normalizedHex) return normalizedHex;
  return DEFAULT_SIGIL_COLOR_ID;
}

export function parseSharedSigilParams(search: string): SharedSigilParams | null {
  const params = new URLSearchParams(search);
  const rawName = params.get('name');
  if (!rawName) return null;

  const validation = normalizeName(rawName);
  if (!validation.valid) return null;

  return {
    name: validation.normalized,
    color: resolveValidColorParam(params.get('color')),
  };
}

export function buildSharedSigilUrl(
  currentUrl: string,
  normalizedName: string,
  colorSelection?: string,
): string {
  const url = new URL(currentUrl);
  url.searchParams.delete('autostart');
  url.searchParams.set('name', normalizedName);

  const palette = resolveSigilColorPalette(colorSelection);
  if (palette.id === DEFAULT_SIGIL_COLOR_ID) {
    url.searchParams.delete('color');
  } else {
    url.searchParams.set('color', palette.id);
  }

  return url.toString();
}

export function buildClearedShareUrl(currentUrl: string): string {
  const url = new URL(currentUrl);
  url.searchParams.delete('name');
  url.searchParams.delete('color');
  return url.toString();
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy selection copy fallback
    }
  }

  if (typeof document === 'undefined' || !document.body) {
    return false;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);

  try {
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}
