import React from 'react';
import {
  KudurPhase,
  LANDING_ACTION_INSCRIPTION,
  LANDING_TOP_INSCRIPTION,
} from '../data/sumerianInscriptions';

interface LandingOverlayProps {
  phase: KudurPhase;
  orbHovered: boolean;
  webglUnavailable: boolean;
  onActivateOrb: () => void;
}

export const LandingOverlay: React.FC<LandingOverlayProps> = ({
  phase,
  orbHovered,
  webglUnavailable,
  onActivateOrb,
}) => {
  if (phase !== 'landing' && phase !== 'entering') {
    return null;
  }

  const isLanding = phase === 'landing';
  const isEntering = phase === 'entering';

  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between overflow-hidden"
      data-phase={phase}
    >
      {/* Expanding circular golden wave overlay during the entering transition */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_center,rgba(255,244,208,0.52)_0%,rgba(229,169,59,0.22)_36%,rgba(5,5,5,0)_72%)] transition-opacity duration-700 ${
          isEntering ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Fallback atmospheric orb visual if WebGL context is unavailable */}
      {webglUnavailable && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 flex items-center justify-center bg-[#050505]"
        >
          <button
            type="button"
            onClick={onActivateOrb}
            aria-label={LANDING_ACTION_INSCRIPTION.meaning}
            className="pointer-events-auto h-72 w-72 rounded-full border border-[#e5a93b]/55 bg-[radial-gradient(circle,rgba(229,169,59,0.22)_0%,rgba(12,8,4,0.95)_60%,#050505_100%)] shadow-[0_0_80px_rgba(229,169,59,0.25)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5a93b]"
          />
        </div>
      )}

      {/* Small verified Sumerian cuneiform inscription near the top */}
      <header
        className={`relative z-20 flex items-center justify-center px-6 pt-8 transition-opacity duration-500 sm:px-12 sm:pt-12 ${
          isLanding ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <p
          className="font-cuneiform text-xl tracking-[0.28em] text-[#ede6d6]/85 sm:text-2xl lg:text-[26px]"
          lang="sux"
          aria-label={LANDING_TOP_INSCRIPTION.meaning}
          title={LANDING_TOP_INSCRIPTION.meaning}
        >
          {LANDING_TOP_INSCRIPTION.cuneiform}
        </p>
      </header>

      {/* Single meaningful cuneiform interaction beneath the orb */}
      <main className="relative z-20 flex flex-1 items-end justify-center px-6 pb-8 sm:px-12 sm:pb-12">
        {isLanding && (
          <button
            type="button"
            onClick={onActivateOrb}
            aria-label={`${LANDING_ACTION_INSCRIPTION.transliteration} — ${LANDING_ACTION_INSCRIPTION.meaning}`}
            className={`pointer-events-auto group flex min-h-[52px] flex-col items-center justify-center px-8 py-4 transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5a93b] ${
              orbHovered
                ? 'text-[#fff3cf]'
                : 'text-[#ede6d6]/90 hover:text-[#fff3cf]'
            }`}
          >
            <span
              className={`font-cuneiform text-3xl tracking-[0.28em] transition-colors duration-300 sm:text-4xl lg:text-[42px] ${
                orbHovered ? 'text-[#fff3cf]' : 'text-[#e5a93b] group-hover:text-[#fff3cf]'
              }`}
              lang="sux"
            >
              {LANDING_ACTION_INSCRIPTION.cuneiform}
            </span>
          </button>
        )}
      </main>
    </div>
  );
};
