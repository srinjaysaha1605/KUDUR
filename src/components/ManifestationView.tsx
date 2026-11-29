import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  getStageForElapsedMs,
  MANIFESTATION_STAGES,
  TOTAL_MANIFESTATION_MS,
} from '../engine/manifestationTimeline';
import { resolveSigilColorPalette } from '../engine/sigilColors';
import type { KudurSigil } from '../engine/sigilEngine';

interface ManifestationViewProps {
  sigil: KudurSigil;
  colorSelection?: string;
  onComplete: () => void;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function rangeProgress(elapsedMs: number, startMs: number, endMs: number): number {
  if (elapsedMs <= startMs) return 0;
  if (elapsedMs >= endMs) return 1;
  return clamp01((elapsedMs - startMs) / Math.max(1, endMs - startMs));
}

export const ManifestationView: React.FC<ManifestationViewProps> = ({
  sigil,
  colorSelection,
  onComplete,
}) => {
  const [elapsedMs, setElapsedMs] = useState(0);
  const completedRef = useRef(false);
  const palette = useMemo(() => resolveSigilColorPalette(colorSelection), [colorSelection]);

  const reducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false),
    [],
  );

  useEffect(() => {
    completedRef.current = false;
    if (reducedMotion) {
      setElapsedMs(TOTAL_MANIFESTATION_MS);
      const timer = window.setTimeout(() => {
        if (!completedRef.current) {
          completedRef.current = true;
          onComplete();
        }
      }, 350);
      return () => window.clearTimeout(timer);
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      setElapsedMs(Math.min(TOTAL_MANIFESTATION_MS, elapsed));
      if (elapsed >= TOTAL_MANIFESTATION_MS) {
        if (!completedRef.current) {
          completedRef.current = true;
          onComplete();
        }
        return;
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [sigil, reducedMotion, onComplete]);

  const currentStage = getStageForElapsedMs(elapsedMs);
  const { geometry } = sigil;
  const cx = geometry.guides.center.x;
  const cy = geometry.guides.center.y;

  // Stage-driven draw weights strictly revealing the final precomputed 3-layer geometry
  const guideFadeOut = 1 - rangeProgress(elapsedMs, 5850, 6500) * 0.92;
  const axisProgress = rangeProgress(elapsedMs, 650, 1350) * guideFadeOut;
  const ringProgress = rangeProgress(elapsedMs, 1350, 2150) * guideFadeOut;
  const primaryProgress = rangeProgress(elapsedMs, 2150, 3450);
  const secondaryProgress = rangeProgress(elapsedMs, 3300, 5000);
  const ornamentProgress = rangeProgress(elapsedMs, 5000, 5850);
  const finalGlow = rangeProgress(elapsedMs, 5850, 6500);

  const primaryPaths = geometry.paths.filter((p) => p.role === 'primary');
  const secondaryPaths = geometry.paths.filter((p) => p.role === 'secondary');
  const ornamentPaths = geometry.paths.filter((p) => p.role === 'ornament');

  const renderAnimatedGroup = (
    paths: typeof geometry.paths,
    progress: number,
  ) =>
    paths.map((p) => {
      const len = Math.max(1, p.approxLength);
      return (
        <path
          key={p.id}
          d={p.d}
          strokeWidth={p.strokeWidth}
          strokeOpacity={progress > 0 ? p.opacity : 0}
          strokeDasharray={len}
          strokeDashoffset={len * (1 - progress)}
        />
      );
    });

  return (
    <div
      className="relative z-20 flex min-h-[100dvh] w-full flex-col justify-between bg-[#050505] px-6 py-6 text-[#ede6d6] sm:px-12 sm:py-8 lg:px-16 lg:py-10"
      data-testid="manifestation-view"
    >
      <header className="flex w-full flex-wrap items-end justify-between gap-4 border-b border-[#e5a93b]/15 pb-5 pr-14">
        <div className="flex flex-col">
          <span className="text-xs tracking-[0.28em] uppercase text-[#e5a93b]/80 sm:text-sm">
            Manifesting Seal
          </span>
          <p className="mt-1 font-monument text-2xl font-semibold tracking-[0.18em] uppercase text-[#fff3cf] sm:text-3xl lg:text-4xl">
            {sigil.normalizedName}
          </p>
        </div>
        <div className="text-left sm:text-right">
          <span className="block text-xs tracking-[0.24em] uppercase text-[#ede6d6]/55 sm:text-sm">
            Seal Mark
          </span>
          <p className="mt-1 font-monument text-lg font-semibold tracking-[0.18em] uppercase text-[#e5a93b] sm:text-xl lg:text-2xl">
            {sigil.sigilCode}
          </p>
        </div>
      </header>

      <main className="my-auto grid w-full flex-1 grid-cols-1 items-center gap-8 py-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(360px,0.75fr)] lg:gap-14 lg:py-8">
        <div className="relative flex w-full items-center justify-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-4 rounded-full"
            style={{
              background: `radial-gradient(circle, rgba(${palette.auraRgb}, 0.16) 0%, rgba(5, 5, 5, 0) 68%)`,
              opacity: 0.45 + finalGlow * 0.55,
            }}
          />

          <svg
            viewBox={`0 0 ${geometry.viewBoxSize} ${geometry.viewBoxSize}`}
            className="relative z-10 aspect-square w-[min(86vw,440px)] max-w-full sm:w-[min(76vw,540px)] lg:w-[min(68vh,680px)]"
            role="img"
            aria-label={`Forming personal sigil for ${sigil.normalizedName}: step ${currentStage.step} of ${MANIFESTATION_STAGES.length}, ${currentStage.title}`}
          >
            <defs>
              <linearGradient
                id="manifest-gold-grad"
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
            </defs>

            {/* Stages 2–3: Symmetry Axes, Euler Radials & Golden Ratio Shells */}
            <g fill="none" stroke={palette.primaryHex}>
              {geometry.guides.symmetryAxes.map((ax, idx) => (
                <line
                  key={`sym-axis-${idx}`}
                  x1={ax.from.x}
                  y1={ax.from.y}
                  x2={ax.to.x}
                  y2={ax.to.y}
                  strokeWidth="1"
                  strokeDasharray="6 4"
                  strokeOpacity={axisProgress * 0.42}
                />
              ))}

              {geometry.guides.radialSpokes.map((spoke, i) => (
                <line
                  key={`spoke-${i}`}
                  x1={spoke.from.x}
                  y1={spoke.from.y}
                  x2={spoke.from.x + (spoke.to.x - spoke.from.x) * Math.min(1, axisProgress * 1.4)}
                  y2={spoke.from.y + (spoke.to.y - spoke.from.y) * Math.min(1, axisProgress * 1.4)}
                  strokeWidth="0.8"
                  strokeOpacity={axisProgress * 0.22}
                />
              ))}

              {[geometry.guides.radii.r0, geometry.guides.radii.r1, geometry.guides.radii.r2].map(
                (radius, idx) => {
                  const circumference = 2 * Math.PI * radius;
                  const draw = clamp01(ringProgress * 1.25 - idx * 0.12);
                  return (
                    <circle
                      key={`ring-${idx}`}
                      cx={cx}
                      cy={cy}
                      r={radius}
                      strokeWidth="1"
                      strokeOpacity={ringProgress * (0.32 - idx * 0.05)}
                      strokeDasharray={circumference}
                      strokeDashoffset={circumference * (1 - draw)}
                    />
                  );
                },
              )}
            </g>

            {/* Stages 4–5: Primary Architectural Frame */}
            <g fill="none" stroke="url(#manifest-gold-grad)" strokeLinecap="round" strokeLinejoin="round">
              {renderAnimatedGroup(primaryPaths, primaryProgress)}
            </g>

            {/* Stages 5–6: Secondary Interior Structure */}
            <g fill="none" stroke="url(#manifest-gold-grad)" strokeLinecap="round" strokeLinejoin="round">
              {renderAnimatedGroup(secondaryPaths, secondaryProgress)}
            </g>

            {/* Stage 7: Restrained Mathematical Ornamentation */}
            <g fill="none" stroke="url(#manifest-gold-grad)" strokeLinecap="round" strokeLinejoin="round">
              {renderAnimatedGroup(ornamentPaths, ornamentProgress)}
            </g>

            {/* Keystones & Accent Jewels */}
            <g>
              {geometry.nodes.map((node) => {
                const threshold =
                  node.role === 'primary'
                    ? primaryProgress
                    : node.role === 'secondary'
                      ? secondaryProgress
                      : ornamentProgress;
                return (
                  <circle
                    key={node.id}
                    cx={node.x}
                    cy={node.y}
                    r={node.radius * (0.65 + 0.35 * threshold)}
                    fill={palette.nodeHex}
                    fillOpacity={threshold * (node.role === 'ornament' ? 0.76 : 0.94)}
                  />
                );
              })}
            </g>
          </svg>
        </div>

        <div className="flex w-full max-w-xl flex-col items-center gap-6 justify-self-center text-center lg:items-start lg:justify-self-start lg:text-left">
          <div aria-live="polite" className="flex flex-col items-center gap-3 lg:items-start">
            <p className="text-sm tracking-[0.24em] uppercase text-[#e5a93b] sm:text-base lg:text-lg">
              Step {currentStage.step} of {MANIFESTATION_STAGES.length} — {currentStage.title}
            </p>
            <p className="max-w-[44ch] text-xl leading-relaxed text-[#ede6d6]/85 sm:text-2xl lg:text-3xl">
              {currentStage.caption}
            </p>
          </div>

          <div aria-hidden="true" className="h-[2px] w-full max-w-md bg-[#ede6d6]/15">
            <div
              className="h-full bg-[#e5a93b] transition-[width] duration-100"
              style={{ width: `${Math.round((elapsedMs / TOTAL_MANIFESTATION_MS) * 100)}%` }}
            />
          </div>

          <button
            type="button"
            onClick={() => {
              if (!completedRef.current) {
                completedRef.current = true;
                onComplete();
              }
            }}
            className="min-h-[48px] border border-[#ede6d6]/25 px-7 py-3 text-base tracking-[0.18em] uppercase text-[#ede6d6]/80 transition-colors hover:border-[#e5a93b] hover:text-[#fff3cf] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5a93b] sm:text-lg"
          >
            Reveal Now
          </button>
        </div>
      </main>
    </div>
  );
};
