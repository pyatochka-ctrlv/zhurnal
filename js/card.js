// Картка хімічного елемента — пам'ятка дитини. Малюється на canvas, тож PNG = те, що на екрані.
// Два макети: 'tall' (телефон, 1000 од. завширшки) і 'wide' (планшет/ноутбук, 1600 од.).
import { hexToRgb, rgba } from './fx.js';

export const CARD_W = { tall: 1000, wide: 1600 };
const SANS = '"IBM Plex Sans", system-ui, sans-serif';
const MONO = '"IBM Plex Mono", ui-monospace, monospace';
const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji"';
const R = 52; // радіус кутів

function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}
function oneLine(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function stripeGradient(ctx, x0, x1, stops) {
  const gr = ctx.createLinearGradient(x0, 0, x1, 0);
  const total = stops.reduce((s, g) => s + g.value, 0) || 1;
  let acc = 0;
  stops.forEach((g, i) => {
    gr.addColorStop(Math.min(1, Math.max(0, (acc + g.value / 2) / total)), g.color);
    if (i === 0) gr.addColorStop(0, g.color);
    if (i === stops.length - 1) gr.addColorStop(1, g.color);
    acc += g.value;
  });
  return gr;
}

/* ---------- блоки (кожен повертає нову y; при draw=false лише міряє) ---------- */
function label(ctx, text, color, x, y, draw) {
  if (draw) { ctx.font = `600 25px ${MONO}`; ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.fillText(text, x, y + 25); }
  return y + 40;
}
function para(ctx, lines, font, color, lh, x, y, draw) {
  ctx.font = font;
  if (draw) { ctx.fillStyle = color; ctx.textAlign = 'left'; lines.forEach((l, i) => ctx.fillText(l, x, y + lh * 0.74 + i * lh)); }
  return y + lines.length * lh;
}
function sep(ctx, x, y, w, draw) {
  if (draw) { ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y + 14); ctx.lineTo(x + w, y + 14); ctx.stroke(); }
  return y + 30;
}

function sections(ctx, d, x, y, w, draw) {
  const L = d.labels;
  const body = `400 33px ${SANS}, ${EMOJI}`;
  // 1. Мої тригери
  y = label(ctx, L.triggers, d.top.color, x, y, draw);
  ctx.font = body;
  const trig = d.reacts.flatMap((t) => wrap(ctx, '• ' + t, w));
  y = para(ctx, trig, body, '#F2F5FF', 44, x, y, draw);
  y = sep(ctx, x, y, w, draw);
  // 2. Мене підсилює
  y = label(ctx, L.boost, '#FFC629', x, y, draw);
  ctx.font = body;
  y = para(ctx, wrap(ctx, d.catalysts.length ? d.catalysts.join(' · ') : L.none, w), body, '#F2F5FF', 44, x, y, draw);
  y = sep(ctx, x, y, w, draw);
  // 3. Мій перший сигнал
  y = label(ctx, L.signal, '#9EE3FF', x, y, draw);
  y = para(ctx, [d.sensor], `700 40px ${SANS}, ${EMOJI}`, '#FFFFFF', 52, x, y, draw);
  if (d.bubbles.length) {
    const f = `400 30px ${SANS}`;
    ctx.font = f;
    y = para(ctx, wrap(ctx, d.bubbles.join(' · '), w), f, 'rgba(225,232,255,0.82)', 40, x, y + 4, draw);
  }
  y += 26;
  // 4. Що мені допоможе — головний блок, світліше тло
  const pad = 28;
  const tf = `500 33px ${SANS}, ${EMOJI}`;
  ctx.font = tf;
  const tips = d.tips.map((t) => wrap(ctx, t, w - pad * 2 - 46));
  const boxH = pad + 40 + tips.reduce((s, l) => s + l.length * 44 + 14, 0) + pad - 14;
  if (draw) {
    rr(ctx, x - 6, y, w + 12, boxH, 26);
    const g = ctx.createLinearGradient(0, y, 0, y + boxH);
    g.addColorStop(0, 'rgba(160,255,240,0.20)'); g.addColorStop(1, 'rgba(160,200,255,0.12)');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(124,255,240,0.65)'; ctx.lineWidth = 2.5; ctx.stroke();
  }
  let ty = label(ctx, L.help, '#7CFFF0', x + pad - 6, y + pad - 4, draw);
  tips.forEach((lines, i) => {
    if (draw) {
      ctx.beginPath(); ctx.arc(x + pad + 12, ty + 22, 19, 0, Math.PI * 2);
      ctx.fillStyle = '#7CFFF0'; ctx.fill();
      ctx.font = `700 24px ${MONO}`; ctx.fillStyle = '#0E1440'; ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), x + pad + 12, ty + 31);
    }
    ty = para(ctx, lines, tf, '#FFFFFF', 44, x + pad + 46, ty, draw) + 14;
  });
  return y + boxH + 28;
}

function phrase(ctx, d, x, y, w, draw) {
  const f = `700 32px ${SANS}`;
  ctx.font = f;
  const lines = wrap(ctx, d.phrase, w - 60);
  const h = 30 + 36 + lines.length * 44 + 26;
  if (draw) {
    rr(ctx, x, y, w, h, 26);
    ctx.fillStyle = '#FFC629'; ctx.fill();
    ctx.font = `600 23px ${MONO}`; ctx.fillStyle = 'rgba(20,26,74,0.7)'; ctx.textAlign = 'left';
    ctx.fillText(d.labels.phraseLabel, x + 30, y + 30 + 22);
  }
  para(ctx, lines, f, '#141A4A', 44, x + 30, y + 30 + 36, draw);
  return y + h;
}

// «Шапка»: номер, група, символ, назва, формула-рядок, смуга. Повертає нову y.
function header(ctx, d, x, y, w, sym, draw) {
  const L = d.labels;
  const stops = d.stops;
  if (draw) {
    ctx.textAlign = 'left'; ctx.fillStyle = '#FFFFFF'; ctx.font = `700 70px ${MONO}`;
    ctx.fillText(String(d.number), x, y + 60);
    ctx.textAlign = 'right'; ctx.font = `600 23px ${MONO}`; ctx.fillStyle = '#FFC629';
    ctx.fillText(L.group, x + w, y + 22);
    ctx.font = `700 32px ${SANS}`; ctx.fillStyle = d.top.color;
    ctx.fillText(oneLine(ctx, d.top.name, w * 0.62), x + w, y + 60);
  }
  y += 78;
  const size = d.symbol.length > 1 ? sym * 0.9 : sym;
  if (draw) {
    ctx.textAlign = 'center';
    ctx.font = `700 ${size}px ${SANS}`;
    const sg = ctx.createLinearGradient(x + w / 2 - size * 0.8, y, x + w / 2 + size * 0.8, y + size);
    sg.addColorStop(0, '#FFFFFF'); sg.addColorStop(0.55, stops[0].color); sg.addColorStop(1, (stops[1] || stops[0]).color);
    ctx.shadowColor = d.top.color; ctx.shadowBlur = 50;
    ctx.fillStyle = sg; ctx.fillText(d.symbol, x + w / 2, y + size * 0.86);
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.strokeText(d.symbol, x + w / 2, y + size * 0.86);
  }
  y += size * 0.98;
  ctx.font = `700 58px ${SANS}`;
  const nameLines = wrap(ctx, d.name, w).slice(0, 2);
  if (draw) { ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; nameLines.forEach((l, i) => ctx.fillText(l, x + w / 2, y + 50 + i * 66)); }
  y += nameLines.length * 66 + 6;
  // формула — маленький декоративний рядок
  ctx.font = `500 23px ${MONO}, ${EMOJI}`;
  const f = oneLine(ctx, d.formula, w);
  if (draw) { ctx.fillStyle = 'rgba(200,215,255,0.62)'; ctx.textAlign = 'center'; ctx.fillText(f, x + w / 2, y + 26); }
  y += 46;
  if (draw) { rr(ctx, x, y, w, 14, 7); ctx.fillStyle = stripeGradient(ctx, x, x + w, stops); ctx.fill(); }
  return y + 14 + 36;
}

function background(ctx, d, W, H) {
  const rnd = seeded(d.name + d.symbol);
  rr(ctx, 0, 0, W, H, R);
  const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, '#1F2C8A'); bg.addColorStop(0.5, '#141C5C'); bg.addColorStop(1, '#0B1036');
  ctx.fillStyle = bg; ctx.fill();
  ctx.save(); ctx.clip();
  const tc = hexToRgb(d.top.color);
  const halo = ctx.createRadialGradient(W * d.haloX, 300, 10, W * d.haloX, 300, 520);
  halo.addColorStop(0, rgba(tc, 0.38)); halo.addColorStop(1, rgba(tc, 0));
  ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(190,210,255,0.05)'; ctx.lineWidth = 1.5;
  for (let x = 0; x <= W; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y <= H; y += 50) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  for (let i = 0; i < 50; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.12 + rnd() * 0.35})`;
    ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, rnd() * 2.2 + 0.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  rr(ctx, 5, 5, W - 10, H - 10, R - 4);
  ctx.lineWidth = 7; ctx.strokeStyle = stripeGradient(ctx, 0, W, d.stops); ctx.stroke();
}

/*
 d = { symbol, name, number, groups, top:{color,name}, formula, reacts[], catalysts[], bubbles[],
       sensor, tips[3], phrase, labels{} }
*/
export function drawCard(ctx, d0, layout = 'tall', draw = true) {
  const groups = d0.groups.filter((g) => g.value > 0);
  const d = { ...d0, stops: groups.length ? groups : [{ color: '#2B4BF2', value: 1 }, { color: '#14998F', value: 1 }] };
  const W = CARD_W[layout];
  const P = 60;
  const measure = (dr) => {
    if (layout === 'tall') {
      let y = header(ctx, d, P, P - 6, W - P * 2, 230, dr);
      y = sections(ctx, d, P, y, W - P * 2, dr);
      y = phrase(ctx, d, P, y, W - P * 2, dr);
      return y + P;
    }
    const LW = 520, gap = 56, RX = P + LW + gap, RW = W - RX - P;
    let ly = header(ctx, d, P, P - 6, LW, 220, dr);
    ly = phrase(ctx, d, P, ly + 4, LW, dr);
    if (dr) { ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(P + LW + gap / 2, P); ctx.lineTo(P + LW + gap / 2, d.H - P); ctx.stroke(); }
    const ry = sections(ctx, d, RX, P, RW, dr) - 28;
    return Math.max(ly, ry) + P;
  };
  d.haloX = layout === 'tall' ? 0.5 : 0.2;
  const H = Math.round(measure(false));
  d.H = H;
  if (!draw) return H;
  ctx.save();
  background(ctx, d, W, H);
  measure(true);
  ctx.restore();
  return H;
}

// PNG: картка на тлі «нічної лабораторії» зі світінням.
export async function cardToBlob(d, layout = 'tall') {
  const scale = 2, pad = 80;
  const W = CARD_W[layout];
  const H = drawCard(document.createElement('canvas').getContext('2d'), d, layout, false);
  const c = document.createElement('canvas');
  c.width = (W + pad * 2) * scale; c.height = (H + pad * 2) * scale;
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  const bg = ctx.createLinearGradient(0, 0, 0, H + pad * 2);
  bg.addColorStop(0, '#0E1440'); bg.addColorStop(1, '#1A2470');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W + pad * 2, H + pad * 2);
  ctx.strokeStyle = 'rgba(160,185,255,0.08)'; ctx.lineWidth = 1;
  for (let x = 0; x < W + pad * 2; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H + pad * 2); ctx.stroke(); }
  for (let y = 0; y < H + pad * 2; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W + pad * 2, y); ctx.stroke(); }
  const tc = hexToRgb(d.top.color);
  const halo = ctx.createRadialGradient(pad + W / 2, pad + H / 2, 100, pad + W / 2, pad + H / 2, Math.max(W, H) * 0.7);
  halo.addColorStop(0, rgba(tc, 0.3)); halo.addColorStop(1, rgba(tc, 0));
  ctx.fillStyle = halo; ctx.fillRect(0, 0, W + pad * 2, H + pad * 2);
  ctx.translate(pad, pad);
  drawCard(ctx, d, layout, true);
  return new Promise((res) => c.toBlob(res, 'image/png'));
}
