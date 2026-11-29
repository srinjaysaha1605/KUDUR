import type { RefinedGeometry } from './refinement';
import { resolveSigilColorPalette } from './sigilColors';

export interface SigilSvgOptions {
  readonly includeConstruction?: boolean;
  readonly includeGlow?: boolean;
  readonly normalizedName?: string;
  readonly sigilCode?: string;
  readonly colorSelection?: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fmt(n: number): string {
  return (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, '');
}

/**
 * Phase 9 — Self-contained SVG Serializer:
 * Produces a valid, transparent-background SVG centered in an 800x800 viewBox
 * with 3-tier stroke hierarchy, userSpaceOnUse gradient/filter, and optional construction guides.
 */
export function buildSigilSvgString(
  geometry: RefinedGeometry,
  options: SigilSvgOptions = {},
): string {
  const {
    includeConstruction = false,
    includeGlow = true,
    normalizedName = '',
    sigilCode = '',
    colorSelection,
  } = options;
  const size = geometry.viewBoxSize;
  const palette = resolveSigilColorPalette(colorSelection);

  const titleAttr = normalizedName
    ? `<title>${escapeXml(`KUDUR Sigil — ${normalizedName} (${sigilCode})`)}</title>`
    : `<title>KUDUR Personal Sigil</title>`;

  const filterDef = includeGlow
    ? `    <filter id="kudur-amber-glow" filterUnits="userSpaceOnUse" x="0" y="0" width="${size}" height="${size}">
      <feGaussianBlur in="SourceGraphic" stdDeviation="3.0" result="blur" />
      <feColorMatrix in="blur" type="matrix" values="${palette.glowMatrixValues}" result="warmBlur" />
      <feMerge>
        <feMergeNode in="warmBlur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>`
    : '';

  const constructionLayer = includeConstruction
    ? `  <g id="kudur-construction" fill="none" stroke="${palette.primaryHex}" stroke-opacity="0.24" stroke-width="0.9">
${geometry.guides.symmetryAxes
  .map(
    (ax) =>
      `    <line x1="${fmt(ax.from.x)}" y1="${fmt(ax.from.y)}" x2="${fmt(ax.to.x)}" y2="${fmt(ax.to.y)}" stroke-opacity="0.34" stroke-dasharray="6 4" />`,
  )
  .join('\n')}
    <circle cx="${fmt(geometry.guides.center.x)}" cy="${fmt(geometry.guides.center.y)}" r="${fmt(geometry.guides.radii.r0)}" stroke-dasharray="4 6" />
    <circle cx="${fmt(geometry.guides.center.x)}" cy="${fmt(geometry.guides.center.y)}" r="${fmt(geometry.guides.radii.r1)}" stroke-dasharray="3 5" />
    <circle cx="${fmt(geometry.guides.center.x)}" cy="${fmt(geometry.guides.center.y)}" r="${fmt(geometry.guides.radii.r2)}" stroke-dasharray="2 4" />
${geometry.guides.radialSpokes
  .map(
    (s) =>
      `    <line x1="${fmt(s.from.x)}" y1="${fmt(s.from.y)}" x2="${fmt(s.to.x)}" y2="${fmt(s.to.y)}" stroke-opacity="0.14" />`,
  )
  .join('\n')}
${geometry.guides.controlTangents
  .map(
    (ct) =>
      `    <line x1="${fmt(ct.anchor.x)}" y1="${fmt(ct.anchor.y)}" x2="${fmt(ct.control.x)}" y2="${fmt(ct.control.y)}" stroke-opacity="0.18" stroke-dasharray="2 3" />
    <circle cx="${fmt(ct.control.x)}" cy="${fmt(ct.control.y)}" r="1.8" fill="${palette.primaryHex}" fill-opacity="0.32" stroke="none" />`,
  )
  .join('\n')}
  </g>`
    : '';

  const pathElements = geometry.paths
    .map(
      (p) =>
        `    <path id="${escapeXml(p.id)}" d="${p.d}" stroke="url(#kudur-gold-grad)" stroke-width="${fmt(p.strokeWidth)}" stroke-opacity="${fmt(p.opacity)}" stroke-linecap="round" stroke-linejoin="round" fill="none" />`,
    )
    .join('\n');

  const nodeElements = geometry.nodes
    .map(
      (n) =>
        `    <circle cx="${fmt(n.x)}" cy="${fmt(n.y)}" r="${fmt(n.radius)}" fill="${palette.nodeHex}" fill-opacity="${n.role === 'ornament' ? '0.76' : '0.94'}" />`,
    )
    .join('\n');

  const groupFilterAttr = includeGlow ? ' filter="url(#kudur-amber-glow)"' : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" fill="none">
  ${titleAttr}
  <defs>
    <linearGradient id="kudur-gold-grad" gradientUnits="userSpaceOnUse" x1="100" y1="100" x2="${size - 100}" y2="${size - 100}">
      <stop offset="0%" stop-color="${palette.highlightHex}" />
      <stop offset="45%" stop-color="${palette.primaryHex}" />
      <stop offset="100%" stop-color="${palette.shadowHex}" />
    </linearGradient>
${filterDef}
  </defs>
${constructionLayer}
  <g id="kudur-sigil"${groupFilterAttr}>
${pathElements}
${nodeElements}
  </g>
</svg>`;
}
