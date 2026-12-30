/**
 * Sons 100 % procéduraux (WebAudio, aucun fichier audio) :
 * clics de cartes, jetons, carillon de gain.
 */
let ctx: AudioContext | null = null;
export let muted = false;
try {
  muted = localStorage.getItem("dysino.muted") === "yes";
} catch {}
export function mute(value: boolean) {
  muted = value;
  try {
    localStorage.setItem("dysino.muted", value ? "yes" : "no");
  } catch {}
  if (!value) unlockAudio();
}

function audio(): AudioContext | null {
  if (muted || typeof window === "undefined") return null;
  if (!ctx) {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** À appeler sur un geste utilisateur pour débloquer l'audio (politique des navigateurs). */
export function unlockAudio(): void {
  audio();
}

interface ToneOptions {
  type?: OscillatorType;
  gain?: number;
  delay?: number;
  slideTo?: number;
}

function tone(freq: number, duration: number, options: ToneOptions = {}): void {
  const ac = audio();
  if (!ac) return;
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
  amp.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

function noise(duration: number, gain = 0.04, delay = 0, highpass = 1800): void {
  const ac = audio();
  if (!ac) return;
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
  amp.connect(ac.destination);
  src.start(t0);
}

export const sfx = {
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
    [523, 659, 784, 1047].forEach((f, i) =>
      tone(f, 0.2, { type: "triangle", gain: 0.045, delay: i * 0.09 }),
    );
  },
  lose: () => tone(220, 0.32, { type: "sawtooth", gain: 0.025, slideTo: 110 }),
  push: () => {
    tone(440, 0.12, { gain: 0.035 });
    tone(440, 0.12, { gain: 0.035, delay: 0.16 });
  },
  click: () => tone(820, 0.04, { type: "square", gain: 0.012 }),
};
