// Картка хімічного елемента. Малюється на canvas, тож PNG = те, що на екрані.
import { hexToRgb, rgba } from './fx.js';

export const CARD_W = 1000;
const SANS = '"IBM Plex Sans", system-ui, sans-serif';
const MONO = '"IBM Plex Mono", ui-monospace, monospace';
const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji"';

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
    const mid = (acc + g.value / 2) / total;
    gr.addColorStop(Math.min(1, Math.max(0, mid)), g.color);
    if (i === 0) gr.addColorStop(0, g.color);
    if (i === stops.length - 1) gr.addColorStop(1, g.color);
    acc += g.value;
  });
  return gr;
}

/*
 d = { symbol, name, number, groups:[{color,value,name}], top:{color,name}, formula,
       reacts:[], catalysts:[], bubbles:[], sensor, labels:{...}, footer }
 Повертає висоту картки (у логічних одиницях ширини 1000).
*/
export function drawCard(ctx, d, draw = true) {
  const W = CARD_W, P = 66;
  const L = d.labels;
  const rnd = seeded(d.name + d.symbol);
  const topC = d.top.color;
  const groups = d.groups.filter((g) => g.value > 0);
  const stops = groups.length ? groups : [{ color: '#2B4BF2', value: 1 }, { color: '#14998F', value: 1 }];

  // ---- спершу рахуємо розкладку ----
  const ops = [];
  let y = P;
  const headY = y; y += 96;
  const symY = y; y += 300;
  ctx.font = `700 64px ${SANS}`;
  const nameLines = wrap(ctx, d.name, W - P * 2).slice(0, 2);
  const nameY = y; y += nameLines.length * 74 + 4;
  const kickY = y; y += 52;
  const stripeY = y; y += 26 + 44;

  ctx.font = `600 34px ${MONO}`;
  const fLines = wrap(ctx, d.formula, W - P * 2 - 64);
  const formY = y; const formH = 46 + 30 + fLines.length * 46 + 30; y += formH + 40;

  const props = [
    { label: L.reacts, items: d.reacts, color: topC },
    { label: L.catalysts, items: d.catalysts, color: '#FFC629' },
    { label: L.bubbles, items: d.bubbles, color: '#9EE3FF' },
    { label: L.sensor, items: [d.sensor], color: '#FF7EB6', big: true },
  ];
  ctx.font = `400 34px ${SANS}`;
  for (const p of props) {
    const lines = [];
    const list = p.items.length ? p.items : [L.none];
    if (p.big) lines.push(...wrap(ctx, list.join(', '), W - P * 2));
    else if (p.label === L.reacts) list.forEach((it) => lines.push(...wrap(ctx, '• ' + it, W - P * 2)));
    else lines.push(...wrap(ctx, list.join(' · '), W - P * 2));
    p.lines = lines; p.y = y;
    y += 34 + 10 + lines.length * (p.big ? 50 : 46) + 30;
  }
  ctx.font = `500 32px ${SANS}`;
  const footLines = wrap(ctx, d.footer, W - P * 2 - 70);
  const footY = y + 6; const footH = footLines.length * 44 + 52; y = footY + footH + P;
  const H = Math.round(y);
  if (!draw) return H;

  // ---- малюємо ----
  ctx.save();
  rr(ctx, 0, 0, W, H, 56);
  const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, '#1F2C8A'); bg.addColorStop(0.5, '#141C5C'); bg.addColorStop(1, '#0B1036');
  ctx.fillStyle = bg; ctx.fill();
  ctx.save();
  ctx.clip();
  // кольорове сяйво найсильнішої групи
  const tc = hexToRgb(topC);
  const halo = ctx.createRadialGradient(W / 2, symY + 150, 10, W / 2, symY + 150, 560);
  halo.addColorStop(0, rgba(tc, 0.42)); halo.addColorStop(1, rgba(tc, 0));
  ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
  // голографічна «гравіровка»: сітка й діагоналі
  ctx.strokeStyle = 'rgba(190,210,255,0.06)'; ctx.lineWidth = 1.5;
  for (let x = 0; x <= W; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let yy = 0; yy <= H; yy += 50) { ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,255,255,0.035)'; ctx.lineWidth = 7;
  for (let x = -H; x < W; x += 34) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + H, H); ctx.stroke(); }
  // зірочки
  for (let i = 0; i < 70; i++) {
    const sx = rnd() * W, sy = rnd() * H, s = rnd() * 2.6 + 0.6;
    ctx.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.5})`;
    ctx.beginPath(); ctx.arc(sx, sy, s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // рамка з кольорів груп
  rr(ctx, 6, 6, W - 12, H - 12, 52);
  ctx.lineWidth = 8;
  ctx.strokeStyle = stripeGradient(ctx, 0, W, stops);
  ctx.stroke();
  rr(ctx, 24, 24, W - 48, H - 48, 40);
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.stroke();

  // шапка: номер + мітка
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 78px ${MONO}`;
  ctx.fillText(String(d.number), P, headY + 66);
  ctx.textAlign = 'right';
  ctx.font = `600 24px ${MONO}`;
  ctx.fillStyle = '#FFC629';
  ctx.fillText(L.group.toUpperCase(), W - P, headY + 26);
  ctx.font = `700 34px ${SANS}`;
  ctx.fillStyle = topC;
  ctx.fillText(d.top.name, W - P, headY + 66);

  // символ
  ctx.textAlign = 'center';
  const symSize = d.symbol.length > 1 ? 270 : 300;
  ctx.font = `700 ${symSize}px ${SANS}`;
  const sg = ctx.createLinearGradient(W / 2 - 220, symY, W / 2 + 220, symY + 280);
  sg.addColorStop(0, '#FFFFFF');
  sg.addColorStop(0.55, stops[0].color);
  sg.addColorStop(1, (stops[1] || stops[0]).color);
  ctx.shadowColor = topC; ctx.shadowBlur = 60;
  ctx.fillStyle = sg;
  ctx.fillText(d.symbol, W / 2, symY + 258);
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.strokeText(d.symbol, W / 2, symY + 258);

  // назва
  ctx.font = `700 64px ${SANS}`;
  ctx.fillStyle = '#FFFFFF';
  nameLines.forEach((l, i) => ctx.fillText(l, W / 2, nameY + 56 + i * 74));
  ctx.font = `500 23px ${MONO}`;
  ctx.fillStyle = 'rgba(220,230,255,0.62)';
  ctx.fillText(L.kicker, W / 2, kickY + 28);

  // кольорова смуга
  rr(ctx, P, stripeY, W - P * 2, 26, 13);
  ctx.fillStyle = stripeGradient(ctx, P, W - P, stops);
  ctx.fill();

  // формула
  ctx.textAlign = 'left';
  rr(ctx, P, formY, W - P * 2, formH, 26);
  ctx.fillStyle = 'rgba(5,9,40,0.55)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,198,41,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.font = `600 25px ${MONO}`; ctx.fillStyle = '#FFC629';
  ctx.fillText(L.formula, P + 32, formY + 44);
  ctx.font = `600 34px ${MONO}, ${EMOJI}`; ctx.fillStyle = '#FFFFFF';
  fLines.forEach((l, i) => ctx.fillText(l, P + 32, formY + 46 + 30 + 34 + i * 46));

  // властивості
  for (const p of props) {
    ctx.font = `600 25px ${MONO}`; ctx.fillStyle = p.color;
    ctx.fillText(p.label, P, p.y + 26);
    ctx.font = p.big ? `700 42px ${SANS}` : `400 34px ${SANS}, ${EMOJI}`;
    ctx.fillStyle = '#F2F5FF';
    const lh = p.big ? 50 : 46;
    p.lines.forEach((l, i) => ctx.fillText(l, P, p.y + 44 + 30 + i * lh));
    const ly = p.y + 44 + p.lines.length * lh + 18;
    ctx.strokeStyle = 'rgba(255,255,255,0.09)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(P, ly); ctx.lineTo(W - P, ly); ctx.stroke();
  }

  // підказка внизу
  rr(ctx, P, footY, W - P * 2, footH, 24);
  ctx.fillStyle = 'rgba(255,198,41,0.14)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,198,41,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.font = `500 32px ${SANS}`; ctx.fillStyle = '#FFE7A3';
  footLines.forEach((l, i) => ctx.fillText(l, P + 35, footY + 26 + 32 + i * 44));

  ctx.restore();
  return H;
}

// PNG високої якості: картка на тлі «нічної лабораторії» зі світінням.
export async function cardToBlob(d) {
  const scale = 2, pad = 90;
  const m = document.createElement('canvas').getContext('2d');
  const H = drawCard(m, d, false);
  const c = document.createElement('canvas');
  c.width = (CARD_W + pad * 2) * scale;
  c.height = (H + pad * 2) * scale;
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  const bg = ctx.createLinearGradient(0, 0, 0, H + pad * 2);
  bg.addColorStop(0, '#0E1440'); bg.addColorStop(1, '#1A2470');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, CARD_W + pad * 2, H + pad * 2);
  ctx.strokeStyle = 'rgba(160,185,255,0.08)'; ctx.lineWidth = 1;
  for (let x = 0; x < CARD_W + pad * 2; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H + pad * 2); ctx.stroke(); }
  for (let y = 0; y < H + pad * 2; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CARD_W + pad * 2, y); ctx.stroke(); }
  const tc = hexToRgb(d.top.color);
  const halo = ctx.createRadialGradient(pad + CARD_W / 2, pad + H / 2, 100, pad + CARD_W / 2, pad + H / 2, Math.max(CARD_W, H) * 0.75);
  halo.addColorStop(0, rgba(tc, 0.35)); halo.addColorStop(1, rgba(tc, 0));
  ctx.fillStyle = halo; ctx.fillRect(0, 0, CARD_W + pad * 2, H + pad * 2);
  ctx.translate(pad, pad);
  drawCard(ctx, d, true);
  // статичний райдужний відблиск, як на екрані
  ctx.save();
  rr(ctx, 0, 0, CARD_W, H, 56); ctx.clip();
  ctx.globalCompositeOperation = 'screen';
  const holo = ctx.createLinearGradient(0, 0, CARD_W, H);
  [['rgba(255,0,170,0)', 0.2], ['rgba(255,60,200,0.16)', 0.34], ['rgba(0,255,230,0.16)', 0.44], ['rgba(255,240,80,0.14)', 0.54], ['rgba(120,120,255,0)', 0.68]]
    .forEach(([col, s]) => holo.addColorStop(s, col));
  ctx.fillStyle = holo; ctx.fillRect(0, 0, CARD_W, H);
  ctx.restore();
  return new Promise((res) => c.toBlob(res, 'image/png'));
}
