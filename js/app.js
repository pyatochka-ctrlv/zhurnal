// Лабораторний журнал — екрани, механіки, збереження прогресу.
import { FX, addTicker, Vessel, startBackground, rand, clamp, lerp, ease, drawGlow, fit, hexToRgb, rgba } from './fx.js';
import { Sound } from './audio.js';
import { drawCard, cardToBlob, CARD_W } from './card.js';

const KEY = 'laboratornyi-zhurnal-v1';
const GROUPS = ['social', 'words', 'situations', 'personal'];
const app = document.getElementById('app');
const modalRoot = document.getElementById('modalRoot');
const hasHover = matchMedia('(hover: hover)').matches;
const isTouch = matchMedia('(pointer: coarse)').matches;

let D, U, S;
let cleanups = [];
let justSynth = false;
let modalOpen = false;

/* ---------- маленькі помічники ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
function on(t, ev, fn, opt) { t.addEventListener(ev, fn, opt); cleanups.push(() => t.removeEventListener(ev, fn, opt)); }
function tick(fn) { cleanups.push(addTicker(fn)); }
function later(fn, ms) { const id = setTimeout(fn, ms); cleanups.push(() => clearTimeout(id)); return id; }
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
function mount(el) { app.innerHTML = ''; app.append(el); app.scrollTop = 0; return el; }
function centerOf(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r }; }

/* ---------- стан ---------- */
function fresh() {
  return {
    v: 1, screen: 'intro', sound: false,
    exp1: { order: null, idx: 0, levels: {}, custom: [] },
    bonus: null,
    exp2: { sliders: {}, runs: [], catalysts: [] },
    exp3: { caught: [], custom: [], order: ['body', 'thoughts', 'actions'] },
    element: { name: '', symbol: '', symbolEdited: false, done: false },
  };
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v === 1) {
      const f = fresh();
      return { ...f, ...s, exp1: { ...f.exp1, ...s.exp1 }, exp2: { ...f.exp2, ...s.exp2 }, exp3: { ...f.exp3, ...s.exp3 }, element: { ...f.element, ...s.element } };
    }
  } catch (e) { /* пошкоджений запис — починаємо з нуля */ }
  return fresh();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* приватний режим */ } }
let saveT = 0;
function saveSoon() { clearTimeout(saveT); saveT = setTimeout(save, 250); }

/* ---------- дані ---------- */
const sampleById = (id) => D.samples.find((s) => s.id === id) || S.exp1.custom.find((s) => s.id === id);
const signalById = (id) => D.signals.find((s) => s.id === id) || S.exp3.custom.find((s) => s.id === id);
const catById = (id) => D.catalysts.find((c) => c.id === id);
const colorOfSample = (s) => (D.groups[s.group] || D.groups.custom).color;

function groupSums() {
  const sums = { social: 0, words: 0, situations: 0, personal: 0, custom: 0 };
  for (const [id, l] of Object.entries(S.exp1.levels)) {
    const s = sampleById(id);
    if (s && sums[s.group] !== undefined) sums[s.group] += l;
  }
  return sums;
}
function topGroups() {
  const sums = groupSums();
  const max = Math.max(...GROUPS.map((g) => sums[g]));
  if (max <= 0) return [];
  return GROUPS.filter((g) => sums[g] === max);
}
function makeShort(text) {
  const words = text.replace(/[«»"„“”.!?,…]/g, '').trim().toUpperCase().split(/\s+/).slice(0, 3);
  let s = words.join(' ');
  if (s.length > 24) s = s.slice(0, 23) + '…';
  return s;
}
function autoSymbol(name) {
  const words = name.trim().split(/[\s\-–—]+/).map((w) => w.replace(/[^A-Za-zА-ЩЬЮЯЇІЄҐа-щьюяїієґ]/g, '')).filter(Boolean);
  if (!words.length) return '';
  if (words.length === 1) return words[0][0].toUpperCase() + (words[0][1] || '').toLowerCase();
  return words[0][0].toUpperCase() + words[1][0].toLowerCase();
}
function cleanSymbol(s) {
  const t = s.replace(/[^A-Za-zА-ЩЬЮЯЇІЄҐа-щьюяїієґ]/g, '').slice(0, 2);
  return t ? t[0].toUpperCase() + t.slice(1).toLowerCase() : '';
}
function atomicNumber() { return Object.values(S.exp1.levels).reduce((a, b) => a + b, 0); }

/* ---------- модальні вікна (без alert/confirm) ---------- */
function openModal(inner) {
  modalOpen = true;
  const back = h(`<div class="modal-back"><div class="modal glass" role="dialog" aria-modal="true">${inner}</div></div>`);
  modalRoot.append(back);
  const close = () => { modalOpen = false; back.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') back.dispatchEvent(new CustomEvent('cancel')); };
  document.addEventListener('keydown', onKey);
  back.addEventListener('pointerdown', (e) => { if (e.target === back) back.dispatchEvent(new CustomEvent('cancel')); });
  return { back, close };
}
function confirmModal({ title, text, ok, cancel }) {
  return new Promise((res) => {
    const { back, close } = openModal(`<h2>${esc(title)}</h2><p>${esc(text)}</p>
      <div class="actions"><button class="btn" data-a="no">${esc(cancel)}</button><button class="btn primary" data-a="yes">${esc(ok)}</button></div>`);
    const done = (v) => { close(); res(v); };
    $('[data-a=no]', back).onclick = () => done(false);
    $('[data-a=yes]', back).onclick = () => done(true);
    back.addEventListener('cancel', () => done(false));
    $('[data-a=no]', back).focus();
  });
}
function promptModal({ title, text, placeholder, ok, kinds }) {
  return new Promise((res) => {
    const kindHtml = kinds ? `<div class="kind-pick">${Object.entries(D.kinds).map(([k, v], i) =>
      `<button class="chip ${i === 0 ? 'sel' : ''}" data-k="${k}" style="--c:${v.color}">${v.emoji} ${v.name}</button>`).join('')}</div>` : '';
    const { back, close } = openModal(`<h2>${esc(title)}</h2><p>${esc(text)}</p>
      <input class="field" maxlength="70" placeholder="${esc(placeholder)}" autocomplete="off">
      ${kindHtml}
      <div class="actions"><button class="btn" data-a="no">${esc(U.cancel)}</button><button class="btn primary" data-a="yes" disabled>${esc(ok)}</button></div>`);
    const inp = $('input', back);
    const yes = $('[data-a=yes]', back);
    let kind = 'body';
    $$('.kind-pick .chip', back).forEach((b) => (b.onclick = () => {
      kind = b.dataset.k; $$('.kind-pick .chip', back).forEach((x) => x.classList.toggle('sel', x === b));
    }));
    inp.oninput = () => (yes.disabled = !inp.value.trim());
    inp.onkeydown = (e) => { if (e.key === 'Enter' && inp.value.trim()) yes.click(); };
    const done = (v) => { close(); res(v); };
    $('[data-a=no]', back).onclick = () => done(null);
    yes.onclick = () => done({ text: inp.value.trim(), kind });
    back.addEventListener('cancel', () => done(null));
    setTimeout(() => inp.focus(), 50);
  });
}
async function askRestart() {
  const r = U.restart;
  if (await confirmModal({ title: r.title, text: r.text, ok: r.ok, cancel: r.cancel })) {
    const sound = S.sound;
    S = fresh(); S.sound = sound;
    try { localStorage.removeItem(KEY); } catch (e) { /* */ }
    exitPresent();
    go('intro');
  }
}

/* ---------- прогрес-пробірки ---------- */
const PROG = {
  intro: [-1, 0], exp1: [0, null], result1: [0, 0.92], bonus: [0, 0.97], stop1: [1, 0],
  exp2a: [1, 0.35], exp2b: [1, 0.7], stop2: [2, 0], exp3a: [2, 0.35], exp3b: [2, 0.7],
  name: [3, 0.3], synth: [3, 0.7], card: [4, 0],
};
function buildProgress() {
  $('#progress').innerHTML = U.progress.map((p, i) => `
    <div class="pstep ${i === 3 ? 'atom' : ''}" data-i="${i}">
      <div class="ptube"><div class="pfill"></div>${i === 3 ? '<span>⚛</span>' : ''}</div>
      <span class="plabel">${i < 3 ? `<b>${i + 1}</b>` : ''}${esc(p)}</span>
    </div>`).join('');
}
function updateProgress() {
  const [stage, f0] = PROG[S.screen] || [0, 0];
  let fill = f0;
  if (S.screen === 'exp1') fill = S.exp1.order ? (S.exp1.idx / S.exp1.order.length) * 0.9 : 0;
  $('#progress').classList.toggle('off', S.screen === 'intro' || S.screen === 'synth');
  $$('.pstep').forEach((el, i) => {
    const v = i < stage ? 1 : i === stage ? fill : 0;
    el.classList.toggle('done', i < stage);
    el.classList.toggle('on', i === stage);
    $('.pfill', el).style.height = Math.round(v * 100) + '%';
  });
}

/* ---------- маршрутизація ---------- */
function go(screen) { S.screen = screen; save(); render(); }
function render() {
  cleanups.forEach((f) => f());
  cleanups = [];
  document.body.classList.toggle('immersive', S.screen === 'synth');
  const fn = SCREENS[S.screen] || SCREENS.intro;
  fn();
  updateProgress();
}

const SCREENS = {};

/* ===== 0. Вступ ===== */
SCREENS.intro = () => {
  const u = U.intro;
  const el = mount(h(`<section class="screen intro">
    <div class="head center"><span class="pill">⚗ ${u.pill}</span><h1>${u.title}</h1><p class="lead">${u.text}</p></div>
    <div class="lab-table"><canvas></canvas><div class="scan"></div></div>
    <div class="scan-read"></div>
    <div class="actions"><button class="btn primary big" id="go">${u.button} →</button></div>
  </section>`));
  const v = new Vessel($('canvas', el), { shape: 'flask', level: 0.05, ambient: 0.4, glow: 0.8 });
  v.setColor('#7CFFF0', 0.35, true);
  const read = $('.scan-read', el);
  let p = 0, shown = -1;
  tick((dt) => {
    v.tick(dt);
    p = (p + dt * 23) % 100;
    const n = Math.floor(p);
    if (n !== shown) { shown = n; read.textContent = `${u.scan} · ${String(n).padStart(2, '0')}%`; }
  });
  on($('#go', el), 'click', () => { Sound.play('ding'); go('exp1'); });
};

/* ===== 1. Реагенти: «Нагрій пробірку» ===== */
function interleave(ids) {
  // перемішуємо так, щоб дві ситуації з однієї групи не йшли поспіль
  for (let k = 0; k < 300; k++) {
    const a = shuffle(ids);
    if (a.every((id, i) => i === 0 || sampleById(id).group !== sampleById(a[i - 1]).group)) return a;
  }
  return shuffle(ids);
}
const levelFromHeat = (x) => (x < 0.1 ? 0 : x < 0.42 ? 1 : x < 0.74 ? 2 : 3);
const fillPct = (l) => 14 + l * 28;
const slotColor = (s, l) => (l === 0 ? 'rgba(205,232,255,.5)' : colorOfSample(s));

SCREENS.exp1 = () => {
  const u = U.exp1;
  const E = S.exp1;
  if (!E.order) { E.order = interleave(D.samples.map((s) => s.id)); E.idx = 0; save(); }
  if (E.idx >= E.order.length) return go('result1');

  const el = mount(h(`<section class="screen exp1">
    <div class="shelf glass" id="shelf" aria-label="Штатив"></div>
    <div class="head"><span class="pill">${u.pill}</span><h1>${u.title}</h1><p class="lead">${u.lead}</p></div>
    <div class="e1-main">
      <div class="sample glass" id="sample"></div>
      <div class="stage1">
        <div class="tubewrap" id="tw" tabindex="0" role="button" aria-label="${u.hold}">
          <canvas></canvas>
          <div class="hold-hint">${u.hold}${hasHover ? `<small>${u.holdKey}</small>` : ''}</div>
        </div>
        <div class="thermo" aria-hidden="true">
          <div class="th-tube"><div class="th-merc"></div></div>
          <ol class="th-scale">${D.levels.map((l, i) => { const [n, t] = l.split(' — '); return `<li data-l="${i}"><b>${n}</b> — ${t}</li>`; }).join('')}</ol>
        </div>
      </div>
    </div>
    <div class="controls">
      <button class="btn small" id="back">← Назад</button>
      <button class="btn small" id="own">${u.own}</button>
    </div>
  </section>`));

  const shelf = $('#shelf', el), sampleEl = $('#sample', el), tw = $('#tw', el);
  const merc = $('.th-merc', el), lis = $$('.th-scale li', el);
  const v = new Vessel($('canvas', tw), { shape: 'tube', burner: true, level: 0.6, ambient: 0.5 });
  let heat = 0, holding = false, holdT = 0, locked = false, color = '#cfe8ff', shownLevel = -1;

  function renderShelf() {
    shelf.innerHTML = E.order.map((id, i) => {
      const s = sampleById(id);
      const done = i < E.idx;
      const l = E.levels[id] ?? 0;
      return `<div class="slot ${done ? '' : 'empty'}" data-i="${i}" title="${done ? esc(s.emoji + ' ' + s.text) : ''}">
        <div class="mtube"><div class="mfill" style="--c:${done ? slotColor(s, l) : 'transparent'};height:${done ? fillPct(l) : 0}%"></div></div></div>`;
    }).join('');
  }
  function showSample() {
    const s = sampleById(E.order[E.idx]);
    color = colorOfSample(s);
    sampleEl.innerHTML = `<span class="em">${s.emoji}</span><div><span class="counter">${u.sample} ${E.idx + 1}/${E.order.length}</span><p class="scene">${esc(s.text)}</p></div>`;
    sampleEl.classList.remove('swap'); void sampleEl.offsetWidth; sampleEl.classList.add('swap');
    v.emoji = s.emoji;
    heat = 0; v.heat = 0; v.bubbles.length = 0;
    v.setMix(color, 0); v.cur = { ...v.target };
    $('#back', el).disabled = E.idx === 0;
    updateProgress();
  }
  function stamp(text) {
    const st = h(`<div class="stamp">${esc(text)}</div>`);
    $('.stage1', el).append(st);
    later(() => st.remove(), 950);
  }
  function start() {
    if (locked || holding || modalOpen) return;
    holding = true; holdT = 0;
    tw.classList.add('holding');
    Sound.play('whoosh');
  }
  function end() {
    if (!holding) return;
    holding = false;
    tw.classList.remove('holding');
    const id = E.order[E.idx];
    const s = sampleById(id);
    let level;
    if (holdT < 0.25) { level = 0; heat = 0; stamp(u.pff); Sound.play('pff'); }
    else { level = levelFromHeat(heat); stamp(`${u.fixed}: ${D.levels[level]}`); Sound.play(level >= 2 ? 'hiss' : 'clink'); if (level === 0) heat = 0.04; }
    locked = true;
    E.levels[id] = level;
    save();
    later(() => flyToShelf(E.idx, s, level), 650);
    later(() => tw.classList.add('fly-out'), 700);
    later(() => {
      E.idx++;
      save();
      if (E.idx >= E.order.length) { updateProgress(); later(() => go('result1'), 700); return; }
      showSample();
      tw.classList.remove('fly-out'); tw.classList.add('fly-in');
      later(() => (locked = false), 150);
      later(() => tw.classList.remove('fly-in'), 500);
    }, 1050);
  }
  function flyToShelf(i, s, l) {
    const slot = $(`.slot[data-i="${i}"]`, shelf);
    if (!slot) return;
    const from = centerOf(tw), to = centerOf(slot);
    const f = h(`<div class="flyer"><div class="slot" style="width:${to.r.width}px;height:${to.r.height}px"><div class="mtube"><div class="mfill" style="--c:${slotColor(s, l)};height:${fillPct(l)}%"></div></div></div></div>`);
    f.style.left = to.r.left + 'px'; f.style.top = to.r.top + 'px';
    f.style.transform = `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(3)`;
    f.style.opacity = '0.2';
    document.body.append(f);
    requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transform = 'none'; f.style.opacity = '1'; }));
    setTimeout(() => {
      f.remove();
      slot.classList.remove('empty'); slot.classList.add('filled');
      slot.title = s.emoji + ' ' + s.text;
      const mf = $('.mfill', slot);
      mf.style.setProperty('--c', slotColor(s, l)); mf.style.height = fillPct(l) + '%';
      Sound.play('clink');
    }, 720);
  }

  on(tw, 'pointerdown', (e) => { e.preventDefault(); try { tw.setPointerCapture(e.pointerId); } catch (_) { /* */ } start(); });
  on(tw, 'pointerup', end);
  on(tw, 'pointercancel', end);
  on(tw, 'lostpointercapture', end);
  on(tw, 'contextmenu', (e) => e.preventDefault());
  on(window, 'keydown', (e) => {
    if ((e.code === 'Space' || e.key === 'Enter') && !e.repeat && !modalOpen && !/INPUT|TEXTAREA/.test(e.target.tagName)) {
      if (e.code === 'Space' || e.target === tw) { e.preventDefault(); start(); }
    }
  });
  on(window, 'keyup', (e) => { if (e.code === 'Space' || e.key === 'Enter') end(); });
  on(window, 'blur', end);

  on($('#back', el), 'click', () => {
    if (locked || E.idx === 0) return;
    E.idx--;
    delete E.levels[E.order[E.idx]];
    save(); renderShelf(); showSample();
  });
  on($('#own', el), 'click', async () => {
    if (locked) return;
    const r = await promptModal({ title: u.ownTitle, text: u.ownText, placeholder: u.ownPlaceholder, ok: u.ownOk });
    if (!r) return;
    const id = 'c' + Date.now().toString(36);
    E.custom.push({ id, group: 'custom', emoji: '🧪', text: r.text, short: makeShort(r.text) });
    E.order.splice(E.idx, 0, id);
    save(); renderShelf(); showSample();
    Sound.play('blub');
  });

  tick((dt) => {
    if (holding) { holdT += dt; heat = Math.min(1, heat + dt / 2.7); }
    v.heat = heat;
    v.flame = holding ? 0.45 + heat * 0.85 : 0;
    v.overflow = heat > 0.9;
    v.setMix(color, Math.min(1, heat / 0.4));
    v.tick(dt);
    if (holding) Sound.boil(dt, heat);
    merc.style.height = (4 + heat * 92).toFixed(1) + '%';
    const lv = holding || heat > 0 ? levelFromHeat(heat) : -1;
    if (lv !== shownLevel) { shownLevel = lv; lis.forEach((li, i) => li.classList.toggle('on', i === lv)); }
  });

  renderShelf();
  showSample();
};

/* ===== Результат аналізу ===== */
SCREENS.result1 = () => {
  const u = U.result1;
  const E = S.exp1;
  const sums = groupSums();
  const tops = topGroups();
  const el = mount(h(`<section class="screen result1">
    <div class="head"><span class="pill">${u.pill}</span><h1>${u.title}</h1><p class="lead">${u.lead}</p></div>
    <div class="rack glass" id="rack"></div>
    <div class="gflasks">${GROUPS.map((g) => `<div class="gflask" data-g="${g}" style="--c:${D.groups[g].color}">
      <canvas></canvas><span class="gname">${D.groups[g].name}</span><span class="gsum">Σ ${sums[g]}</span></div>`).join('')}</div>
    <div class="verdict glass hidden" id="verdict"></div>
    <div class="actions hidden" id="acts"><button class="btn primary big" id="next">${u.button}</button></div>
  </section>`));
  const rack = $('#rack', el);
  const done = E.order.slice(0, E.idx);
  rack.innerHTML = done.map((id) => {
    const s = sampleById(id); const l = E.levels[id] ?? 0;
    return `<div class="slot" data-g="${s.group}"><div class="mtube"><div class="mfill" style="--c:${slotColor(s, l)};height:${fillPct(l)}%"></div></div></div>`;
  }).join('');
  const maxSum = Math.max(1, ...GROUPS.map((g) => sums[g]));
  const vessels = $$('.gflask', el).map((box) => {
    const g = box.dataset.g;
    const v = new Vessel($('canvas', box), { shape: 'flask', level: 0, ambient: 0.4, glow: 0.9 });
    v.setColor(D.groups[g].color, 0.88, true);
    return { v, g, target: sums[g] > 0 ? 0.1 + 0.8 * (sums[g] / maxSum) : 0.03, go: false };
  });

  later(() => { // 1) перебудова штатива за групами (FLIP)
    const slots = $$('.slot', rack);
    const first = new Map(slots.map((s) => [s, s.getBoundingClientRect()]));
    const order = [...GROUPS, 'custom'];
    slots.sort((a, b) => order.indexOf(a.dataset.g) - order.indexOf(b.dataset.g)).forEach((s) => rack.append(s));
    slots.forEach((s) => {
      const a = first.get(s), b = s.getBoundingClientRect();
      s.style.transition = 'none';
      s.style.transform = `translate(${a.left - b.left}px, ${a.top - b.top}px)`;
    });
    requestAnimationFrame(() => requestAnimationFrame(() => slots.forEach((s) => { s.style.transition = ''; s.style.transform = ''; })));
    Sound.play('clink');
  }, 450);

  later(() => { // 2) пробірки зливаються в колби
    $$('.slot', rack).forEach((s, i) => { s.style.transitionDelay = i * 35 + 'ms'; s.classList.add('pour'); });
    vessels.forEach((x, i) => later(() => { x.go = true; x.v.splashIt(1.5); Sound.play('blub'); }, i * 220));
  }, 1550);

  later(() => { // 3) висновок
    const vd = $('#verdict', el);
    if (!tops.length) vd.innerHTML = `<p class="big">${u.calm}</p>`;
    else {
      vd.innerHTML = `<p class="big">${u.top} ${tops.map((g) => `<b style="--c:${D.groups[g].color}">${D.groups[g].name}</b>`).join(` ${u.and} `)}</p>`
        + tops.map((g) => `<p>${D.groups[g].line}</p>`).join('');
      $$('.gflask', el).forEach((b) => b.classList.toggle('win', tops.includes(b.dataset.g)));
    }
    vd.classList.remove('hidden'); vd.classList.add('pulse-in');
    $('#acts', el).classList.remove('hidden'); $('#acts', el).classList.add('pulse-in');
    $('.lead', el).textContent = '';
    rack.classList.add('hidden');
    Sound.play('ding');
  }, 3000);

  tick((dt) => {
    for (const x of vessels) {
      if (x.go) x.v.level += (x.target - x.v.level) * (1 - Math.exp(-dt * 2.4));
      x.v.heat = tops.includes(x.g) && x.go ? 0.55 : 0.08;
      x.v.tick(dt);
    }
  });
  on($('#next', el), 'click', () => go('bonus'));
};

/* ===== Бонус «Прихований реагент» ===== */
SCREENS.bonus = () => {
  const u = U.bonus, b = D.bonus;
  const el = mount(h(`<section class="screen">
    <div class="head"><span class="pill">${u.pill}</span><h1>${b.title}</h1><p class="lead">${u.lead}</p></div>
    <div class="bonus-scene glass"><span class="tag">🔍 СЦЕНА</span>${esc(b.scene)}</div>
    <div class="bcards">${b.options.map((o, i) => `<button class="bcard" data-i="${i}">
      <div class="face front">${esc(o)}</div>
      <div class="face back"><b>ПРИХОВАНИЙ РЕАГЕНТ</b>${esc(b.reveal)}</div></button>`).join('')}</div>
    <div class="actions ${S.bonus == null ? 'hidden' : ''}" id="acts"><button class="btn primary big" id="next">${u.button}</button></div>
  </section>`));
  const wrap = $('.bcards', el);
  const choose = (i, silent) => {
    S.bonus = i; save();
    wrap.classList.add('chosen');
    $$('.bcard', el).forEach((c) => c.classList.toggle('flipped', +c.dataset.i === i));
    $('#acts', el).classList.remove('hidden');
    if (!silent) { Sound.play('ding'); $('#acts', el).classList.add('pulse-in'); }
  };
  if (S.bonus != null) choose(S.bonus, true);
  $$('.bcard', el).forEach((c) => on(c, 'click', () => { if (S.bonus == null || +c.dataset.i !== S.bonus) choose(+c.dataset.i); }));
  on($('#next', el), 'click', () => go('stop1'));
};

/* ===== Стоп-екрани ===== */
function stopScreen(next) {
  const u = U.stop;
  const el = mount(h(`<section class="stop" role="alertdialog" aria-label="${u.title}">
    <div class="stop-plate">
      <div class="lamp" aria-hidden="true"></div>
      <h1>${u.title}</h1>
      <p class="stop-text">${u.text}</p>
      <p class="stop-hint">${u.hint}</p>
      <button class="btn big dark" id="next">${u.button} →</button>
    </div>
  </section>`));
  Sound.play('siren');
  on($('#next', el), 'click', () => { Sound.play('click'); go(next); });
}
SCREENS.stop1 = () => stopScreen('exp2a');
SCREENS.stop2 = () => stopScreen('exp3a');

/* ===== 2А. Симулятор стану ===== */
SCREENS.exp2a = () => {
  const u = U.exp2a;
  const X = S.exp2;
  const sliders = D.catalysts.filter((c) => c.slider);
  const el = mount(h(`<section class="screen">
    <div class="head"><span class="pill">${u.pill}</span><h1>${u.title}</h1><p class="lead">${u.lead}</p></div>
    <div class="sim">
      <div class="sim-stage glass">
        <div class="reagent-label">${esc(D.exp2.reagent)}</div>
        <div class="sim-canvas"><canvas></canvas>
          <div class="readouts"><div class="temp">20°C</div><div class="watch"><small>СЕКУНДОМІР</small><span>0.0 с</span></div></div>
        </div>
        <p class="sim-summary" id="summary"></p>
      </div>
      <div class="console glass">
        <div class="console-title"><span>${u.console}</span><span id="pct">0%</span></div>
        <div class="faders">${sliders.map((c) => `<div class="fader" data-id="${c.id}" tabindex="0" role="slider" aria-label="${c.name}" aria-valuemin="0" aria-valuemax="100">
          <div class="f-emoji">${c.emoji}</div><div class="f-track"><div class="f-fill"></div><div class="f-knob"></div></div><div class="f-name">${c.name}</div></div>`).join('')}</div>
        <button class="btn primary big" id="run">${u.run}</button>
        <div class="runs" id="runs"></div>
      </div>
    </div>
    <div class="actions"><button class="btn big" id="next">${u.next}</button></div>
  </section>`));
  const v = new Vessel($('canvas', el), { shape: 'flask', burner: true, level: 0.5, marks: true, ambient: 0.6 });
  const REAG = '#4FA3FF';
  v.setMix(REAG, 0.45); v.cur = { ...v.target };
  const tempEl = $('.temp', el), watchEl = $('.watch span', el), runBtn = $('#run', el), runsEl = $('#runs', el), summary = $('#summary', el);
  const stage = $('.sim-canvas', el);

  const avg = () => sliders.reduce((a, c) => a + (X.sliders[c.id] || 0), 0) / sliders.length;
  function setFader(f, val) {
    val = clamp(val, 0, 1);
    X.sliders[f.dataset.id] = Math.round(val * 100) / 100;
    $('.f-knob', f).style.bottom = `calc(12px + (100% - 24px) * ${val})`;
    $('.f-fill', f).style.height = `calc((100% - 24px) * ${val} + 8px)`;
    f.setAttribute('aria-valuenow', Math.round(val * 100));
    $('#pct', el).textContent = Math.round(avg() * 100) + '%';
    saveSoon();
  }
  $$('.fader', el).forEach((f) => {
    setFader(f, X.sliders[f.dataset.id] || 0);
    const track = $('.f-track', f);
    let drag = false, lastClick = 0;
    const fromY = (e) => { const r = track.getBoundingClientRect(); return 1 - (e.clientY - r.top - 12) / (r.height - 24); };
    on(f, 'pointerdown', (e) => { drag = true; try { f.setPointerCapture(e.pointerId); } catch (_) { /* */ } setFader(f, fromY(e)); e.preventDefault(); });
    on(f, 'pointermove', (e) => {
      if (!drag) return;
      setFader(f, fromY(e));
      const now = performance.now(); if (now - lastClick > 70) { lastClick = now; Sound.play('click'); }
    });
    const stop = () => { drag = false; };
    on(f, 'pointerup', stop); on(f, 'pointercancel', stop);
    on(f, 'keydown', (e) => {
      const d = { ArrowUp: 0.1, ArrowRight: 0.1, ArrowDown: -0.1, ArrowLeft: -0.1 }[e.key];
      if (d) { e.preventDefault(); setFader(f, (X.sliders[f.dataset.id] || 0) + d); }
    });
  });

  let run = null, lastT = null, msg = null;
  function renderRuns() {
    runsEl.innerHTML = X.runs.slice(-6).map((r, i, a) => `<span class="run-chip">#${X.runs.length - a.length + i + 1} · стан ${r.s}% → <b>${r.T.toFixed(1)} с</b></span>`).join('');
    if (X.runs.length === 1) { summary.textContent = u.try; summary.style.color = 'var(--muted)'; }
    else if (X.runs.length > 1) { summary.textContent = D.exp2.summary; summary.style.color = ''; summary.classList.add('pulse-in'); }
  }
  renderRuns();
  on(runBtn, 'click', () => {
    if (run) return;
    const s = avg();
    run = { t: 0, s, T: 8 - 6 * s, peak: 0.8 + 0.2 * s, flame: 0.35 + 1.0 * s, boiled: false };
    v.heat = 0; v.bubbles.length = 0;
    msg?.remove(); msg = null;
    runBtn.disabled = true; runBtn.textContent = u.running;
    const sr = $('.sim-stage', el).getBoundingClientRect();
    if (sr.top < 60 || sr.bottom > window.innerHeight) $('.sim-stage', el).scrollIntoView({ behavior: 'smooth', block: 'start' });
    $$('.fader', el).forEach((f) => f.setAttribute('aria-disabled', 'true'));
    Sound.play('whoosh');
  });

  tick((dt) => {
    let heat = v.heat;
    if (run) {
      run.t += dt;
      if (run.t < run.T) heat = 0.72 * Math.pow(run.t / run.T, 1.5);
      else {
        heat = 0.72 + (run.peak - 0.72) * Math.min(1, (run.t - run.T) / 1.2);
        if (!run.boiled) {
          run.boiled = true; lastT = run.T;
          X.runs.push({ T: +run.T.toFixed(1), s: Math.round(run.s * 100) });
          save(); renderRuns();
          msg = h(`<div class="boil-msg">${u.boilAfter} ${run.T.toFixed(1)} с</div>`);
          stage.append(msg);
          Sound.play('hiss'); v.splashIt(1.2);
        }
      }
      v.flame = run.flame;
      v.overflow = run.s > 0.55;
      if (run.t > run.T + 3.4) {
        run = null;
        runBtn.disabled = false; runBtn.textContent = u.run;
      }
    } else {
      heat = Math.max(0, heat - dt * 0.12);
      v.flame = avg() * 0.3;
    }
    v.heat = heat;
    v.setMix(REAG, clamp(0.45 + heat * 0.8, 0, 1));
    v.tick(dt);
    Sound.boil(dt, heat);
    tempEl.textContent = Math.round(20 + 80 * Math.min(1, heat / 0.72)) + '°C';
    const shown = run ? (run.boiled ? run.T : run.t) : (lastT ?? 0);
    watchEl.textContent = shown.toFixed(1) + ' с';
  });
  on($('#next', el), 'click', () => go('exp2b'));
};

/* ===== 2Б. Мої каталізатори: кристали ===== */
SCREENS.exp2b = () => {
  const u = U.exp2b;
  const X = S.exp2;
  const el = mount(h(`<section class="screen">
    <div class="head"><span class="pill">${u.pill}</span><h1>${u.title}</h1><p class="lead">${u.lead}</p></div>
    <div class="cat-layout">
      <div class="flaskzone glass" id="fz"><div class="fz-canvas"><canvas></canvas></div><div class="chosen" id="chosen"></div></div>
      <div class="table glass">
        <div class="table-title">${u.table}</div>
        <div class="crystals">${D.catalysts.map((c) => `<button class="crystal" data-id="${c.id}" style="--c:${c.color}" aria-label="${c.name}">
          <div class="gem">${c.emoji}</div><div class="cname">${c.name}</div></button>`).join('')}</div>
      </div>
    </div>
    <div class="actions"><button class="btn primary big" id="done">${u.done} →</button></div>
  </section>`));
  const fz = $('#fz', el), chosen = $('#chosen', el);
  const v = new Vessel($('canvas', fz), { shape: 'flask', burner: true, level: 0.5, overflow: true, ambient: 0.8 });
  v.setMix('#4FA3FF', 0.55); v.cur = { ...v.target };

  function renderChosen() {
    chosen.innerHTML = X.catalysts.length
      ? X.catalysts.map((id) => { const c = catById(id); return `<span data-id="${id}" style="--c:${c.color}">${c.emoji} ${c.name} ✕</span>`; }).join('')
      : `<span style="--c:transparent;border-color:transparent;opacity:.6">${u.empty}</span>`;
    $$('.crystal', el).forEach((b) => b.classList.toggle('used', X.catalysts.includes(b.dataset.id)));
    $$('span[data-id]', chosen).forEach((s) => (s.onclick = () => removeCat(s.dataset.id)));
  }
  function mouthPoint() {
    const r = v.canvas.getBoundingClientRect();
    const g = v._g;
    return g ? { x: r.left + g.cx, y: r.top + g.top } : { x: r.left + r.width / 2, y: r.top + r.height * 0.2 };
  }
  function addCat(id, fromEl) {
    if (X.catalysts.includes(id)) return;
    X.catalysts.push(id); save();
    const c = catById(id);
    const from = centerOf(fromEl), to = mouthPoint();
    const ghost = h(`<div class="flyer"><div class="gem" style="--c:${c.color}">${c.emoji}</div></div>`);
    ghost.style.left = to.x - 31 + 'px'; ghost.style.top = to.y - 35 + 'px';
    ghost.style.transform = `translate(${from.x - to.x}px, ${from.y - to.y}px)`;
    document.body.append(ghost);
    requestAnimationFrame(() => requestAnimationFrame(() => { ghost.style.transform = 'translateY(20px) scale(.35) rotate(200deg)'; ghost.style.opacity = '0.3'; }));
    Sound.play('whoosh');
    later(() => {
      ghost.remove();
      const g = v._g;
      if (g) {
        const sy = v.surfaceBase(g);
        v.burst(g.cx, sy, c.color, 22, 1.2);
        v.burst(g.cx, g.h - g.bh * 0.6, '#FF9A3C', 14, 0.8);
      }
      v.splashIt(1.4);
      Sound.play('clink');
      renderChosen();
    }, 700);
    renderChosen();
  }
  function removeCat(id) {
    X.catalysts = X.catalysts.filter((x) => x !== id); save();
    Sound.play('click');
    renderChosen();
  }
  $$('.crystal', el).forEach((b) => {
    let st = null, ghost = null;
    on(b, 'pointerdown', (e) => { st = { x: e.clientX, y: e.clientY, id: e.pointerId }; try { b.setPointerCapture(e.pointerId); } catch (_) { /* */ } });
    on(b, 'pointermove', (e) => {
      if (!st) return;
      if (!ghost && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 8 && !X.catalysts.includes(b.dataset.id)) {
        ghost = h(`<div class="drag-ghost">${$('.gem', b).outerHTML}</div>`);
        ghost.firstElementChild.style.setProperty('--c', b.style.getPropertyValue('--c'));
        document.body.append(ghost);
      }
      if (ghost) {
        ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
        const r = fz.getBoundingClientRect();
        fz.classList.toggle('drop-ok', e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom);
      }
    });
    const finish = (e, cancel) => {
      if (!st) return;
      const id = b.dataset.id;
      if (ghost) {
        const over = fz.classList.contains('drop-ok') && !cancel;
        ghost.remove(); ghost = null; fz.classList.remove('drop-ok');
        if (over) addCat(id, fz.querySelector('canvas'));
      } else if (!cancel) {
        X.catalysts.includes(id) ? removeCat(id) : addCat(id, b);
      }
      st = null;
    };
    on(b, 'pointerup', (e) => finish(e, false));
    on(b, 'pointercancel', (e) => finish(e, true));
    on(b, 'keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const id = b.dataset.id; X.catalysts.includes(id) ? removeCat(id) : addCat(id, b); } });
    on(b, 'click', (e) => e.preventDefault());
  });
  renderChosen();

  tick((dt) => {
    const n = X.catalysts.length;
    v.flame = 0.2 + n * 0.15;
    const target = Math.min(0.92, 0.08 + n * 0.11);
    v.heat += (target - v.heat) * (1 - Math.exp(-dt * 1.5));
    v.setMix('#4FA3FF', clamp(0.55 + v.heat * 0.6, 0, 1));
    v.tick(dt);
    Sound.boil(dt, v.heat * 0.8);
  });
  on($('#done', el), 'click', () => { Sound.play('ding'); go('stop2'); });
};

/* ===== 3А. Злови бульбашки ===== */
SCREENS.exp3a = () => {
  const u = U.exp3a;
  const X = S.exp3;
  const MAX = 5;
  const el = mount(h(`<section class="screen">
    <div class="head"><span class="pill">${u.pill}</span><h1>${u.title}</h1><p class="lead">${u.lead}</p></div>
    <div class="legend">${Object.values(D.kinds).map((k) => `<span style="--c:${k.color}">${k.name}</span>`).join('')}</div>
    <p class="legend-hint">${u.hint}</p>
    <div class="catch-stage glass" id="cs">
      <canvas></canvas>
      <div class="bub-layer" id="layer"></div>
      <div class="minijar" id="jar"><div class="mj-flask"></div><div class="mj-label">${u.mine}</div><div class="mj-count"></div></div>
    </div>
    <div class="caught" id="caught"></div>
    <div class="controls"><button class="btn small" id="own">${u.own}</button><button class="btn primary" id="next">${u.next}</button></div>
  </section>`));
  const cs = $('#cs', el), layer = $('#layer', el), jar = $('#jar', el);
  const v = new Vessel($('canvas', cs), { shape: 'beaker', level: 0.93, ambient: 7, marks: true, glow: 0.5, padTop: 0.02 });
  v.setColor('#2B6BF2', 0.36, true);
  v.heat = 0.12;
  const bubbles = [];
  let queue = [], qi = 0, spawnT = 0.2, lanesUsed = [], toastEl = null, t = 0;

  function pool() { return [...D.signals, ...X.custom].map((s) => s.id); }
  function nextId() {
    const onScreen = new Set(bubbles.map((b) => b.id));
    for (let k = 0; k < 60; k++) {
      if (qi >= queue.length) { queue = shuffle(pool()); qi = 0; }
      const id = queue[qi++];
      if (!X.caught.includes(id) && !onScreen.has(id)) return id;
    }
    return null;
  }
  function spawn(id, yStart, forced) {
    const s = signalById(id);
    if (!s) return;
    const W = cs.clientWidth, H = cs.clientHeight;
    const small = W < 460 ? 0.86 : 1;
    const d = Math.round((80 + Math.min(34, s.text.length * 1.4)) * small);
    const g = v._g;
    const inner = g ? g.half * 2 - 20 : W - 40;
    const left = (g ? g.cx - g.half : 20) + 10;
    const lanes = Math.max(2, Math.floor(inner / (d * 0.98)));
    let lane;
    if (forced) lane = Math.floor(lanes / 2);
    else {
      const free = [...Array(lanes).keys()].filter((i) => !bubbles.some((b) => b.lane === i && b.y > H - 2.2 * b.d));
      const cand = free.length ? free : [...Array(lanes).keys()];
      cand.sort((a, b) => (lanesUsed[a] || 0) - (lanesUsed[b] || 0));
      lane = cand[0];
    }
    lanesUsed[lane] = t;
    const el2 = h(`<button class="sbub" style="--c:${D.kinds[s.kind].color};width:${d}px;height:${d}px"><span>${esc(s.text)}</span></button>`);
    layer.append(el2);
    const b = { id, el: el2, d, lane, x: left + (lane + 0.5) * (inner / lanes), y: yStart ?? H + d / 2, vy: rand(34, 48) * (H / 520 + 0.3), ph: rand(0, 6), lanes };
    b.x = clamp(b.x, left + d / 2, left + inner - d / 2);
    bubbles.push(b);
    on(el2, 'pointerdown', (e) => { e.preventDefault(); catchBubble(b); });
    return b;
  }
  function removeBubble(b, cls) {
    const i = bubbles.indexOf(b);
    if (i >= 0) bubbles.splice(i, 1);
    b.el.classList.add(cls);
    setTimeout(() => b.el.remove(), 520);
  }
  function toast(text) {
    toastEl?.remove();
    toastEl = h(`<div class="toast">${esc(text)}</div>`);
    cs.append(toastEl);
    const te = toastEl;
    later(() => te.remove(), 2200);
  }
  function catchBubble(b) {
    if (!bubbles.includes(b)) return;
    if (X.caught.length >= MAX) { toast(u.full); Sound.play('pff'); return; }
    const s = signalById(b.id);
    const color = D.kinds[s.kind].color;
    removeBubble(b, 'popping');
    v.burst(b.x, b.y, color, 18, 1);
    Sound.play('pop');
    X.caught.push(b.id); save();
    const from = { x: cs.getBoundingClientRect().left + b.x, y: cs.getBoundingClientRect().top + b.y };
    const to = centerOf($('.mj-flask', jar));
    const dot = h(`<div class="flyer" style="width:22px;height:22px;border-radius:50%;background:${color};box-shadow:0 0 16px ${color}"></div>`);
    dot.style.left = to.x - 11 + 'px'; dot.style.top = to.y - 11 + 'px';
    dot.style.transform = `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(2.5)`;
    document.body.append(dot);
    requestAnimationFrame(() => requestAnimationFrame(() => (dot.style.transform = 'none')));
    setTimeout(() => { dot.remove(); renderJar(true); }, 720);
    renderCaught();
  }
  function renderJar(bump) {
    $('.mj-flask', jar).innerHTML = X.caught.map((id) => { const s = signalById(id); return s ? `<i style="--c:${D.kinds[s.kind].color}"></i>` : ''; }).join('');
    $('.mj-count', jar).textContent = `${X.caught.length}/${MAX}`;
    if (bump) { jar.classList.remove('bump'); void jar.offsetWidth; jar.classList.add('bump'); }
  }
  function renderCaught() {
    const c = $('#caught', el);
    c.innerHTML = X.caught.map((id) => { const s = signalById(id); return s ? `<button class="chip" data-id="${id}" style="--c:${D.kinds[s.kind].color}">${esc(s.text)} <span class="x">✕</span></button>` : ''; }).join('');
    $$('.chip', c).forEach((ch) => (ch.onclick = () => { X.caught = X.caught.filter((x) => x !== ch.dataset.id); save(); Sound.play('click'); renderCaught(); renderJar(); }));
    $('#next', el).disabled = X.caught.length === 0;
  }
  renderCaught(); renderJar();

  on($('#own', el), 'click', async () => {
    const r = await promptModal({ title: u.ownTitle, text: u.ownText, placeholder: u.ownPlaceholder, ok: u.ownOk, kinds: true });
    if (!r) return;
    const id = 'cs' + Date.now().toString(36);
    X.custom.push({ id, kind: r.kind, text: r.text }); save();
    const b = spawn(id, cs.clientHeight - 60, true);
    Sound.play('blub');
    if (b) later(() => catchBubble(b), 1500);
  });
  on($('#next', el), 'click', () => go('exp3b'));

  let started = false;
  tick((dt) => {
    t += dt;
    v.tick(dt);
    const H = cs.clientHeight;
    const g = v._g;
    if (!g) return;
    if (!started) { // одразу кілька бульбашок на різній висоті
      started = true;
      for (let i = 0; i < 4; i++) { const id = nextId(); if (id) spawn(id, H * (0.95 - i * 0.2)); }
    }
    spawnT -= dt;
    if (spawnT <= 0) { spawnT = rand(1.1, 1.6); const id = nextId(); if (id && bubbles.length < 9) spawn(id); }
    const sy = v.surfaceBase(g);
    for (const b of bubbles.slice()) {
      b.y -= b.vy * dt;
      const x = b.x + Math.sin(t * 0.9 + b.ph) * 8;
      b.el.style.transform = `translate3d(${(x - b.d / 2).toFixed(1)}px, ${(b.y - b.d / 2).toFixed(1)}px, 0)`;
      if (b.y - b.d * 0.35 < sy) { v.burst(x, sy, '#BFE4FF', 5, 0.4); removeBubble(b, 'fade'); }
    }
  });
};

/* ===== 3Б. Що спливає першим ===== */
SCREENS.exp3b = () => {
  const u = U.exp3b;
  const X = S.exp3;
  const SLOT = 112;
  const el = mount(h(`<section class="screen">
    <div class="head"><span class="pill">${u.pill}</span><h1>${u.title}</h1><p class="lead">${u.lead}</p></div>
    <div class="order-wrap glass">
      <div class="order-col" id="col">
        ${u.slots.map((s, i) => `<div class="order-slot" style="top:${i * SLOT}px"><div><b>${i + 1}</b><br>${s}</div></div>`).join('')}
        ${Object.entries(D.kinds).map(([k, v]) => {
          const mine = X.caught.map(signalById).filter((s) => s && s.kind === k).map((s) => s.text).join(', ');
          return `<div class="obub" data-k="${k}" style="--c:${v.color}" tabindex="0" role="button" aria-label="${v.name}">
            <span class="oe">${v.emoji}</span><div><span class="ot">${v.name}</span><span class="os">${esc(mine)}</span></div></div>`;
        }).join('')}
      </div>
    </div>
    <div class="sensor-result glass" id="res"></div>
    <div class="actions"><button class="btn primary big" id="go">${u.button}</button></div>
  </section>`));
  const col = $('#col', el);
  col.style.height = SLOT * 3 + 'px';
  const items = Object.fromEntries($$('.obub', el).map((b) => [b.dataset.k, b]));
  const order = X.order.filter((k) => items[k]);
  let dragging = null;
  const layout = () => order.forEach((k, i) => { if (k !== dragging) items[k].style.transform = `translateY(${i * SLOT + 8}px)`; });
  const result = () => {
    const k = D.kinds[order[0]];
    $('#res', el).innerHTML = `${u.result} <b style="--c:${k.color}">${k.emoji} ${k.lower}</b>. ${u.resultTail}`;
  };
  const commit = () => { X.order = order.slice(); save(); result(); };
  layout(); result();

  for (const [k, b] of Object.entries(items)) {
    let st = null;
    on(b, 'pointerdown', (e) => {
      st = { y: e.clientY, idx: order.indexOf(k), moved: false };
      try { b.setPointerCapture(e.pointerId); } catch (_) { /* */ }
      e.preventDefault();
    });
    on(b, 'pointermove', (e) => {
      if (!st) return;
      const dy = e.clientY - st.y;
      if (!st.moved && Math.abs(dy) > 6) { st.moved = true; dragging = k; b.classList.add('drag'); }
      if (!st.moved) return;
      const y = clamp(st.idx * SLOT + dy, -10, SLOT * 2 + 10);
      b.style.transform = `translateY(${y + 8}px) scale(1.04)`;
      const ni = clamp(Math.round(y / SLOT), 0, 2);
      const ci = order.indexOf(k);
      if (ni !== ci) { order.splice(ci, 1); order.splice(ni, 0, k); layout(); Sound.play('blub'); }
    });
    const end = () => {
      if (!st) return;
      if (!st.moved) { // тап — підняти на одну позицію вище
        const i = order.indexOf(k);
        if (i > 0) { order.splice(i, 1); order.splice(i - 1, 0, k); Sound.play('blub'); }
      }
      st = null; dragging = null; b.classList.remove('drag');
      layout(); commit();
    };
    on(b, 'pointerup', end); on(b, 'pointercancel', end);
    on(b, 'keydown', (e) => {
      const i = order.indexOf(k);
      if (e.key === 'ArrowUp' && i > 0) { order.splice(i, 1); order.splice(i - 1, 0, k); }
      else if (e.key === 'ArrowDown' && i < 2) { order.splice(i, 1); order.splice(i + 1, 0, k); }
      else return;
      e.preventDefault(); layout(); commit();
    });
  }
  on($('#go', el), 'click', () => { Sound.play('ding'); go('name'); });
};

/* ===== 4. Назва елемента ===== */
SCREENS.name = () => {
  const u = U.name;
  const Em = S.element;
  const tops = topGroups();
  const c1 = tops[0] ? D.groups[tops[0]].color : '#2EE6C9';
  const c2 = tops[1] ? D.groups[tops[1]].color : '#9B7BFF';
  const el = mount(h(`<section class="screen">
    <div class="head"><span class="pill">${u.pill}</span><h1>${u.title}</h1></div>
    <div class="name-layout">
      <div class="name-form glass">
        <input class="field" id="nm" maxlength="32" placeholder="${u.placeholder}" autocomplete="off" value="${esc(Em.name)}">
        <div class="chips">${u.examples.map((x) => `<button class="chip" data-x="${esc(x)}">${esc(x)}</button>`).join('')}</div>
        <div class="sym-row">
          <input class="field sym-input" id="sym" maxlength="2" value="${esc(Em.symbol)}" aria-label="${u.symbol}">
          <label for="sym">${u.symbol}<small>${u.symbolHint}</small></label>
        </div>
        <button class="btn primary big" id="go">⚛ ${u.button}</button>
      </div>
      <div class="cell" style="--c1:${c1};--c2:${c2}">
        <span class="cn">${atomicNumber()}</span>
        <span class="cs" id="cs">${esc(Em.symbol || '?')}</span>
        <span class="cname2" id="cn">${esc(Em.name)}</span>
      </div>
    </div>
  </section>`));
  const nm = $('#nm', el), sym = $('#sym', el), btn = $('#go', el);
  const sync = () => {
    $('#cs', el).textContent = Em.symbol || '?';
    $('#cn', el).textContent = Em.name;
    btn.disabled = !Em.name.trim();
    saveSoon();
  };
  const setName = (v) => {
    Em.name = v;
    if (!Em.symbolEdited) { Em.symbol = autoSymbol(v); sym.value = Em.symbol; }
    sync();
  };
  on(nm, 'input', () => setName(nm.value));
  on(sym, 'input', () => {
    const c = cleanSymbol(sym.value);
    Em.symbolEdited = !!c; Em.symbol = c || autoSymbol(Em.name);
    if (sym.value !== c) sym.value = c;
    sync();
  });
  $$('.chip', el).forEach((c) => on(c, 'click', () => { nm.value = c.dataset.x; Em.symbolEdited = false; setName(c.dataset.x); Sound.play('click'); }));
  on(nm, 'keydown', (e) => { if (e.key === 'Enter' && !btn.disabled) btn.click(); });
  on(btn, 'click', () => {
    Em.name = Em.name.trim();
    if (!Em.name) return;
    if (!Em.symbol) Em.symbol = autoSymbol(Em.name) || '?';
    save();
    go('synth');
  });
  sync();
};

/* ===== Синтез ===== */
function drawGem(ctx, x, y, s, color, emoji, a) {
  ctx.globalAlpha = a;
  ctx.beginPath();
  ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.86, y - s * 0.45); ctx.lineTo(x + s * 0.86, y + s * 0.45);
  ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.86, y + s * 0.45); ctx.lineTo(x - s * 0.86, y - s * 0.45); ctx.closePath();
  const g = ctx.createLinearGradient(x - s, y - s, x + s, y + s);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, color); g.addColorStop(1, rgba(hexToRgb(color), 0.5));
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.font = `${s * 0.95}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(emoji, x, y + 1);
  ctx.globalAlpha = 1;
}

SCREENS.synth = () => {
  const u = U.synth;
  if (!S.element.name) return go('name');
  const el = mount(h(`<section class="synth"><canvas></canvas><div class="synth-cap"><span></span></div>
    <button class="btn small synth-skip">${u.skip} ⏭</button></section>`));
  const canvas = $('canvas', el), cap = $('.synth-cap span', el);
  const v = new Vessel(canvas, { shape: 'round', burner: true, level: 0, glow: 1.3, padTop: 0.24, ambient: 1.5 });
  const sums = groupSums();
  const total = [...GROUPS, 'custom'].reduce((a, g) => a + sums[g], 0);
  const plan = total > 0
    ? [...GROUPS, 'custom'].filter((g) => sums[g] > 0).map((g) => ({ color: D.groups[g].color, target: 0.8 * (sums[g] / total) }))
    : [{ color: '#7CFFF0', target: 0.5 }];
  v.layers = plan.map((p) => ({ color: p.color, amount: 0, a: 0.9 }));
  const cats = S.exp2.catalysts.map(catById).filter(Boolean);
  const bubs = S.exp3.caught.map(signalById).filter(Boolean);
  const tops = topGroups();
  const topColor = tops[0] ? D.groups[tops[0]].color : plan[0].color;
  const DUR = 6.2;
  const POUR = 2.2;
  const pourDur = POUR / plan.length;
  let t = 0, stepShown = -1, finished = false, poured = new Set();

  const finish = () => {
    if (finished) return;
    finished = true;
    const fl = h('<div class="flash"></div>');
    document.body.append(fl);
    requestAnimationFrame(() => fl.classList.add('go'));
    setTimeout(() => fl.remove(), 1200);
    Sound.play('flash');
    S.element.done = true;
    justSynth = true;
    go('card');
  };
  on($('.synth-skip', el), 'click', finish);

  v.under = (ctx, g) => {
    if (t < 1.8) return;
    cats.forEach((c, i) => {
      const a = t * 1.3 + (i / cats.length) * Math.PI * 2;
      if (Math.sin(a) >= 0) return;
      const k = ease((t - 1.8 - i * 0.15) / 0.6);
      drawGem(ctx, g.cx + Math.cos(a) * g.R * 1.6, g.cy - g.R * 0.15 + Math.sin(a) * g.R * 0.38, 14 * (0.8 + 0.25 * Math.sin(a)), c.color, c.emoji, k * 0.7);
    });
  };
  v.over = (ctx, g, w, h2) => {
    // струмінь, що вливається
    const i = Math.floor(t / pourDur);
    if (t < POUR && plan[i]) {
      const sy = v.surfaceBase(g);
      const col = plan[i].color;
      const wob = Math.sin(t * 9) * 2;
      ctx.globalCompositeOperation = 'lighter';
      const grd = ctx.createLinearGradient(0, 0, 0, sy);
      grd.addColorStop(0, rgba(hexToRgb(col), 0)); grd.addColorStop(0.25, rgba(hexToRgb(col), 0.9)); grd.addColorStop(1, rgba(hexToRgb(col), 1));
      ctx.fillStyle = grd;
      ctx.fillRect(g.cx - 5 + wob, 0, 10, sy);
      drawGlow(ctx, col, g.cx, sy, 40, 0.8);
      ctx.globalCompositeOperation = 'source-over';
      if (Math.random() < 0.5) v.sparks.push({ x: g.cx, y: sy, vx: rand(-80, 80), vy: rand(-160, -60), life: 0, max: 0.5, hex: col, r: 4, drop: true });
    }
    // кристали-каталізатори (передній план)
    if (t > 1.8) cats.forEach((c, i) => {
      const a = t * 1.3 + (i / cats.length) * Math.PI * 2;
      if (Math.sin(a) < 0) return;
      const k = ease((t - 1.8 - i * 0.15) / 0.6);
      drawGem(ctx, g.cx + Math.cos(a) * g.R * 1.6, g.cy - g.R * 0.15 + Math.sin(a) * g.R * 0.38, 16 * (0.8 + 0.25 * Math.sin(a)), c.color, c.emoji, k);
    });
    // зловлені бульбашки з підписами
    bubs.forEach((s, i) => {
      const ts = 2.8 + i * 0.3;
      if (t < ts) return;
      const p = Math.min(1, (t - ts) / 1.5);
      const n = bubs.length;
      const ang = n > 1 ? lerp(-0.9, 0.9, i / (n - 1)) : 0;
      const fx = clamp(g.cx + Math.sin(ang) * g.R * 1.5, 70, w - 70);
      const fy = Math.max(46, g.top - 36 - (i % 2) * 52 - Math.cos(ang) * g.R * 0.25);
      let x, y;
      if (p < 0.5) { const q = ease(p / 0.5); x = g.cx + Math.sin(t * 5 + i) * 6; y = lerp(g.cy + g.R * 0.6, g.top, q); }
      else { const q = ease((p - 0.5) / 0.5); x = lerp(g.cx, fx, q); y = lerp(g.top, fy, q) + Math.sin(t * 2 + i) * 4; }
      const col = D.kinds[s.kind].color;
      drawGlow(ctx, col, x, y, 26, 0.6);
      ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fillStyle = rgba(hexToRgb(col), 0.35); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
      if (p > 0.45) {
        ctx.globalAlpha = Math.min(1, (p - 0.45) * 3);
        ctx.font = '600 14px "IBM Plex Sans", sans-serif';
        const tw = ctx.measureText(s.text).width;
        const lx = clamp(x - tw / 2, 6, w - tw - 6);
        ctx.fillStyle = 'rgba(5,9,40,.7)';
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(lx - 8, y - 34, tw + 16, 22, 11) : ctx.rect(lx - 8, y - 34, tw + 16, 22); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(s.text, lx, y - 23);
        ctx.globalAlpha = 1;
      }
    });
    // сяйво перед спалахом
    const k = ease((t - 4.2) / 1.8);
    if (k > 0) {
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, topColor, g.cx, g.cy, g.R * (1.5 + k * 5), k * 0.9);
      drawGlow(ctx, '#FFFFFF', g.cx, g.cy, g.R * (0.6 + k * 3), k * 0.8);
      ctx.globalCompositeOperation = 'source-over';
    }
  };

  tick((dt) => {
    if (finished) return;
    t += dt;
    plan.forEach((p, i) => {
      const s0 = i * pourDur;
      if (t > s0 && !poured.has(i)) { poured.add(i); v.splashIt(1.2); Sound.play('blub'); }
      v.layers[i].amount = p.target * ease((t - s0) / pourDur);
    });
    v.flame = ease((t - 1.8) / 1.4) * Math.min(1.4, 0.35 + 0.15 * cats.length);
    v.heat = ease((t - 2.6) / 2.6);
    v.tick(dt);
    Sound.boil(dt, v.heat);
    const shake = ease((t - 4.4) / 1.2) * (FX.low ? 3 : 7);
    canvas.style.transform = shake > 0 ? `translate(${rand(-shake, shake).toFixed(1)}px, ${rand(-shake, shake).toFixed(1)}px)` : '';
    const step = t < 1.8 ? 0 : t < 2.8 ? 1 : t < 4.2 ? 2 : 3;
    if (step !== stepShown) {
      stepShown = step; cap.textContent = u.steps[step];
      cap.style.animation = 'none'; void cap.offsetWidth; cap.style.animation = '';
      if (step === 1) Sound.play('whoosh');
      if (step === 3) Sound.play('hiss');
    }
    if (t >= DUR) finish();
  });
};

/* ===== Картка елемента ===== */
function cardData() {
  const c = U.card;
  const E = S.exp1;
  const sums = groupSums();
  const tops = topGroups();
  const groups = [...GROUPS, 'custom'].map((g) => ({ color: D.groups[g].color, name: D.groups[g].name, value: sums[g] }));
  const top = tops.length
    ? { color: D.groups[tops[0]].color, name: tops.map((g) => D.groups[g].name).join(' + ') }
    : { color: '#14998F', name: c.none };
  const ranked = E.order.slice(0, E.idx)
    .map((id, i) => ({ s: sampleById(id), l: E.levels[id] ?? 0, i }))
    .filter((x) => x.s && x.l > 0)
    .sort((a, b) => b.l - a.l || a.i - b.i);
  const cats = S.exp2.catalysts.map(catById).filter(Boolean);
  const bubs = S.exp3.caught.map(signalById).filter(Boolean);
  const earliest = S.exp3.order[0];
  const bubble = bubs.find((b) => b.kind === earliest) || bubs[0];
  const parts = [ranked[0] ? ranked[0].s.short : 'СПОКІЙ', ...cats.slice(0, 2).map((x) => x.short + '⚡')];
  const formula = `${parts.join(' + ')} → ${bubble ? bubble.text.toUpperCase() : 'ПЕРШІ БУЛЬБАШКИ'} 🫧`;
  const k = D.kinds[earliest];
  return {
    symbol: S.element.symbol || '?',
    name: S.element.name || '…',
    number: atomicNumber(),
    groups, top, formula,
    reacts: ranked.length ? ranked.slice(0, 3).map((x) => `${x.s.emoji} ${x.s.text}`) : [c.calm],
    catalysts: cats.map((x) => `${x.emoji} ${x.name}`),
    bubbles: bubs.map((x) => x.text),
    sensor: `${k.emoji} ${k.name}`,
    footer: c.footer,
    labels: { reacts: c.reacts, catalysts: c.catalysts, bubbles: c.bubbles, sensor: c.sensor, formula: c.formula, group: c.group, kicker: c.kicker, none: c.none },
  };
}

function exitPresent() {
  document.body.classList.remove('present');
  $('.present-close')?.remove();
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}

SCREENS.card = () => {
  const u = U.card;
  if (!S.element.done) return go(S.element.name ? 'synth' : 'name');
  const d = cardData();
  const el = mount(h(`<section class="screen card-screen">
    <div class="head center"><span class="pill">${u.pill}</span></div>
    <div class="card-stage" id="stage">
      <canvas class="card-particles"></canvas>
      <div class="card3d" id="c3d"><div class="card-intro ${justSynth ? 'crystallize' : ''}">
        <canvas class="cardcv"></canvas><div class="holo"></div><div class="glare"></div>
      </div></div>
    </div>
    <div class="card-actions">
      <button class="btn primary" id="save">${u.save}</button>
      <button class="btn" id="full">${u.full}</button>
      <button class="btn" id="again">${u.restart}</button>
    </div>
  </section>`));
  const wasSynth = justSynth;
  justSynth = false;
  const stage = $('#stage', el), c3d = $('#c3d', el), cv = $('.cardcv', el), pcv = $('.card-particles', el);
  cv.style.setProperty('--glow', rgba(hexToRgb(d.top.color), 0.55));
  const mctx = document.createElement('canvas').getContext('2d');
  let H = drawCard(mctx, d, false);
  let lastKey = '';

  function paint() {
    const present = document.body.classList.contains('present');
    const availW = Math.min(stage.clientWidth, window.innerWidth) - (present ? 24 : 8);
    const availH = window.innerHeight - (present ? 40 : 250);
    const narrow = window.innerWidth < 640 && !present; // телефон: картка на всю ширину, сторінка прокручується
    const byH = narrow ? Infinity : Math.max(400, (availH * CARD_W) / H);
    const cw = Math.max(240, Math.floor(Math.min(availW, byH, present ? 1000 : 480)));
    const key = cw + ':' + FX.dpr + ':' + present;
    if (key === lastKey) return;
    lastKey = key;
    const dpr = Math.min(3, (window.devicePixelRatio || 1) * 1.25);
    const ch = Math.round((cw * H) / CARD_W);
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    el.style.setProperty('--cw', cw + 'px');
    const ctx = cv.getContext('2d');
    ctx.setTransform((cw * dpr) / CARD_W, 0, 0, (cw * dpr) / CARD_W, 0, 0);
    drawCard(ctx, d, true);
  }
  Promise.all([
    document.fonts?.load('700 100px "IBM Plex Sans"'), document.fonts?.load('400 30px "IBM Plex Sans"'),
    document.fonts?.load('600 30px "IBM Plex Mono"'), document.fonts?.load('700 30px "IBM Plex Mono"'),
  ].filter(Boolean)).catch(() => {}).then(() => { H = drawCard(mctx, d, false); lastKey = ''; paint(); });
  paint();
  on(window, 'resize', () => { lastKey = ''; paint(); });

  // ---- голографічний нахил ----
  let tx = 0, ty = 0, rx = 0, ry = 0, lastInput = -10, now = 0, ptrDown = false;
  const fromPointer = (e) => {
    const r = c3d.getBoundingClientRect();
    const px = clamp((e.clientX - r.left) / r.width, -0.2, 1.2), py = clamp((e.clientY - r.top) / r.height, -0.2, 1.2);
    ty = (px - 0.5) * 30; tx = -(py - 0.5) * 30; lastInput = now;
  };
  on(stage, 'pointermove', (e) => { if (e.pointerType === 'mouse' || ptrDown) fromPointer(e); });
  on(stage, 'pointerdown', (e) => { ptrDown = true; fromPointer(e); });
  on(window, 'pointerup', () => { ptrDown = false; });
  const onOrient = (e) => {
    if (e.gamma == null) return;
    ty = clamp(e.gamma, -35, 35) * 0.6;
    tx = -clamp(e.beta - 45, -35, 35) * 0.6;
    lastInput = now;
  };
  if (isTouch && typeof DeviceOrientationEvent !== 'undefined') {
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      const b = h(`<button class="btn small">${u.tilt}</button>`);
      $('.card-actions', el).prepend(b);
      b.onclick = () => DeviceOrientationEvent.requestPermission().then((st) => { if (st === 'granted') on(window, 'deviceorientation', onOrient); b.remove(); }).catch(() => b.remove());
    } else on(window, 'deviceorientation', onOrient);
  }

  // ---- частинки довкола картки ----
  const pctx = pcv.getContext('2d');
  const cols = d.groups.filter((g) => g.value > 0).map((g) => g.color);
  if (!cols.length) cols.push('#2EE6C9', '#9B7BFF');
  cols.push('#FFC629', '#FFFFFF');
  const parts = Array.from({ length: FX.low ? 26 : 70 }, (_, i) => ({
    a: rand(0, Math.PI * 2), rk: rand(0.75, 1.25), sp: rand(0.08, 0.25) * (Math.random() < 0.5 ? -1 : 1),
    y: rand(-0.55, 0.55), s: rand(3, 9), c: cols[i % cols.length], tw: rand(0, 6),
  }));
  let born = wasSynth ? 0 : 2;

  tick((dt) => {
    now += dt; born += dt;
    if (now - lastInput > 2.5) { ty = Math.sin(now * 0.7) * 9; tx = Math.cos(now * 0.55) * 6; }
    rx += (tx - rx) * (1 - Math.exp(-dt * 6));
    ry += (ty - ry) * (1 - Math.exp(-dt * 6));
    c3d.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    c3d.style.setProperty('--hx', (50 + ry * 2.4).toFixed(1) + '%');
    c3d.style.setProperty('--hy', (50 - rx * 2.4).toFixed(1) + '%');
    c3d.style.setProperty('--gx', (50 + ry * 3).toFixed(1) + '%');
    c3d.style.setProperty('--gy', (35 - rx * 3).toFixed(1) + '%');

    const { w, h: hh, dpr } = fit(pcv);
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pctx.clearRect(0, 0, w, hh);
    const cr = cv.getBoundingClientRect(), sr = pcv.getBoundingClientRect();
    const cx = cr.left - sr.left + cr.width / 2, cy = cr.top - sr.top + cr.height / 2;
    const R = Math.max(cr.width, 200) * 0.72;
    const grow = wasSynth ? ease(born / 1.6) : 1;
    pctx.globalCompositeOperation = 'lighter';
    for (const p of parts) {
      p.a += p.sp * dt;
      const x = cx + Math.cos(p.a) * R * p.rk * grow * (wasSynth ? lerp(2.5, 1, grow) : 1);
      const y = cy + p.y * cr.height * 0.9 * grow + Math.sin(p.a) * 30;
      drawGlow(pctx, p.c, x, y, p.s * 2.2, 0.35 + 0.3 * Math.sin(now * 2 + p.tw));
    }
    pctx.globalCompositeOperation = 'source-over';
    paint();
  });

  if (wasSynth) later(() => Sound.play('ding'), 900);

  on($('#save', el), 'click', async () => {
    const btn = $('#save', el);
    btn.disabled = true;
    try {
      const blob = await cardToBlob(d);
      const fname = (S.element.name || 'element').replace(/[\\/:*?"<>|]+/g, '').trim() + '.png';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = fname;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      Sound.play('ding');
    } finally { btn.disabled = false; }
  });
  on($('#full', el), 'click', () => {
    document.body.classList.add('present');
    const close = h(`<button class="btn small present-close">${u.close}</button>`);
    close.onclick = exitPresent;
    document.body.append(close);
    const fe = document.documentElement;
    (fe.requestFullscreen || fe.webkitRequestFullscreen)?.call(fe)?.catch?.(() => {});
    lastKey = ''; paint();
  });
  on(document, 'fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('present')) exitPresent(); lastKey = ''; });
  on(document, 'keydown', (e) => { if (e.key === 'Escape') exitPresent(); });
  on($('#again', el), 'click', askRestart);
  cleanups.push(exitPresent);
};

/* ---------- старт ---------- */
async function init() {
  startBackground($('#bg'));
  S = load();
  const soundBtn = $('#soundBtn');
  const paintSound = () => { soundBtn.textContent = S.sound ? '🔊' : '🔈'; soundBtn.setAttribute('aria-pressed', String(S.sound)); };
  paintSound();
  soundBtn.onclick = () => { S.sound = !S.sound; Sound.set(S.sound); paintSound(); save(); if (S.sound) Sound.play('ding'); };
  // браузер дозволяє звук лише після дотику — вмикаємо на першій взаємодії
  if (S.sound) window.addEventListener('pointerdown', () => Sound.set(S.sound), { once: true });
  try {
    const r = await fetch('data/journal.json', { cache: 'no-cache' });
    D = await r.json();
  } catch (e) {
    app.innerHTML = `<section class="screen intro"><h1>⚠️</h1><p class="lead">Не вдалося завантажити журнал. Онови сторінку.</p></section>`;
    return;
  }
  U = D.ui;
  $('#restartBtn').onclick = askRestart;
  buildProgress();
  render();
}
init();
