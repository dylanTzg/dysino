export type MusicScene = "lobby" | "hall" | "blackjack" | "roulette";

export interface AudioState {
  muted: boolean;
  musicEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
}

export const DEFAULT_MUSIC_VOLUME = 0.62;
const DEFAULT_SFX_VOLUME = 0.85;

function readSetting(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSetting(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {}
}

function numberSetting(key: string, fallback: number): number {
  const raw = readSetting(key);
  if (raw === null) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
}

let state: AudioState = {
  muted: readSetting("dysino.muted") === "yes",
  musicEnabled: readSetting("dysino.music") !== "no",
  musicVolume: numberSetting("dysino.musicVolume", DEFAULT_MUSIC_VOLUME),
  sfxVolume: numberSetting("dysino.sfxVolume", DEFAULT_SFX_VOLUME),
};

// Conservé pour les appelants historiques ; les composants React utilisent getAudioState.
export let muted = state.muted;
const listeners = new Set<() => void>();

export function getAudioState(): AudioState {
  return state;
}

export function subscribeAudio(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function updateState(patch: Partial<AudioState>): void {
  state = { ...state, ...patch };
  muted = state.muted;
  writeSetting("dysino.muted", state.muted ? "yes" : "no");
  writeSetting("dysino.music", state.musicEnabled ? "yes" : "no");
  writeSetting("dysino.musicVolume", String(state.musicVolume));
  writeSetting("dysino.sfxVolume", String(state.sfxVolume));
  syncMusic();
  for (const listener of listeners) listener();
}

export function mute(value: boolean): void {
  updateState({ muted: value });
  if (!value) unlockAudio();
}

export function setMusicEnabled(value: boolean): void {
  updateState({ musicEnabled: value });
  if (value) unlockAudio();
}

export function setMusicVolume(value: number): void {
  const musicVolume = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  updateState({ musicVolume });
  if (musicVolume > 0 && state.musicEnabled && !state.muted) unlockAudio();
}

export function setSfxVolume(value: number): void {
  const sfxVolume = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  updateState({ sfxVolume });
}

let ctx: AudioContext | null = null;
let sfxBus: GainNode | null = null;
let musicBus: GainNode | null = null;

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;

    let ac: AudioContext;
    try {
      ac = new AC();
    } catch {
      return null;
    }
    const effects = ac.createGain();
    const music = ac.createGain();
    const master = ac.createDynamicsCompressor();
    master.threshold.value = -16;
    master.knee.value = 20;
    master.ratio.value = 4;
    master.attack.value = 0.003;
    master.release.value = 0.25;
    effects.connect(master);
    music.connect(master);
    master.connect(ac.destination);
    ctx = ac;
    sfxBus = effects;
    musicBus = music;
    applyMix();
  }
  return ctx;
}

function applyMix(): void {
  if (!ctx || ctx.state === "closed") return;
  const now = ctx.currentTime;
  sfxBus?.gain.setTargetAtTime(state.muted ? 0 : state.sfxVolume, now, 0.025);
  musicBus?.gain.setTargetAtTime(
    state.muted || !state.musicEnabled ? 0 : state.musicVolume,
    now,
    0.08,
  );
}

function audio(): AudioContext | null {
  if (state.muted || state.sfxVolume <= 0) return null;
  const ac = context();
  if (!ac) return null;
  if (ac.state === "suspended") void ac.resume().catch(() => {});
  return ac;
}

/** À appeler sur un geste utilisateur pour débloquer les effets et la musique. */
export function unlockAudio(): void {
  const ac = context();
  if (!ac) return;
  if (ac.state !== "running" && ac.state !== "closed") {
    void ac.resume().then(() => startMusic()).catch(() => {});
  } else {
    startMusic();
  }
}

interface ToneOptions {
  type?: OscillatorType;
  gain?: number;
  delay?: number;
  slideTo?: number;
}

function tone(freq: number, duration: number, options: ToneOptions = {}): void {
  const ac = audio();
  if (!ac || !sfxBus) return;
  const { type = "sine", gain = 0.05, delay = 0, slideTo } = options;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(amp);
  amp.connect(sfxBus);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

function noise(duration: number, gain = 0.04, delay = 0, highpass = 1800): void {
  const ac = audio();
  if (!ac || !sfxBus) return;
  const t0 = ac.currentTime + delay;
  const length = Math.max(1, Math.floor(ac.sampleRate * duration));
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = highpass;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter);
  filter.connect(amp);
  amp.connect(sfxBus);
  src.start(t0);
}

interface MusicProfile {
  bpm: number;
  chords: readonly (readonly number[])[];
  padWave: OscillatorType;
  arpWave: OscillatorType;
  bassWave: OscillatorType;
  cutoff: number;
  padLevel: number;
  arpLevel: number;
  bassLevel: number;
  noiseLevel: number;
  arpEvery: number;
}

// Les progressions sont volontairement lentes et discrètes : la musique reste
// présente sans masquer les cartes, les jetons et les indications du croupier.
const profiles: Record<MusicScene, MusicProfile> = {
  lobby: {
    bpm: 72,
    chords: [[50, 57, 62, 65], [46, 53, 58, 62], [43, 50, 55, 59], [45, 52, 57, 60]],
    padWave: "sine",
    arpWave: "triangle",
    bassWave: "sine",
    cutoff: 1100,
    padLevel: 0.16,
    arpLevel: 0.035,
    bassLevel: 0.055,
    noiseLevel: 0.006,
    arpEvery: 2,
  },
  hall: {
    bpm: 84,
    chords: [[48, 55, 60, 64], [53, 60, 64, 67], [45, 52, 57, 60], [55, 62, 65, 69]],
    padWave: "triangle",
    arpWave: "sine",
    bassWave: "triangle",
    cutoff: 1350,
    padLevel: 0.15,
    arpLevel: 0.04,
    bassLevel: 0.06,
    noiseLevel: 0.008,
    arpEvery: 2,
  },
  blackjack: {
    bpm: 96,
    chords: [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [40, 47, 52, 55]],
    padWave: "sine",
    arpWave: "triangle",
    bassWave: "triangle",
    cutoff: 1500,
    padLevel: 0.13,
    arpLevel: 0.045,
    bassLevel: 0.07,
    noiseLevel: 0.007,
    arpEvery: 1,
  },
  roulette: {
    bpm: 118,
    chords: [[52, 59, 64, 67], [48, 55, 60, 64], [50, 57, 62, 65], [55, 62, 67, 71]],
    padWave: "triangle",
    arpWave: "square",
    bassWave: "triangle",
    cutoff: 1800,
    padLevel: 0.12,
    arpLevel: 0.05,
    bassLevel: 0.075,
    noiseLevel: 0.009,
    arpEvery: 1,
  },
};

let activeScene: MusicScene = "lobby";
let intensity = 0.3;
let scheduler: number | null = null;
let nextStepTime = 0;
let step = 0;
const voices = new Set<OscillatorNode | AudioBufferSourceNode>();

function midi(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

function intensityFor(scene: MusicScene, phase: string): number {
  if (scene === "roulette") {
    return phase === "spinning" ? 1 : phase === "settlement" ? 0.72 : 0.42;
  }
  if (scene === "blackjack") {
    return phase === "dealer" ? 0.9 : phase === "playing" ? 0.65 : phase === "settlement" ? 0.75 : 0.35;
  }
  return scene === "hall" ? 0.45 : 0.28;
}

export function setMusicScene(scene: MusicScene, phase = ""): void {
  activeScene = scene;
  intensity = intensityFor(scene, phase);
  syncMusic();
}

function syncMusic(): void {
  applyMix();
  if (state.muted || !state.musicEnabled || state.musicVolume <= 0) {
    stopMusic();
    return;
  }
  if (ctx?.state === "running") startMusic();
}

function startMusic(): void {
  if (scheduler !== null || state.muted || !state.musicEnabled || state.musicVolume <= 0) return;
  const ac = context();
  if (!ac || ac.state !== "running") return;
  nextStepTime = ac.currentTime + 0.06;
  step = 0;
  scheduler = window.setInterval(schedule, 90);
  schedule();
}

function stopMusic(): void {
  if (scheduler !== null) {
    window.clearInterval(scheduler);
    scheduler = null;
  }
  for (const voice of voices) {
    try {
      voice.stop();
    } catch {}
  }
  voices.clear();
  nextStepTime = 0;
  step = 0;
}

function schedule(): void {
  const ac = ctx;
  if (!ac || ac.state !== "running" || state.muted || !state.musicEnabled) return;
  const profile = profiles[activeScene];
  const stepDuration = 60 / profile.bpm / 2;
  // Évite une rafale de notes après une mise en veille de l'onglet.
  if (nextStepTime < ac.currentTime - 0.5) nextStepTime = ac.currentTime + 0.05;
  let scheduled = 0;

  while (nextStepTime < ac.currentTime + 0.3 && scheduled < 32) {
    const currentStep = step;
    const stepInChord = currentStep % 8;
    const chord = profile.chords[Math.floor(currentStep / 8) % profile.chords.length]!;
    const energy = 0.7 + intensity * 0.3;

    if (stepInChord === 0) {
      for (const note of chord) {
        musicTone(
          midi(note),
          nextStepTime,
          stepDuration * 8.5,
          (profile.padLevel / chord.length) * energy,
          profile.padWave,
          profile.cutoff,
          0.45,
          0.8,
        );
      }
      musicNoise(nextStepTime, stepDuration * 8, profile.noiseLevel * energy, profile.cutoff / 2);
    }

    if (currentStep % 4 === 0) {
      musicTone(
        midi(chord[0]! - 12),
        nextStepTime,
        stepDuration * 3.6,
        profile.bassLevel * energy,
        profile.bassWave,
        520,
        0.025,
        0.3,
      );
    }

    if (currentStep % profile.arpEvery === 0) {
      const pattern = [0, 1, 2, 1, 3, 2, 1, 2];
      const note = chord[pattern[stepInChord]! % chord.length]! + 12;
      musicTone(
        midi(note),
        nextStepTime,
        stepDuration * 0.82,
        profile.arpLevel * energy,
        profile.arpWave,
        profile.cutoff * 1.5,
        0.015,
        0.12,
      );
    }

    nextStepTime += stepDuration;
    step += 1;
    scheduled += 1;
  }
}

function musicTone(
  freq: number,
  start: number,
  duration: number,
  level: number,
  type: OscillatorType,
  cutoff: number,
  attack: number,
  release: number,
): void {
  const ac = ctx;
  if (!ac || !musicBus) return;
  const end = start + duration;
  const attackEnd = Math.max(start + 0.001, Math.min(end - 0.001, start + attack));
  const releaseStart = Math.max(attackEnd, end - release);
  const osc = ac.createOscillator();
  const filter = ac.createBiquadFilter();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(cutoff, start);
  filter.Q.value = 0.6;
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, level), attackEnd);
  amp.gain.setValueAtTime(Math.max(0.0001, level), releaseStart);
  amp.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(filter);
  filter.connect(amp);
  amp.connect(musicBus);
  voices.add(osc);
  osc.onended = () => {
    osc.disconnect();
    filter.disconnect();
    amp.disconnect();
    voices.delete(osc);
  };
  osc.start(start);
  osc.stop(end + 0.03);
}

function musicNoise(start: number, duration: number, level: number, cutoff: number): void {
  const ac = ctx;
  if (!ac || !musicBus) return;
  const length = Math.max(1, Math.floor(ac.sampleRate * duration));
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const source = ac.createBufferSource();
  const filter = ac.createBiquadFilter();
  const amp = ac.createGain();
  const end = start + duration;
  source.buffer = buffer;
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, level), start + Math.min(0.5, duration / 3));
  amp.gain.exponentialRampToValueAtTime(0.0001, end);
  source.connect(filter);
  filter.connect(amp);
  amp.connect(musicBus);
  voices.add(source);
  source.onended = () => {
    source.disconnect();
    filter.disconnect();
    amp.disconnect();
    voices.delete(source);
  };
  source.start(start);
  source.stop(end + 0.03);
}

export const sfx = {
  rumble: () => {
    tone(48, 1.12, { gain: 0.045, slideTo: 74 });
    tone(86, 0.36, { type:"triangle",gain:0.038,slideTo:38,delay:.47 });
    noise(.38,.022,.68,620);
  },
  impact: () => {
    noise(0.13, 0.036, 0, 750);
    tone(180, 0.16, { type:"triangle", gain:0.042, slideTo:54, delay:0.085 });
    tone(98, 0.24, { gain:0.073, slideTo:34, delay:0.14 });
  },
  tick: () => {
    noise(0.035, 0.045, 0, 1100);
    tone(680, 0.046, { gain: 0.017, slideTo: 340 });
  },
  thump: () => {
    tone(95, 0.18, { gain: 0.08, slideTo: 43 });
    tone(80, 0.12, { gain: 0.05, delay: 0.18, slideTo: 38 });
  },
  card: () => noise(0.09, 0.05, 0, 1500),
  flip: () => {
    noise(0.06, 0.05, 0, 1100);
    tone(320, 0.09, { type: "triangle", gain: 0.03, slideTo: 170 });
  },
  chip: () => {
    tone(1250, 0.05, { type: "square", gain: 0.018 });
    tone(1680, 0.06, { type: "square", gain: 0.014, delay: 0.035 });
  },
  win: () => {
    [523, 659, 784, 1047, 1318].forEach((f, i) =>
      tone(f, 0.28, { type: "triangle", gain: 0.05, delay: i * 0.085 }),
    );
    tone(261, 0.65, { type: "sine", gain: 0.035, delay: 0.05 });
  },
  lose: () => {
    tone(220, 0.42, { type: "sawtooth", gain: 0.028, slideTo: 110 });
    tone(164, 0.5, { type: "triangle", gain: 0.025, delay: 0.12, slideTo: 82 });
  },
  push: () => {
    tone(440, 0.12, { gain: 0.035 });
    tone(440, 0.12, { gain: 0.035, delay: 0.16 });
  },
  click: () => tone(820, 0.04, { type: "square", gain: 0.012 }),
};
