// Графічний рушій: єдиний цикл кадрів, автоспрощення, фон, «жива» рідина.

export const FX = {
  low: false,
  dpr: Math.min(2, window.devicePixelRatio || 1),
};

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const weak =
  (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) ||
  (navigator.deviceMemory && navigator.deviceMemory <= 2);

export function setLow() {
  if (FX.low) return;
  FX.low = true;
  FX.dpr = Math.min(1.25, window.devicePixelRatio || 1);
  document.documentElement.classList.add('lowfx');
}
if (reduceMotion || weak || /[?&]lite/.test(location.search)) setLow();

/* ---------- цикл кадрів ---------- */
const tickers = new Set();
export function addTicker(fn) {
  tickers.add(fn);
  return () => tickers.delete(fn);
}

let last = 0;
let samples = [];
let skip = 40; // перші кадри (шрифти, розкладка) не рахуємо
function frame(t) {
  requestAnimationFrame(frame);
  let dt = (t - last) / 1000;
  last = t;
  if (!(dt > 0) || dt > 0.25) dt = 1 / 60;
  if (!FX.low && !document.hidden) {
    if (skip > 0) skip--;
    else {
      samples.push(dt);
      if (samples.length >= 120) {
        samples.sort((a, b) => a - b);
        if (samples[60] > 0.027) setLow(); // медіана нижче ~37 fps
        samples = [];
      }
    }
  }
  const d = Math.min(dt, 0.05);
  const now = t / 1000;
  for (const fn of tickers) {
    try { fn(d, now); } catch (e) { console.error(e); }
  }
}
requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });

/* ---------- утиліти ---------- */
export const rand = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
export function mixRgb(a, b, t) {
  return { r: lerp(a.r, b.r, t), g: lerp(a.g, b.g, t), b: lerp(a.b, b.b, t) };
}
export const rgba = (c, a = 1) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${a})`;

export function fit(canvas) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const dpr = FX.dpr;
  if (canvas._w !== w || canvas._h !== h || canvas._dpr !== dpr) {
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    canvas._w = w; canvas._h = h; canvas._dpr = dpr;
  }
  return { w, h, dpr };
}

const sprites = new Map();
// М'яка кругла «пляма світла» заданого кольору — дешевше за shadowBlur.
export function glowSprite(hex) {
  let s = sprites.get(hex);
  if (s) return s;
  s = document.createElement('canvas');
  s.width = s.height = 128;
  const c = s.getContext('2d');
  const { r, g, b } = hexToRgb(hex);
  const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${r},${g},${b},1)`);
  gr.addColorStop(0.35, `rgba(${r},${g},${b},0.45)`);
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  c.fillStyle = gr;
  c.fillRect(0, 0, 128, 128);
  sprites.set(hex, s);
  return s;
}
export function drawGlow(ctx, hex, x, y, r, a = 1) {
  if (a <= 0.003) return;
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(glowSprite(hex), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}
const toHex = (c) => '#' + [c.r, c.g, c.b].map((v) => (v | 0).toString(16).padStart(2, '0')).join('');

/* ---------- фон: формули й молекули, що пропливають ---------- */
export function startBackground(canvas) {
  const ctx = canvas.getContext('2d');
  const glyphs = ['H₂O', 'C₆H₁₂O₆', 'NaCl', 'Δt', 'CO₂', 'O₂', 'Fe + S → FeS', '2H₂ + O₂ → 2H₂O', 'pH 7', 'NaHCO₃', '⚛', 'λ', 'Σ', 'Q = cmΔT'];
  const items = [];
  const n = FX.low ? 6 : 13;
  for (let i = 0; i < n; i++) {
    items.push({
      x: Math.random(), y: Math.random(),
      vx: rand(-0.006, 0.006), vy: rand(-0.01, -0.003),
      rot: rand(-0.4, 0.4), vr: rand(-0.03, 0.03),
      s: rand(0.7, 1.4),
      a: rand(0.04, 0.085),
      kind: Math.random() < 0.35 ? 'mol' : 'txt',
      txt: glyphs[(Math.random() * glyphs.length) | 0],
    });
  }
  let acc = 0;
  addTicker((dt) => {
    acc += dt;
    if (FX.low && acc < 1 / 20) return; // на слабких пристроях фон оновлюється рідше
    const step = acc; acc = 0;
    const { w, h, dpr } = fit(canvas);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#BFD0FF';
    ctx.fillStyle = '#BFD0FF';
    ctx.lineWidth = 1.2;
    for (const it of items) {
      it.x += it.vx * step; it.y += it.vy * step; it.rot += it.vr * step;
      if (it.y < -0.15) { it.y = 1.12; it.x = Math.random(); }
      if (it.x < -0.2) it.x = 1.15; if (it.x > 1.2) it.x = -0.15;
      ctx.save();
      ctx.globalAlpha = it.a;
      ctx.translate(it.x * w, it.y * h);
      ctx.rotate(it.rot);
      ctx.scale(it.s, it.s);
      if (it.kind === 'txt') {
        ctx.font = '500 18px "IBM Plex Mono", monospace';
        ctx.fillText(it.txt, 0, 0);
      } else {
        // бензольне кільце з атомами
        ctx.beginPath();
        for (let k = 0; k <= 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const px = Math.cos(a) * 22, py = Math.sin(a) * 22;
          k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.stroke();
        for (let k = 0; k < 6; k += 2) {
          const a = (k / 6) * Math.PI * 2;
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * 22, Math.sin(a) * 22);
          ctx.lineTo(Math.cos(a) * 36, Math.sin(a) * 36); ctx.stroke();
          ctx.beginPath(); ctx.arc(Math.cos(a) * 40, Math.sin(a) * 40, 4, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }
  });
}

/* ---------- Посудина з «живою» рідиною ---------- */
const CLEAR = { r: 205, g: 232, b: 255 };

export class Vessel {
  constructor(canvas, o = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.shape = o.shape || 'tube';
    this.burner = !!o.burner;
    this.level = o.level ?? 0.6;
    this.heat = 0;          // 0..1 — наскільки «кипить»
    this.flame = 0;         // 0..1.4 — розмір полум'я
    this.flameShown = 0;
    this.overflow = !!o.overflow;
    this.glow = o.glow ?? 1;
    this.ambient = o.ambient ?? 0.6;   // фонові бульбашки за секунду
    this.padTop = o.padTop ?? 0.05;
    this.widthK = o.widthK ?? 1;
    this.marks = !!o.marks;
    this.emoji = null;
    this.layers = null;     // [{color:'#hex', amount: 0..1}]
    this.cur = { ...CLEAR, a: 0.22 };
    this.target = { ...CLEAR, a: 0.22 };
    this.bubbles = []; this.steam = []; this.sparks = []; this.drips = [];
    this.t = Math.random() * 10;
    this.splash = 0;
    this.bAcc = 0; this.sAcc = 0;
    this.under = null; this.over = null; // додаткове малювання до/після
    if (o.color) this.setColor(o.color, o.alpha ?? 0.85, true);
  }

  setColor(hex, a = 0.85, instant = false) {
    const c = hexToRgb(hex);
    this.target = { ...c, a };
    if (instant) this.cur = { ...c, a };
  }
  setMix(hex, t) { // від прозорої рідини до кольору групи
    const c = mixRgb(CLEAR, hexToRgb(hex), t);
    this.target = { ...c, a: lerp(0.22, 0.88, t) };
  }
  splashIt(v = 1) { this.splash = Math.min(2, this.splash + v); }

  geom(w, h) {
    const key = `${w}x${h}${this.shape}${this.burner}${this.widthK}`;
    if (this._gk === key) return this._g;
    const bh = this.burner ? Math.min(h * 0.2, 92) : 0;
    const top = h * this.padTop + 8;
    const bottom = h - bh - 6;
    const VH = bottom - top;
    const cx = w / 2;
    const p = new Path2D();
    const g = { cx, top, bottom, bh, w, h };
    if (this.shape === 'tube') {
      const r = (Math.min(w * 0.46, VH * 0.3) * this.widthK) / 2;
      p.moveTo(cx - r, top); p.lineTo(cx - r, bottom - r);
      p.arc(cx, bottom - r, r, Math.PI, 0, true);
      p.lineTo(cx + r, top);
      g.hw = (y) => (y > bottom - r ? Math.sqrt(Math.max(0, r * r - (y - (bottom - r)) ** 2)) : r);
      g.fillTop = top + VH * 0.1; g.fillBot = bottom; g.mouth = r * 2; g.half = r; g.midY = (top + bottom) / 2;
    } else if (this.shape === 'flask') {
      const bw = Math.min(w * 0.86, VH * 0.92) * this.widthK;
      const nw = bw * 0.3;
      const nb = top + VH * 0.3;
      const rr = bw * 0.07;
      p.moveTo(cx - nw / 2, top); p.lineTo(cx - nw / 2, nb);
      p.lineTo(cx - bw / 2 + rr * 0.45, bottom - rr);
      p.quadraticCurveTo(cx - bw / 2, bottom, cx - bw / 2 + rr * 1.3, bottom);
      p.lineTo(cx + bw / 2 - rr * 1.3, bottom);
      p.quadraticCurveTo(cx + bw / 2, bottom, cx + bw / 2 - rr * 0.45, bottom - rr);
      p.lineTo(cx + nw / 2, nb); p.lineTo(cx + nw / 2, top);
      g.hw = (y) => (y < nb ? nw / 2 : lerp(nw / 2, bw / 2, (y - nb) / (bottom - nb)));
      g.fillTop = nb + VH * 0.02; g.fillBot = bottom; g.mouth = nw; g.half = bw / 2; g.midY = lerp(nb, bottom, 0.6);
    } else if (this.shape === 'beaker') {
      const bw = Math.min(w * 0.92, VH * 1.25) * this.widthK;
      const rr = bw * 0.07;
      p.moveTo(cx - bw / 2 - 6, top); p.quadraticCurveTo(cx - bw / 2, top, cx - bw / 2, top + 10);
      p.lineTo(cx - bw / 2, bottom - rr);
      p.quadraticCurveTo(cx - bw / 2, bottom, cx - bw / 2 + rr, bottom);
      p.lineTo(cx + bw / 2 - rr, bottom);
      p.quadraticCurveTo(cx + bw / 2, bottom, cx + bw / 2, bottom - rr);
      p.lineTo(cx + bw / 2, top + 10);
      g.hw = () => bw / 2;
      g.fillTop = top + VH * 0.05; g.fillBot = bottom; g.mouth = bw; g.half = bw / 2; g.midY = (top + bottom) / 2;
    } else { // round — круглодонна колба для синтезу
      const R = Math.min(w * 0.4, VH * 0.36) * this.widthK;
      const cy = bottom - R;
      const nw = R * 0.52;
      const ntop = Math.max(top, cy - R - R * 0.95);
      const s = Math.sqrt(R * R - (nw / 2) ** 2);
      const aL = Math.atan2(-s, -nw / 2), aR = Math.atan2(-s, nw / 2);
      p.moveTo(cx - nw / 2, ntop); p.lineTo(cx - nw / 2, cy - s);
      p.arc(cx, cy, R, aL, aR, true);
      p.lineTo(cx + nw / 2, ntop);
      g.top = ntop;
      g.hw = (y) => (y < cy - s ? nw / 2 : Math.sqrt(Math.max(0, R * R - (y - cy) ** 2)));
      g.fillTop = cy - R * 0.9; g.fillBot = cy + R; g.mouth = nw; g.half = R; g.midY = cy; g.R = R; g.cy = cy;
    }
    g.path = p;
    this._gk = key; this._g = g;
    return g;
  }

  surfaceBase(g) {
    const lv = this.layers ? this.layers.reduce((s, l) => s + l.amount, 0) : this.level;
    const f = this.foam();
    const rise = this.overflow ? f * f * (g.fillBot - g.fillTop) * 0.45 : f * 6;
    return g.fillBot - clamp(lv, 0, 1.05) * (g.fillBot - g.fillTop) - rise;
  }
  foam() { return clamp((this.heat - 0.72) / 0.28, 0, 1); }
  waveY(x, sy) {
    const A = 1.3 + this.heat * 3.2;
    const t = this.t;
    return sy + A * Math.sin(x * 0.045 + t * 2.2) + A * 0.55 * Math.sin(x * 0.11 - t * 3.3 + 1)
      + this.splash * 6 * Math.sin(x * 0.07 + t * 11) * Math.exp(-Math.abs(x - this._g.cx) * 0.004);
  }
  surfaceAt(x) { const g = this._g; return g ? this.waveY(x, this.surfaceBase(g)) : 0; }

  burst(x, y, hex, n = 14, power = 1) {
    if (FX.low) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), s = rand(40, 190) * power;
      this.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: 0, max: rand(0.4, 0.9), hex, r: rand(5, 13) });
    }
  }

  update(dt) {
    this.t += dt;
    this.splash *= Math.exp(-dt * 2.6);
    const k = 1 - Math.exp(-dt * 5);
    for (const key of ['r', 'g', 'b', 'a']) this.cur[key] += (this.target[key] - this.cur[key]) * k;
    this.flameShown += (this.flame - this.flameShown) * (1 - Math.exp(-dt * 6));
    const g = this._g;
    if (!g) return;
    const sy = this.surfaceBase(g);
    const q = FX.low ? 0.45 : 1;

    // бульбашки
    this.bAcc += dt * (this.ambient + Math.pow(this.heat, 1.6) * 48) * q;
    while (this.bAcc > 1 && this.bubbles.length < (FX.low ? 50 : 130)) {
      this.bAcc -= 1;
      const y = g.fillBot - rand(3, 12);
      const hw = g.hw(y) * 0.88;
      this.bubbles.push({ x: g.cx + rand(-hw, hw), y, r: rand(1.2, 2.4 + this.heat * 3.4), vy: rand(25, 70) + this.heat * 70, ph: rand(0, 6) });
    }
    if (this.bAcc > 1) this.bAcc = 0;
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.vy += 30 * dt;
      b.y -= b.vy * dt;
      b.x += Math.sin(this.t * 5 + b.ph) * 12 * dt;
      const hw = g.hw(b.y) - b.r - 1;
      b.x = clamp(b.x, g.cx - hw, g.cx + hw);
      if (b.y < this.waveY(b.x, sy) + b.r) {
        if (this.heat > 0.55 && Math.random() < 0.15) this.sparks.push({ x: b.x, y: b.y, vx: rand(-30, 30), vy: rand(-120, -50), life: 0, max: 0.5, hex: toHex(this.cur), r: 3, drop: true });
        this.bubbles.splice(i, 1);
      }
    }

    // пара
    if (this.heat > 0.35) {
      this.sAcc += dt * (this.heat - 0.35) * 26 * q;
      while (this.sAcc > 1) {
        this.sAcc -= 1;
        this.steam.push({ x: g.cx + rand(-0.3, 0.3) * g.mouth, y: g.top - 4, r: rand(8, 16), vy: rand(-38, -18), vx: rand(-8, 8), life: 0, max: rand(1.6, 2.6) });
      }
    }
    for (let i = this.steam.length - 1; i >= 0; i--) {
      const s = this.steam[i];
      s.life += dt; s.y += s.vy * dt; s.x += (s.vx + Math.sin(this.t + i) * 6) * dt;
      if (s.life > s.max) this.steam.splice(i, 1);
    }

    // перелив піни
    if (this.overflow && this.foam() > 0.8) {
      if (Math.random() < dt * 18 * q) {
        const side = Math.random() < 0.5 ? -1 : 1;
        this.drips.push({ x: g.cx + side * (g.mouth / 2 + 3), y: g.top + 2, vy: rand(10, 40), side, life: 0, r: rand(3, 6) });
      }
    }
    for (let i = this.drips.length - 1; i >= 0; i--) {
      const d = this.drips[i];
      d.life += dt; d.vy += 220 * dt; d.y += d.vy * dt;
      d.x = g.cx + d.side * (g.hw(Math.min(d.y, g.fillBot)) + 4);
      if (d.y > g.h + 10 || d.life > 3) this.drips.splice(i, 1);
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += (s.drop ? 400 : 90) * dt;
      s.vx *= 0.98;
      if (s.life > s.max) this.sparks.splice(i, 1);
    }
  }

  draw() {
    const { w, h, dpr } = fit(this.canvas);
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (w < 4 || h < 4) return;
    const g = this.geom(w, h);
    const col = this.cur;
    const hex = toHex(col);
    const sy = this.surfaceBase(g);

    if (this.under) this.under(ctx, g, w, h);

    // світіння за посудиною
    if (this.glow > 0) {
      const lvl = this.layers ? 1 : Math.max(0.3, this.level);
      const gr = Math.min(g.half * 2.6 + 30, g.cx, w - g.cx, g.midY, h - g.midY); // не обрізати світіння краєм полотна
      drawGlow(ctx, hex, g.cx, g.midY, gr,(0.12 + this.heat * 0.55) * this.glow * col.a * lvl);
    }

    // пальник і полум'я
    if (this.burner) this.drawBurner(ctx, g, h);

    // скло (тіло)
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill(g.path);

    // рідина
    ctx.save();
    ctx.clip(g.path);
    const left = g.cx - g.half - 12, right = g.cx + g.half + 12;
    const seg = Math.max(12, Math.round((right - left) / 14));
    const curve = (base, amp) => {
      const pts = [];
      for (let i = 0; i <= seg; i++) {
        const x = left + ((right - left) * i) / seg;
        pts.push([x, amp ? this.waveY(x, base) : base + Math.sin(x * 0.05 + this.t * 1.6) * 1.5]);
      }
      return pts;
    };
    const layers = this.layers
      ? this.layers.filter((l) => l.amount > 0.001)
      : [{ rgb: col, a: col.a, amount: this.level }];
    const H = g.fillBot - g.fillTop;
    let cum = 0;
    let below = null;
    const bounds = [];
    for (let i = 0; i < layers.length; i++) {
      cum += layers[i].amount;
      const isTop = i === layers.length - 1;
      const base = isTop ? sy : g.fillBot - cum * H;
      bounds.push(curve(base, isTop));
    }
    for (let i = 0; i < layers.length; i++) {
      const L = layers[i];
      const topPts = bounds[i];
      ctx.beginPath();
      topPts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      if (below) for (let k = below.length - 1; k >= 0; k--) ctx.lineTo(below[k][0], below[k][1]);
      else { ctx.lineTo(right, g.fillBot + 30); ctx.lineTo(left, g.fillBot + 30); }
      ctx.closePath();
      const c = L.rgb || hexToRgb(L.color);
      const a = L.a ?? 0.9;
      const gr = ctx.createLinearGradient(0, topPts[0][1], 0, below ? below[0][1] : g.fillBot);
      gr.addColorStop(0, rgba(mixRgb(c, { r: 255, g: 255, b: 255 }, 0.18), Math.min(1, a + 0.05)));
      gr.addColorStop(1, rgba(c, a * 0.9));
      ctx.fillStyle = gr;
      ctx.fill();
      below = topPts;
    }
    if (layers.length) {
      const top = bounds[bounds.length - 1];
      // затінення до дна
      ctx.beginPath();
      top.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.lineTo(right, g.fillBot + 30); ctx.lineTo(left, g.fillBot + 30); ctx.closePath();
      const sh = ctx.createLinearGradient(0, sy, 0, g.fillBot);
      sh.addColorStop(0, 'rgba(255,255,255,0.10)');
      sh.addColorStop(1, 'rgba(5,10,50,0.28)');
      ctx.fillStyle = sh; ctx.fill();
      // внутрішнє світіння рідини
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, hex, g.cx, g.fillBot - H * 0.15, g.half * 1.3, 0.1 + this.heat * 0.35);
      ctx.globalCompositeOperation = 'source-over';
      // лінія поверхні
      ctx.beginPath();
      top.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
    }

    // бульбашки
    if (this.bubbles.length) {
      ctx.beginPath();
      for (const b of this.bubbles) { ctx.moveTo(b.x + b.r, b.y); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); }
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1; ctx.stroke();
    }

    // емодзі зразка
    if (this.emoji) {
      const size = Math.min(g.half * 1.25, 46);
      const ey = Math.max(sy + size * 0.8, lerp(sy, g.fillBot, 0.5)) + Math.sin(this.t * 2) * 3;
      ctx.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(this.emoji, g.cx + Math.sin(this.t * 1.3) * 2, ey);
    }

    // піна
    const f = this.foam();
    if (f > 0) {
      const fc = rgba(mixRgb(col, { r: 255, g: 255, b: 255 }, 0.65), 0.92);
      ctx.fillStyle = fc;
      ctx.beginPath();
      for (let x = left; x <= right; x += 9) {
        const r = (3 + f * 8) * (0.7 + 0.3 * Math.sin(x * 1.7 + this.t * 4));
        const y = this.waveY(x, sy) - r * 0.3;
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    // блики скла
    const hx = g.cx - g.half * 0.62;
    const hl = ctx.createLinearGradient(hx - g.half * 0.1, 0, hx + g.half * 0.14, 0);
    hl.addColorStop(0, 'rgba(255,255,255,0)');
    hl.addColorStop(0.5, 'rgba(255,255,255,0.28)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hl;
    ctx.fillRect(hx - g.half * 0.1, g.top, g.half * 0.24, g.bottom - g.top);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(g.cx + g.half * 0.6, g.top + 10, Math.max(2, g.half * 0.05), (g.bottom - g.top) * 0.7);
    if (this.marks) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.2;
      for (let i = 1; i <= 6; i++) {
        const y = g.fillBot - ((g.fillBot - g.fillTop) * i) / 6.5;
        const x = g.cx + g.hw(y) * 0.92;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (i % 2 ? 9 : 15), y); ctx.stroke();
      }
    }
    ctx.restore();

    // контур скла
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(220,235,255,0.75)';
    ctx.lineWidth = 2.4;
    ctx.stroke(g.path);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 6;
    ctx.stroke(g.path);
    // вінце
    ctx.beginPath();
    ctx.ellipse(g.cx, g.top, g.mouth / 2 + 3, Math.max(2.5, g.mouth * 0.07), 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(230,240,255,0.8)'; ctx.lineWidth = 2; ctx.stroke();

    // переливання піни
    if (this.drips.length) {
      ctx.fillStyle = rgba(mixRgb(col, { r: 255, g: 255, b: 255 }, 0.5), 0.9);
      ctx.beginPath();
      for (const d of this.drips) { ctx.moveTo(d.x + d.r, d.y); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); }
      ctx.fill();
    }

    // пара
    if (this.steam.length) {
      for (const s of this.steam) {
        const k = s.life / s.max;
        drawGlow(ctx, '#EAF2FF', s.x, s.y, s.r * (1 + k * 2.2), 0.22 * Math.sin(Math.PI * k));
      }
    }

    // іскри
    if (this.sparks.length) {
      ctx.globalCompositeOperation = 'lighter';
      for (const s of this.sparks) {
        const k = 1 - s.life / s.max;
        drawGlow(ctx, s.hex, s.x, s.y, s.r * (0.6 + k), k);
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    if (this.over) this.over(ctx, g, w, h);
  }

  drawBurner(ctx, g, h) {
    const bh = g.bh;
    const baseH = bh * 0.42;
    const bw = Math.min(70, g.half * 1.6 + 26);
    const by = h - baseH;
    const fl = this.flameShown;
    if (fl > 0.02) {
      const fh = (bh * 0.62 + 18) * fl;
      const fw = (10 + 12 * Math.min(fl, 1.4));
      const t = this.t;
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, '#FF8A2A', g.cx, by - fh * 0.4, fh * 1.4 + 20, 0.55 * Math.min(1, fl));
      const tongue = (wk, hk, color, ph) => {
        const fx = Math.sin(t * 13 + ph) * 3 * fl + Math.sin(t * 7.3 + ph) * 2;
        const top = by - fh * hk * (0.92 + 0.08 * Math.sin(t * 17 + ph));
        ctx.beginPath();
        ctx.moveTo(g.cx - fw * wk, by);
        ctx.bezierCurveTo(g.cx - fw * wk * 1.1, by - fh * hk * 0.45, g.cx + fx - fw * wk * 0.3, top + fh * hk * 0.25, g.cx + fx, top);
        ctx.bezierCurveTo(g.cx + fx + fw * wk * 0.3, top + fh * hk * 0.25, g.cx + fw * wk * 1.1, by - fh * hk * 0.45, g.cx + fw * wk, by);
        ctx.closePath();
        ctx.fillStyle = color; ctx.fill();
      };
      tongue(1, 1, 'rgba(255,120,40,0.75)', 0);
      tongue(0.7, 0.78, 'rgba(255,210,90,0.85)', 1.7);
      tongue(0.42, 0.42, 'rgba(90,150,255,0.9)', 3.1);
      ctx.globalCompositeOperation = 'source-over';
    }
    // корпус пальника
    const gr = ctx.createLinearGradient(g.cx - bw / 2, 0, g.cx + bw / 2, 0);
    gr.addColorStop(0, '#3A4790'); gr.addColorStop(0.45, '#8C9BE0'); gr.addColorStop(1, '#2A3478');
    ctx.fillStyle = gr;
    roundRect(ctx, g.cx - bw / 2, by, bw, baseH, 8); ctx.fill();
    ctx.fillStyle = '#1A2266';
    roundRect(ctx, g.cx - bw * 0.22, by - 4, bw * 0.44, 6, 3); ctx.fill();
  }

  tick(dt) { this.update(dt); this.draw(); }
}

export function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
