class SoundEffectsEngine {
  private ctx: AudioContext | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private noiseGain: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }

    return this.ctx;
  }

  private ensureStaticGraph(ctx: AudioContext): void {
    if (this.noiseSource && this.noiseFilter && this.noiseGain) return;

    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const channel = buffer.getChannelData(0);

    // Pink-ish noise feels much warmer and closer to real analog FM/AM static
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      channel[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.14));
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2400;
    filter.Q.value = 0.75;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.noiseSource = source;
    this.noiseFilter = filter;
    this.noiseGain = gain;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public playMechanicalButton(heavy = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;

      // Solenoid / plunger low thud
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(heavy ? 135 : 175, now);
      osc.frequency.exponentialRampToValueAtTime(heavy ? 42 : 58, now + (heavy ? 0.06 : 0.035));

      oscGain.gain.setValueAtTime(heavy ? 0.24 : 0.16, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.065 : 0.04));

      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);

      // Plastic/chrome latch transient click
      const clickLen = Math.floor(ctx.sampleRate * 0.015);
      const clickBuf = ctx.createBuffer(1, clickLen, ctx.sampleRate);
      const data = clickBuf.getChannelData(0);
      for (let i = 0; i < clickLen; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (clickLen * 0.28));
      }
      const clickSrc = ctx.createBufferSource();
      clickSrc.buffer = clickBuf;

      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = heavy ? 1600 : 2400;
      hp.Q.value = 1.8;

      const clickGain = ctx.createGain();
      clickGain.gain.value = heavy ? 0.18 : 0.12;

      clickSrc.connect(hp);
      hp.connect(clickGain);
      clickGain.connect(ctx.destination);
      clickSrc.start(now);
    } catch {
      // Ignore audio engine edge errors
    }
  }

  public playKnobTick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.012);

      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.014);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.016);
    } catch {
      // Ignore
    }
  }

  public playPresetSaveBeep(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const freqs = [1046.5, 1318.5];
      freqs.forEach((f, idx) => {
        const start = now + idx * 0.085;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.08);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.085);
      });
    } catch {
      // Ignore
    }
  }

  public setStaticLevel(level: number, isAm: boolean, masterVolume: number): void {
    const clamped = Math.max(0, Math.min(1, level)) * Math.max(0, Math.min(1, masterVolume));
    if (clamped <= 0.001 && !this.ctx) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      this.ensureStaticGraph(ctx);
      if (!this.noiseFilter || !this.noiseGain) return;

      const now = ctx.currentTime;
      this.noiseFilter.frequency.setTargetAtTime(isAm ? 1150 : 2850, now, 0.04);
      this.noiseFilter.Q.setTargetAtTime(isAm ? 1.55 : 0.72, now, 0.04);
      this.noiseGain.gain.setTargetAtTime(clamped * (isAm ? 0.14 : 0.1), now, 0.04);
    } catch {
      // Ignore
    }
  }
}

export const soundEffects = new SoundEffectsEngine();
