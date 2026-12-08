import { SFX_PRESETS, type SfxId, type SfxPreset } from './sfxPresets';

const MASTER = 0.55;
const MAX_VOICES = 12;

/** Throttle rapid gunfire so the bus does not clip. */
const THROTTLE_MS: Partial<Record<SfxId, number>> = {
  minigun: 48,
  ak47: 70,
  minigunSpin: 85,
};

/**
 * Tiny Web Audio synth: one preset table, square/saw/noise voices.
 * Unlocks on first user gesture; M toggles mute in PlayScene.
 */
export class GameSfx {
  private ctx: AudioContext | null = null;
  private muted = false;
  private voices = 0;
  private lastPlayed = new Map<SfxId, number>();
  private noiseBuf: AudioBuffer | null = null;

  get isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) {
      return;
    }
    this.ctx = new Ctx();
    void this.ctx.resume();
    this.noiseBuf = this.makeNoiseBuffer(0.12);
  }

  play(id: SfxId): void {
    if (this.muted) {
      return;
    }
    if (!this.ctx) {
      return;
    }
    const throttle = THROTTLE_MS[id];
    if (throttle !== undefined) {
      const now = performance.now();
      const last = this.lastPlayed.get(id) ?? 0;
      if (now - last < throttle) {
        return;
      }
      this.lastPlayed.set(id, now);
    }
    if (this.voices >= MAX_VOICES) {
      return;
    }
    const preset = SFX_PRESETS[id];
    this.schedule(preset);
  }

  private schedule(preset: SfxPreset): void {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }
    const t0 = ctx.currentTime;
    const gain = ctx.createGain();
    const peak = preset.gain * MASTER;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + preset.attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + preset.duration);
    gain.connect(ctx.destination);

    this.voices += 1;
    const done = (): void => {
      this.voices = Math.max(0, this.voices - 1);
    };

    if (preset.wave === 'noise') {
      const buf = this.noiseBuf ?? this.makeNoiseBuffer(preset.duration);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(gain);
      src.onended = done;
      src.start(t0);
      src.stop(t0 + preset.duration);
      return;
    }

    const osc = ctx.createOscillator();
    osc.type = preset.wave;
    osc.frequency.setValueAtTime(preset.freq0, t0);
    const f1 = Math.max(30, preset.freq1);
    osc.frequency.exponentialRampToValueAtTime(f1, t0 + preset.duration * 0.92);
    osc.connect(gain);
    osc.onended = done;
    osc.start(t0);
    osc.stop(t0 + preset.duration);
  }

  private makeNoiseBuffer(seconds: number): AudioBuffer {
    const ctx = this.ctx;
    if (!ctx) {
      throw new Error('AudioContext is not ready');
    }
    const samples = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, samples, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < samples; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }
}