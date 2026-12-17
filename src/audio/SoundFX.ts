type AudioContextCtor = typeof AudioContext;

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: AudioContextCtor;
}

/**
 * Procedural Web Audio synthesizer for THE FOUNDERS.
 * Lazily initializes AudioContext on the first sound trigger (user gesture)
 * and fails silently if Web Audio is unavailable or muted.
 */
export class SoundFX {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(enabled ? 0.42 : 0.0, now, 0.015);
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): { ctx: AudioContext; out: GainNode } | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const win = window as WindowWithWebkitAudio;
      const Ctor = window.AudioContext ?? win.webkitAudioContext;
      if (!Ctor) return null;

      try {
        this.ctx = new Ctor();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.42;
        this.masterGain.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Ignore autoplay restriction rejections until next user gesture
      });
    }

    if (!this.masterGain) return null;
    return { ctx: this.ctx, out: this.masterGain };
  }

  private playTone(
    ctx: AudioContext,
    out: AudioNode,
    opts: {
      type: OscillatorType;
      freq: number;
      endFreq?: number;
      startTime: number;
      duration: number;
      peakGain: number;
      attack?: number;
    },
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freq, opts.startTime);
    if (opts.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.endFreq),
        opts.startTime + opts.duration,
      );
    }

    const attack = opts.attack ?? 0.006;
    gain.gain.setValueAtTime(0.0001, opts.startTime);
    gain.gain.linearRampToValueAtTime(opts.peakGain, opts.startTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

    osc.connect(gain);
    gain.connect(out);

    osc.start(opts.startTime);
    osc.stop(opts.startTime + opts.duration + 0.01);
  }

  private createNoiseBuffer(ctx: AudioContext, duration: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const frameCount = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = ctx.createBuffer(1, frameCount, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Crisp mechanical keystroke + subtle terminal blip */
  public playCodeClick(combo = 0): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Slight pitch jitter for natural typing feel
    const jitter = 0.97 + Math.random() * 0.06;
    // Combo sobe numa escala pentatônica (2 oitavas): o flow "soa" cada vez mais agudo.
    const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const idx = Math.max(0, Math.min(PENTA.length - 1, Math.floor(combo / 2)));
    const step = Math.pow(2, PENTA[idx] / 12) * 0.85;

    // Short filtered noise transient (mechanical switch tactile click)
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.028);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2800 * jitter, now);
    filter.Q.value = 2.2;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.22, now + 0.002);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.03);

    // Crisp terminal blip harmonic
    this.playTone(ctx, out, {
      type: 'triangle',
      freq: 760 * jitter * step,
      endFreq: 1120 * jitter * step,
      startTime: now,
      duration: 0.045,
      peakGain: 0.14,
      attack: 0.003,
    });
  }

  /** Commit crítico: "moeda" brilhante em duas notas + shimmer. */
  public playCritical(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    this.playTone(ctx, out, { type: 'square', freq: 987.77, startTime: now, duration: 0.07, peakGain: 0.07, attack: 0.002 });
    this.playTone(ctx, out, { type: 'square', freq: 1318.5, startTime: now + 0.065, duration: 0.26, peakGain: 0.08, attack: 0.002 });
    this.playTone(ctx, out, { type: 'sine', freq: 2637, endFreq: 3520, startTime: now + 0.07, duration: 0.3, peakGain: 0.05 });
  }

  /** Entrou numa faixa nova de flow: sweep ascendente curto. */
  public playFlowUp(level: number): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const base = 392 * Math.pow(2, Math.max(0, level - 1) * 4 / 12);
    [0, 4, 7, 12].forEach((semi, i) => {
      this.playTone(ctx, out, {
        type: 'triangle',
        freq: base * Math.pow(2, semi / 12),
        startTime: now + i * 0.05,
        duration: i === 3 ? 0.3 : 0.1,
        peakGain: 0.12,
      });
    });
  }

  /** Satisfying fintech cash / hire two-tone chime */
  public playBuy(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // G5 -> C6 bright coin/confirm interval
    this.playTone(ctx, out, {
      type: 'sine',
      freq: 783.99,
      startTime: now,
      duration: 0.14,
      peakGain: 0.2,
      attack: 0.005,
    });
    this.playTone(ctx, out, {
      type: 'triangle',
      freq: 1046.5,
      startTime: now + 0.065,
      duration: 0.24,
      peakGain: 0.22,
      attack: 0.005,
    });
    // Subtle metallic shimmer overtone
    this.playTone(ctx, out, {
      type: 'sine',
      freq: 2093.0,
      startTime: now + 0.07,
      duration: 0.18,
      peakGain: 0.07,
      attack: 0.004,
    });
  }

  /** Triumphant 4-note arpeggio fanfare (C5 - E5 - G5 - C6) */
  public playLevelUp(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.085;
      const isLast = idx === notes.length - 1;
      this.playTone(ctx, out, {
        type: 'triangle',
        freq,
        startTime: t,
        duration: isLast ? 0.52 : 0.2,
        peakGain: isLast ? 0.24 : 0.18,
        attack: 0.008,
      });
      this.playTone(ctx, out, {
        type: 'sine',
        freq: freq * 2,
        startTime: t + 0.005,
        duration: isLast ? 0.44 : 0.14,
        peakGain: isLast ? 0.09 : 0.06,
        attack: 0.008,
      });
    });
  }

  /** Rich luxury major-9th chord chime for closing high-ticket deals */
  public playDealSuccess(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Warm Dmaj9 bloom: D4, F#4, A4, C#5, E5, A5
    const chord = [293.66, 369.99, 440.0, 554.37, 659.25, 880.0];
    chord.forEach((freq, i) => {
      const t = now + i * 0.032;
      this.playTone(ctx, out, {
        type: i < 2 ? 'sine' : 'triangle',
        freq,
        startTime: t,
        duration: 0.78 - i * 0.04,
        peakGain: i < 2 ? 0.16 : 0.11,
        attack: 0.015,
      });
    });
  }

  /** Low muted tension buzz when negotiation falls through */
  public playDealFail(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.42);
    filter.connect(out);

    this.playTone(ctx, filter, {
      type: 'sawtooth',
      freq: 146.83,
      endFreq: 110.0,
      startTime: now,
      duration: 0.36,
      peakGain: 0.22,
      attack: 0.01,
    });
    this.playTone(ctx, filter, {
      type: 'sawtooth',
      freq: 155.56, // Slight minor-second dissonance for tension
      endFreq: 103.83,
      startTime: now + 0.04,
      duration: 0.36,
      peakGain: 0.16,
      attack: 0.01,
    });
  }

  /** Smooth aerodynamic jet/portal whoosh sweep for global travel */
  public playTravel(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const duration = 0.55;
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, duration);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.8;
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.24);
    filter.frequency.exponentialRampToValueAtTime(340, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + duration + 0.02);

    // Subtle rising synth tail
    this.playTone(ctx, out, {
      type: 'sine',
      freq: 260,
      endFreq: 520,
      startTime: now + 0.05,
      duration: 0.42,
      peakGain: 0.1,
      attack: 0.06,
    });
  }

  /** Subtle positive ping for smart puzzle choices */
  public playGoodChoice(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    this.playTone(ctx, out, {
      type: 'sine',
      freq: 659.25,
      startTime: now,
      duration: 0.12,
      peakGain: 0.16,
      attack: 0.005,
    });
    this.playTone(ctx, out, {
      type: 'sine',
      freq: 987.77,
      startTime: now + 0.055,
      duration: 0.18,
      peakGain: 0.14,
      attack: 0.005,
    });
  }

  /** Subtle warning thud for risky or bad puzzle choices */
  public playBadChoice(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    this.playTone(ctx, out, {
      type: 'triangle',
      freq: 175,
      endFreq: 78,
      startTime: now,
      duration: 0.16,
      peakGain: 0.24,
      attack: 0.004,
    });
    this.playTone(ctx, out, {
      type: 'sine',
      freq: 118,
      endFreq: 64,
      startTime: now + 0.02,
      duration: 0.18,
      peakGain: 0.18,
      attack: 0.004,
    });
  }
}
