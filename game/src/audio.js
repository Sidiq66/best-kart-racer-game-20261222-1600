// Marigold Bay Kart Cup — every sound is synthesised with WebAudio.
// Engine hum, countdown beeps, item jingles, boost whoosh, bump thuds and
// the finish fanfare; no audio files and no network requests.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  // Two detuned saws through a low-pass make a cheerful putt-putt engine.
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  engineOsc = [];
  for (const detune of [0, 7]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 70;
    osc.detune.value = detune;
    osc.connect(filter);
    osc.start();
    engineOsc.push(osc);
  }
  filter.connect(engineGain).connect(ctx.destination);
  return ctx;
}

export function setEngine(speedFrac, racing) {
  if (!ctx || !engineOsc) return;
  const target = muted || !racing ? 0 : 0.028 + speedFrac * 0.03;
  engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  const freq = 65 + speedFrac * 210;
  for (const osc of engineOsc) osc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.06);
}

export function toggleMute() {
  muted = !muted;
  if (muted && engineGain) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', vol = 0.16, when = 0, slideTo = null) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol, filterFreq, when = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + when;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(filterFreq, t0);
  filter.frequency.exponentialRampToValueAtTime(filterFreq * 2.6, t0 + dur);
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  countBeep() { tone(440, 0.16, 'square', 0.10); },
  goBeep() { tone(880, 0.42, 'square', 0.13); tone(1320, 0.42, 'sine', 0.08, 0.02); },
  pickup() { tone(880, 0.1, 'triangle', 0.16); tone(1174, 0.12, 'triangle', 0.16, 0.07); tone(1568, 0.18, 'triangle', 0.15, 0.14); },
  rouletteTick() { tone(1250, 0.04, 'square', 0.05); },
  boost() { noiseBurst(0.55, 0.20, 500); tone(320, 0.5, 'sawtooth', 0.07, 0, 980); },
  shield() { tone(660, 0.3, 'sine', 0.14, 0, 990); tone(990, 0.35, 'sine', 0.10, 0.08, 1320); },
  peelDrop() { tone(520, 0.16, 'triangle', 0.12, 0, 240); },
  spin() { tone(900, 0.55, 'square', 0.09, 0, 180); noiseBurst(0.3, 0.10, 1400); },
  bump() { tone(120, 0.16, 'sine', 0.22, 0, 55); noiseBurst(0.12, 0.12, 300); },
  drift() { noiseBurst(0.22, 0.05, 2400); },
  lap() { tone(784, 0.14, 'triangle', 0.15); tone(1046, 0.22, 'triangle', 0.15, 0.11); },
  finalLap() { tone(784, 0.13, 'triangle', 0.16); tone(988, 0.13, 'triangle', 0.16, 0.12); tone(1318, 0.3, 'triangle', 0.17, 0.24); },
  fanfare() {
    const notes = [523, 659, 784, 1046, 784, 1046, 1318];
    notes.forEach((f, i) => tone(f, i === notes.length - 1 ? 0.7 : 0.2, 'triangle', 0.17, i * 0.15));
    noiseBurst(0.8, 0.05, 3000, 0.2);
  },
  click() { tone(700, 0.06, 'triangle', 0.10); },
};
