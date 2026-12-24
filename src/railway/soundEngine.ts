/**
 * 100% procedural Web Audio API synthesizer for EP3D / 62-382 electric train audio:
 * - AC VVVF traction inverter whine & filtered rail rolling hum modulated by real speed
 * - Pneumatic plug-sliding door chime (open/close two-tone alert)
 * - Dual-chord CIS broad-gauge air horn (311 Hz + 370 Hz)
 * - Station arrival chime
 *
 * Strictly zero external audio files (zero 404s) and unlocked cleanly on user toggle.
 */
export class RailwaySoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private motorOsc: OscillatorNode | null = null;
  private motorHarmonicOsc: OscillatorNode | null = null;
  private motorGain: GainNode | null = null;
  private railNoiseGain: GainNode | null = null;
  private enabled = false;
  private lastDoorState: 'open' | 'closed' | 'moving' = 'closed';

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggle(): boolean {
    if (this.enabled) {
      this.setEnabled(false);
    } else {
      this.setEnabled(true);
    }
    return this.enabled;
  }

  public setEnabled(on: boolean) {
    this.enabled = on;
    if (on) {
      this.ensureInitialized();
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0.28, this.ctx.currentTime, 0.08);
      }
    } else if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
    }
  }

  private ensureInitialized() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);

    // 1. AC Traction Motor / VVVF Inverter Hum
    const motorGain = ctx.createGain();
    motorGain.gain.value = 0.0;
    const motorFilter = ctx.createBiquadFilter();
    motorFilter.type = 'lowpass';
    motorFilter.frequency.value = 950;
    motorGain.connect(motorFilter);
    motorFilter.connect(master);

    const motorOsc = ctx.createOscillator();
    motorOsc.type = 'triangle';
    motorOsc.frequency.value = 95;
    motorOsc.connect(motorGain);
    motorOsc.start();

    const motorHarmonic = ctx.createOscillator();
    motorHarmonic.type = 'sine';
    motorHarmonic.frequency.value = 285;
    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.35;
    motorHarmonic.connect(harmGain);
    harmGain.connect(motorGain);
    motorHarmonic.start();

    // 2. Rail Wheel-on-Steel Rolling Rumble (procedural filtered noise buffer)
    const bufSize = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.4;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    const railFilter = ctx.createBiquadFilter();
    railFilter.type = 'bandpass';
    railFilter.frequency.value = 180;
    railFilter.Q.value = 0.9;

    const railGain = ctx.createGain();
    railGain.gain.value = 0.0;
    noiseSrc.connect(railFilter);
    railFilter.connect(railGain);
    railGain.connect(master);
    noiseSrc.start();

    this.ctx = ctx;
    this.masterGain = master;
    this.motorOsc = motorOsc;
    this.motorHarmonicOsc = motorHarmonic;
    this.motorGain = motorGain;
    this.railNoiseGain = railGain;
  }

  public updateTelemetry(speedKmh: number, doorsMoving: boolean, doorsOpen: boolean) {
    if (!this.enabled || !this.ctx || !this.motorOsc || !this.motorHarmonicOsc || !this.motorGain || !this.railNoiseGain) {
      return;
    }

    const now = this.ctx.currentTime;
    const speedNorm = Math.min(1, Math.max(0, speedKmh / 110));

    // VVVF inverter pitch rises smoothly with traction speed
    const baseFreq = 72 + speedNorm * 240;
    this.motorOsc.frequency.setTargetAtTime(baseFreq, now, 0.09);
    this.motorHarmonicOsc.frequency.setTargetAtTime(baseFreq * 2.98, now, 0.09);

    const motorLevel = speedKmh > 0.5 ? 0.04 + speedNorm * 0.14 : 0.004;
    this.motorGain.gain.setTargetAtTime(motorLevel, now, 0.1);

    const railLevel = speedKmh > 1 ? 0.03 + speedNorm * 0.24 : 0.0;
    this.railNoiseGain.gain.setTargetAtTime(railLevel, now, 0.12);

    const curDoorState = doorsMoving ? 'moving' : doorsOpen ? 'open' : 'closed';
    if (curDoorState === 'moving' && this.lastDoorState !== 'moving') {
      this.playDoorChime(!doorsOpen);
    }
    this.lastDoorState = curDoorState;
  }

  public playDoorChime(opening: boolean) {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = opening ? [587.33, 783.99] : [783.99, 523.25, 440];

    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + idx * 0.16;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  public playStationChime() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = now + idx * 0.14;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  }

  public playHorn() {
    if (!this.enabled) {
      this.setEnabled(true);
    }
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const freqs = [311.13, 369.99]; // Classic dual-tone railway air horn chord
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1150;
    filter.connect(this.masterGain);

    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.06);
      gain.gain.setValueAtTime(0.22, now + 0.65);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(now);
      osc.stop(now + 1.0);
    }
  }

  public dispose() {
    this.enabled = false;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
