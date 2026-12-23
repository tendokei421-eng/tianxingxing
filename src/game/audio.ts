type Osc = OscillatorType;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let drumBuf: AudioBuffer | null = null;
let nextNote = 0;
let step = 0;
let muted = false;

const STEP = 0.214;

const MELODY = [
  12, 16, 19, 16, 14, 16, 12, 11,
  12, 7, 11, 12, 16, 19, 21, 19,
  16, 19, 24, 21, 19, 16, 14, 12,
  11, 12, 14, 16, 12, 7, 4, 7,
];
const COUNTER = [
  4, -1, 7, -1, 4, 7, 4, -1,
  0, -1, 4, 0, 7, -1, 4, 0,
  9, -1, 12, 9, 7, 4, 0, -1,
  4, 7, 4, 0, -1, 4, 0, -1,
];
const BASS = [
  0, -1, 0, 7, 0, 4, 7, 4,
  -3, -1, -3, 4, 0, -1, 4, 0,
  -7, -1, -7, 0, -2, 5, 0, -2,
  -5, -1, -5, 2, -5, 7, 2, -5,
];
const CHORDS = [
  [0, 4, 7],
  [9, 12, 16],
  [5, 9, 12],
  [7, 11, 14],
];

function ac(): AudioContext | null {
  return ctx;
}

export function isMuted() {
  return muted;
}

export function unlockAudio() {
  if (typeof window === "undefined") return;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return;
  if (!ctx) {
    ctx = new Ctor({ latencyHint: "interactive" });
    master = ctx.createGain();
    musicBus = ctx.createGain();
    sfxBus = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    musicBus.gain.value = 0.62;
    sfxBus.gain.value = 0.9;
    musicBus.connect(master);
    sfxBus.connect(master);
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    drumBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
    const drums = drumBuf.getChannelData(0);
    for (let i = 0; i < drums.length; i++) drums[i] = Math.random() * 2 - 1;
    nextNote = ctx.currentTime + 0.05;
  }
  if (ctx.state === "suspended") void ctx.resume();
}

export function resumeAudio() {
  if (ctx && ctx.state === "suspended") void ctx.resume();
}

export function setMuted(next: boolean) {
  muted = next;
  if (!ctx || !master) return;
  master.gain.setTargetAtTime(next ? 0 : 0.9, ctx.currentTime, 0.02);
}

function envGain(when: number, attack: number, dur: number, peak: number, bus: GainNode) {
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), when + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  g.connect(bus);
  return g;
}

function tone(freq: number, dur: number, type: Osc, peak: number, when = 0, slide = 0) {
  if (!ctx || !sfxBus) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  const g = envGain(t, 0.012, dur, peak, sfxBus);
  o.connect(g);
  o.start(t);
  o.stop(t + dur + 0.02);
  o.onended = () => {
    o.disconnect();
    g.disconnect();
  };
}

export function sfxJump() {
  tone(420, 0.12, "square", 0.06, 0, 280);
}

export function sfxStar() {
  tone(880, 0.09, "triangle", 0.07);
  tone(1174, 0.12, "triangle", 0.06, 0.06);
  tone(1568, 0.16, "sine", 0.05, 0.12);
}

export function sfxRainbow() {
  tone(523, 0.2, "sawtooth", 0.04);
  tone(659, 0.24, "triangle", 0.05, 0.05);
  tone(784, 0.28, "triangle", 0.05, 0.1);
  tone(1046, 0.34, "sine", 0.05, 0.16);
}

export function sfxHurt() {
  if (!ctx || !sfxBus || !noiseBuf) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(400, t);
  const g = envGain(t, 0.005, 0.22, 0.2, sfxBus);
  src.connect(filter);
  filter.connect(g);
  src.start(t);
  src.stop(t + 0.25);
  src.onended = () => {
    src.disconnect();
    filter.disconnect();
    g.disconnect();
  };
  tone(180, 0.18, "square", 0.05, 0, -80);
}

export function sfxCheck() {
  tone(660, 0.08, "sine", 0.05);
  tone(990, 0.12, "sine", 0.04, 0.07);
}

export function sfxBottle() {
  tone(1318, 0.1, "sine", 0.05);
  tone(1568, 0.14, "sine", 0.04, 0.08);
  tone(2093, 0.2, "triangle", 0.03, 0.14);
}

export function sfxMirror() {
  tone(784, 0.22, "triangle", 0.05);
  tone(988, 0.26, "sine", 0.04, 0.08);
  tone(1318, 0.32, "sine", 0.04, 0.16);
}

export function sfxDie() {
  tone(392, 0.16, "square", 0.05, 0, -40);
  tone(262, 0.28, "triangle", 0.05, 0.12, -60);
}

function semi(n: number) {
  return 523.25 * Math.pow(2, n / 12);
}

function voice(when: number, freq: number, dur: number, type: Osc, peak: number, slide = 0) {
  if (!ctx || !musicBus) return;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(40, freq), when);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), when + dur);
  const g = envGain(when, 0.012, dur, peak, musicBus);
  o.connect(g);
  o.start(when);
  o.stop(when + dur + 0.02);
  o.onended = () => {
    o.disconnect();
    g.disconnect();
  };
}

function drum(when: number, dur: number, peak: number, type: BiquadFilterType, freq: number) {
  if (!ctx || !musicBus || !drumBuf) return;
  const src = ctx.createBufferSource();
  src.buffer = drumBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(freq, when);
  const g = envGain(when, 0.004, dur, peak, musicBus);
  src.connect(filter);
  filter.connect(g);
  src.start(when);
  src.stop(when + dur + 0.02);
  src.onended = () => {
    src.disconnect();
    filter.disconnect();
    g.disconnect();
  };
}

export function tickMusic() {
  const audio = ac();
  if (!audio || !musicBus || muted) {
    if (audio) nextNote = audio.currentTime + 0.08;
    return;
  }
  const horizon = audio.currentTime + 0.32;
  while (nextNote < horizon) {
    const i = step % 32;
    const beat = i % 16;
    const when = nextNote;
    const lead = MELODY[i]!;
    voice(when, semi(lead - 12), 0.2, "triangle", 0.034);
    const alt = COUNTER[i]!;
    if (alt >= 0) voice(when, semi(alt - 12), 0.18, "sine", 0.016);
    const bass = BASS[i]!;
    if (bass > -20) voice(when, semi(bass - 24), beat % 4 === 0 ? 0.34 : 0.18, "sine", 0.046);
    if (beat % 8 === 0) {
      const chord = CHORDS[Math.floor(step / 8) % CHORDS.length]!;
      for (const n of chord) voice(when, semi(n - 12), 0.55, "triangle", 0.011);
    }
    if (beat % 4 === 0) voice(when, 156, 0.11, "sine", 0.07, -108);
    if (beat === 4 || beat === 12) {
      drum(when, 0.14, 0.045, "bandpass", 1800);
      voice(when, 196, 0.08, "triangle", 0.02);
    }
    if (beat % 2 === 0) drum(when, beat % 8 === 6 ? 0.09 : 0.035, beat % 8 === 6 ? 0.03 : 0.018, "highpass", 7000);
    nextNote += STEP;
    step++;
  }
}
