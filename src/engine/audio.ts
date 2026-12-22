import { GameMode, WeatherType } from '../types/game';

/**
 * Procedural WebAudio synthesizer for crisp UI feedback, 3D environmental ambience
 * (Bilbao rain, La Ría seagulls, subtle commercial murmur) and relaxing Sims-style
 * music in Build/Interior/Life modes — zero external audio files required.
 */
class SoundManager {
  private ctx: AudioContext | null = null;
  public enabled = true;
  public ambienceEnabled = true;

  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private townGain: GainNode | null = null;
  private ambienceStarted = false;
  private musicTimer = 0;
  private gullTimer = 6;
  private noteIndex = 0;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.85;
        this.masterGain.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && this.ctx.state === 'running' && !this.ambienceStarted) {
      this.startAmbienceBeds();
    }
    return this.ctx;
  }

  private startAmbienceBeds() {
    if (!this.ctx || !this.masterGain || this.ambienceStarted) return;
    this.ambienceStarted = true;

    // Shared seamless 3-second soft pink noise buffer for rain & gentle city air
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 3;
    const buf = this.ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.02) * 0.65;
    }

    // Rain bed (soft low-pass filtered drizzle)
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = buf;
    rainSrc.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1350;
    rainFilter.Q.value = 0.65;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter).connect(this.rainGain).connect(this.masterGain);
    rainSrc.start();

    // Soft urban/river murmur bed
    const townSrc = this.ctx.createBufferSource();
    townSrc.buffer = buf;
    townSrc.loop = true;
    const townFilter = this.ctx.createBiquadFilter();
    townFilter.type = 'lowpass';
    townFilter.frequency.value = 340;
    this.townGain = this.ctx.createGain();
    this.townGain.gain.value = 0;
    townSrc.connect(townFilter).connect(this.townGain).connect(this.masterGain);
    townSrc.start();
  }

  public setEnabled(v: boolean) {
    this.enabled = v;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(v ? 0.85 : 0, this.ctx.currentTime, 0.08);
    }
  }

  public setAmbienceEnabled(v: boolean) {
    this.ambienceEnabled = v;
    if (!v && this.ctx) {
      this.rainGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
      this.townGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
    }
  }

  /** Called smoothly from WorldEngine.animate() to modulate 3D environmental ambience & relaxing music */
  public updateAmbience(opts: {
    dt: number;
    weather: WeatherType;
    mode: GameMode;
    isNight: boolean;
    nearRiver: boolean;
    camDistance: number;
    asteNagusia?: boolean;
  }) {
    if (!this.enabled || !this.ambienceEnabled) {
      if (this.ctx && this.rainGain && this.townGain) {
        this.rainGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.18);
        this.townGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.18);
      }
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (!this.ambienceStarted) this.startAmbienceBeds();

    const now = this.ctx.currentTime;
    const zoomAtten = Math.max(0.25, Math.min(1, 56 / Math.max(18, opts.camDistance)));

    // 1. Rain drizzle bed
    const targetRain = opts.weather === 'rain' ? (opts.mode === 'interior' ? 0.025 : 0.075) * zoomAtten : 0;
    this.rainGain?.gain.setTargetAtTime(targetRain, now, 0.35);

    // 2. Subtle commercial / La Ría breeze murmur
    const targetTown = opts.mode === 'interior' ? 0.008 : (opts.isNight ? 0.015 : 0.032) * zoomAtten;
    this.townGain?.gain.setTargetAtTime(targetTown, now, 0.4);

    // 3. Occasional distant Cantabrian seagulls over La Ría on dry days
    if (!opts.isNight && opts.weather !== 'rain' && opts.nearRiver && opts.mode !== 'interior') {
      this.gullTimer -= opts.dt;
      if (this.gullTimer <= 0) {
        this.gullTimer = 9 + Math.random() * 14;
        this.playSeagull(zoomAtten * 0.024);
      }
    }

    // 4. Gentle relaxing Sims-inspired music (warm marimba/Rhodes arpeggio in Build/Interior, calm chord pad in Life/Town)
    this.musicTimer -= opts.dt;
    if (this.musicTimer <= 0) {
      const isBuildFeel = opts.mode === 'build' || opts.mode === 'interior';
      this.musicTimer = isBuildFeel ? 0.68 : 2.8;
      this.playRelaxingMusicNote(isBuildFeel);
    }
  }

  private playSeagull(vol: number) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 1580 + Math.random() * 340;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.18, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.48);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.55);
  }

  private playRelaxingMusicNote(isBuildFeel: boolean) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Warm Lydian/Major pentatonic progression inspired by classic life-sim soundtracks
    const buildScale = [261.63, 329.63, 392.0, 493.88, 523.25, 440.0, 392.0, 329.63, 293.66, 369.99, 440.0, 587.33];
    const lifeChords = [
      [261.63, 329.63, 392.0],
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
      [196.0, 246.94, 293.66],
    ];

    if (isBuildFeel) {
      const freq = buildScale[this.noteIndex % buildScale.length];
      this.noteIndex++;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.022, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
      osc.connect(gain).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.65);
    } else {
      const chord = lifeChords[this.noteIndex % lifeChords.length];
      this.noteIndex++;
      for (const freq of chord) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.009, now + 0.45);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.65);
        osc.connect(gain).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 2.7);
      }
    }
  }

  public playClick() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.06);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playCoin() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [880, 1318.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.065);
      gain.gain.setValueAtTime(0.055, now + i * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.16);
      osc.connect(gain).connect(this.masterGain!);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.18);
    });
  }

  public playBuild() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.16);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);

    const chime = ctx.createOscillator();
    const cGain = ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(523.25, now + 0.04);
    chime.frequency.setValueAtTime(659.25, now + 0.11);
    cGain.gain.setValueAtTime(0.05, now + 0.04);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    chime.connect(cGain).connect(this.masterGain);
    chime.start(now + 0.04);
    chime.stop(now + 0.25);
  }

  public playError() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.linearRampToValueAtTime(150, now + 0.14);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playMetro() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.09);
      g.gain.setValueAtTime(0.045, now + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.24);
      osc.connect(g).connect(this.masterGain!);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.26);
    });
  }

  public playPet(species: 'dog' | 'cat') {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = species === 'dog' ? 'triangle' : 'sine';
    if (species === 'dog') {
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.12);
    } else {
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(560, now + 0.28);
    }
    g.gain.setValueAtTime(0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (species === 'dog' ? 0.14 : 0.3));
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playParty() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.07);
      g.gain.setValueAtTime(0.055, now + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.28);
      osc.connect(g).connect(this.masterGain!);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.3);
    });
  }
}

export const soundManager = new SoundManager();
