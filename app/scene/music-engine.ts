export type MusicTrackId = "silent-night" | "jingle-bells" | "we-wish" | "starlight" | "custom";

export type MusicTrackMeta = {
  id: Exclude<MusicTrackId, "custom">;
  title: string;
  subtitle: string;
  bpm: number;
};

export const MUSIC_TRACKS: ReadonlyArray<MusicTrackMeta> = [
  { id: "silent-night", title: "平安夜", subtitle: "毛毡钢琴与温润弦乐", bpm: 84 },
  { id: "starlight", title: "雪夜幻想曲", subtitle: "星河竖琴与水晶八音盒", bpm: 74 },
  { id: "we-wish", title: "祝你圣诞快乐", subtitle: "暖金圆舞曲八音盒", bpm: 124 },
  { id: "jingle-bells", title: "铃儿响叮当", subtitle: "轻快雪橇银铃变奏", bpm: 126 },
];

export type AudioSample = {
  playing: boolean;
  bass: number;
  mid: number;
  treble: number;
  energy: number;
  beat: number;
  bars: Float32Array;
};

type NoteEvent = {
  beat: number;
  midi: number;
  dur: number;
  vel?: number;
};

type ChordEvent = {
  beat: number;
  notes: number[];
  dur: number;
  vel?: number;
};

type SongChart = {
  bpm: number;
  loopBeats: number;
  sleighBells?: number[];
  melody: NoteEvent[];
  chords: ChordEvent[];
  arpeggioStyle: "waltz" | "cradle" | "bounce" | "dream";
};

function midiToFreq(midi: number) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function seq(entries: ReadonlyArray<[number | null, number, number?]>, startBeat = 0): NoteEvent[] {
  const out: NoteEvent[] = [];
  let cursor = startBeat;
  for (const [midi, dur, vel] of entries) {
    if (midi !== null) {
      out.push({ beat: cursor, midi, dur, vel: vel ?? 0.84 });
    }
    cursor += dur;
  }
  return out;
}

const CHARTS: Record<Exclude<MusicTrackId, "custom">, SongChart> = {
  "silent-night": {
    bpm: 84,
    loopBeats: 72,
    arpeggioStyle: "cradle",
    // Sung cleanly in C5-F6 warm celesta/felt-piano register, separated from low harp chords
    melody: seq([
      [79, 1.5, 0.86], [81, 0.5, 0.72], [79, 1, 0.76], [76, 3, 0.82],
      [79, 1.5, 0.86], [81, 0.5, 0.72], [79, 1, 0.76], [76, 3, 0.82],
      [86, 2, 0.90], [86, 1, 0.78], [83, 3, 0.84],
      [84, 2, 0.88], [84, 1, 0.76], [79, 3, 0.80],
      [81, 2, 0.86], [81, 1, 0.76], [84, 1.5, 0.90], [83, 0.5, 0.74], [81, 1, 0.78],
      [79, 1.5, 0.86], [81, 0.5, 0.72], [79, 1, 0.76], [76, 3, 0.82],
      [81, 2, 0.86], [81, 1, 0.76], [84, 1.5, 0.90], [83, 0.5, 0.74], [81, 1, 0.78],
      [79, 1.5, 0.86], [81, 0.5, 0.72], [79, 1, 0.76], [76, 3, 0.82],
      [86, 2, 0.92], [86, 1, 0.80], [89, 1.5, 0.94], [86, 0.5, 0.76], [83, 1, 0.82],
      [84, 3, 0.90], [88, 3, 0.92],
      [84, 1, 0.84], [79, 1, 0.76], [76, 1, 0.72], [79, 1.5, 0.82], [77, 0.5, 0.70], [74, 1, 0.72],
      [72, 6, 0.88],
    ]),
    chords: [
      { beat: 0, notes: [48, 55, 60, 64], dur: 6 },
      { beat: 6, notes: [48, 55, 60, 64], dur: 6 },
      { beat: 12, notes: [43, 50, 55, 59], dur: 6 },
      { beat: 18, notes: [48, 55, 60, 64], dur: 6 },
      { beat: 24, notes: [41, 48, 53, 57], dur: 6 },
      { beat: 30, notes: [48, 55, 60, 64], dur: 6 },
      { beat: 36, notes: [41, 48, 53, 57], dur: 6 },
      { beat: 42, notes: [48, 55, 60, 64], dur: 6 },
      { beat: 48, notes: [43, 50, 53, 59], dur: 6 },
      { beat: 54, notes: [48, 55, 60, 64], dur: 6 },
      { beat: 60, notes: [48, 55, 60], dur: 3 },
      { beat: 63, notes: [43, 50, 53, 59], dur: 3 },
      { beat: 66, notes: [36, 48, 55, 60, 64], dur: 6 },
    ],
  },

  starlight: {
    bpm: 74,
    loopBeats: 32,
    arpeggioStyle: "dream",
    melody: seq([
      [77, 1.5, 0.82], [81, 0.5, 0.76], [84, 1, 0.88], [86, 1, 0.90],
      [81, 2.5, 0.82], [77, 1.5, 0.74],
      [79, 1.5, 0.84], [81, 0.5, 0.76], [77, 1, 0.80], [74, 1, 0.76],
      [72, 3, 0.80], [null, 1],
      [74, 1.5, 0.84], [77, 0.5, 0.78], [81, 1, 0.88], [84, 1, 0.92],
      [81, 2, 0.86], [79, 2, 0.80],
      [77, 1, 0.82], [76, 1, 0.78], [74, 1, 0.76], [72, 1, 0.74],
      [74, 2, 0.82], [77, 2, 0.86],
    ]),
    chords: [
      { beat: 0, notes: [41, 48, 53, 57, 64], dur: 8 },
      { beat: 8, notes: [38, 45, 53, 57, 64], dur: 8 },
      { beat: 16, notes: [46, 53, 58, 62, 65], dur: 4 },
      { beat: 20, notes: [45, 52, 57, 60, 64], dur: 4 },
      { beat: 24, notes: [43, 50, 55, 58, 62], dur: 4 },
      { beat: 28, notes: [48, 55, 58, 62, 64], dur: 4 },
    ],
  },

  "we-wish": {
    bpm: 124,
    loopBeats: 48,
    arpeggioStyle: "waltz",
    melody: seq([
      [74, 1, 0.76],
      [79, 1, 0.88], [79, 0.5, 0.76], [81, 0.5, 0.78], [79, 0.5, 0.76], [78, 0.5, 0.74],
      [76, 1, 0.84], [76, 1, 0.78], [76, 1, 0.80],
      [81, 1, 0.88], [81, 0.5, 0.76], [83, 0.5, 0.80], [81, 0.5, 0.76], [79, 0.5, 0.74],
      [78, 1, 0.84], [74, 1, 0.78], [74, 1, 0.80],
      [83, 1, 0.90], [83, 0.5, 0.78], [84, 0.5, 0.82], [83, 0.5, 0.78], [81, 0.5, 0.76],
      [79, 1, 0.86], [76, 1, 0.80], [74, 0.5, 0.74], [74, 0.5, 0.76],
      [76, 1, 0.82], [81, 1, 0.86], [78, 1, 0.84],
      [79, 2, 0.90], [74, 1, 0.78],
      [79, 1, 0.86], [79, 1, 0.82], [79, 1, 0.84],
      [78, 2, 0.86], [78, 1, 0.78],
      [79, 1, 0.86], [78, 1, 0.82], [76, 1, 0.80],
      [74, 2, 0.84], [81, 1, 0.84],
      [83, 1, 0.90], [81, 0.5, 0.80], [81, 0.5, 0.76], [79, 0.5, 0.80], [79, 0.5, 0.76],
      [86, 1, 0.92], [74, 1, 0.78], [74, 0.5, 0.74], [74, 0.5, 0.76],
      [76, 1, 0.82], [81, 1, 0.86], [78, 1, 0.84],
      [79, 2, 0.92],
    ]),
    chords: [
      { beat: 1, notes: [43, 50, 55, 59], dur: 3 },
      { beat: 4, notes: [48, 52, 55, 60], dur: 3 },
      { beat: 7, notes: [45, 52, 55, 60], dur: 3 },
      { beat: 10, notes: [50, 54, 57, 60], dur: 3 },
      { beat: 13, notes: [43, 50, 55, 59], dur: 3 },
      { beat: 16, notes: [40, 47, 52, 55], dur: 3 },
      { beat: 19, notes: [48, 52, 57], dur: 2 },
      { beat: 21, notes: [50, 54, 57, 60], dur: 1 },
      { beat: 22, notes: [43, 50, 55, 59], dur: 3 },
      { beat: 25, notes: [43, 50, 55, 59], dur: 3 },
      { beat: 28, notes: [42, 50, 54, 57], dur: 3 },
      { beat: 31, notes: [40, 47, 52, 55], dur: 3 },
      { beat: 34, notes: [50, 54, 57, 60], dur: 3 },
      { beat: 37, notes: [43, 50, 55, 59], dur: 3 },
      { beat: 40, notes: [47, 54, 57, 62], dur: 3 },
      { beat: 43, notes: [45, 52, 55], dur: 1 },
      { beat: 44, notes: [50, 54, 57, 60], dur: 2 },
      { beat: 46, notes: [43, 50, 55, 59], dur: 2 },
    ],
  },

  "jingle-bells": {
    bpm: 126,
    loopBeats: 64,
    sleighBells: [1, 3],
    arpeggioStyle: "bounce",
    melody: seq([
      [76, 1, 0.86], [76, 1, 0.78], [76, 2, 0.90],
      [76, 1, 0.86], [76, 1, 0.78], [76, 2, 0.90],
      [76, 1, 0.88], [79, 1, 0.92], [72, 1.5, 0.84], [74, 0.5, 0.76],
      [76, 4, 0.90],
      [77, 1, 0.88], [77, 1, 0.80], [77, 1.5, 0.86], [77, 0.5, 0.74],
      [77, 1, 0.82], [76, 1, 0.84], [76, 1, 0.78], [76, 0.5, 0.72], [76, 0.5, 0.74],
      [76, 1, 0.84], [74, 1, 0.80], [74, 1, 0.76], [76, 1, 0.84],
      [74, 2, 0.82], [79, 2, 0.92],

      [76, 1, 0.86], [76, 1, 0.78], [76, 2, 0.90],
      [76, 1, 0.86], [76, 1, 0.78], [76, 2, 0.90],
      [76, 1, 0.88], [79, 1, 0.92], [72, 1.5, 0.84], [74, 0.5, 0.76],
      [76, 4, 0.90],
      [77, 1, 0.88], [77, 1, 0.80], [77, 1.5, 0.86], [77, 0.5, 0.74],
      [77, 1, 0.82], [76, 1, 0.84], [76, 1, 0.78], [76, 0.5, 0.72], [76, 0.5, 0.74],
      [79, 1, 0.92], [79, 1, 0.86], [77, 1, 0.84], [74, 1, 0.80],
      [72, 4, 0.92],
    ]),
    chords: [
      { beat: 0, notes: [48, 55, 60, 64], dur: 4 },
      { beat: 4, notes: [48, 55, 60, 64], dur: 4 },
      { beat: 8, notes: [48, 55, 60, 64], dur: 4 },
      { beat: 12, notes: [48, 55, 60, 64], dur: 4 },
      { beat: 16, notes: [41, 48, 53, 57], dur: 4 },
      { beat: 20, notes: [48, 55, 60, 64], dur: 4 },
      { beat: 24, notes: [50, 54, 57, 62], dur: 4 },
      { beat: 28, notes: [43, 50, 55, 59], dur: 4 },
      { beat: 32, notes: [48, 55, 60, 64], dur: 4 },
      { beat: 36, notes: [48, 55, 60, 64], dur: 4 },
      { beat: 40, notes: [48, 55, 60, 64], dur: 4 },
      { beat: 44, notes: [48, 55, 60, 64], dur: 4 },
      { beat: 48, notes: [41, 48, 53, 57], dur: 4 },
      { beat: 52, notes: [48, 55, 60, 64], dur: 4 },
      { beat: 56, notes: [43, 50, 53, 59], dur: 4 },
      { beat: 60, notes: [48, 55, 60, 64], dur: 4 },
    ],
  },
};

// Warm damped concert-hall impulse response with 24ms natural pre-delay and smooth high-frequency rolloff.
function createWarmHallImpulse(ctx: AudioContext, seconds = 2.9, decay = 2.8) {
  const rate = ctx.sampleRate;
  const preDelay = Math.floor(rate * 0.024);
  const length = Math.floor(rate * seconds);
  const buffer = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp1 = 0;
    let lp2 = 0;
    for (let i = preDelay; i < length; i++) {
      const t = (i - preDelay) / (length - preDelay);
      const env = Math.pow(1 - t, decay) * Math.min(1, (i - preDelay) / (rate * 0.018));
      const white = Math.random() * 2 - 1;
      // Progressive high-frequency air absorption as reverb decays
      const damp = 0.72 + 0.22 * t;
      lp1 = lp1 * damp + white * (1 - damp);
      lp2 = lp2 * damp + lp1 * (1 - damp);
      data[i] = lp2 * env * 0.92;
    }
  }
  return buffer;
}

// Brown/pink-weighted noise buffer for realistic distant firework thumps & air whooshes.
function createNoiseBuffers(ctx: AudioContext) {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * 1.6);
  const white = ctx.createBuffer(1, len, rate);
  const warm = ctx.createBuffer(1, len, rate);
  const wData = white.getChannelData(0);
  const bData = warm.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const n = Math.random() * 2 - 1;
    wData[i] = n;
    last = (last + 0.055 * n) / 1.055;
    bData[i] = last * 3.4;
  }
  return { white, warm };
}

export class WinterMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private customGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> = new Uint8Array(128);
  private whiteNoise: AudioBuffer | null = null;
  private warmNoise: AudioBuffer | null = null;

  // Optional local custom user audio file (<audio> routed into the live Web Audio Analyser!)
  private customAudioEl: HTMLAudioElement | null = null;
  private customSourceNode: MediaElementAudioSourceNode | null = null;
  private customObjectUrl: string | null = null;
  private customTitle: string | null = null;

  private trackId: MusicTrackId = "silent-night";
  private playing = false;
  private volume = 0.72;
  private sfxEnabled = true;

  private schedulerTimer: number | null = null;
  private nextBeat = 0;
  private nextBeatTime = 0;
  private readonly lookaheadSec = 0.18;

  private smoothBass = 0;
  private smoothMid = 0;
  private smoothTreble = 0;
  private smoothEnergy = 0;
  private beatPulse = 0;
  private prevBass = 0;
  private readonly bars = new Float32Array(16);
  private readonly sampleResult: AudioSample = {
    playing: false,
    bass: 0,
    mid: 0,
    treble: 0,
    energy: 0,
    beat: 0,
    bars: this.bars,
  };

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Warm mastering EQ: gentle low warmth + silky treble shelf removing any harsh digital glare
      const lowShelf = ctx.createBiquadFilter();
      lowShelf.type = "lowshelf";
      lowShelf.frequency.value = 175;
      lowShelf.gain.value = 2.4;

      const highShelf = ctx.createBiquadFilter();
      highShelf.type = "highshelf";
      highShelf.frequency.value = 3200;
      highShelf.gain.value = -4.5;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 22;
      compressor.ratio.value = 3.2;
      compressor.attack.value = 0.015;
      compressor.release.value = 0.28;

      const master = ctx.createGain();
      master.gain.value = this.volume;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.80;
      this.freqBins = new Uint8Array(analyser.frequencyBinCount);

      const musicGain = ctx.createGain();
      musicGain.gain.value = 0.90;

      const sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.94;

      const customGain = ctx.createGain();
      customGain.gain.value = 0.92;

      const dry = ctx.createGain();
      dry.gain.value = 0.68;

      const reverb = ctx.createConvolver();
      reverb.buffer = createWarmHallImpulse(ctx);
      const wet = ctx.createGain();
      wet.gain.value = 0.64;

      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 1.0;

      musicGain.connect(dry);
      musicGain.connect(reverbSend);
      sfxGain.connect(dry);
      sfxGain.connect(reverbSend);

      dry.connect(lowShelf);
      reverbSend.connect(reverb);
      reverb.connect(wet);
      wet.connect(lowShelf);

      lowShelf.connect(highShelf);
      highShelf.connect(compressor);
      // User's own mastered MP3/WAV goes cleanly straight to compressor -> master -> analyser
      customGain.connect(compressor);

      compressor.connect(master);
      master.connect(analyser);
      analyser.connect(ctx.destination);

      const noises = createNoiseBuffers(ctx);
      this.whiteNoise = noises.white;
      this.warmNoise = noises.warm;

      this.masterGain = master;
      this.musicGain = musicGain;
      this.sfxGain = sfxGain;
      this.customGain = customGain;
      this.reverbSend = reverbSend;
      this.analyser = analyser;
    }

    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  // Silky felt-piano / crystal celesta melody voice (pure sine + warm integer harmonics + soft felt hammer).
  private playFeltCelesta(ctx: AudioContext, freq: number, time: number, dur: number, vel: number, panValue = 0) {
    if (!this.musicGain) return;
    const t = time + (Math.random() - 0.5) * 0.008; // organic micro-humanization
    const out = ctx.createGain();
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.setValueAtTime(Math.max(-0.48, Math.min(0.48, panValue)), t);
      out.connect(pan);
      pan.connect(this.musicGain);
    } else {
      out.connect(this.musicGain);
    }

    const release = Math.min(3.1, Math.max(0.95, dur * 1.6));
    const peak = 0.145 * vel;
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(peak, t + 0.018);
    out.gain.exponentialRampToValueAtTime(peak * 0.36, t + 0.34);
    out.gain.exponentialRampToValueAtTime(0.0001, t + release);

    // Pure warm fundamental
    const fund = ctx.createOscillator();
    fund.type = "sine";
    fund.frequency.setValueAtTime(freq, t);
    fund.connect(out);

    // Warm 2nd octave overtone (soft celesta glow, fast organic decay)
    const oct = ctx.createOscillator();
    oct.type = "sine";
    oct.frequency.setValueAtTime(freq * 2, t);
    const octGain = ctx.createGain();
    octGain.gain.setValueAtTime(0.20 * vel, t);
    octGain.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.62, release * 0.48));
    oct.connect(octGain);
    octGain.connect(out);

    // Subtle 3rd harmonic crystalline touch (gentle, never metallic)
    if (freq < 1100) {
      const third = ctx.createOscillator();
      third.type = "sine";
      third.frequency.setValueAtTime(freq * 3, t);
      const thirdGain = ctx.createGain();
      thirdGain.gain.setValueAtTime(0.055 * vel, t);
      thirdGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      third.connect(thirdGain);
      thirdGain.connect(out);
      third.start(t);
      third.stop(t + 0.18);
    }

    // Ultra-soft felt hammer tap for acoustic realism
    if (this.warmNoise) {
      const tap = ctx.createBufferSource();
      tap.buffer = this.warmNoise;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(Math.min(1800, freq * 1.4), t);
      bp.Q.value = 1.6;
      const tapGain = ctx.createGain();
      tapGain.gain.setValueAtTime(0.0001, t);
      tapGain.gain.linearRampToValueAtTime(0.022 * vel, t + 0.004);
      tapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
      tap.connect(bp);
      bp.connect(tapGain);
      tapGain.connect(out);
      tap.start(t, Math.random() * 0.5, 0.045);
    }

    fund.start(t);
    oct.start(t);
    fund.stop(t + release + 0.06);
    oct.stop(t + Math.min(0.7, release) + 0.05);
  }

  // Deep mellow acoustic harp pluck tucked cleanly beneath the melody register.
  private playAcousticHarp(ctx: AudioContext, freq: number, time: number, dur: number, vel: number, panValue = 0) {
    if (!this.musicGain) return;
    const t = time + (Math.random() - 0.5) * 0.01;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(1550, freq * 4.2), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.35), t + Math.min(1.4, dur));

    const out = ctx.createGain();
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    lp.connect(out);
    if (pan) {
      pan.pan.setValueAtTime(Math.max(-0.48, Math.min(0.48, panValue)), t);
      out.connect(pan);
      pan.connect(this.musicGain);
    } else {
      out.connect(this.musicGain);
    }

    const release = Math.min(2.8, Math.max(0.85, dur * 1.35));
    const peak = 0.11 * vel;
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(peak, t + 0.016);
    out.gain.exponentialRampToValueAtTime(0.0001, t + release);

    const osc1 = ctx.createOscillator();
    osc1.type = "triangle";
    osc1.frequency.setValueAtTime(freq, t);
    const osc2 = ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(freq, t);
    const sineMix = ctx.createGain();
    sineMix.gain.value = 0.65;

    osc1.connect(lp);
    osc2.connect(sineMix);
    sineMix.connect(lp);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + release + 0.06);
    osc2.stop(t + release + 0.06);
  }

  // Zero-sawtooth silky chamber string choir pad (detuned pure sine + 24dB/oct warm lowpass).
  private playVelvetStrings(ctx: AudioContext, notes: number[], time: number, dur: number, vel: number) {
    if (!this.musicGain) return;
    const lp1 = ctx.createBiquadFilter();
    lp1.type = "lowpass";
    lp1.frequency.setValueAtTime(620, time);
    lp1.Q.value = 0.55;

    const lp2 = ctx.createBiquadFilter();
    lp2.type = "lowpass";
    lp2.frequency.setValueAtTime(780, time);
    lp2.Q.value = 0.55;

    const env = ctx.createGain();
    const peak = (0.072 * vel) / Math.max(2, notes.length * 0.72);
    const atk = Math.min(0.95, dur * 0.38);
    const rel = Math.min(1.4, dur * 0.45);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + atk);
    env.gain.setValueAtTime(peak * 0.88, time + Math.max(atk, dur - rel));
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.42);

    lp1.connect(lp2);
    lp2.connect(env);
    env.connect(this.musicGain);

    for (let i = 0; i < notes.length; i++) {
      const f = midiToFreq(notes[i]);
      // Pair of gently detuned pure sines creates lush warm chorus without any harsh buzz
      for (const detune of [-4.5, 4.5]) {
        const osc = ctx.createOscillator();
        osc.type = i === 0 && detune < 0 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(f, time);
        osc.detune.setValueAtTime(detune, time);
        const g = ctx.createGain();
        g.gain.value = osc.type === "triangle" ? 0.35 : 0.65;
        osc.connect(g);
        g.connect(lp1);
        osc.start(time);
        osc.stop(time + dur + 0.48);
      }
    }
  }

  // Ultra-delicate winter sleigh bell shimmer.
  private playSleighBell(ctx: AudioContext, time: number, vel = 0.32) {
    if (!this.musicGain || !this.whiteNoise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoise;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(6400 + Math.random() * 1200, time);
    bp.Q.value = 9.0;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.026 * vel, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.085);
    src.connect(bp);
    bp.connect(env);
    env.connect(this.musicGain);
    src.start(time, Math.random() * 0.4, 0.1);
  }

  private scheduleBeatSlice(ctx: AudioContext, chart: SongChart, beatStart: number, beatEnd: number, timeStart: number, secPerBeat: number) {
    const loop = chart.loopBeats;
    const modStart = ((beatStart % loop) + loop) % loop;
    const span = beatEnd - beatStart;

    const inWindow = (eventBeat: number) => {
      let delta = eventBeat - modStart;
      if (delta < -0.0001) delta += loop;
      return delta >= -0.0001 && delta < span - 0.0001 ? delta : -1;
    };

    for (const ev of chart.melody) {
      const d = inWindow(ev.beat);
      if (d < 0) continue;
      const t = timeStart + d * secPerBeat;
      const pan = ((ev.midi - 78) / 14) * 0.32;
      this.playFeltCelesta(ctx, midiToFreq(ev.midi), t, ev.dur * secPerBeat, ev.vel ?? 0.84, pan);
    }

    for (const ch of chart.chords) {
      const d = inWindow(ch.beat);
      if (d < 0) continue;
      const t = timeStart + d * secPerBeat;
      const durSec = ch.dur * secPerBeat;
      this.playVelvetStrings(ctx, ch.notes, t, durSec, ch.vel ?? 0.85);

      const notes = ch.notes;
      if (chart.arpeggioStyle === "cradle") {
        const steps = Math.min(6, Math.max(3, Math.round(ch.dur)));
        for (let k = 0; k < steps; k++) {
          const idx = k < notes.length ? k : notes.length - 1 - (k - notes.length + 1);
          const n = notes[Math.max(0, Math.min(notes.length - 1, idx))];
          const pan = -0.28 + (k / Math.max(1, steps - 1)) * 0.56;
          this.playAcousticHarp(ctx, midiToFreq(n), t + k * secPerBeat, secPerBeat * 2.2, k === 0 ? 0.88 : 0.48, pan);
        }
      } else if (chart.arpeggioStyle === "bounce") {
        this.playAcousticHarp(ctx, midiToFreq(notes[0]), t, secPerBeat * 1.4, 0.90, -0.18);
        if (ch.dur >= 2) this.playAcousticHarp(ctx, midiToFreq(notes[Math.min(2, notes.length - 1)]), t + secPerBeat, secPerBeat * 0.95, 0.46, 0.20);
        if (ch.dur >= 4) {
          this.playAcousticHarp(ctx, midiToFreq(notes[Math.min(1, notes.length - 1)]), t + 2 * secPerBeat, secPerBeat * 1.4, 0.72, -0.10);
          this.playAcousticHarp(ctx, midiToFreq(notes[notes.length - 1]), t + 3 * secPerBeat, secPerBeat * 0.95, 0.48, 0.22);
        }
      } else if (chart.arpeggioStyle === "waltz") {
        this.playAcousticHarp(ctx, midiToFreq(notes[0]), t, secPerBeat * 1.6, 0.88, -0.18);
        if (ch.dur >= 2) this.playAcousticHarp(ctx, midiToFreq(notes[1] ?? notes[0]), t + secPerBeat, secPerBeat * 0.95, 0.48, 0.14);
        if (ch.dur >= 3) this.playAcousticHarp(ctx, midiToFreq(notes[2] ?? notes[1] ?? notes[0]), t + 2 * secPerBeat, secPerBeat * 0.95, 0.44, 0.22);
      } else {
        const stepDur = 0.5;
        const count = Math.floor(ch.dur / stepDur);
        for (let k = 0; k < count; k++) {
          const n = notes[k % notes.length];
          const pan = Math.sin(k * 0.85) * 0.36;
          this.playAcousticHarp(ctx, midiToFreq(n), t + k * stepDur * secPerBeat, secPerBeat * 2.4, k === 0 ? 0.82 : 0.42, pan);
        }
      }
    }

    if (chart.sleighBells) {
      const barBeat = Math.floor(modStart / 4) * 4;
      for (const offset of chart.sleighBells) {
        const d = inWindow((barBeat + offset) % loop);
        if (d >= 0) this.playSleighBell(ctx, timeStart + d * secPerBeat, 0.42);
      }
    }
  }

  private tickScheduler = () => {
    if (!this.playing || !this.ctx || this.trackId === "custom") return;
    const chart = CHARTS[this.trackId];
    const secPerBeat = 60 / chart.bpm;
    const stepBeats = 0.5;
    while (this.nextBeatTime < this.ctx.currentTime + this.lookaheadSec) {
      this.scheduleBeatSlice(
        this.ctx,
        chart,
        this.nextBeat,
        this.nextBeat + stepBeats,
        this.nextBeatTime,
        secPerBeat,
      );
      this.nextBeat = (this.nextBeat + stepBeats) % chart.loopBeats;
      this.nextBeatTime += stepBeats * secPerBeat;
    }
  };

  // Load any user-selected local audio file (MP3/M4A/WAV/OGG) with live 3D FFT visualization.
  loadCustomAudio(file: File): string | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.customGain) return null;

    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
    const url = URL.createObjectURL(file);
    this.customObjectUrl = url;
    const cleanName = file.name.replace(/\.[^.]+$/, "").slice(0, 28) || "本地音乐";
    this.customTitle = cleanName;

    if (!this.customAudioEl) {
      const el = new Audio();
      el.loop = true;
      el.crossOrigin = "anonymous";
      el.preload = "auto";
      this.customSourceNode = ctx.createMediaElementSource(el);
      this.customSourceNode.connect(this.customGain);
      this.customAudioEl = el;
    }

    this.customAudioEl.src = url;
    this.trackId = "custom";
    this.stopSynthScheduler();
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
    }
    this.playing = true;
    void this.customAudioEl.play().catch(() => {});
    return cleanName;
  }

  getCustomTitle() {
    return this.customTitle;
  }

  private stopSynthScheduler() {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  start(track?: MusicTrackId) {
    if (track) this.trackId = track;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    if (this.trackId === "custom") {
      if (!this.customAudioEl) {
        this.trackId = "silent-night";
      } else {
        this.stopSynthScheduler();
        if (this.musicGain) this.musicGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
        this.playing = true;
        void this.customAudioEl.play().catch(() => {});
        return true;
      }
    }

    if (this.customAudioEl && !this.customAudioEl.paused) {
      this.customAudioEl.pause();
    }

    if (this.playing && this.schedulerTimer !== null) return true;
    this.playing = true;
    this.nextBeat = 0;
    this.nextBeatTime = ctx.currentTime + 0.06;

    if (this.musicGain) {
      const now = ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(0.001, now);
      this.musicGain.gain.linearRampToValueAtTime(0.90, now + 0.5);
    }

    this.tickScheduler();
    this.schedulerTimer = window.setInterval(this.tickScheduler, 45);
    return true;
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    this.stopSynthScheduler();
    if (this.customAudioEl && !this.customAudioEl.paused) {
      this.customAudioEl.pause();
    }
    if (this.ctx && this.musicGain) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, now);
      this.musicGain.gain.linearRampToValueAtTime(0.0001, now + 0.25);
    }
  }

  toggle() {
    if (this.playing) {
      this.pause();
      return false;
    }
    return this.start();
  }

  setTrack(next: MusicTrackId) {
    if (next === this.trackId && this.playing) return;
    this.trackId = next;
    if (!this.playing) return;

    if (next === "custom") {
      this.start("custom");
      return;
    }
    if (this.customAudioEl && !this.customAudioEl.paused) {
      this.customAudioEl.pause();
    }
    if (this.ctx) {
      this.nextBeat = 0;
      this.nextBeatTime = this.ctx.currentTime + 0.08;
      if (this.musicGain) {
        this.musicGain.gain.setTargetAtTime(0.90, this.ctx.currentTime, 0.1);
      }
      if (this.schedulerTimer === null) {
        this.tickScheduler();
        this.schedulerTimer = window.setInterval(this.tickScheduler, 45);
      }
    }
  }

  setVolume(value: number) {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  setSfxEnabled(enabled: boolean) {
    this.sfxEnabled = enabled;
  }

  isPlaying() {
    return this.playing;
  }

  getTrack() {
    return this.trackId;
  }

  // Synchronously unlocks Web Audio inside any user gesture so SFX work even with music paused.
  unlock() {
    this.ensureContext();
  }

  // Interactive SFX: warm ascending harp glissando on lighting up the tree.
  playLightUpChime(lit: boolean) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime + 0.015;
    const notes = lit ? [60, 64, 67, 72, 76, 79, 84] : [76, 72, 67, 64];
    notes.forEach((midi, idx) => {
      const t = now + idx * (lit ? 0.065 : 0.05);
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(midiToFreq(midi), t);
      const env = ctx.createGain();
      const amp = lit ? 0.11 : 0.065;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(amp, t + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, t + (lit ? 1.35 : 0.6));
      osc.connect(env);
      env.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 1.45);
    });
  }

  // Realistic distant rising rocket air-whoosh (subtle, cozy, never piercing).
  playFireworkLaunch(panX = 0) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.warmNoise) return;
    const now = ctx.currentTime + 0.015;
    const src = ctx.createBufferSource();
    src.buffer = this.warmNoise;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(280, now);
    bp.frequency.exponentialRampToValueAtTime(780 + Math.random() * 180, now + 0.48);
    bp.Q.value = 1.3;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.14, now + 0.12);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);

    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    src.connect(bp);
    bp.connect(env);
    if (pan) {
      pan.pan.setValueAtTime(Math.max(-0.7, Math.min(0.7, panX)), now);
      env.connect(pan);
      pan.connect(this.sfxGain);
    } else {
      env.connect(this.sfxGain);
    }
    src.start(now, Math.random() * 0.4, 0.62);
  }

  // Realistic distant winter sky firework acoustics: warm low-pass air boom + stereo multi-grain sparkle crackle.
  playFireworkBurst(panX = 0, crackleIntensity = 1) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.warmNoise || !this.whiteNoise) return;
    const now = ctx.currentTime + 0.015;

    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const dest: AudioNode = pan ?? this.sfxGain;
    if (pan) {
      pan.pan.setValueAtTime(Math.max(-0.75, Math.min(0.75, panX)), now);
      pan.connect(this.sfxGain);
    }

    // 1. Authentic muffled distant sky concussion (low-passed brown noise, NO electronic sine chirp!)
    const boomSrc = ctx.createBufferSource();
    boomSrc.buffer = this.warmNoise;
    const boomLp = ctx.createBiquadFilter();
    boomLp.type = "lowpass";
    boomLp.frequency.setValueAtTime(340 + Math.random() * 90, now);
    boomLp.frequency.exponentialRampToValueAtTime(52, now + 0.52);
    boomLp.Q.value = 1.35;

    const boomEnv = ctx.createGain();
    boomEnv.gain.setValueAtTime(0.0001, now);
    boomEnv.gain.linearRampToValueAtTime(0.56, now + 0.016);
    boomEnv.gain.exponentialRampToValueAtTime(0.15, now + 0.19);
    boomEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);

    boomSrc.connect(boomLp);
    boomLp.connect(boomEnv);
    boomEnv.connect(dest);
    boomSrc.start(now, Math.random() * 0.5, 0.74);

    // 2. Soft low chest-air pressure thud (sub-65Hz 45ms)
    const sub = ctx.createOscillator();
    sub.type = "sine";
    sub.frequency.setValueAtTime(68 + Math.random() * 14, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + 0.20);
    const subEnv = ctx.createGain();
    subEnv.gain.setValueAtTime(0.0001, now);
    subEnv.gain.linearRampToValueAtTime(0.24, now + 0.009);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    sub.connect(subEnv);
    subEnv.connect(dest);
    sub.start(now);
    sub.stop(now + 0.27);

    // 3. Staggered realistic multi-grain pyrotechnic crackle snaps spread in stereo
    const grains = Math.round(10 + crackleIntensity * 8);
    for (let g = 0; g < grains; g++) {
      const delay = 0.08 + Math.pow(g / grains, 1.12) * 0.82 + Math.random() * 0.05;
      const t = now + delay;
      const decayFactor = 1 - (g / grains) * 0.58;
      const snap = ctx.createBufferSource();
      snap.buffer = this.whiteNoise;

      const hp = ctx.createBiquadFilter();
      hp.type = "bandpass";
      hp.frequency.setValueAtTime(2200 + Math.random() * 3200, t);
      hp.Q.value = 2.2 + Math.random() * 2.0;

      const sEnv = ctx.createGain();
      const dur = 0.018 + Math.random() * 0.024;
      sEnv.gain.setValueAtTime(0.0001, t);
      sEnv.gain.linearRampToValueAtTime(0.115 * decayFactor * crackleIntensity, t + 0.003);
      sEnv.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      const gPan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      snap.connect(hp);
      hp.connect(sEnv);
      if (gPan) {
        gPan.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, panX + (Math.random() - 0.5) * 0.55)), t);
        sEnv.connect(gPan);
        gPan.connect(this.sfxGain);
      } else {
        sEnv.connect(this.sfxGain);
      }
      snap.start(t, Math.random() * 0.8, dur + 0.01);
    }
  }

  // Soft secondary pop cluster when Crossette sub-shells split mid-air.
  playCrossettePop(panX = 0) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.whiteNoise) return;
    const now = ctx.currentTime + 0.015;
    for (let k = 0; k < 4; k++) {
      const t = now + k * 0.032 + Math.random() * 0.02;
      const src = ctx.createBufferSource();
      src.buffer = this.whiteNoise;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1400 + Math.random() * 1800, t);
      bp.Q.value = 1.7;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.12, t + 0.005);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      src.connect(bp);
      bp.connect(env);
      if (p) {
        p.pan.setValueAtTime(Math.max(-0.8, Math.min(0.8, panX + (Math.random() - 0.5) * 0.4)), t);
        env.connect(p);
        p.connect(this.sfxGain);
      } else {
        env.connect(this.sfxGain);
      }
      src.start(t, Math.random() * 0.7, 0.085);
    }
  }

  // Interactive SFX: distant jingling sleigh bells that swell and pan across with Santa's flight.
  playSleighBells(direction = 1, duration = 10) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.whiteNoise) return;
    const start = ctx.currentTime + 0.05;
    const span = Math.max(2, duration * 0.9);
    // Bells shake in small clusters on a lively ~6Hz gallop.
    for (let t = 0; t < span; t += 0.16 + Math.random() * 0.05) {
      const u = t / span;
      const swell = Math.sin(Math.PI * u) ** 1.4;
      if (swell < 0.04) continue;
      const pan = Math.max(-0.8, Math.min(0.8, (u * 2 - 1) * 0.8 * direction));
      const grains = 2 + Math.floor(Math.random() * 3);
      for (let g = 0; g < grains; g++) {
        const time = start + t + g * (0.018 + Math.random() * 0.02);
        const vel = swell * (0.55 + Math.random() * 0.45);
        // Metallic jingle: two inharmonic partials plus a bright noise shimmer.
        for (const ratio of [1, 1.51]) {
          const osc = ctx.createOscillator();
          osc.type = "sine";
          osc.frequency.setValueAtTime((2350 + Math.random() * 500) * ratio, time);
          const env = ctx.createGain();
          env.gain.setValueAtTime(0.0001, time);
          env.gain.linearRampToValueAtTime(0.018 * vel / ratio, time + 0.004);
          env.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);
          const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
          osc.connect(env);
          if (p) {
            p.pan.setValueAtTime(pan, time);
            env.connect(p);
            p.connect(this.sfxGain);
          } else {
            env.connect(this.sfxGain);
          }
          osc.start(time);
          osc.stop(time + 0.18);
        }
        const src = ctx.createBufferSource();
        src.buffer = this.whiteNoise;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(6800 + Math.random() * 1400, time);
        bp.Q.value = 7;
        const nEnv = ctx.createGain();
        nEnv.gain.setValueAtTime(0.0001, time);
        nEnv.gain.linearRampToValueAtTime(0.05 * vel, time + 0.005);
        nEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.07);
        const np = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        src.connect(bp);
        bp.connect(nEnv);
        if (np) {
          np.pan.setValueAtTime(pan, time);
          nEnv.connect(np);
          np.connect(this.sfxGain);
        } else {
          nEnv.connect(this.sfxGain);
        }
        src.start(time, Math.random() * 0.4, 0.08);
      }
    }
  }

  // Interactive SFX: gentle crystal wishing-lantern chime.
  playWishChime() {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime + 0.015;
    for (const [i, midi] of [72, 79, 83, 86].entries()) {
      const t = now + i * 0.08;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(midiToFreq(midi), t);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.095, t + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.6);
    }
  }

  sample(dt: number): AudioSample {
    const active = this.playing && !!this.analyser && this.ctx?.state === "running";
    const decay = Math.exp(-Math.max(0.001, dt) * 6.5);

    if (!active || !this.analyser) {
      this.smoothBass *= decay;
      this.smoothMid *= decay;
      this.smoothTreble *= decay;
      this.smoothEnergy *= decay;
      this.beatPulse *= Math.exp(-Math.max(0.001, dt) * 8);
      for (let i = 0; i < 16; i++) this.bars[i] *= decay;
      this.sampleResult.playing = false;
      this.sampleResult.bass = this.smoothBass;
      this.sampleResult.mid = this.smoothMid;
      this.sampleResult.treble = this.smoothTreble;
      this.sampleResult.energy = this.smoothEnergy;
      this.sampleResult.beat = this.beatPulse;
      return this.sampleResult;
    }

    this.analyser.getByteFrequencyData(this.freqBins);
    let bassSum = 0;
    for (let i = 1; i <= 7; i++) bassSum += this.freqBins[i];
    const rawBass = Math.min(1, (bassSum / (7 * 255)) * 1.9);

    let midSum = 0;
    for (let i = 8; i <= 26; i++) midSum += this.freqBins[i];
    const rawMid = Math.min(1, (midSum / (19 * 255)) * 2.2);

    let trebSum = 0;
    for (let i = 27; i <= 64; i++) trebSum += this.freqBins[i];
    const rawTreble = Math.min(1, (trebSum / (38 * 255)) * 2.9);

    const alpha = 1 - Math.exp(-Math.max(0.001, dt) * 14);
    this.smoothBass += (rawBass - this.smoothBass) * alpha;
    this.smoothMid += (rawMid - this.smoothMid) * alpha;
    this.smoothTreble += (rawTreble - this.smoothTreble) * alpha;
    this.smoothEnergy = Math.min(1, this.smoothBass * 0.42 + this.smoothMid * 0.40 + this.smoothTreble * 0.28);

    const flux = Math.max(0, rawBass - this.prevBass * 1.06) + Math.max(0, rawMid - this.smoothMid) * 0.7;
    this.prevBass = rawBass;
    if (flux > 0.075) {
      this.beatPulse = Math.min(1, Math.max(this.beatPulse, flux * 2.8));
    } else {
      this.beatPulse *= Math.exp(-Math.max(0.001, dt) * 5.8);
    }

    const bandRanges = [1, 2, 3, 4, 6, 8, 10, 13, 16, 20, 25, 31, 38, 46, 56, 68, 84];
    for (let b = 0; b < 16; b++) {
      let s = 0;
      const lo = bandRanges[b];
      const hi = bandRanges[b + 1];
      for (let j = lo; j < hi; j++) s += this.freqBins[j];
      const norm = Math.min(1, (s / (Math.max(1, hi - lo) * 255)) * (1.75 + b * 0.08));
      this.bars[b] += (norm - this.bars[b]) * (1 - Math.exp(-Math.max(0.001, dt) * 16));
    }

    this.sampleResult.playing = true;
    this.sampleResult.bass = this.smoothBass;
    this.sampleResult.mid = this.smoothMid;
    this.sampleResult.treble = this.smoothTreble;
    this.sampleResult.energy = this.smoothEnergy;
    this.sampleResult.beat = this.beatPulse;
    return this.sampleResult;
  }

  dispose() {
    this.pause();
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.customAudioEl.src = "";
      this.customAudioEl = null;
    }
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.customGain = null;
    this.customSourceNode = null;
    this.reverbSend = null;
    this.analyser = null;
    this.whiteNoise = null;
    this.warmNoise = null;
  }
}
