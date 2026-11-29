import React, { FormEvent, useMemo, useState } from 'react';
import { LANDING_TOP_INSCRIPTION } from '../data/sumerianInscriptions';
import { normalizeName } from '../engine/normalize';

interface NameEntryViewProps {
  value: string;
  onChange: (nextValue: string) => void;
  onSubmitName: (rawName: string) => void;
  isGenerating: boolean;
}

export const NameEntryView: React.FC<NameEntryViewProps> = ({
  value,
  onChange,
  onSubmitName,
  isGenerating,
}) => {
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);

  const validation = useMemo(() => normalizeName(value), [value]);
  const hasTyped = value.trim().length > 0;
  const showError =
    (!validation.valid && validation.reason === 'unsupported') ||
    (!validation.valid && validation.reason === 'too_long') ||
    (attemptedSubmit && !validation.valid);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setAttemptedSubmit(true);
    if (!validation.valid || isGenerating) {
      return;
    }
    onSubmitName(value);
  };

  return (
    <div className="relative z-20 flex min-h-[100dvh] w-full flex-col justify-between bg-[#050505] px-6 py-7 text-[#ede6d6] sm:px-12 sm:py-10 lg:px-16 lg:py-12">
      <header className="flex w-full items-center justify-between gap-4 border-b border-[#e5a93b]/15 pb-5 pr-14">
        <h1 className="font-monument text-3xl font-semibold tracking-[0.34em] text-[#ede6d6] sm:text-4xl lg:text-5xl">
          KUDUR
        </h1>
        <p
          className="font-cuneiform text-base tracking-[0.26em] text-[#e5a93b]/80 sm:text-lg lg:text-xl"
          lang="sux"
          aria-hidden="true"
        >
          {LANDING_TOP_INSCRIPTION.cuneiform}
        </p>
      </header>

      <main className="my-auto flex w-full flex-1 flex-col items-center justify-center py-8">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex w-full max-w-5xl flex-col items-center text-center"
        >
          <label
            htmlFor="kudur-name-input"
            className="mb-4 font-monument text-3xl font-normal tracking-[0.06em] text-[#ede6d6]/95 sm:text-5xl lg:text-6xl"
          >
            Inscribe Your Name
          </label>
          <p className="mb-10 max-w-[54ch] text-lg leading-relaxed text-[#ede6d6]/75 sm:mb-12 sm:text-xl lg:text-2xl">
            Each letter shapes a singular, timeless seal formed uniquely for your name.
          </p>

          <div className="w-full max-w-4xl">
            <input
              id="kudur-name-input"
              name="name"
              type="text"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="ALEXANDER VANCE"
              autoComplete="name"
              autoFocus
              aria-invalid={showError ? 'true' : 'false'}
              aria-describedby="kudur-name-status"
              className="w-full border-b border-[#e5a93b]/45 bg-transparent px-3 pb-4 text-center font-monument text-3xl uppercase tracking-[0.16em] text-[#fff3cf] placeholder:text-[#ede6d6]/25 focus:border-[#e5a93b] focus:outline-none sm:text-5xl lg:text-6xl"
            />
          </div>

          <div
            id="kudur-name-status"
            role="status"
            aria-live="polite"
            className="mt-5 min-h-[3.5rem] max-w-[56ch] text-center text-base leading-relaxed sm:text-lg lg:text-xl"
          >
            {showError ? (
              <p className="text-[#f4b183]" data-testid="name-validation-error">
                {validation.valid ? '' : validation.message}
              </p>
            ) : hasTyped && validation.valid ? (
              <p className="text-[#e5a93b]/90" data-testid="name-acceptance-cue">
                Accepted: <span className="font-semibold tracking-[0.12em] text-[#ede6d6]">{validation.normalized}</span>
                {' · '}
                {validation.letters.length} {validation.letters.length === 1 ? 'letter' : 'letters'}
                {validation.words.length > 1 ? ` · ${validation.words.length} words` : ''}
              </p>
            ) : (
              <p className="text-[#ede6d6]/60">
                Enter letters A–Z and spaces between words.
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isGenerating || (hasTyped && !validation.valid)}
            className="mt-8 inline-flex min-h-[52px] min-w-[240px] items-center justify-center border border-[#e5a93b]/65 bg-[#e5a93b]/10 px-10 py-4 font-monument text-base font-semibold tracking-[0.22em] uppercase text-[#fff3cf] transition-colors duration-200 hover:border-[#e5a93b] hover:bg-[#e5a93b]/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5a93b] disabled:cursor-not-allowed disabled:border-[#ede6d6]/20 disabled:bg-transparent disabled:text-[#ede6d6]/40 sm:min-h-[60px] sm:min-w-[300px] sm:text-lg lg:text-xl"
          >
            {isGenerating ? 'Forming…' : 'Create Sigil'}
          </button>
        </form>
      </main>

      <footer className="h-4" aria-hidden="true" />
    </div>
  );
};
