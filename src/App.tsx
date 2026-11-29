/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sereneAudio } from './audio/sereneAudio';
import { LandingOverlay } from './components/LandingOverlay';
import { ManifestationView } from './components/ManifestationView';
import { NameEntryView } from './components/NameEntryView';
import { SigilRevealView } from './components/SigilRevealView';
import { KudurPhase, resolveInitialPhase } from './data/sumerianInscriptions';
import { DEFAULT_SIGIL_COLOR_ID } from './engine/sigilColors';
import { generateKudurSigil, KudurSigil } from './engine/sigilEngine';
import { SacredChamberScene } from './three/SacredChamberScene';
import {
  buildClearedShareUrl,
  buildSharedSigilUrl,
  parseSharedSigilParams,
} from './utils/sigilShare';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SacredChamberScene | null>(null);
  const transitionTimerRef = useRef<number | null>(null);

  const initialShared = useMemo(
    () => (typeof window !== 'undefined' ? parseSharedSigilParams(window.location.search) : null),
    [],
  );

  const [phase, setPhase] = useState<KudurPhase>(() => {
    if (initialShared) return 'name-entry';
    return resolveInitialPhase(typeof window !== 'undefined' ? window.location.search : '');
  });
  const [orbHovered, setOrbHovered] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const [nameInput, setNameInput] = useState(() => initialShared?.name ?? '');
  const [isGenerating, setIsGenerating] = useState(() => initialShared !== null);
  const [activeSigil, setActiveSigil] = useState<KudurSigil | null>(null);
  const [sigilColor, setSigilColor] = useState<string>(
    () => initialShared?.color ?? DEFAULT_SIGIL_COLOR_ID,
  );
  const [isMuted, setIsMuted] = useState(false);

  const phaseRef = useRef<KudurPhase>(phase);
  phaseRef.current = phase;

  const triggerOrbActivation = useCallback(() => {
    if (phaseRef.current !== 'landing') return;

    sereneAudio.playOrbEntry();
    setPhase('entering');
    sceneRef.current?.setStage('entering');
    sceneRef.current?.triggerEnergyWave();

    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = window.setTimeout(() => {
      setPhase('name-entry');
      sceneRef.current?.setStage('name-entry');
      transitionTimerRef.current = null;
    }, 1250);
  }, []);

  const handleSubmitName = useCallback(async (rawName: string) => {
    setIsGenerating(true);
    try {
      const result = await generateKudurSigil(rawName);
      if (!result.ok) {
        return;
      }
      setActiveSigil(result.sigil);
      setPhase('manifestation');
      sceneRef.current?.setStage('manifestation');
      sereneAudio.playLineFormation(new TextEncoder().encode(result.sigil.hashHex));
    } finally {
      setIsGenerating(false);
    }
  }, []);

  const handleManifestationComplete = useCallback(() => {
    setPhase('reveal');
    sceneRef.current?.setStage('reveal');
    sereneAudio.playRevelationResolution();
  }, []);

  const handleReturnToNameEntry = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', buildClearedShareUrl(window.location.href));
    }
    setPhase('name-entry');
    sceneRef.current?.setStage('name-entry');
  }, []);

  const handleToggleMute = useCallback(() => {
    setIsMuted(sereneAudio.toggleMute());
  }, []);

  useEffect(() => {
    if (!initialShared) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await generateKudurSigil(initialShared.name);
        if (!cancelled && result.ok) {
          setActiveSigil(result.sigil);
          setPhase('reveal');
          sceneRef.current?.setStage('reveal');
        }
      } finally {
        if (!cancelled) {
          setIsGenerating(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialShared]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (phase === 'reveal' && activeSigil) {
      const nextUrl = buildSharedSigilUrl(window.location.href, activeSigil.normalizedName, sigilColor);
      if (window.location.href !== nextUrl) {
        window.history.replaceState(null, '', nextUrl);
      }
    }
  }, [phase, activeSigil, sigilColor]);

  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    try {
      const controller = new SacredChamberScene(mountEl, phaseRef.current, {
        onOrbClick: () => triggerOrbActivation(),
        onOrbHoverChange: (hovered) => setOrbHovered(hovered),
        onContextLost: () => setWebglUnavailable(true),
      });
      sceneRef.current = controller;
    } catch {
      setWebglUnavailable(true);
    }

    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      sceneRef.current?.dispose();
      sceneRef.current = null;
      sereneAudio.dispose();
    };
  }, [triggerOrbActivation]);

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden bg-[#050505]">
      <div
        ref={canvasMountRef}
        className={`fixed inset-0 z-0 h-full w-full ${
          phase === 'landing' || phase === 'entering'
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0'
        }`}
        aria-hidden="true"
      />

      {phase !== 'landing' && (
        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={isMuted ? 'Unmute sound' : 'Mute sound'}
          aria-pressed={isMuted}
          className="fixed right-5 top-5 z-30 inline-flex h-11 w-11 items-center justify-center text-[#ede6d6]/60 transition-colors hover:text-[#e5a93b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5a93b] sm:right-10 sm:top-7"
        >
          {isMuted ? <VolumeX className="h-5 w-5" aria-hidden="true" /> : <Volume2 className="h-5 w-5" aria-hidden="true" />}
        </button>
      )}

      <LandingOverlay
        phase={phase}
        orbHovered={orbHovered}
        webglUnavailable={webglUnavailable}
        onActivateOrb={triggerOrbActivation}
      />

      {phase === 'name-entry' && (
        <NameEntryView
          value={nameInput}
          onChange={setNameInput}
          onSubmitName={handleSubmitName}
          isGenerating={isGenerating}
        />
      )}

      {phase === 'manifestation' && activeSigil && (
        <ManifestationView
          sigil={activeSigil}
          colorSelection={sigilColor}
          onComplete={handleManifestationComplete}
        />
      )}

      {phase === 'reveal' && activeSigil && (
        <SigilRevealView
          sigil={activeSigil}
          colorSelection={sigilColor}
          onChangeColor={setSigilColor}
          onReturnToNameEntry={handleReturnToNameEntry}
        />
      )}
    </div>
  );
}
