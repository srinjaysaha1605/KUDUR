import { Check, Share2 } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RETURN_INSCRIPTION } from '../data/sumerianInscriptions';
import { downloadSigilPng, downloadSigilSvg } from '../engine/exportSigil';
import {
  resolveSigilColorPalette,
  SIGIL_COLOR_PRESETS,
} from '../engine/sigilColors';
import type { KudurSigil } from '../engine/sigilEngine';
import { buildSharedSigilUrl, copyTextToClipboard } from '../utils/sigilShare';

interface SigilRevealViewProps {
  sigil: KudurSigil;
  colorSelection: string;
  onChangeColor: (nextColor: string) => void;
  onReturnToNameEntry: () => void;
}

export const SigilRevealView: React.FC<SigilRevealViewProps> = ({
  sigil,
  colorSelection,
  onChangeColor,
  onReturnToNameEntry,
}) => {
  const [showConstruction, setShowConstruction] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const shareTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setShareCopied(false);
    return () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
    };
  }, [sigil.normalizedName, colorSelection]);

  const { geometry } = sigil;
  const palette = useMemo(() => resolveSigilColorPalette(colorSelection), [colorSelection]);

  // Deterministic subtle ambient particles anchored around the revealed sigil
  const ambientParticles = useMemo(() => {
    const items: Array<{ id: number; x: number; y: number; size: number; opacity: number }> = [];
    for (let i = 0; i < 18; i++) {
      const byte = sigil.hashHex.charCodeAt((i * 2) % sigil.hashHex.length);
      const angle = (i / 18) * Math.PI * 2 + (byte % 17) * 0.04;
      const dist = 42 + (byte % 9);
      items.push({
        id: i,
        x: 50 + Math.cos(angle) * dist,
        y: 50 + Math.sin(angle) * dist,
        size: (i % 3) + 1.5,
        opacity: 0.2 + ((byte % 5) * 0.08),
      });
    }
    return items;
  }, [sigil.hashHex]);

  const handleDownloadSvg = () => {
    setExportError(null);
    downloadSigilSvg(geometry, sigil.normalizedName, sigil.sigilCode, showConstruction, colorSelection);
  };

  const handleDownloadPng = async () => {
    setExportError(null);
    setExportingPng(true);
    try {
      await downloadSigilPng(
        geometry,
        sigil.normalizedName,
        sigil.sigilCode,
        showConstruction,
        2048,
        colorSelection,
      );
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Unable to export PNG.');
    } finally {
      setExportingPng(false);
    }
  };

  const handleShareUrl = async () => {
    setExportError(null);
    const shareUrl =
      typeof window !== 'undefined'
        ? buildSharedSigilUrl(window.location.href, sigil.normalizedName, colorSelection)
        : '';
    if (typeof window !== 'undefined' && window.location.href !== shareUrl) {
      window.history.replaceState(null, '', shareUrl);
    }

    const ok = await copyTextToClipboard(shareUrl);
    if (!ok) {
      setShareCopied(false);
      setExportError('Unable to copy share link to clipboard.');
      return;
    }

    setShareCopied(true);
    if (shareTimerRef.current !== null) {
      window.clearTimeout(shareTimerRef.current);
    }
    shareTimerRef.current = window.setTimeout(() => {
      setShareCopied(false);
      shareTimerRef.current = null;
    }, 2500);
  };

  const constructionLines = useMemo(() => {
    const { center, radii, symmetryAxes, radialSpokes, controlTangents } = geometry.guides;
    return { center, radii, symmetryAxes, radialSpokes, controlTangents };
  }, [geometry]);

  return (
    <div
      className="relative z-20 flex min-h-[100dvh] w-full flex-col justify-between bg-[#050505] px-5 py-4 text-[#ede6d6] sm:px-12 sm:py-8 lg:px-16 lg:py-10"
      data-testid="sigil-reveal-view"
    >
      {/* Full-Width Top Identity Bar */}
      <header className="flex w-full flex-wrap items-end justify-between gap-3 border-b border-[#e5a93b]/15 pb-3.5 pr-14 sm:gap-4 sm:pb-5">
        <div className="flex flex-col">
          <span className="text-xs tracking-[0.28em] uppercase text-[#e5a93b]/80 sm:text-sm">
            Personal Seal
          </span>
          <h1
            className="mt-0.5 font-monument text-2xl font-semibold tracking-[0.18em] text-[#fff3cf] sm:mt-1 sm:text-4xl lg:text-5xl"
            data-testid="reveal-normalized-name"
          >
            {sigil.normalizedName}
          </h1>
        </div>

        <div className="text-left sm:text-right">
          <span className="block text-xs tracking-[0.24em] uppercase text-[#ede6d6]/55 sm:text-sm">
            Seal Mark
          </span>
          <p
            className="mt-0.5 font-monument text-lg font-semibold tracking-[0.16em] text-[#e5a93b] sm:mt-1 sm:text-2xl lg:text-3xl"
            data-testid="reveal-sigil-code"
          >
            {sigil.sigilCode}
          </p>
        </div>
      </header>

      {/* Full-Viewport Centerpiece Stage & Controls */}
      <main className="my-auto grid w-full flex-1 grid-cols-1 items-center gap-5 py-4 sm:gap-8 sm:py-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(400px,0.85fr)] lg:gap-14 lg:py-8">
        <div className="relative flex w-full items-center justify-center">
          {/* Restrained aura matched to active sigil color */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-4 rounded-full"
            style={{
              background: `radial-gradient(circle, rgba(${palette.auraRgb}, 0.17) 0%, rgba(${palette.auraRgb}, 0.04) 44%, rgba(5, 5, 5, 0) 72%)`,
            }}
          />

          {/* Subtle deterministic dust particles */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            {ambientParticles.map((p) => (
              <span
                key={p.id}
                className="absolute rounded-full"
                style={{
                  left: `${p.x}%`,
                  top: `${p.y}%`,
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  opacity: p.opacity,
                  backgroundColor: palette.highlightHex,
                }}
              />
            ))}
          </div>

          <svg
            viewBox={`0 0 ${geometry.viewBoxSize} ${geometry.viewBoxSize}`}
            className="relative z-10 aspect-square w-[min(78vw,330px)] max-w-full sm:w-[min(76vw,520px)] lg:w-[min(68vh,680px)]"
            role="img"
            aria-label={`Definitive personal sigil for ${sigil.normalizedName}, code ${sigil.sigilCode}, colored ${palette.label}`}
            data-testid="revealed-sigil-svg"
          >
            <defs>
              <linearGradient
                id="reveal-gold-grad"
                gradientUnits="userSpaceOnUse"
                x1="100"
                y1="100"
                x2={geometry.viewBoxSize - 100}
                y2={geometry.viewBoxSize - 100}
              >
                <stop offset="0%" stopColor={palette.highlightHex} />
                <stop offset="45%" stopColor={palette.primaryHex} />
                <stop offset="100%" stopColor={palette.shadowHex} />
              </linearGradient>
              <filter
                id="reveal-amber-glow"
                filterUnits="userSpaceOnUse"
                x="0"
                y="0"
                width={geometry.viewBoxSize}
                height={geometry.viewBoxSize}
              >
                <feGaussianBlur in="SourceGraphic" stdDeviation="3.2" result="blur" />
                <feColorMatrix
                  in="blur"
                  type="matrix"
                  values={palette.glowMatrixValues}
                  result="warmBlur"
                />
                <feMerge>
                  <feMergeNode in="warmBlur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {showConstruction && (
              <g
                id="reveal-construction-overlay"
                data-testid="construction-overlay"
                fill="none"
                stroke={palette.primaryHex}
                strokeOpacity="0.28"
                strokeWidth="0.95"
              >
                {constructionLines.symmetryAxes.map((ax, idx) => (
                  <line
                    key={`cs-axis-${idx}`}
                    x1={ax.from.x}
                    y1={ax.from.y}
                    x2={ax.to.x}
                    y2={ax.to.y}
                    strokeOpacity="0.38"
                    strokeDasharray="6 4"
                  />
                ))}
                <circle
                  cx={constructionLines.center.x}
                  cy={constructionLines.center.y}
                  r={constructionLines.radii.r0}
                  strokeDasharray="4 6"
                />
                <circle
                  cx={constructionLines.center.x}
                  cy={constructionLines.center.y}
                  r={constructionLines.radii.r1}
                  strokeDasharray="3 5"
                />
                <circle
                  cx={constructionLines.center.x}
                  cy={constructionLines.center.y}
                  r={constructionLines.radii.r2}
                  strokeDasharray="2 4"
                />
                {constructionLines.radialSpokes.map((s, idx) => (
                  <line
                    key={`cs-spoke-${idx}`}
                    x1={s.from.x}
                    y1={s.from.y}
                    x2={s.to.x}
                    y2={s.to.y}
                    strokeOpacity="0.15"
                  />
                ))}
                {constructionLines.controlTangents.map((ct, idx) => (
                  <g key={`cs-ctrl-${idx}`}>
                    <line
                      x1={ct.anchor.x}
                      y1={ct.anchor.y}
                      x2={ct.control.x}
                      y2={ct.control.y}
                      strokeOpacity="0.22"
                      strokeDasharray="2 3"
                    />
                    <circle
                      cx={ct.control.x}
                      cy={ct.control.y}
                      r="1.9"
                      fill={palette.primaryHex}
                      fillOpacity="0.4"
                      stroke="none"
                    />
                  </g>
                ))}
              </g>
            )}

            <g filter="url(#reveal-amber-glow)" fill="none" strokeLinecap="round" strokeLinejoin="round">
              {geometry.paths.map((p) => (
                <path
                  key={p.id}
                  d={p.d}
                  stroke="url(#reveal-gold-grad)"
                  strokeWidth={p.strokeWidth}
                  strokeOpacity={p.opacity}
                />
              ))}
              {geometry.nodes.map((n) => (
                <circle
                  key={n.id}
                  cx={n.x}
                  cy={n.y}
                  r={n.radius}
                  fill={palette.nodeHex}
                  fillOpacity={n.role === 'ornament' ? 0.76 : 0.94}
                />
              ))}
            </g>
          </svg>
        </div>

        {/* Right Column Controls: Color Selector & Primary Actions */}
        <section
          aria-label="Sigil customization and export"
          className="flex w-full max-w-xl flex-col items-center gap-5 justify-self-center sm:gap-7 lg:items-start lg:justify-self-start"
        >
          {/* Sigil Color Picker */}
          <div className="flex w-full flex-col items-center gap-3 border-b border-[#e5a93b]/15 pb-5 sm:gap-3.5 sm:pb-7 lg:items-start">
            <div className="flex w-full flex-wrap items-baseline justify-center gap-x-4 gap-y-1 lg:justify-between">
              <span className="text-sm tracking-[0.22em] uppercase text-[#ede6d6]/70 sm:text-base">
                Sigil Color
              </span>
              <span
                className="font-monument text-lg font-semibold tracking-[0.08em] text-[#fff3cf] sm:text-xl"
                data-testid="active-sigil-color-label"
              >
                {palette.label}
              </span>
            </div>

            <div
              role="group"
              aria-label="Sigil color presets"
              className="flex w-full flex-wrap items-center justify-center gap-2.5 sm:gap-3 lg:justify-start"
            >
              {SIGIL_COLOR_PRESETS.map((preset) => {
                const isSelected = !palette.isCustom && palette.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-label={preset.label}
                    aria-pressed={isSelected}
                    title={preset.label}
                    onClick={() => onChangeColor(preset.id)}
                    className={`relative inline-flex h-11 w-11 shrink-0 items-center justify-center border transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5a93b] sm:h-12 sm:w-12 ${
                      isSelected
                        ? 'border-[#fff3cf] bg-[#ede6d6]/10'
                        : 'border-[#ede6d6]/25 bg-transparent hover:border-[#e5a93b]/70'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-5 w-5 border border-black/40 sm:h-6 sm:w-6"
                      style={{
                        background: `linear-gradient(135deg, ${preset.highlightHex} 0%, ${preset.primaryHex} 55%, ${preset.shadowHex} 100%)`,
                      }}
                    />
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-1.5 h-1 w-5 bg-[#fff3cf]"
                      />
                    )}
                  </button>
                );
              })}

              <label
                className={`relative inline-flex min-h-[44px] cursor-pointer items-center gap-2 border px-3.5 py-2 text-sm tracking-[0.16em] uppercase transition-colors focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-[#e5a93b] sm:min-h-[48px] sm:gap-2.5 sm:px-4 sm:text-base ${
                  palette.isCustom
                    ? 'border-[#fff3cf] bg-[#ede6d6]/10 text-[#fff3cf]'
                    : 'border-[#ede6d6]/25 bg-transparent text-[#ede6d6]/85 hover:border-[#e5a93b]/70 hover:text-[#fff3cf]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0 border border-[#ede6d6]/30"
                  style={{ backgroundColor: palette.primaryHex }}
                />
                <span className="whitespace-nowrap">Custom</span>
                <input
                  type="color"
                  aria-label="Custom sigil color"
                  value={palette.primaryHex}
                  onChange={(e) => onChangeColor(e.target.value)}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {/* Action Controls */}
          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-3.5">
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="inline-flex min-h-[48px] items-center justify-center whitespace-nowrap border border-[#e5a93b]/70 bg-[#e5a93b]/12 px-5 py-3 text-base font-semibold tracking-[0.16em] uppercase text-[#fff3cf] transition-colors hover:border-[#e5a93b] hover:bg-[#e5a93b]/22 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5a93b] sm:min-h-[54px] sm:text-[17px]"
            >
              Download SVG
            </button>

            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={exportingPng}
              className="inline-flex min-h-[48px] items-center justify-center whitespace-nowrap border border-[#e5a93b]/45 bg-transparent px-5 py-3 text-base font-semibold tracking-[0.16em] uppercase text-[#ede6d6] transition-colors hover:border-[#e5a93b] hover:text-[#fff3cf] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5a93b] disabled:opacity-50 sm:min-h-[54px] sm:text-[17px]"
            >
              {exportingPng ? 'Exporting PNG…' : 'Export PNG'}
            </button>

            <button
              type="button"
              aria-pressed={showConstruction}
              onClick={() => setShowConstruction((prev) => !prev)}
              className={`inline-flex min-h-[48px] items-center justify-center whitespace-nowrap border px-5 py-3 text-base tracking-[0.16em] uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5a93b] sm:min-h-[54px] sm:text-[17px] ${
                showConstruction
                  ? 'border-[#e5a93b] bg-[#e5a93b]/15 text-[#fff3cf]'
                  : 'border-[#ede6d6]/25 bg-transparent text-[#ede6d6]/85 hover:border-[#e5a93b]/70 hover:text-[#fff3cf]'
              }`}
            >
              {showConstruction ? 'Hide Guides' : 'View Guides'}
            </button>

            <button
              type="button"
              onClick={handleShareUrl}
              data-testid="share-sigil-button"
              aria-label={shareCopied ? 'Sigil link copied to clipboard' : 'Copy shareable sigil link'}
              className={`inline-flex min-h-[48px] items-center justify-center gap-2.5 whitespace-nowrap border px-5 py-3 text-base tracking-[0.16em] uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5a93b] sm:min-h-[54px] sm:text-[17px] ${
                shareCopied
                  ? 'border-[#e5a93b] bg-[#e5a93b]/18 text-[#fff3cf]'
                  : 'border-[#ede6d6]/25 bg-transparent text-[#ede6d6]/85 hover:border-[#e5a93b]/70 hover:text-[#fff3cf]'
              }`}
            >
              {shareCopied ? (
                <Check className="h-4 w-4 text-[#e5a93b]" aria-hidden="true" />
              ) : (
                <Share2 className="h-4 w-4 text-[#e5a93b]" aria-hidden="true" />
              )}
              <span>{shareCopied ? 'Link Copied' : 'Share Link'}</span>
            </button>

            <button
              type="button"
              onClick={onReturnToNameEntry}
              aria-label={RETURN_INSCRIPTION.meaning}
              className="inline-flex min-h-[48px] items-center justify-center gap-2.5 whitespace-nowrap border border-[#ede6d6]/25 bg-transparent px-5 py-3 text-base tracking-[0.14em] uppercase text-[#ede6d6]/85 transition-colors hover:border-[#e5a93b]/70 hover:text-[#fff3cf] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5a93b] sm:col-span-2 sm:min-h-[54px] sm:text-[17px]"
            >
              <span className="font-cuneiform text-lg text-[#e5a93b]" lang="sux" aria-hidden="true">
                {RETURN_INSCRIPTION.cuneiform}
              </span>
              <span>Return to Name Entry</span>
            </button>
          </div>

          {exportError && (
            <p role="alert" className="text-base text-[#f4b183]">
              {exportError}
            </p>
          )}
        </section>
      </main>
    </div>
  );
};
