// D Dorian / ancient lyre scale frequencies (Hz) for serene, non-dissonant resonance
const LYRE_SCALE_HZ = [
  293.66, // D4
  329.63, // E4
  349.23, // F4
  440.0,  // A4
  523.25, // C5
  587.33, // D5
  659.25, // E5
  880.0,  // A5
] as const;

export class SereneSoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padGain: GainNode | null = null;
  private reverbInput: GainNode | null = null;
  private padOscillators: OscillatorNode[] = [];
  private scheduledTimeouts: number[] = [];
  private muted = false;
  private padStarted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        const ctx = new AudioCtx();
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -18;
        compressor.ratio.value = 3;
        compressor.connect(ctx.destination);

        const master = ctx.createGain();
        master.gain.value = this.muted ? 0 : 0.62;
        master.connect(compressor);

        // Warm sanctuary low-pass filter so tones feel soft and organic
        const warmth = ctx.createBiquadFilter();
        warmth.type = 'lowpass';
        warmth.frequency.value = 1400;
        warmth.Q.value = 0.5;
        warmth.connect(master);

        // Soft stereo-style damped feedback delay for temple resonance
        const reverbIn = ctx.createGain();
        reverbIn.gain.value = 1;
        reverbIn.connect(warmth);

        const delayL = ctx.createDelay(1.0);
        delayL.delayTime.value = 0.31;
        const delayR = ctx.createDelay(1.0);
        delayR.delayTime.value = 0.43;

        const dampL = ctx.createBiquadFilter();
        dampL.type = 'lowpass';
        dampL.frequency.value = 850;
        const dampR = ctx.createBiquadFilter();
        dampR.type = 'lowpass';
        dampR.frequency.value = 780;

        const fbL = ctx.createGain();
        fbL.gain.value = 0.32;
        const fbR = ctx.createGain();
        fbR.gain.value = 0.3;

        const wet = ctx.createGain();
        wet.gain.value = 0.38;

        reverbIn.connect(delayL);
        delayL.connect(dampL);
        dampL.connect(fbL);
        fbL.connect(delayR);
        delayR.connect(dampR);
        dampR.connect(fbR);
        fbR.connect(delayL);

        dampL.connect(wet);
        dampR.connect(wet);
        wet.connect(master);

        const padGain = ctx.createGain();
        padGain.gain.value = 0;
        padGain.connect(reverbIn);

        this.ctx = ctx;
        this.masterGain = master;
        this.reverbInput = reverbIn;
        this.padGain = padGain;
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  private startAmbientPad(targetLevel = 0.14): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.padGain) return;

    if (!this.padStarted) {
      this.padStarted = true;
      const droneVoices: Array<{ freq: number; gain: number; type: OscillatorType }> = [
        { freq: 73.42, gain: 0.34, type: 'sine' },     // D2 deep foundation
        { freq: 110.0, gain: 0.22, type: 'sine' },     // A2 fifth
        { freq: 146.83, gain: 0.16, type: 'triangle' }, // D3 warm body
        { freq: 220.0, gain: 0.08, type: 'sine' },     // A3 gentle sheen
      ];

      // Slow breathing modulation for organic warmth
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.08;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.025;
      lfo.connect(lfoDepth);
      lfoDepth.connect(this.padGain.gain);
      lfo.start();
      this.padOscillators.push(lfo);

      for (const v of droneVoices) {
        const osc = ctx.createOscillator();
        osc.type = v.type;
        osc.frequency.value = v.freq;

        const voiceGain = ctx.createGain();
        voiceGain.gain.value = v.gain;

        osc.connect(voiceGain);
        voiceGain.connect(this.padGain);
        osc.start();
        this.padOscillators.push(osc);
      }
    }

    const now = ctx.currentTime;
    this.padGain.gain.cancelScheduledValues(now);
    this.padGain.gain.setValueAtTime(this.padGain.gain.value, now);
    this.padGain.gain.linearRampToValueAtTime(targetLevel, now + 1.8);
  }

  private playSoftTone(
    freq: number,
    options: {
      delaySec?: number;
      attackSec?: number;
      decaySec?: number;
      peakGain?: number;
      type?: OscillatorType;
    } = {},
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.reverbInput) return;

    const {
      delaySec = 0,
      attackSec = 0.08,
      decaySec = 2.6,
      peakGain = 0.08,
      type = 'sine',
    } = options;

    const start = ctx.currentTime + delaySec;
    const stop = start + attackSec + decaySec + 0.1;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    // Subtle shimmer overtone an octave above at low level
    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, start);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peakGain, start + attackSec);
    env.gain.exponentialRampToValueAtTime(0.0001, start + attackSec + decaySec);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.value = 0.18;

    osc.connect(env);
    overtone.connect(overtoneGain);
    overtoneGain.connect(env);
    env.connect(this.reverbInput);

    osc.start(start);
    overtone.start(start);
    osc.stop(stop);
    overtone.stop(stop);
  }

  private clearScheduledFormation(): void {
    for (const id of this.scheduledTimeouts) {
      window.clearTimeout(id);
    }
    this.scheduledTimeouts = [];
  }

  /**
   * Plays when clicking the golden orb to enter the sanctuary:
   * a luminous singing-bowl wave that settles into a serene ambient drone.
   */
  public playOrbEntry(): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;

      this.clearScheduledFormation();
      this.startAmbientPad(0.15);

      // Luminous golden resonance chord synchronized with the expanding light wave
      this.playSoftTone(146.83, { delaySec: 0.0, attackSec: 0.12, decaySec: 3.6, peakGain: 0.11 });
      this.playSoftTone(220.0, { delaySec: 0.06, attackSec: 0.15, decaySec: 3.4, peakGain: 0.08 });
      this.playSoftTone(293.66, { delaySec: 0.16, attackSec: 0.12, decaySec: 3.8, peakGain: 0.07 });
      this.playSoftTone(440.0, { delaySec: 0.34, attackSec: 0.18, decaySec: 3.2, peakGain: 0.05 });
    } catch {
      // Ignore audio errors when playback is restricted
    }
  }

  /**
   * Plays serene ascending lyre/chime phrases while the sigil lines are forming.
   */
  public playLineFormation(seedBytes?: Uint8Array): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;

      this.clearScheduledFormation();
      this.startAmbientPad(0.19);

      // Schedule gentle, breathable harmonic chimes aligned with the 8 formation beats
      const beatTimesMs = [120, 720, 1420, 2220, 2850, 3450, 4150, 4750, 5250, 5850];
      beatTimesMs.forEach((ms, idx) => {
        const timer = window.setTimeout(() => {
          if (!this.ctx) return;
          const byte = seedBytes ? seedBytes[idx % seedBytes.length] : idx * 37;
          // Gentle rising tendency across the formation arc
          const baseIdx = Math.min(
            LYRE_SCALE_HZ.length - 1,
            Math.floor((idx / beatTimesMs.length) * 5) + (byte % 3),
          );
          const freq = LYRE_SCALE_HZ[baseIdx];
          this.playSoftTone(freq, {
            attackSec: 0.06,
            decaySec: 2.5,
            peakGain: 0.055,
            type: idx % 2 === 0 ? 'sine' : 'triangle',
          });
        }, ms);
        this.scheduledTimeouts.push(timer);
      });
    } catch {
      // Ignore audio errors
    }
  }

  /**
   * Resolves the formation music into a peaceful final chord when the sigil completes.
   */
  public playRevelationResolution(): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;

      this.clearScheduledFormation();
      this.startAmbientPad(0.11);

      this.playSoftTone(293.66, { delaySec: 0.0, attackSec: 0.12, decaySec: 3.5, peakGain: 0.065 });
      this.playSoftTone(440.0, { delaySec: 0.12, attackSec: 0.14, decaySec: 3.5, peakGain: 0.05 });
      this.playSoftTone(659.25, { delaySec: 0.26, attackSec: 0.16, decaySec: 3.8, peakGain: 0.04 });
    } catch {
      // Ignore audio errors
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      const ctx = this.ctx;
      if (ctx && this.masterGain) {
        const now = ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        this.masterGain.gain.linearRampToValueAtTime(this.muted ? 0 : 0.62, now + 0.25);
      }
    } catch {
      // Ignore
    }
    return this.muted;
  }

  public dispose(): void {
    this.clearScheduledFormation();
    for (const osc of this.padOscillators) {
      try {
        osc.stop();
      } catch {
        // Ignore already stopped
      }
    }
    this.padOscillators = [];
    this.padStarted = false;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const sereneAudio = new SereneSoundscape();
