export interface SigilColorPalette {
  readonly id: string;
  readonly label: string;
  readonly primaryHex: string;
  readonly highlightHex: string;
  readonly shadowHex: string;
  readonly nodeHex: string;
  readonly auraRgb: string;
  readonly glowMatrixValues: string;
  readonly isCustom: boolean;
}

export const DEFAULT_SIGIL_COLOR_ID = 'imperial-gold';

export const SIGIL_COLOR_PRESETS: readonly SigilColorPalette[] = [
  {
    id: 'imperial-gold',
    label: 'Imperial Gold',
    primaryHex: '#e5a93b',
    highlightHex: '#fff0c2',
    shadowHex: '#b97517',
    nodeHex: '#fff1c4',
    auraRgb: '229, 169, 59',
    glowMatrixValues: '1 0 0 0 0.08  0 0.72 0 0 0.03  0 0 0.2 0 0  0 0 0 0.65 0',
    isCustom: false,
  },
  {
    id: 'burnished-silver',
    label: 'Burnished Silver',
    primaryHex: '#cfd6e2',
    highlightHex: '#f8fafc',
    shadowHex: '#7d8899',
    nodeHex: '#ffffff',
    auraRgb: '207, 214, 226',
    glowMatrixValues: '0.88 0 0 0 0.06  0 0.91 0 0 0.07  0 0 0.96 0 0.09  0 0 0 0.62 0',
    isCustom: false,
  },
  {
    id: 'copper-ember',
    label: 'Copper Ember',
    primaryHex: '#d97b4a',
    highlightHex: '#ffdac2',
    shadowHex: '#8d3f18',
    nodeHex: '#ffebdc',
    auraRgb: '217, 123, 74',
    glowMatrixValues: '0.96 0 0 0 0.08  0 0.56 0 0 0.03  0 0 0.34 0 0.01  0 0 0 0.65 0',
    isCustom: false,
  },
  {
    id: 'lapis-azure',
    label: 'Lapis Azure',
    primaryHex: '#5fa4e6',
    highlightHex: '#d4ebff',
    shadowHex: '#255a8f',
    nodeHex: '#eaf5ff',
    auraRgb: '95, 164, 230',
    glowMatrixValues: '0.45 0 0 0 0.02  0 0.72 0 0 0.05  0 0 1 0 0.09  0 0 0 0.65 0',
    isCustom: false,
  },
  {
    id: 'jade-stone',
    label: 'Jade Stone',
    primaryHex: '#59be8c',
    highlightHex: '#ccf9e1',
    shadowHex: '#236b49',
    nodeHex: '#e7fff2',
    auraRgb: '89, 190, 140',
    glowMatrixValues: '0.42 0 0 0 0.02  0 0.88 0 0 0.06  0 0 0.64 0 0.04  0 0 0 0.65 0',
    isCustom: false,
  },
];

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

export function normalizeHexColor(input: string): string | null {
  const trimmed = input.trim();
  const shortMatch = /^#([0-9a-f]{3})$/i.exec(trimmed);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  const fullMatch = /^#([0-9a-f]{6})$/i.exec(trimmed);
  if (fullMatch) {
    return `#${fullMatch[1].toLowerCase()}`;
  }
  return null;
}

function parseHexToRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function formatRgbToHex(rgb: RgbColor): string {
  const toHex = (n: number) => clampByte(n).toString(16).padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

function mixRgb(a: RgbColor, b: RgbColor, weightB: number): RgbColor {
  const w = Math.max(0, Math.min(1, weightB));
  return {
    r: a.r + (b.r - a.r) * w,
    g: a.g + (b.g - a.g) * w,
    b: a.b + (b.b - a.b) * w,
  };
}

function relativeLuminance(rgb: RgbColor): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

/**
 * Ensures even deep custom hex selections remain visible against #050505 obsidian
 * while preserving the exact user-chosen hue.
 */
function ensureVisibleOnObsidian(rgb: RgbColor): RgbColor {
  const lum = relativeLuminance(rgb);
  if (lum >= 0.14) return rgb;
  const boost = Math.min(0.65, (0.14 - lum) * 3.8);
  return mixRgb(rgb, { r: 235, g: 235, b: 235 }, boost);
}

export function resolveSigilColorPalette(colorSelection?: string): SigilColorPalette {
  const defaultPreset = SIGIL_COLOR_PRESETS[0];
  if (!colorSelection) return defaultPreset;

  const byId = SIGIL_COLOR_PRESETS.find((preset) => preset.id === colorSelection);
  if (byId) return byId;

  const normalizedHex = normalizeHexColor(colorSelection);
  if (!normalizedHex) return defaultPreset;

  const matchedByHex = SIGIL_COLOR_PRESETS.find(
    (preset) => preset.primaryHex.toLowerCase() === normalizedHex,
  );
  if (matchedByHex) return matchedByHex;

  const rawRgb = parseHexToRgb(normalizedHex);
  const visiblePrimary = ensureVisibleOnObsidian(rawRgb);
  const highlight = mixRgb(visiblePrimary, { r: 255, g: 252, b: 244 }, 0.62);
  const shadow = mixRgb(visiblePrimary, { r: 18, g: 14, b: 10 }, 0.36);
  const node = mixRgb(visiblePrimary, { r: 255, g: 255, b: 250 }, 0.72);

  const rn = (visiblePrimary.r / 255).toFixed(2);
  const gn = (visiblePrimary.g / 255).toFixed(2);
  const bn = (visiblePrimary.b / 255).toFixed(2);
  const ro = ((visiblePrimary.r / 255) * 0.08).toFixed(2);
  const go = ((visiblePrimary.g / 255) * 0.08).toFixed(2);
  const bo = ((visiblePrimary.b / 255) * 0.08).toFixed(2);

  return {
    id: normalizedHex,
    label: `Custom (${normalizedHex.toUpperCase()})`,
    primaryHex: formatRgbToHex(visiblePrimary),
    highlightHex: formatRgbToHex(highlight),
    shadowHex: formatRgbToHex(shadow),
    nodeHex: formatRgbToHex(node),
    auraRgb: `${clampByte(visiblePrimary.r)}, ${clampByte(visiblePrimary.g)}, ${clampByte(visiblePrimary.b)}`,
    glowMatrixValues: `${rn} 0 0 0 ${ro}  0 ${gn} 0 0 ${go}  0 0 ${bn} 0 ${bo}  0 0 0 0.65 0`,
    isCustom: true,
  };
}
