import { AudioSettings } from '../types/game';

/** Процедурный синтезатор звука через Web Audio API (без внешних mp3) */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private tireGain: GainNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private settings: AudioSettings;
  private started = false;

  constructor(settings: AudioSettings) {
    this.settings = settings;
  }

  unlock(): void {
    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.settings.muted ? 0 : this.settings.master;
      this.masterGain.connect(ctx.destination);

      // Двигатель: два расстроенных осциллятора через мягкий фильтр
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 340;
      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0.0;
      engFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.osc1 = ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc1.frequency.value = 65;
      this.osc2 = ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc2.frequency.value = 130;
      this.osc1.connect(engFilter);
      this.osc2.connect(engFilter);
      this.osc1.start();
      this.osc2.start();

      // Визг/шум шин: белый шум через bandpass
      const bufSize = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;

      this.tireFilter = ctx.createBiquadFilter();
      this.tireFilter.type = 'bandpass';
      this.tireFilter.frequency.value = 1350;
      this.tireFilter.Q.value = 4.5;

      this.tireGain = ctx.createGain();
      this.tireGain.gain.value = 0;
      noise.connect(this.tireFilter);
      this.tireFilter.connect(this.tireGain);
      this.tireGain.connect(this.masterGain);
      noise.start();

      this.started = true;
    } catch {
      // Браузер мог заблокировать звук до клика
    }
  }

  updateSettings(settings: AudioSettings): void {
    this.settings = settings;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        settings.muted ? 0 : settings.master,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  updateFrame(rpm: number, redlineRpm: number, throttle: number, slipDeg: number, tireSquealFactor: number, paused: boolean): void {
    if (!this.started || !this.ctx || !this.osc1 || !this.osc2 || !this.engineGain || !this.tireGain || !this.tireFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (paused || this.settings.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.06);
      this.tireGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    const rpmNorm = Math.max(0, Math.min(1.15, rpm / Math.max(1000, redlineRpm)));
    const baseFreq = 42 + rpmNorm * 145;
    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.03);
    this.osc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.03);

    const engVol = (0.045 + throttle * 0.08 + rpmNorm * 0.04) * this.settings.engine;
    this.engineGain.gain.setTargetAtTime(engVol, now, 0.04);

    const squeal = Math.max(0, Math.min(1, (slipDeg - 10) / 34)) * tireSquealFactor;
    const tVol = squeal * 0.095 * this.settings.tires;
    this.tireGain.gain.setTargetAtTime(tVol, now, 0.04);
    this.tireFilter.frequency.setTargetAtTime(1050 + squeal * 520, now, 0.05);
  }

  playImpact(strength: number): void {
    if (!this.ctx || !this.masterGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.16);
    g.gain.setValueAtTime(Math.min(0.28, strength * 0.028) * this.settings.effects, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playChime(positive = true): void {
    if (!this.ctx || !this.masterGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(positive ? 520 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(positive ? 780 : 120, now + 0.14);
    g.gain.setValueAtTime(0.11 * this.settings.effects, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  getState(): string {
    return this.ctx ? this.ctx.state : 'idle';
  }

  dispose(): void {
    try {
      this.osc1?.stop();
      this.osc2?.stop();
      void this.ctx?.close();
    } catch {
      // игнорируем
    }
  }
}
