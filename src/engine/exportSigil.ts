import { buildSigilSvgString } from './sigilSvg';
import type { RefinedGeometry } from './refinement';

function sanitizeFilenameSegment(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'sigil';
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Downloads the sigil as a clean, transparent-background SVG file.
 */
export function downloadSigilSvg(
  geometry: RefinedGeometry,
  normalizedName: string,
  sigilCode: string,
  includeConstruction: boolean,
  colorSelection?: string,
): void {
  const svgString = buildSigilSvgString(geometry, {
    includeConstruction,
    includeGlow: true,
    normalizedName,
    sigilCode,
    colorSelection,
  });
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const slug = sanitizeFilenameSegment(normalizedName);
  triggerBlobDownload(blob, `kudur-${slug}-${sigilCode.toLowerCase()}.svg`);
}

/**
 * Renders the sigil SVG onto a high-resolution (2048x2048) transparent canvas
 * and downloads it as a PNG file.
 */
export async function downloadSigilPng(
  geometry: RefinedGeometry,
  normalizedName: string,
  sigilCode: string,
  includeConstruction: boolean,
  resolution = 2048,
  colorSelection?: string,
): Promise<void> {
  const svgString = buildSigilSvgString(geometry, {
    includeConstruction,
    includeGlow: true,
    normalizedName,
    sigilCode,
    colorSelection,
  });

  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Unable to rasterize sigil SVG for PNG export.'));
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = resolution;
    canvas.height = resolution;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }

    ctx.clearRect(0, 0, resolution, resolution);
    ctx.drawImage(img, 0, 0, resolution, resolution);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Failed to encode transparent PNG.'));
        },
        'image/png',
        1.0,
      );
    });

    const slug = sanitizeFilenameSegment(normalizedName);
    triggerBlobDownload(pngBlob, `kudur-${slug}-${sigilCode.toLowerCase()}.png`);
  } finally {
    URL.revokeObjectURL(url);
  }
}
