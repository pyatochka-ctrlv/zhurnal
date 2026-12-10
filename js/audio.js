// Тихі лабораторні звуки, синтезовані через Web Audio (без файлів).
let ctx = null;
let master = null;
let noiseBuf = null;
let enabled = false;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}

function env(g, t, a, peak, dur) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

function tone(freq, dur, peak = 0.3, type = 'sine', slideTo = null, delay = 0) {
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur * 0.8);
  env(g, t, 0.005, peak, dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

function noise(dur, filterType, f1, f2, peak = 0.3, q = 1) {
  const t = ctx.currentTime;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = filterType; f.Q.value = q;
  f.frequency.setValueAtTime(f1, t);
  f.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain();
  env(g, t, 0.02, peak, dur);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random()); s.stop(t + dur + 0.05);
}

const SOUNDS = {
  blub: () => tone(220 + Math.random() * 180, 0.12, 0.25, 'sine', 700 + Math.random() * 500),
  pop: () => { tone(500 + Math.random() * 300, 0.09, 0.3, 'sine', 1400); noise(0.05, 'highpass', 2000, 4000, 0.08); },
  ding: () => { tone(1760, 1.3, 0.12); tone(2637, 0.9, 0.06); tone(3520, 0.5, 0.03); },
  pff: () => noise(0.35, 'lowpass', 1400, 300, 0.25),
  hiss: () => noise(0.7, 'bandpass', 2500, 5000, 0.12, 0.7),
  whoosh: () => noise(0.6, 'bandpass', 300, 2400, 0.25, 0.8),
  click: () => tone(1200, 0.04, 0.12, 'triangle'),
  clink: () => { tone(2200 + Math.random() * 600, 0.35, 0.1); tone(3300, 0.25, 0.04); },
  flash: () => { noise(1.2, 'bandpass', 400, 6000, 0.3, 0.6); [523, 659, 784, 1047].forEach((f, i) => tone(f, 1.6, 0.07, 'sine', null, i * 0.06)); },
  siren: () => { tone(660, 0.25, 0.1, 'triangle'); tone(880, 0.25, 0.1, 'triangle', null, 0.28); },
};

export const Sound = {
  get on() { return enabled; },
  set(on) { enabled = on; if (on) ensure(); },
  play(name) {
    if (!enabled || !ensure()) return;
    try { SOUNDS[name]?.(); } catch (e) { /* звук не критичний */ }
  },
  // кипіння: випадкові «бульк» з частотою, що залежить від нагріву
  boil(dt, heat) {
    if (!enabled || heat < 0.25) return;
    if (Math.random() < dt * heat * heat * 9) this.play('blub');
  },
};
