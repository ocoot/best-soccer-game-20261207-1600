// Kancil Cup — audio: every sound is synthesized with the Web Audio API.
// No audio files, no downloads, nothing fetched from the network.

let audioCtx = null;
let crowdGain = null;
let crowdSource = null;

function ensureContext() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  audioCtx = new Ctor();
  return audioCtx;
}

// Unlock the context on the first user gesture; browsers require one.
export function unlockAudio() {
  ensureContext();
}

function noiseBuffer(ctx, seconds) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// A boot thud: a sine that drops from 160 Hz to 55 Hz in 90 ms.
export function playKick(power) {
  const ctx = ensureContext();
  if (!ctx) return;
  const clamped = Math.max(0, Math.min(1, power));
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150 + clamped * 60, t);
  osc.frequency.exponentialRampToValueAtTime(52, t + 0.09);
  gain.gain.setValueAtTime(0.5 * (0.5 + clamped * 0.5), t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.16);
}

// A short click for UI moves.
export function playClick() {
  const ctx = ensureContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(880, t);
  gain.gain.setValueAtTime(0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.08);
}

// The referee's whistle: two tones with a fast tremolo, like a pea whistle.
export function playWhistle(kind) {
  const ctx = ensureContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  const blasts = kind === 'fulltime' ? [0, 0.35, 0.7] : kind === 'goal' ? [0, 0.3] : [0];
  const length = kind === 'fulltime' ? 0.28 : 0.22;
  for (const offset of blasts) {
    const osc = ctx.createOscillator();
    const tremolo = ctx.createOscillator();
    const tremoloGain = ctx.createGain();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2350, t + offset);
    tremolo.type = 'sine';
    tremolo.frequency.setValueAtTime(38, t + offset);
    tremoloGain.gain.setValueAtTime(0.5, t + offset);
    tremolo.connect(tremoloGain);
    tremoloGain.connect(gain.gain);
    gain.gain.setValueAtTime(0.0001, t + offset);
    gain.gain.exponentialRampToValueAtTime(0.14, t + offset + 0.02);
    gain.gain.setValueAtTime(0.14, t + offset + length - 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t + offset);
    osc.stop(t + offset + length + 0.02);
    tremolo.start(t + offset);
    tremolo.stop(t + offset + length + 0.02);
  }
}

// The crowd: looped filtered noise that swells, then fades back to a murmur.
export function playCheer(intensity) {
  const ctx = ensureContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  if (!crowdSource) {
    crowdSource = ctx.createBufferSource();
    crowdSource.buffer = noiseBuffer(ctx, 2);
    crowdSource.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, t);
    filter.Q.setValueAtTime(0.6, t);
    crowdGain = ctx.createGain();
    crowdGain.gain.setValueAtTime(0.015, t);
    crowdSource.connect(filter).connect(crowdGain).connect(ctx.destination);
    crowdSource.start(t);
  }
  const peak = 0.05 + intensity * 0.22;
  crowdGain.gain.cancelScheduledValues(t);
  crowdGain.gain.setValueAtTime(Math.max(0.015, crowdGain.gain.value), t);
  crowdGain.gain.linearRampToValueAtTime(peak, t + 0.25);
  crowdGain.gain.linearRampToValueAtTime(0.03, t + 2.6);
}

// A soft murmur that starts when the match starts.
export function startCrowdMurmur() {
  const ctx = ensureContext();
  if (!ctx) return;
  playCheer(0);
}
