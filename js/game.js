/* =========================================================
   EXPEDIENTE 001 · LA ÚLTIMA VISITA — motor del juego
   ========================================================= */
(() => {
'use strict';
const C = window.CASE;
const W = 400, H = 240;
const $ = id => document.getElementById(id);
const cv = $('game'), ctx = cv.getContext('2d');
ctx.imageSmoothingEnabled = false;

/* =================== ESTADO =================== */
const S = {
  clues: [], unseen: new Set(), items: [], selected: null, flags: {},
  examined: new Set(), mistakes: 0, wrongLinks: 0, hints: 0,
  board: {}, links: [], dedFrom: {}, cuSeen: new Set(), lastHint: null,
  t0: 0, tEnd: 0, started: false, ended: false, focus: null
};
const has = id => S.clues.includes(id);
const hasItem = id => S.items.includes(id);
const dedCount = () => S.clues.filter(c => C.clues[c].kind === 'deduccion').length;
const DED_TOTAL = Object.values(C.clues).filter(c => c.kind === 'deduccion').length;

/* =================== ESCALA =================== */
function layout() {
  // Escala entera del lienzo (400×240) para que cada píxel mida lo mismo; la interfaz escala con --s
  const f = Math.min(innerWidth / 410, (innerHeight - 10) / 278);
  const p = f >= 2 ? Math.floor(f) : Math.max(1, Math.floor(f * 2) / 2);
  document.documentElement.style.setProperty('--s', p * 1.25);
}
addEventListener('resize', layout); layout();

/* =================== AUDIO =================== */
const AU = { ctx: null, on: true };
function audioInit() {
  if (AU.ctx) return;
  try {
    const a = new (window.AudioContext || window.webkitAudioContext)();
    AU.ctx = a;
    AU.master = a.createGain(); AU.master.gain.value = 0.8; AU.master.connect(a.destination);
    const len = a.sampleRate * 3, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3 + w * 0.12; }
    AU.noise = buf;
    const rain = a.createBufferSource(); rain.buffer = buf; rain.loop = true;
    const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500;
    const g = a.createGain(); g.gain.value = 0.11;
    rain.connect(f).connect(g).connect(AU.master); rain.start();
    const hiss = a.createBufferSource(); hiss.buffer = buf; hiss.loop = true;
    const f2 = a.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.value = 2500;
    AU.tape = a.createGain(); AU.tape.gain.value = 0;
    hiss.connect(f2).connect(AU.tape).connect(AU.master); hiss.start();
  } catch (e) { AU.ctx = null; }
}
function tone(freq, t, dur, type = 'square', vol = 0.05) {
  if (!AU.ctx) return;
  const a = AU.ctx, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = freq;
  const t0 = a.currentTime + t;
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(AU.master); o.start(t0); o.stop(t0 + dur + 0.05);
}
function sfx(k) {
  if (!AU.ctx) return;
  switch (k) {
    case 'blip': tone(660, 0, .06, 'square', .03); break;
    case 'type': tone(1100 + Math.random() * 200, 0, .015, 'square', .012); break;
    case 'clue': tone(523, 0, .12, 'triangle', .08); tone(784, .1, .2, 'triangle', .08); break;
    case 'item': tone(880, 0, .08, 'square', .04); tone(1320, .08, .15, 'square', .04); break;
    case 'claro': [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .09, .35, 'triangle', .09)); break;
    case 'error': tone(150, 0, .25, 'sawtooth', .05); break;
    case 'unlock': tone(300, 0, .05, 'square', .06); tone(200, .07, .08, 'square', .06); break;
    case 'click': tone(90, 0, .05, 'square', .08); break;
    case 'page': tone(2000, 0, .04, 'triangle', .02); tone(1600, .03, .05, 'triangle', .02); break;
  }
}
function thunder() {
  if (!AU.ctx) return;
  const a = AU.ctx, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = AU.noise; f.type = 'lowpass'; f.frequency.value = 160;
  const t0 = a.currentTime;
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(1.4, t0 + 0.15); g.gain.exponentialRampToValueAtTime(0.001, t0 + 3.2);
  s.connect(f).connect(g).connect(AU.master); s.start(t0); s.stop(t0 + 3.3);
}
function tapeHiss(on) {
  if (!AU.tape) return;
  AU.tape.gain.setTargetAtTime(on ? 0.05 : 0, AU.ctx.currentTime, .2);
  if (MUS.bus) MUS.bus.gain.setTargetAtTime(on ? 0.08 : MUS.vol, AU.ctx.currentTime, .4);
}
function toggleSound() { AU.on = !AU.on; if (AU.master) AU.master.gain.value = AU.on ? 0.8 : 0; $('btn-snd').style.opacity = AU.on ? 1 : .5; }

/* ---- Música: jazz noir procedural (Re menor, swing lento) ---- */
const MUS = { bus: null, vol: 0.5, bpm: 66, next: 0, step: 0, loop: 0, timer: 0 };
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const PROG = [ // Dm9 · Bbmaj7(#11) · Em7b5 · A7(b9)
  { v: [53, 57, 60, 64], b: [38, 41, 45, 35] },
  { v: [50, 53, 57, 64], b: [34, 38, 41, 39] },
  { v: [50, 55, 58, 62], b: [40, 43, 46, 44] },
  { v: [49, 55, 58, 64], b: [45, 49, 43, 39] }
];
// [compás, corchea, nota, duración en corcheas]
const MELODY = [
  [0, 2, 69, 3], [0, 5, 72, 1], [0, 6, 74, 4], [1, 2, 72, 1], [1, 3, 69, 1], [1, 4, 65, 4],
  [2, 0, 67, 2], [2, 2, 70, 2], [2, 4, 69, 1], [2, 5, 67, 1], [2, 6, 64, 2],
  [3, 0, 61, 2], [3, 2, 64, 2], [3, 4, 67, 2], [3, 6, 70, 2],
  [4, 0, 69, 6], [5, 2, 74, 1], [5, 3, 72, 1], [5, 4, 70, 1], [5, 5, 69, 1], [5, 6, 65, 2],
  [6, 1, 67, 1], [6, 2, 70, 3], [6, 6, 74, 2], [7, 0, 73, 4], [7, 4, 69, 4]
];
function musicStart() {
  const a = AU.ctx; if (!a || MUS.bus) return;
  MUS.bus = a.createGain(); MUS.bus.gain.setValueAtTime(0, a.currentTime); MUS.bus.gain.linearRampToValueAtTime(MUS.vol, a.currentTime + 4);
  const len = Math.floor(a.sampleRate * 2.6), ir = a.createBuffer(2, len, a.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  const rv = a.createConvolver(); rv.buffer = ir;
  const wet = a.createGain(); wet.gain.value = 0.3;
  const tone = a.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 3200;
  MUS.bus.connect(tone); tone.connect(AU.master); tone.connect(rv); rv.connect(wet).connect(AU.master);
  MUS.next = a.currentTime + 0.2;
  MUS.timer = setInterval(musicTick, 90);
}
function musicTick() {
  const a = AU.ctx, beat = 60 / MUS.bpm;
  while (MUS.next < a.currentTime + 0.3) {
    const s = MUS.step, bar = Math.floor(s / 8) % 8, e8 = s % 8;
    const t = MUS.next + (e8 % 2 ? beat / 6 : 0); // swing
    musicStep(bar, e8, t, beat);
    MUS.step++; MUS.next += beat / 2;
    if (MUS.step % 64 === 0) MUS.loop++;
  }
}
function musicStep(bar, e8, t, beat) {
  const ch = PROG[bar % 4], q = e8 >> 1;
  if (e8 % 2 === 0) mBass(ch.b[q], t, beat * .95);
  if (e8 === 0) ch.v.forEach((m, i) => mKeys(m, t + i * .012, beat * 2.2, .045));
  if (e8 === 3 && Math.random() < .55) ch.v.forEach(m => mKeys(m + (Math.random() < .3 ? 12 : 0), t, beat * .6, .028));
  if (e8 === 7 && Math.random() < .25) mKeys(ch.v[3] + 12, t, beat * .5, .02);
  // escobillas: barrido en cada negra, golpe suave en 2 y 4
  if (e8 % 2 === 0) mBrush(t, beat * .8, .018, 2600);
  if (q % 2 === 1 && e8 % 2 === 0) mBrush(t, .09, .05, 5000);
  if (e8 % 2 === 1 && Math.random() < .5) mBrush(t, .05, .025, 6500);
  // melodía: suena en ciclos alternos para dejar respirar
  if (MUS.loop % 2 === 1) MELODY.forEach(n => { if (n[0] === bar && n[1] === e8) mLead(n[2], t, n[3] * beat / 2); });
}
function envGain(t, a, peak, dur, rel) {
  const g = AU.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
  return g;
}
function mKeys(m, t, dur, vol) { // piano eléctrico
  const a = AU.ctx, f = mtof(m), g = envGain(t, .008, vol, dur, .3);
  const o1 = a.createOscillator(), o2 = a.createOscillator(), g2 = a.createGain();
  o1.type = 'sine'; o1.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 4.01; g2.gain.value = .12;
  o1.connect(g); o2.connect(g2).connect(g); g.connect(MUS.bus);
  [o1, o2].forEach(o => { o.start(t); o.stop(t + dur + .4); });
}
function mBass(m, t, dur) { // contrabajo pizzicato
  const a = AU.ctx, o = a.createOscillator(), lp = a.createBiquadFilter(), g = envGain(t, .01, .13, dur * .7, .15);
  o.type = 'triangle'; o.frequency.value = mtof(m);
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(250, t + dur);
  o.connect(lp).connect(g).connect(MUS.bus); o.start(t); o.stop(t + dur + .3);
}
function mLead(m, t, dur) { // trompeta con sordina
  const a = AU.ctx, f = mtof(m), o = a.createOscillator(), lp = a.createBiquadFilter(), bp = a.createBiquadFilter();
  const g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
  o.type = 'sawtooth'; o.frequency.value = f;
  lfo.frequency.value = 5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * .007, t + Math.min(.5, dur));
  lfo.connect(lg).connect(o.frequency);
  lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 1.5;
  bp.type = 'peaking'; bp.frequency.value = 1100; bp.gain.value = 6; bp.Q.value = 2;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(.04, t + .07);
  g.gain.setTargetAtTime(.028, t + .1, .3); g.gain.setTargetAtTime(0.0001, t + dur, .12);
  o.connect(lp).connect(bp).connect(g).connect(MUS.bus);
  o.start(t); lfo.start(t); o.stop(t + dur + .8); lfo.stop(t + dur + .8);
}
function mBrush(t, dur, vol, freq) {
  const a = AU.ctx, s = a.createBufferSource(), f = a.createBiquadFilter(), g = envGain(t, Math.min(.03, dur / 3), vol, dur, .05);
  s.buffer = AU.noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = .8;
  s.connect(f).connect(g).connect(MUS.bus);
  s.start(t, Math.random() * 2); s.stop(t + dur + .1);
}

/* =================== TOASTS =================== */
function toast(text, kind) {
  const d = document.createElement('div');
  d.className = 'toast ' + (kind || ''); d.textContent = text;
  $('toasts').appendChild(d);
  setTimeout(() => d.classList.add('out'), 3200);
  setTimeout(() => d.remove(), 3800);
}

/* =================== PISTAS E INVENTARIO =================== */
function addClue(id) {
  if (has(id) || !C.clues[id]) return false;
  S.clues.push(id); S.unseen.add(id);
  const c = C.clues[id];
  const lbl = c.kind === 'deduccion' ? '¡Claro! ' : c.kind === 'testimonio' ? 'Testimonio: ' : 'Nueva pista: ';
  if ($('notebook').hidden) toast(lbl + c.title, c.kind);
  sfx(c.kind === 'deduccion' ? 'claro' : 'clue');
  renderBoard();
  updateHud();
  return true;
}
function addItem(id) {
  if (hasItem(id)) return;
  S.items.push(id); toast('Objeto: ' + C.items[id].name, 'item'); sfx('item'); updateHud();
}
function removeItem(id) {
  S.items = S.items.filter(i => i !== id);
  if (S.selected === id) S.selected = null;
  updateHud();
}

/* =================== DIÁLOGO =================== */
const DLG = { queue: [], cur: null, shown: 0, tick: 0, closedAt: 0 };
const dlgEl = $('dialog');
function normLine(l) {
  if (typeof l === 'string') { const i = l.indexOf('|'); return i >= 0 ? { who: l.slice(0, i), text: l.slice(i + 1) } : { who: '', text: l }; }
  return Object.assign({}, l);
}
function say(lines, cb) {
  const arr = lines.map(normLine);
  if (!arr.length) { if (cb) cb(); return; }
  if (cb) arr[arr.length - 1].cb = cb;
  DLG.queue.push(...arr);
  if (!DLG.cur) nextLine();
}
function nextLine() {
  const l = DLG.queue.shift();
  $('dlg-choices').innerHTML = '';
  if (!l) { DLG.cur = null; dlgEl.hidden = true; DLG.closedAt = performance.now(); return; }
  DLG.cur = l; DLG.shown = 0;
  dlgEl.hidden = false;
  dlgEl.classList.toggle('top', !$('closeup').hidden || !$('rub').hidden);
  const who = $('dlg-who');
  who.textContent = l.who === 'DETECTIVE' ? 'TÚ' : l.who;
  who.className = l.who;
  $('dlg-text').className = l.who ? '' : 'narr';
  $('dlg-next').hidden = true;
  if (l.fx) addClue(l.fx);
  renderDlgText();
}
function renderDlgText() {
  const l = DLG.cur; if (!l) return;
  $('dlg-text').textContent = l.text.slice(0, Math.floor(DLG.shown));
  const done = DLG.shown >= l.text.length;
  if (done && l.choices && !$('dlg-choices').children.length) {
    l.choices.forEach(ch => {
      const b = document.createElement('button');
      b.textContent = '▸ ' + ch.label;
      b.onclick = e => { e.stopPropagation(); sfx('blip'); nextLine(); ch.fn(); };
      $('dlg-choices').appendChild(b);
    });
  }
  $('dlg-next').hidden = !done || !!l.choices;
}
function advance() {
  const l = DLG.cur; if (!l) return;
  if (DLG.shown < l.text.length) { DLG.shown = l.text.length; renderDlgText(); return; }
  if (l.choices) return;
  const cb = l.cb;
  nextLine();
  if (cb) cb();
}
dlgEl.addEventListener('click', advance);

/* =================== MAPA ISOMÉTRICO Y COLISIONES =================== */
// Mundo: suelo de RX×RY unidades. x avanza hacia abajo-derecha, y hacia abajo-izquierda, z hacia arriba.
const RX = 192, RY = 144, WALLH = 60, OX = 176, OY = 70;
const proj = (x, y, z = 0) => [OX + x - y, OY + (x + y) / 2 - z];
function toWorld(sx, sy) { const a = sx - OX, b = 2 * (sy - OY); return [(a + b) / 2, (b - a) / 2]; }
const SOLIDS = [
  [0, 2, 18, 22],     // nevera
  [0, 24, 18, 42],    // encimera
  [86, 0, 40, 12],    // estantería
  [134, 0, 42, 22],   // escritorio
  [146, 24, 12, 10],  // silla
  [178, 2, 13, 13],   // planta
  [178, 26, 8, 8],    // papelera
  [55, 51, 50, 18],   // cuerpo
  [111, 66, 6, 6],    // trofeo
  [66, 84, 38, 18],   // mesa
  [60, 114, 52, 20],  // sofá
  [178, 50, 8, 8],    // lámpara
  [14, 111, 12, 12]   // Ruiz
];
const PR = 3;
function blocked(x, y) {
  if (x < PR + 1 || y < PR + 1 || x > RX - PR - 1 || y > RY - PR - 1) return true;
  for (const r of SOLIDS) if (x - PR < r[0] + r[2] && x + PR > r[0] && y - PR < r[1] + r[3] && y + PR > r[1]) return true;
  return false;
}
function distRect(px, py, r) {
  const dx = Math.max(r[0] - px, 0, px - (r[0] + r[2]));
  const dy = Math.max(r[1] - py, 0, py - (r[1] + r[3]));
  return Math.hypot(dx, dy);
}
const REACH = 14;
const reachOf = (o, x = P.x, y = P.y) => distRect(x, y, o.r);

/* Búsqueda de caminos (BFS en rejilla de 4 unidades) */
const CELL = 4, GW = RX / CELL, GH = RY / CELL;
const walk = new Uint8Array(GW * GH);
function buildGrid() { for (let cy = 0; cy < GH; cy++) for (let cx = 0; cx < GW; cx++) walk[cy * GW + cx] = blocked(cx * CELL + 2, cy * CELL + 2) ? 0 : 1; }
function bfs(goal) {
  const sx = Math.min(GW - 1, Math.floor(P.x / CELL)), sy = Math.min(GH - 1, Math.floor(P.y / CELL));
  const prev = new Int32Array(GW * GH).fill(-2);
  const start = sy * GW + sx; prev[start] = -1;
  const q = [start]; let found = -1;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  while (q.length) {
    const c = q.shift(), cx = c % GW, cy = (c / GW) | 0;
    if (goal(cx * CELL + 2, cy * CELL + 2)) { found = c; break; }
    for (const [dx, dy] of dirs) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const n = ny * GW + nx;
      if (prev[n] !== -2 || !walk[n]) continue;
      if (dx && dy && (!walk[cy * GW + nx] || !walk[ny * GW + cx])) continue;
      prev[n] = c; q.push(n);
    }
  }
  if (found < 0) return null;
  const path = [];
  for (let c = found; c !== start && c >= 0; c = prev[c]) path.unshift({ x: (c % GW) * CELL + 2, y: ((c / GW) | 0) * CELL + 2 });
  return path;
}

/* =================== JUGADOR =================== */
const P = { x: 44, y: 104, dir: 'se', anim: 0, moving: false, path: null, pending: null, stuck: 0 };

/* =================== OBJETOS DE LA ESCENA =================== */
const OBJS = [
  { id: 'ventana', name: 'Ventana', key: 1, b: [24,0,26,36,1,30], act: () => openCloseup('ventana') },
  { id: 'reloj', name: 'Reloj de pared', key: 1, b: [69,0,43,12,1,13], act: () => openCloseup('reloj') },
  { id: 'estanteria', name: 'Estantería', key: 1, b: [86,0,0,40,12,58], act: () => openCloseup('estanteria') },
  { id: 'cafetera', name: 'Cafetera', key: 1, b: [4,30,23,8,7,12], act: () =>
      say(['DETECTIVE|Una cafetera de cápsulas. La pantalla sigue encendida: «ÚLTIMO CAFÉ 22:58».',
           'DETECTIVE|Alguien se preparó un café a las 22:58.'], () => addClue('cafetera')) },
  { id: 'fregadero', name: 'Fregadero', b: [2,44,21,16,18,4], act: () =>
      say(['DETECTIVE|Seco. Nadie ha fregado nada esta noche.']) },
  { id: 'nevera', name: 'Nevera', b: [0,2,0,18,22,54], act: () =>
      say(['DETECTIVE|Leche, dos cervezas y un táper de lentejas. La nevera de un hombre que vive solo.']) },
  { id: 'escritorio', name: 'Escritorio', key: 1, b: [134,0,0,42,22,30], act: () => openCloseup('escritorio'),
    use: { llave: () => openDrawer(), lapiz: () => S.flags.periodico ? startRub() : say(['DETECTIVE|Primero veamos qué hay sobre el escritorio.']) } },
  { id: 'papelera', name: 'Papelera', key: 1, b: [178,26,0,8,8,12], act: () => {
      if (!S.flags.pilaCogida) {
        S.flags.pilaCogida = true;
        say(['DETECTIVE|Papeles arrugados, un ticket del súper... y una pila AA.',
             'DETECTIVE|Todavía tiene carga. ¿Quién tira una pila buena a la papelera?'], () => { addClue('pila'); addItem('pila'); });
      } else say(['DETECTIVE|Solo papeles arrugados.']);
    } },
  { id: 'cuerpo', name: 'Daniel Varela', key: 1, b: [54,49,0,54,24,7], act: () => openCloseup('cuerpo') },
  { id: 'trofeo', name: 'Trofeo', key: 1, b: [111,66,0,6,6,9], act: () =>
      say(['DETECTIVE|Un trofeo de bronce: «Premio Pluma de Oro 2009». Hay sangre en la base. Es el arma.',
           'DETECTIVE|El grabado dice: «A Daniel Varela y Martín Salas, por la serie sobre el caso Llobet».'], () => addClue('arma')) },
  { id: 'tazas', name: 'Mesa del salón', key: 1, b: [66,84,0,38,18,14], act: () =>
      say(['DETECTIVE|Dos tazas de café usadas, una frente a la otra. Los restos del fondo ya están secos.',
           'DETECTIVE|Daniel vivía solo. Alguien se sentó aquí a tomar café con él.'], () => addClue('tazas')) },
  { id: 'sofa', name: 'Sofá', b: [60,114,0,52,20,22], act: () =>
      say(['DETECTIVE|Entre los cojines, solo migas y el mando de la tele.']) },
  { id: 'planta', name: 'Planta', b: [178,2,0,13,13,30], act: () =>
      say(['DETECTIVE|Un potus medio mustio. Nadie lo ha movido en semanas.']) },
  { id: 'lampara', name: 'Lámpara', b: [177,49,0,10,10,52], act: () =>
      say(['DETECTIVE|Una lámpara de pie, encendida. Daniel estaba despierto, trabajando.']) },
  { id: 'colgador', name: 'Colgador de llaves', key: 1, b: [0,84,29,1,13,10], act: () =>
      say(['DETECTIVE|Un colgador con dos ganchos rotulados: «CASA» y «COPIA».',
           'DETECTIVE|En «CASA» cuelgan las llaves de Daniel. El gancho de la copia está vacío.'], () => addClue('colgador')) },
  { id: 'puerta', name: 'Puerta', key: 1, b: [0,102,0,1,32,56], act: () =>
      say(['DETECTIVE|La cerradura está intacta. Ni un arañazo. Quien cerró esta puerta tenía llave.'], () => addClue('puerta')) },
  { id: 'ruiz', name: 'Agente Ruiz', b: [15,112,0,10,10,54], act: () => talkRuiz() }
];
const OBJ = id => OBJS.find(o => o.id === id);

function interact(o) {
  if (!o) return;
  S.examined.add(o.id);
  const sel = S.selected;
  if (sel) {
    if (o.use && o.use[sel]) o.use[sel]();
    else if (o.id === 'ruiz') say(['RUIZ|Guárdelo bien, detective. Es una prueba.']);
    else say([`DETECTIVE|No creo que «${C.items[sel].name}» sirva aquí.`]);
    return;
  }
  o.act();
}

function openDrawer() {
  if (S.flags.cajon) { say(['DETECTIVE|El cajón ya está vacío.']); return; }
  if (!hasItem('llave')) { say(['DETECTIVE|El cajón está cerrado con llave. Una cerradura pequeña, de las antiguas.']); return; }
  S.flags.cajon = true; removeItem('llave'); sfx('unlock');
  say(['DETECTIVE|La llavecita gira con un clic. El cajón se abre.',
       'DETECTIVE|Dentro hay una micrograbadora con una cinta... y una carpeta gruesa rotulada «LLOBET».'],
      () => { addItem('grabadora'); addItem('carpeta'); readFolder(); });
}

/* =================== RUIZ Y PISTAS =================== */
function talkRuiz() {
  say([{ who: 'RUIZ', text: S.flags.grabacion ? 'Esa cara es de haber encontrado algo, detective.' : '¿Sí, detective?', choices: [
    { label: 'Repíteme lo que sabemos.', fn: () => say(C.briefing.slice(2, 8)) },
    { label: '¿Alguna idea de por dónde seguir?', fn: () => hint() },
    { label: 'Ya sé lo que pasó aquí.', fn: () => {
        if (S.flags.grabacion) confirmAccuse();
        else say(['RUIZ|¿Con qué pruebas? Un reloj parado y una ventana abierta no van a convencer al comisario. Necesito algo sólido.']);
      } },
    { label: 'Nada, sigo investigando.', fn: () => {} }
  ] }]);
}
function confirmAccuse() {
  const d = dedCount();
  say([{ who: 'RUIZ', text: `Bien. Pero escúcheme: en cuanto se lo presente al comisario no hay vuelta atrás. Ni más preguntas ni más registros. Su tablero tiene ${d} de ${DED_TOTAL} deducciones. ¿Lo tiene todo?`, choices: [
    { label: 'Sí. Presentemos el caso.', fn: () => say(['RUIZ|Le escucho. Convénzame.'], startAccuse) },
    { label: 'Todavía no. Quiero repasar algo más.', fn: () => say(['RUIZ|Tómese su tiempo. El muerto no se va a ir a ninguna parte.']) }
  ] }]);
}
function hintText() {
  const f = S.flags;
  if (!has('ventana') || !has('alfeizar')) return 'Yo empezaría por la ventana. Según mi teoría el ladrón entró por ahí. Mírela de cerca: el marco, el alféizar...';
  if (!has('reloj')) return 'El reloj de pared es mi hora de la muerte. Écheles un vistazo... por delante y por detrás.';
  if (!has('periodico')) return 'El escritorio de Daniel. Un periodista lo apunta todo.';
  if (!hasItem('lapiz') && !f.nota) return 'Revise el cuerpo con cuidado. A veces la víctima lleva encima justo lo que necesitamos.';
  if (!f.nota) return ['Esas marcas del bloc... Cuando era crío, en el colegio, pasábamos notas de un pupitre a otro. Y siempre había un listillo que sabía leerlas aunque las rompieras.',
                       'Sombree la hoja con un lápiz y aparecerá lo que escribieron. Seleccione el lápiz en el inventario y haga clic sobre el bloc.'];
  if (!f.llave) return ['«Entre la verdad y la mentira». ¿Dónde guarda un periodista sus verdades y sus mentiras?', 'Pruebe en la estantería: pase el ratón por los lomos y lea los títulos.'];
  if (!f.cajon) return 'Esa llavecita parece de un cajón. ¿El escritorio no tenía uno cerrado?';
  if (!has('pila')) return '¿Ha mirado en la papelera? La gente tira cosas muy interesantes.';
  if (!f.grabacion) return ['Esa grabadora no va a sonar sola. ¿No ha visto nada por aquí que le pueda dar vida?', 'Seleccione la pila en el inventario y luego haga clic sobre la grabadora.'];
  const names = { cafetera: 'la cafetera', tazas: 'la mesa del salón', colgador: 'el colgador de la entrada', charco: 'el suelo bajo la ventana', arma: 'el trofeo junto al cuerpo', carpeta: 'la carpeta del cajón' };
  const missing = Object.keys(names).filter(c => !has(c));
  if (missing.length) return 'Aún hay cosas sin revisar: ' + missing.map(m => names[m]).join(', ') + '.';
  if (dedCount() < 5) return ['Abra el tablero (N) y busque contradicciones entre lo que nos han contado y lo que vemos aquí.', 'Por ejemplo: lo que dijo Martín frente a la mesa del salón; la cafetera frente a la vecina; la puerta frente al colgador...'];
  return 'Creo que ya lo tiene. Cuando quiera, venga y cuénteme su teoría.';
}
function hint() {
  S.hints++;
  let h = hintText();
  if (Array.isArray(h)) { const lvl = S.lastHint === h[0] ? 1 : 0; S.lastHint = h[0]; h = h[lvl]; } else S.lastHint = null;
  say([{ who: 'RUIZ', text: h }]);
}

/* =================== ITEMS: EXAMINAR Y COMBINAR =================== */
function examineItem(id) {
  if (id === 'grabadora') {
    if (S.flags.grabPila) { say(['DETECTIVE|Vuelvo a escuchar la cinta.'], () => { tapeHiss(true); say(C.recording.slice(0, -1), () => tapeHiss(false)); }); }
    else say(['DETECTIVE|Una micrograbadora con la cinta dentro. Pulso el botón... nada. No tiene pila.']);
    return;
  }
  if (id === 'carpeta') { readFolder(); return; }
  say(['DETECTIVE|' + C.items[id].desc]);
}
function readFolder() {
  say(['DETECTIVE|Hojeo la carpeta. Transferencias de 2009 a una sociedad fantasma, «Inversiones Faro S.L.». Todas firmadas por Martín Salas.',
       'DETECTIVE|Y una ficha: «Elena Llobet, contable. Descubrió los pagos. Desaparecida el 14 de marzo de 2009».'], () => addClue('carpeta'));
}
function combine(a, b) {
  const pair = [a, b].sort().join('+');
  S.selected = null; updateHud();
  if (pair === 'grabadora+pila') { playTape(); return; }
  sfx('error');
  say(['DETECTIVE|No puedo combinar eso.']);
}
function playTape() {
  removeItem('pila'); S.flags.grabPila = true; sfx('click');
  say(['DETECTIVE|La pila del reloj encaja en la grabadora. Rebobino... y le doy al play.'], () => {
    tapeHiss(true);
    say(C.recording, () => {
      tapeHiss(false); S.flags.grabacion = true; addClue('grabacion');
    });
  });
}

/* =================== PRIMEROS PLANOS =================== */
const cuCv = $('cu-canvas'), g = cuCv.getContext('2d');
g.imageSmoothingEnabled = false;
const CU = { id: null, def: null, hover: null, view: 'front' };
const rnd = i => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
function GR(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }

const BOOKS = [
  { t: 'Manual de estilo', c: '#7a4a44' }, { t: 'Verdades incómodas', c: '#4a5a6a' },
  { t: 'Diario de un reportero', c: '#7a6a46', hollow: true }, { t: 'La gran mentira', c: '#4e6a4e' },
  { t: 'Atlas de Europa', c: '#5e4e6a' }, { t: 'Crónica negra', c: '#3e3c3a' },
  { t: 'Silencio de redacción', c: '#8a6e4a' }, { t: 'Toda la verdad', c: '#4e6e6e' },
  { t: 'Mentiras piadosas', c: '#6e4a5e', row: 1 }, { t: 'Periodismo y poder', c: '#4a4a66', row: 1 },
  { t: 'Guía de Lisboa', c: '#9a8256', row: 1 }, { t: 'Anuario de prensa 2009', c: '#8a4a44', row: 1, flavor: 'Un anuario de 2009. En la portada, Daniel y Martín recogen juntos la Pluma de Oro.' },
  { t: 'El arte de preguntar', c: '#46584a', row: 1 }
];
(function layoutBooks() {
  let x0 = [14, 14];
  BOOKS.forEach((b, i) => {
    const row = b.row || 0, w = 16 + Math.floor(rnd(i + 3) * 8), h = 40 - Math.floor(rnd(i + 7) * 12);
    const base = row ? 118 : 58;
    b.r = [x0[row], base - h, w, h]; x0[row] += w + 3;
  });
})();

const CU_DEFS = {
  ventana: {
    title: 'Ventana', onOpen: () => addClue('ventana'), draw: drawCuVentana, hots: [
      { label: 'Alféizar', r: [28, 84, 184, 13], act: () => say(['DETECTIVE|Una capa fina de polvo, sin una sola marca. Ni huellas, ni roces.'], () => addClue('alfeizar')) },
      { label: 'Telaraña', r: [172, 12, 36, 36], act: () => say(['DETECTIVE|Una telaraña entera, de lado a lado del marco. Si alguien hubiera pasado por aquí, la habría roto.'], () => addClue('alfeizar')) },
      { label: 'Cristal', r: [62, 14, 106, 66], act: () => say(['DETECTIVE|Llueve a cántaros. El cristal está intacto: no lo rompieron para entrar.']) },
      { label: 'Suelo bajo la ventana', r: [50, 106, 140, 28], act: () => say(['DETECTIVE|Solo un charco pequeño. Con lo que está cayendo, esperaba encontrar el suelo empapado.'], () => addClue('charco')) }
    ]
  },
  reloj: {
    title: 'Reloj de pared', onOpen: () => { CU.view = 'front'; }, draw: drawCuReloj, hots: [
      { label: 'Esfera', r: [80, 12, 80, 80], vis: () => CU.view === 'front', act: () => say(['DETECTIVE|Las 22:15. Ni una grieta en el cristal. Si se paró en una pelea, fue una pelea muy delicada.']) },
      { label: 'Compartimento de la pila', r: [92, 36, 56, 34], vis: () => CU.view === 'back', act: () => say(['DETECTIVE|El compartimento de la pila está vacío. Por eso se paró.'], () => addClue('reloj')) },
      { label: () => CU.view === 'front' ? 'Darle la vuelta al reloj' : 'Volver a ponerlo del derecho', noMark: true, r: [174, 104, 60, 24], act: () => { CU.view = CU.view === 'front' ? 'back' : 'front'; sfx('page'); } }
    ]
  },
  cuerpo: {
    title: 'Daniel Varela', draw: drawCuCuerpo, hots: [
      { label: 'Cabeza', r: [156, 44, 40, 40], act: () => say(['DETECTIVE|Un único golpe en la nuca. Le atacaron por la espalda.', 'DETECTIVE|Uno no le da la espalda a un desconocido que se le ha colado por la ventana.'], () => addClue('herida')) },
      { label: 'Bolsillo de la camisa', r: [104, 46, 26, 20], act: () => {
          if (!S.flags.lapiz) { S.flags.lapiz = true; say(['DETECTIVE|Un lápiz de carpintero en el bolsillo de la camisa. Daniel era de la vieja escuela. Me lo quedo.'], () => addItem('lapiz')); }
          else say(['DETECTIVE|El bolsillo está vacío.']);
        } },
      { label: 'Mano derecha', r: [52, 72, 34, 22], act: () => say(['DETECTIVE|Manchas de tinta en los dedos. Estuvo escribiendo poco antes de morir.']) },
      { label: 'Taza volcada', r: [196, 80, 36, 28], act: () => say(['DETECTIVE|Una taza volcada. El café derramado aún no se ha secado del todo: se lo estaba tomando cuando le atacaron.']) }
    ]
  },
  escritorio: {
    title: 'Escritorio de Daniel', draw: drawCuEscritorio, hots: [
      { label: 'Periódico', r: [22, 18, 90, 62], vis: () => !S.flags.periodico, act: () => {
          sfx('page');
          say(['DETECTIVE|Periódico de hoy: «Quince años sin Elena Llobet. La contable que destapó los pagos ocultos de una editorial».',
               'DETECTIVE|Daniel subrayó en rojo: «¿Quién firmó los pagos?». Y al margen, a mano: «M.S.».',
               'DETECTIVE|Lo aparto... Debajo había un bloc de notas.'], () => { S.flags.periodico = true; addClue('periodico'); });
        } },
      { label: 'Periódico', r: [146, 78, 64, 22], vis: () => S.flags.periodico, act: () => say(['DETECTIVE|«¿Quién firmó los pagos?» ... «M.S.»']) },
      { label: 'Bloc de notas', r: [32, 26, 64, 50], vis: () => S.flags.periodico, use: { lapiz: () => startRub() }, act: () => {
          if (S.flags.nota) { say(['DETECTIVE|' + C.clues.nota.text]); return; }
          say(['DETECTIVE|Un bloc de notas. La primera hoja está en blanco... aunque, a contraluz, el papel tiene marcas.',
               'DETECTIVE|Alguien arrancó la hoja de encima. Apretaba al escribir.']);
        } },
      { label: 'Cubilete', r: [126, 14, 28, 34], act: () => say(['DETECTIVE|Bolígrafos secos y un abrecartas. Nada útil.']) },
      { label: 'Foto enmarcada', r: [160, 38, 28, 30], act: () => say(['DETECTIVE|Daniel y otro hombre, más jóvenes, brindando con un trofeo. Detrás pone: «Martín y yo. Pluma de Oro, 2009».']) },
      { label: 'Lámpara', r: [192, 8, 40, 50], act: () => say(['DETECTIVE|La lámpara del escritorio. Sigue encendida.']) },
      { label: 'Cajón', r: [60, 104, 120, 26], use: { llave: () => openDrawer() }, act: () => openDrawer() }
    ]
  },
  estanteria: {
    title: 'Estantería', noMarks: true, draw: drawCuEstanteria, hots: BOOKS.map(b => ({
      label: () => '«' + b.t + '»', r: b.r, act: () => {
        if (b.flavor) { say(['DETECTIVE|' + b.flavor]); return; }
        if (!has('nota')) { say(['DETECTIVE|Cientos de libros. Sin saber qué busco, podría pasarme aquí toda la noche.']); return; }
        if (b.hollow) {
          if (!S.flags.llave) { S.flags.llave = true; sfx('unlock'); say(['DETECTIVE|«Diario de un reportero»... justo entre la verdad y la mentira.', 'DETECTIVE|¡Está hueco! Dentro hay una llave pequeña.'], () => addItem('llave')); }
          else say(['DETECTIVE|El libro hueco. Ya está vacío.']);
          return;
        }
        say(['DETECTIVE|«' + b.t + '». Un libro corriente. Lo dejo en su sitio.']);
      }
    }))
  }
};

function openCloseup(id) {
  CU.id = id; CU.def = CU_DEFS[id]; CU.hover = null;
  $('cu-title').textContent = CU.def.title;
  $('cu-label').innerHTML = '&nbsp;';
  $('closeup').hidden = false;
  sfx('page');
  if (CU.def.onOpen) CU.def.onOpen();
}
function closeModal(id) {
  $(id).hidden = true;
  if (id === 'closeup') CU.id = null;
  if (id === 'rub') onRubClosed();
  if (id === 'notebook') { S.unseen.clear(); updateHud(); NB.sel = null; NB.drag = null; NB.tmp = null; }
}
const visHots = () => CU.def.hots.filter(h => !h.vis || h.vis());
const labelOf = h => typeof h.label === 'function' ? h.label() : h.label;
function cuPos(e) { const r = cuCv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 240, (e.clientY - r.top) / r.height * 135]; }
function hotAt(x, y) { const hs = visHots(); for (let i = hs.length - 1; i >= 0; i--) { const r = hs[i].r; if (x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3]) return hs[i]; } return null; }
cuCv.addEventListener('mousemove', e => {
  if (!CU.id) return;
  const h = hotAt(...cuPos(e)); CU.hover = h;
  cuCv.classList.toggle('hot', !!h);
  $('cu-label').textContent = h ? (S.selected ? `Usar ${C.items[S.selected].name} con ${labelOf(h)}` : labelOf(h)) : ' ';
});
cuCv.addEventListener('mouseleave', () => { CU.hover = null; });
cuCv.addEventListener('click', e => { e.stopPropagation(); if (DLG.cur) { advance(); return; } if (!CU.id) return; const h = hotAt(...cuPos(e)); if (h) useHot(h); });
function useHot(h) {
  S.cuSeen.add(CU.id + ':' + labelOf(h));
  const sel = S.selected;
  if (sel) {
    if (h.use && h.use[sel]) h.use[sel]();
    else say([`DETECTIVE|No creo que «${C.items[sel].name}» sirva aquí.`]);
    return;
  }
  h.act();
}

/* ---- Dibujo de primeros planos ---- */
function drawCuVentana(t) {
  GR(0, 0, 240, 135, '#7f887e');
  for (let x = 0; x < 240; x += 8) GR(x, 0, 1, 106, '#778076');
  GR(40, 10, 160, 76, '#273039');
  for (let i = 0; i < 6; i++) { const bx = 44 + i * 27, bh = 20 + rnd(i) * 30; GR(bx, 86 - bh, 22, bh, '#1e252d'); for (let k = 0; k < 4; k++) if (rnd(i * 9 + k) > .55) GR(bx + 4 + (k % 2) * 9, 90 - bh + Math.floor(k / 2) * 8, 4, 3, '#a68f58'); }
  if (FX.flash > 0) GR(40, 10, 160, 76, `rgba(200,220,255,${FX.flash * .6})`);
  g.strokeStyle = 'rgba(120,150,210,.6)'; g.lineWidth = 1; g.beginPath();
  for (let i = 0; i < 30; i++) { const x = 40 + ((i * 37 + t * 40) % 160), y = 10 + ((i * 53 + t * 300) % 76); g.moveTo(x, y); g.lineTo(x - 2, y + 7); }
  g.stroke();
  GR(36, 6, 168, 5, '#6b5a46'); GR(36, 6, 5, 80, '#6b5a46'); GR(199, 6, 5, 80, '#6b5a46');
  // hojas abiertas
  GR(40, 10, 24, 74, '#56636a'); GR(44, 14, 16, 66, 'rgba(60,90,140,.45)');
  GR(176, 10, 24, 74, '#56636a'); GR(180, 14, 16, 66, 'rgba(60,90,140,.45)');
  // telaraña
  g.strokeStyle = 'rgba(225,225,235,.75)'; g.beginPath();
  const cx = 198, cy = 12;
  for (let a = 0; a < 6; a++) { const an = Math.PI / 2 + a * (Math.PI / 2) / 5; g.moveTo(cx, cy); g.lineTo(cx + Math.cos(an) * 30, cy + Math.sin(an) * 30); }
  for (let rr = 6; rr < 30; rr += 6) { for (let a = 0; a < 5; a++) { const a1 = Math.PI / 2 + a * (Math.PI / 2) / 5, a2 = a1 + (Math.PI / 2) / 5; g.moveTo(cx + Math.cos(a1) * rr, cy + Math.sin(a1) * rr); g.lineTo(cx + Math.cos(a2) * rr, cy + Math.sin(a2) * rr); } }
  g.stroke();
  // alféizar con polvo
  GR(28, 84, 184, 12, '#9a958a'); GR(28, 94, 184, 2, '#6d6960');
  for (let i = 0; i < 160; i++) GR(30 + Math.floor(rnd(i) * 180), 85 + Math.floor(rnd(i + 99) * 8), 1, 1, rnd(i + 5) > .5 ? '#b9b3a6' : '#86827a');
  GR(0, 96, 240, 10, '#6e6354');
  GR(0, 106, 240, 29, '#8b765b'); for (let y = 106; y < 135; y += 7) GR(0, y, 240, 1, '#74614b');
  g.fillStyle = '#5d6b71'; g.beginPath(); g.ellipse(120, 118, 22, 5, 0, 0, Math.PI * 2); g.fill();
  GR(110 + Math.sin(t * 2) * 6, 116, 6, 1, '#8c9ba1');
}
function drawCuReloj(t) {
  GR(0, 0, 240, 135, '#7f887e');
  for (let x = 0; x < 240; x += 8) GR(x, 0, 1, 135, '#778076');
  const cx = 120, cy = 52;
  if (CU.view === 'front') {
    g.fillStyle = '#4a3a2c'; g.beginPath(); g.arc(cx, cy, 44, 0, 7); g.fill();
    g.fillStyle = '#ddd6c2'; g.beginPath(); g.arc(cx, cy, 38, 0, 7); g.fill();
    g.fillStyle = '#333';
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillRect(Math.round(cx + Math.sin(a) * 32) - 1, Math.round(cy - Math.cos(a) * 32) - 1, i % 3 ? 2 : 3, i % 3 ? 2 : 3); }
    const hand = (a, len, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * len, cy - Math.cos(a) * len); g.stroke(); };
    hand(10.25 / 12 * Math.PI * 2, 20, 3, '#222');
    hand(15 / 60 * Math.PI * 2, 30, 2, '#222');
    g.fillStyle = '#7a2f2f'; g.beginPath(); g.arc(cx, cy, 3, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.ellipse(cx - 12, cy - 16, 14, 6, -0.6, 0, 7); g.fill();
  } else {
    g.fillStyle = '#3a2e24'; g.beginPath(); g.arc(cx, cy, 44, 0, 7); g.fill();
    g.fillStyle = '#4a3a2c'; g.beginPath(); g.arc(cx, cy, 36, 0, 7); g.fill();
    GR(92, 36, 56, 34, '#151515'); GR(94, 38, 52, 30, '#222');
    GR(96, 50, 4, 6, '#aaa'); GR(140, 50, 4, 6, '#aaa');
    g.fillStyle = '#888'; g.font = '7px monospace'; g.fillText('+  AA 1.5V  -', 98, 78);
    if (CU.hover && CU.hover.r[0] === 92) { g.strokeStyle = '#ffd76a'; g.lineWidth = 1; g.strokeRect(92.5, 36.5, 55, 33); }
  }
  GR(174, 104, 60, 24, '#1d2130'); g.strokeStyle = '#ffd76a'; g.lineWidth = 1; g.strokeRect(174.5, 104.5, 59, 23);
  g.fillStyle = '#ffd76a'; g.font = '8px monospace'; g.fillText('↻ GIRAR', 184, 119);
}
function drawCuCuerpo(t) {
  GR(0, 0, 240, 135, '#6d4643');
  for (let y = 2; y < 135; y += 6) for (let x = (y % 12 ? 0 : 3); x < 240; x += 6) GR(x, y, 2, 2, '#744c47');
  GR(0, 122, 240, 13, '#8a6c50'); GR(0, 124, 240, 2, '#7c534a'); GR(0, 130, 240, 1, '#7c534a');
  g.fillStyle = '#5a2525'; g.beginPath(); g.ellipse(184, 64, 26, 22, 0.3, 0, 7); g.fill();
  GR(14, 50, 8, 12, '#111'); GR(14, 68, 8, 12, '#111');
  GR(22, 50, 80, 12, '#46536a'); GR(22, 68, 80, 12, '#46536a'); GR(22, 61, 80, 7, '#3c475c');
  GR(100, 40, 58, 52, '#7a3e3a'); GR(100, 40, 58, 3, '#6a3430'); GR(126, 40, 2, 52, '#6a3430');
  GR(110, 22, 34, 18, '#7a3e3a'); GR(140, 18, 10, 8, '#c9a184');
  GR(78, 80, 24, 10, '#7a3e3a'); GR(56, 78, 24, 12, '#c9a184'); GR(58, 80, 6, 3, '#2b2a40'); GR(66, 84, 5, 2, '#2b2a40');
  GR(106, 50, 20, 14, '#6a3430');
  if (!S.flags.lapiz) { GR(110, 42, 3, 12, '#c9a44a'); GR(110, 42, 3, 2, '#333'); }
  GR(158, 48, 32, 32, '#c9a184'); GR(176, 48, 14, 32, '#4a3a2a'); GR(160, 56, 3, 3, '#3a2a1a'); GR(160, 68, 3, 3, '#3a2a1a');
  GR(184, 58, 6, 8, '#5a2525');
  GR(200, 86, 16, 12, '#e8e8e8'); GR(216, 89, 5, 6, '#e8e8e8'); GR(202, 88, 12, 8, '#d0d0d0');
  g.fillStyle = '#4a3626'; g.beginPath(); g.ellipse(212, 104, 16, 5, 0.2, 0, 7); g.fill();
}
function drawCuEscritorio(t) {
  GR(0, 0, 240, 135, '#6c533e');
  for (let y = 0; y < 100; y += 6) GR(0, y, 240, 1, '#644c38');
  GR(0, 100, 240, 35, '#5e4836');
  if (S.flags.periodico) {
    GR(32, 26, 64, 50, '#e8d77a');
    for (let y = 34; y < 74; y += 6) GR(34, y, 60, 1, '#c9b65a');
    if (S.flags.nota) { GR(36, 30, 56, 42, '#6a6a70'); for (let k = 0; k < 5; k++) GR(40, 35 + k * 7, 30 + rnd(k) * 18, 2, '#d8d2c0'); }
    else for (let k = 0; k < 5; k++) GR(40, 35 + k * 7, 30 + rnd(k) * 18, 1, '#d9c86c');
    GR(146, 78, 64, 22, '#cfcabd'); GR(150, 82, 40, 3, '#444'); GR(150, 88, 56, 1, '#888'); GR(150, 92, 56, 1, '#888');
  } else {
    GR(22, 18, 90, 62, '#d8d3c4'); GR(26, 22, 82, 8, '#333');
    for (let y = 34; y < 76; y += 4) GR(26, y, 38, 1, '#888');
    GR(68, 34, 40, 26, '#9a9a9a');
    g.strokeStyle = '#c0302a'; g.lineWidth = 1; g.strokeRect(26.5, 46.5, 36, 8);
  }
  GR(126, 14, 28, 34, '#2b2b33'); GR(130, 4, 2, 12, '#3a5ac0'); GR(136, 2, 2, 14, '#c03a3a'); GR(142, 6, 2, 10, '#333'); GR(147, 4, 1, 12, '#aaa');
  GR(160, 38, 28, 30, '#b39a52'); GR(163, 41, 22, 24, '#5d6c64'); GR(167, 48, 6, 12, '#c9a184'); GR(175, 48, 6, 12, '#c9a184'); GR(172, 44, 4, 5, '#ffd76a');
  g.fillStyle = 'rgba(255,230,150,.18)'; g.beginPath(); g.arc(212, 40, 40, 0, 7); g.fill();
  GR(196, 10, 32, 18, '#4f7a5c'); GR(210, 28, 4, 24, '#888'); GR(202, 52, 20, 5, '#555');
  if (S.flags.cajon) { GR(60, 104, 120, 26, '#1a120b'); GR(64, 108, 112, 18, '#2a1c12'); }
  else { GR(60, 104, 120, 26, '#5e4836'); GR(60, 104, 120, 2, '#6e5644'); GR(116, 112, 8, 8, '#b39a52'); GR(119, 114, 2, 4, '#111'); }
}
function drawCuEstanteria(t) {
  GR(0, 0, 240, 135, '#33271f');
  GR(0, 58, 240, 6, '#6e5644'); GR(0, 118, 240, 6, '#6e5644'); GR(0, 0, 8, 135, '#5c4636'); GR(232, 0, 8, 135, '#5c4636');
  BOOKS.forEach((b, i) => {
    const r = b.r, up = (b.hollow && S.flags.llave) ? -5 : 0;
    GR(r[0], r[1] + up, r[2], r[3], b.c);
    GR(r[0], r[1] + 4 + up, r[2], 1, 'rgba(255,215,106,.5)'); GR(r[0], r[1] + r[3] - 6 + up, r[2], 1, 'rgba(255,215,106,.5)');
    GR(r[0] + 2, r[1] + 10 + up, r[2] - 4, 2, 'rgba(255,255,255,.25)'); GR(r[0] + 2, r[1] + 14 + up, r[2] - 6, 2, 'rgba(255,255,255,.18)');
    GR(r[0] + r[2] - 1, r[1] + up, 1, r[3], 'rgba(0,0,0,.4)');
  });
  GR(190, 26, 30, 32, '#6b5a40'); GR(194, 30, 22, 6, '#e8e2cf');
  GR(180, 90, 40, 28, '#7a6a50'); GR(184, 96, 32, 4, '#e8e2cf');
  if (!has('nota')) { g.fillStyle = 'rgba(232,226,207,.5)'; g.font = '7px monospace'; g.fillText('demasiados libros...', 140, 132); }
}
function drawCloseup(t) {
  if (!CU.id) return;
  g.save(); CU.def.draw(t); g.restore();
  if (!CU.def.noMarks) visHots().forEach((h, i) => {
    if (h.noMark || S.cuSeen.has(CU.id + ':' + labelOf(h)) || h === CU.hover) return;
    const a = .35 + .35 * Math.sin(t * 3 + i * 1.7), x = h.r[0] + h.r[2] - 4, y = h.r[1] + 3;
    g.fillStyle = `rgba(255,215,106,${a})`; g.fillRect(x, y - 2, 1, 5); g.fillRect(x - 2, y, 5, 1);
  });
  if (CU.hover && (!CU.hover.vis || CU.hover.vis())) {
    const r = CU.hover.r; g.strokeStyle = (Math.floor(t * 4) % 2) ? '#ffd76a' : '#fff3c4'; g.lineWidth = 1; g.strokeRect(r[0] + .5, r[1] + .5, r[2] - 1, r[3] - 1);
  }
}

/* =================== SOMBREADO DEL BLOC =================== */
const rubCv = $('rub-canvas'), rc = rubCv.getContext('2d');
const RUB = { G: null, gc: null, down: false, last: null, done: false, lastCheck: 0 };
const NOTE_LINES = ['M. ha estado aquí. Dice que', 'volverá esta noche.', 'Si me pasa algo, todo queda grabado.', 'La llave, donde siempre:', 'entre la verdad y la mentira.'];
const NOTE_FONT = 'italic 27px "Segoe Script", "Bradley Hand", "Brush Script MT", "Comic Sans MS", cursive';
function startRub() {
  if (S.flags.nota) { say(['DETECTIVE|' + C.clues.nota.text]); return; }
  if (!hasItem('lapiz')) { say(['DETECTIVE|Necesito algo para sombrear la hoja.']); return; }
  S.selected = null; updateHud();
  RUB.G = document.createElement('canvas'); RUB.G.width = 520; RUB.G.height = 300;
  RUB.gc = RUB.G.getContext('2d'); RUB.done = false;
  $('rub-hint').textContent = 'Arrastra el ratón (o el dedo) sobre la hoja para sombrearla con el lápiz.';
  $('rub').hidden = false; drawRub();
}
function cutText(c) {
  c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.font = NOTE_FONT;
  NOTE_LINES.forEach((l, i) => c.fillText(l, 66, 74 + i * 44));
  c.restore();
}
function drawRub() {
  rc.fillStyle = '#ece5cf'; rc.fillRect(0, 0, 520, 300);
  rc.fillStyle = '#c4d0dc'; for (let y = 84; y < 300; y += 44) rc.fillRect(0, y, 520, 1);
  rc.fillStyle = '#d99a9a'; rc.fillRect(48, 0, 2, 300);
  rc.drawImage(RUB.G, 0, 0);
}
function rubPos(e) { const r = rubCv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 520, (e.clientY - r.top) / r.height * 300]; }
function rubStroke(p) {
  const c = RUB.gc, l = RUB.last || p;
  c.strokeStyle = 'rgba(58,58,68,.55)'; c.lineCap = 'round'; c.lineWidth = 26;
  c.beginPath(); c.moveTo(l[0], l[1]); c.lineTo(p[0], p[1]); c.stroke();
  c.strokeStyle = 'rgba(40,40,50,.25)'; c.lineWidth = 8;
  c.beginPath(); c.moveTo(l[0] + 6, l[1] - 4); c.lineTo(p[0] + 6, p[1] - 4); c.stroke();
  RUB.last = p; cutText(c); drawRub();
  if (performance.now() - RUB.lastCheck > 150) { RUB.lastCheck = performance.now(); checkRub(); }
}
function checkRub() {
  if (RUB.done) return;
  const d = RUB.gc.getImageData(0, 0, 520, 300).data;
  let hit = 0, tot = 0;
  for (let y = 50; y < 260; y += 10) for (let x = 60; x < 470; x += 10) { tot++; if (d[(y * 520 + x) * 4 + 3] > 30) hit++; }
  if (hit / tot > 0.55) rubDone();
}
function rubDone() {
  RUB.done = true;
  const c = RUB.gc; c.fillStyle = 'rgba(58,58,68,.6)'; c.fillRect(56, 40, 440, 230); cutText(c); drawRub();
  S.flags.nota = true; addClue('nota');
  $('rub-hint').textContent = '¡Se lee! Cierra esta ventana para continuar.';
}
function onRubClosed() {
  RUB.down = false;
  if (S.flags.nota && !S.flags.notaDicha) {
    S.flags.notaDicha = true;
    say(['DETECTIVE|«La llave, donde siempre: entre la verdad y la mentira».', 'DETECTIVE|Daniel escondió algo para que lo encontráramos. ¿Dónde guarda un periodista la verdad y la mentira?']);
  }
}
rubCv.addEventListener('pointerdown', e => { if (RUB.done) return; RUB.down = true; RUB.last = null; rubCv.setPointerCapture(e.pointerId); rubStroke(rubPos(e)); });
rubCv.addEventListener('pointermove', e => { if (RUB.down && !RUB.done) rubStroke(rubPos(e)); });
rubCv.addEventListener('pointerup', () => { RUB.down = false; RUB.last = null; checkRub(); });

/* =================== TABLERO DE CORCHO =================== */
const NB = { sel: null, drag: null, tmp: null, bad: null, fresh: null, detail: null, flashT: 0 };
const board = $('board');
const KIND = { pista: 'PISTA', testimonio: 'DECLARACIÓN', deduccion: 'DEDUCCIÓN' };
const BCOLS = 5, BROWS = 6;
const slotXY = i => ({ x: 0.012 + (i % BCOLS) * 0.198, y: 0.035 + Math.floor(i / BCOLS) * 0.16 });
function placeCard(id) {
  const used = new Set(Object.values(S.board).map(p => p.slot));
  const src = S.dedFrom[id];
  let target = null, best = -1, bd = 1e9;
  if (src && S.board[src[0]] && S.board[src[1]]) { const p = S.board[src[0]], q = S.board[src[1]]; target = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 + 0.1 }; }
  for (let i = 0; i < BCOLS * BROWS; i++) {
    if (used.has(i)) continue;
    if (!target) { best = i; break; }
    const sl = slotXY(i), d = Math.hypot(sl.x - target.x, (sl.y - target.y) * 1.4);
    if (d < bd) { bd = d; best = i; }
  }
  if (best < 0) best = S.clues.indexOf(id) % (BCOLS * BROWS);
  const sl = slotXY(best), k = S.clues.indexOf(id) + 1;
  S.board[id] = { slot: best, x: sl.x + (rnd(k * 7) - .5) * 0.02, y: sl.y + (rnd(k * 13) - .5) * 0.025, rot: (rnd(k * 3 + 1) - .5) * 6 };
}
const cardEl = id => $('nb-cards').querySelector(`[data-id="${id}"]`);
function pinPos(id) { const el = cardEl(id); return el ? [el.offsetLeft + el.offsetWidth / 2, el.offsetTop + 4] : null; }
function boardPt(e) { const r = board.getBoundingClientRect(); return [e.clientX - r.left - board.clientLeft, e.clientY - r.top - board.clientTop]; }
function strPath(p, q) {
  const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, sag = Math.min(36, Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.12);
  return { d: `M${p[0]},${p[1]} Q${mx},${my + sag} ${q[0]},${q[1]}`, mid: [mx, my + sag / 2] };
}
function openNotebook() { $('notebook').hidden = false; $('nb-flash').hidden = true; NB.sel = null; NB.detail = null; renderBoard(); sfx('page'); }
function renderBoard() {
  if ($('notebook').hidden) return;
  S.clues.forEach(id => { if (!S.board[id]) placeCard(id); });
  const box = $('nb-cards'); box.innerHTML = '';
  S.clues.forEach(id => {
    const c = C.clues[id], p = S.board[id], d = document.createElement('div');
    d.className = 'pc k-' + c.kind + (NB.sel === id ? ' sel' : '') + (S.unseen.has(id) ? ' new' : '') + (NB.fresh === id ? ' fresh' : '');
    d.dataset.id = id;
    d.style.left = (p.x * 100) + '%'; d.style.top = (p.y * 100) + '%'; d.style.setProperty('--r', p.rot + 'deg');
    d.innerHTML = `<b>${KIND[c.kind]}</b>${c.title}`;
    d.addEventListener('pointerenter', () => { if (!NB.drag) showDetail(id); });
    box.appendChild(d);
  });
  layoutStrings();
  $('nb-count').textContent = `Deducciones ${dedCount()}/${DED_TOTAL}`;
  $('nb-links').innerHTML = S.links.filter(l => l.main).map(l => `<div>${C.clues[l.a].title} + ${C.clues[l.b].title} → <b>${C.clues[l.result].title}</b></div>`).join('') || '<div>Aún ninguno. Une dos tarjetas que estén relacionadas.</div>';
  showDetail(NB.sel || NB.detail);
}
function layoutStrings() {
  const pins = $('nb-pins'); pins.innerHTML = '';
  S.clues.forEach(id => {
    const p = pinPos(id); if (!p) return;
    const i = document.createElement('i'); i.className = 'pin' + (NB.drag && NB.drag.id === id && NB.drag.mode === 'str' ? ' on' : '');
    i.dataset.id = id; i.style.left = p[0] + 'px'; i.style.top = p[1] + 'px';
    pins.appendChild(i);
  });
  let svg = '';
  S.links.forEach(l => {
    const p = pinPos(l.a), q = pinPos(l.b); if (!p || !q) return;
    const sp = strPath(p, q);
    svg += `<path class="str ok${l.fresh ? ' fresh' : ''}" d="${sp.d}"/>`;
    if (l.main) { const r = pinPos(l.result); if (r) svg += `<path class="str ded" d="${strPath(sp.mid, r).d}"/>`; }
  });
  if (NB.bad) { const p = pinPos(NB.bad[0]), q = pinPos(NB.bad[1]); if (p && q) svg += `<path class="str bad" d="${strPath(p, q).d}"/>`; }
  if (NB.tmp) svg += `<path class="str live" d="${strPath(NB.tmp[0], NB.tmp[1]).d}"/>`;
  $('strings').innerHTML = svg;
}
function showDetail(id) {
  NB.detail = id || NB.detail;
  const el = $('nb-detail');
  if (!id || !C.clues[id]) { el.innerHTML = '<div class="dk">TABLERO</div><div class="dt">Pasa el ratón por una tarjeta</div>Une con hilo las pistas y declaraciones que se contradigan o se expliquen entre sí.'; return; }
  const c = C.clues[id], src = S.dedFrom[id];
  el.innerHTML = `<div class="dk">${KIND[c.kind]}</div><div class="dt">${c.title}</div>${c.text}` + (src ? `<div class="df">◆ ${C.clues[src[0]].title} + ${C.clues[src[1]].title}</div>` : '');
}
function flash(html, bad) {
  const f = $('nb-flash'); f.hidden = false; f.className = bad ? 'bad' : ''; f.innerHTML = html;
  clearTimeout(NB.flashT); NB.flashT = setTimeout(() => { f.hidden = true; }, bad ? 2600 : 6000);
}
function clickCard(id) {
  sfx('blip');
  if (!NB.sel) NB.sel = id;
  else if (NB.sel === id) NB.sel = null;
  else { connect(NB.sel, id); return; }
  renderBoard();
}
function connect(a, b) {
  NB.sel = null; NB.tmp = null;
  const rec = C.recipes.find(r => (r.a.includes(a) && r.b.includes(b)) || (r.a.includes(b) && r.b.includes(a)));
  const dup = S.links.find(l => (l.a === a && l.b === b) || (l.a === b && l.b === a));
  if (rec) {
    const isNew = !has(rec.result);
    let link = dup;
    if (!link) { link = { a, b, result: rec.result, main: isNew }; S.links.push(link); }
    link.fresh = true; setTimeout(() => { link.fresh = false; }, 1500);
    if (isNew) {
      S.dedFrom[rec.result] = [a, b];
      addClue(rec.result); NB.fresh = rec.result; setTimeout(() => { NB.fresh = null; }, 700);
      flash(`<b>¡CLARO!</b>${C.clues[rec.result].text}`);
      if (rec.result === 'd_coartada' || dedCount() === DED_TOTAL) setTimeout(() => toast('Ruiz querrá oír esto.', 'testimonio'), 600);
    } else { sfx('blip'); flash('Hilo correcto... pero eso ya lo había deducido.'); }
  } else {
    S.wrongLinks++; sfx('error');
    const lines = ['No veo la relación entre estas dos cosas.', 'Esto no encaja... todavía.', 'Hmm. No. Por ahí no va.', 'No me dice nada nuevo.'];
    flash(lines[S.wrongLinks % lines.length], true);
    NB.bad = [a, b]; setTimeout(() => { NB.bad = null; if (!$('notebook').hidden) layoutStrings(); }, 1000);
  }
  renderBoard();
  if (!rec) [a, b].forEach(id => { const el = cardEl(id); if (el) el.classList.add('shake'); });
}
board.addEventListener('pointerdown', e => {
  const pin = e.target.closest('.pin'), card = e.target.closest('.pc');
  if (!pin && !card) { if (NB.sel) { NB.sel = null; renderBoard(); } return; }
  const id = (pin || card).dataset.id, pt = boardPt(e);
  NB.drag = pin ? { mode: 'str', id, start: pt, moved: false } : { mode: 'card', id, start: pt, moved: false, ox: S.board[id].x, oy: S.board[id].y };
  board.setPointerCapture(e.pointerId); e.preventDefault();
  if (pin) { sfx('blip'); showDetail(id); }
});
board.addEventListener('pointermove', e => {
  const dg = NB.drag; if (!dg) return;
  const pt = boardPt(e);
  if (!dg.moved && Math.hypot(pt[0] - dg.start[0], pt[1] - dg.start[1]) > 5) dg.moved = true;
  if (!dg.moved) return;
  if (dg.mode === 'str') {
    NB.tmp = [pinPos(dg.id), pt];
    const over = document.elementFromPoint(e.clientX, e.clientY), t = over && over.closest('.pc, .pin');
    $('nb-cards').querySelectorAll('.target').forEach(x => x.classList.remove('target'));
    if (t && t.dataset.id !== dg.id) { const el = cardEl(t.dataset.id); if (el) el.classList.add('target'); }
    layoutStrings();
  } else {
    const el = cardEl(dg.id), p = S.board[dg.id];
    const bw = board.clientWidth, bh = board.clientHeight;
    p.x = Math.max(0, Math.min(1 - el.offsetWidth / bw, dg.ox + (pt[0] - dg.start[0]) / bw));
    p.y = Math.max(0, Math.min(1 - el.offsetHeight / bh, dg.oy + (pt[1] - dg.start[1]) / bh));
    el.style.left = (p.x * 100) + '%'; el.style.top = (p.y * 100) + '%'; el.classList.add('drag');
    layoutStrings();
  }
});
board.addEventListener('pointerup', e => {
  const dg = NB.drag; NB.drag = null; if (!dg) return;
  if (!dg.moved) { clickCard(dg.id); return; }
  if (dg.mode === 'str') {
    NB.tmp = null;
    const over = document.elementFromPoint(e.clientX, e.clientY), t = over && over.closest('.pc, .pin');
    if (t && t.dataset.id !== dg.id) connect(dg.id, t.dataset.id);
    else renderBoard();
  } else renderBoard();
});
board.addEventListener('pointercancel', () => { NB.drag = null; NB.tmp = null; renderBoard(); });
addEventListener('resize', () => { if (!$('notebook').hidden) layoutStrings(); });

/* =================== ACUSACIÓN =================== */
const AC = { i: 0, order: [] };
function startAccuse() { AC.i = 0; $('accuse').hidden = false; renderQ(); }
function renderQ() {
  const q = C.questions[AC.i];
  $('ac-step').textContent = `${AC.i + 1} / ${C.questions.length}`;
  $('ac-q').textContent = q.q;
  $('ac-fb').textContent = ''; $('ac-fb').className = '';
  $('ac-next').hidden = true;
  const box = $('ac-opts'); box.innerHTML = '';
  AC.order = q.options.map((_, i) => i);
  for (let i = AC.order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [AC.order[i], AC.order[j]] = [AC.order[j], AC.order[i]]; }
  AC.order.forEach((oi, idx) => {
    const b = document.createElement('button');
    b.textContent = '▸ ' + q.options[oi].t;
    b.onclick = () => answer(idx);
    box.appendChild(b);
  });
}
function answer(idx) {
  const q = C.questions[AC.i], o = q.options[AC.order[idx]], btn = $('ac-opts').children[idx];
  if (!btn || btn.disabled) return;
  if (o.ok) {
    btn.classList.add('ok'); [...$('ac-opts').children].forEach(b => b.disabled = true);
    $('ac-fb').className = ''; $('ac-fb').textContent = 'RUIZ: ' + o.r;
    $('ac-next').hidden = false;
    $('ac-next').textContent = AC.i === C.questions.length - 1 ? 'Cerrar el caso ▶' : 'Siguiente ▶';
    sfx('clue');
  } else {
    btn.classList.add('ko'); btn.disabled = true; S.mistakes++;
    $('ac-fb').className = 'bad'; $('ac-fb').textContent = 'RUIZ: ' + o.r;
    sfx('error');
  }
}
$('ac-next').onclick = () => { AC.i++; if (AC.i < C.questions.length) renderQ(); else finish(); };
$('ac-nb').onclick = () => openNotebook();

function finish() {
  S.ended = true; S.tEnd = performance.now();
  $('accuse').hidden = true;
  const secs = Math.round((S.tEnd - S.t0) / 1000), mm = Math.floor(secs / 60), ss = String(secs % 60).padStart(2, '0');
  const d = dedCount();
  const rank = S.mistakes === 0 && d >= 7 ? 'LEYENDA DE LA BRIGADA' : S.mistakes <= 2 ? 'INSPECTOR JEFE' : 'DETECTIVE EN PRÁCTICAS';
  $('end-story').innerHTML = C.ending.map(p => `<p>${p}</p>`).join('') + '<p><b style="color:var(--gold);font-weight:normal">Martín Salas fue detenido esa misma madrugada. El caso Llobet se reabrió una semana después.</b></p>';
  $('end-stats').innerHTML = `<span>Tiempo</span><span>${mm}:${ss}</span><span>Deducciones</span><span>${d} / ${DED_TOTAL}</span><span>Errores ante Ruiz</span><span>${S.mistakes}</span><span>Hilos en falso</span><span>${S.wrongLinks}</span><span>Pistas pedidas</span><span>${S.hints}</span><div class="rank">${rank}</div>`;
  $('end-screen').hidden = false;
  sfx('claro');
}

/* =================== HUD =================== */
const ICONS = {
  lapiz: c => { for (let i = 0; i < 10; i++) { c.fillStyle = '#e2b23a'; c.fillRect(3 + i, 12 - i, 2, 2); } c.fillStyle = '#f0d9a0'; c.fillRect(13, 2, 2, 2); c.fillStyle = '#333'; c.fillRect(14, 1, 1, 1); c.fillStyle = '#d88'; c.fillRect(2, 13, 2, 2); },
  pila: c => { c.fillStyle = '#222'; c.fillRect(5, 3, 6, 11); c.fillStyle = '#c9a227'; c.fillRect(5, 3, 6, 3); c.fillStyle = '#aaa'; c.fillRect(7, 1, 2, 2); c.fillStyle = '#c9a227'; c.fillRect(7, 8, 2, 1); c.fillRect(7.5, 7, 1, 3); },
  llave: c => { c.fillStyle = '#c9a227'; c.fillRect(2, 5, 6, 6); c.fillStyle = '#12141d'; c.fillRect(4, 7, 2, 2); c.fillStyle = '#c9a227'; c.fillRect(8, 7, 7, 2); c.fillRect(12, 9, 1, 2); c.fillRect(14, 9, 1, 3); },
  grabadora: c => { c.fillStyle = '#3a3a44'; c.fillRect(3, 1, 10, 14); c.fillStyle = '#111'; c.fillRect(5, 3, 6, 5); c.fillStyle = '#888'; c.fillRect(6, 5, 1, 1); c.fillRect(9, 5, 1, 1); c.fillStyle = S.flags.grabPila ? '#3f3' : '#a22'; c.fillRect(5, 11, 2, 2); c.fillStyle = '#666'; c.fillRect(8, 10, 3, 1); c.fillRect(8, 12, 3, 1); },
  carpeta: c => { c.fillStyle = '#c9a66b'; c.fillRect(1, 4, 14, 10); c.fillRect(1, 3, 6, 2); c.fillStyle = '#a8864e'; c.fillRect(1, 7, 14, 1); c.fillStyle = '#e8e2cf'; c.fillRect(4, 9, 8, 3); }
};
function updateHud() {
  const inv = $('inv'); inv.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    const id = S.items[i], s = document.createElement('div');
    s.className = 'slot' + (id && S.selected === id ? ' sel' : '');
    s.innerHTML = `<span class="n">${i + 1}</span>`;
    if (id) {
      const c = document.createElement('canvas'); c.width = 16; c.height = 16;
      ICONS[id](c.getContext('2d')); s.appendChild(c); s.title = C.items[id].name;
      s.onclick = () => clickSlot(id);
    }
    inv.appendChild(s);
  }
  const info = $('inv-info');
  if (S.selected) {
    const it = C.items[S.selected];
    const desc = S.selected === 'grabadora' && S.flags.grabPila ? 'La cinta con la voz de Martín.' : it.desc;
    info.innerHTML = `<b>${it.name}</b> — ${desc}<br>Haz clic en algo de la escena o en otro objeto para usarlo. <button id="ii-ex">Examinar</button><button id="ii-x">Soltar</button>`;
    $('ii-ex').onclick = () => { const id = S.selected; S.selected = null; updateHud(); examineItem(id); };
    $('ii-x').onclick = () => { S.selected = null; updateHud(); };
  } else info.textContent = S.items.length ? 'Haz clic en un objeto del inventario para seleccionarlo.' : 'Inventario vacío.';
  const n = S.unseen.size, bd = $('nb-badge');
  bd.hidden = !n || !$('notebook').hidden; bd.textContent = n;
}
function clickSlot(id) {
  sfx('blip');
  if (DLG.cur) return;
  if (S.selected && S.selected !== id) { combine(S.selected, id); return; }
  S.selected = S.selected === id ? null : id; updateHud();
}

/* =================== ENTRADA =================== */
const keys = {};
const uiBlocked = () => !!DLG.cur || !$('closeup').hidden || !$('notebook').hidden || !$('rub').hidden || !$('accuse').hidden || !$('title-screen').hidden || !$('end-screen').hidden || !S.started;
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys[k] = true;
  if (!S.started || S.ended) return;
  if (k === 'm') { toggleSound(); return; }
  const act = k === 'e' || k === ' ' || k === 'enter';
  if (DLG.cur) { if (act && !e.repeat) advance(); return; }
  if (act && (e.repeat || performance.now() - DLG.closedAt < 350)) return;
  if (k === 'escape') {
    for (const id of ['rub', 'notebook', 'closeup']) if (!$(id).hidden) { closeModal(id); return; }
    if (S.selected) { S.selected = null; updateHud(); }
    return;
  }
  if (!$('accuse').hidden) { if (k === 'n' && !$('notebook').hidden) closeModal('notebook'); return; }
  if (k === 'n') { if ($('notebook').hidden) openNotebook(); else closeModal('notebook'); return; }
  if (!$('closeup').hidden || !$('notebook').hidden || !$('rub').hidden) return;
  if (k === 'h') { hint(); return; }
  if (k >= '1' && k <= '5') { const id = S.items[+k - 1]; if (id) clickSlot(id); return; }
  if ((k === 'e' || k === ' ' || k === 'enter') && S.focus) interact(S.focus);
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => closeModal(b.dataset.close));
$('closeup').addEventListener('click', e => { if (DLG.cur) { advance(); return; } if (e.target.id === 'closeup') closeModal('closeup'); });
$('btn-nb').onclick = () => { if (!S.started || DLG.cur) return; $('notebook').hidden ? openNotebook() : closeModal('notebook'); };
$('btn-hint').onclick = () => { if (!S.started || uiBlocked()) return; hint(); };
$('btn-snd').onclick = toggleSound;

function canvasPos(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; }
function inHull(h, x, y) {
  let c = false;
  for (let i = 0, j = h.length - 1; i < h.length; j = i++) {
    const [xi, yi] = h[i], [xj, yj] = h[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function objAt(x, y) {
  let best = null;
  for (const o of OBJS) if (inHull(o.hull, x, y) && (!best || o.depth > best.depth)) best = o;
  return best;
}
cv.addEventListener('mousemove', e => { const [x, y] = canvasPos(e); S.hoverObj = uiBlocked() ? null : objAt(x, y); });
cv.addEventListener('click', e => {
  if (DLG.cur) { advance(); return; }
  if (uiBlocked()) return;
  const [sx, sy] = canvasPos(e);
  const o = objAt(sx, sy);
  if (o) {
    if (reachOf(o) <= REACH) { faceTo(o); interact(o); return; }
    const p = bfs((cx, cy) => reachOf(o, cx, cy) <= REACH - 1);
    if (p) { P.path = p; P.pending = o; }
    return;
  }
  const [x, y] = toWorld(sx, sy);
  const tx = Math.floor(x / CELL), ty = Math.floor(y / CELL);
  const p = bfs((cx, cy) => Math.hypot(cx - x, cy - y) < 5) || bfs((cx, cy) => Math.abs(Math.floor(cx / CELL) - tx) + Math.abs(Math.floor(cy / CELL) - ty) < 4);
  if (p) { P.path = p; P.pending = null; }
});
// Orientación del sprite según la dirección en pantalla: s/n = de frente/de espaldas, e/w = derecha/izquierda
function setDir(vx, vy) {
  const sx = vx - vy, sy = (vx + vy) / 2;
  if (Math.abs(sx) < 1e-3 && Math.abs(sy) < 1e-3) return;
  P.dir = (sy >= -0.05 ? 's' : 'n') + (sx >= 0 ? 'e' : 'w');
}
function faceTo(o) { setDir(o.r[0] + o.r[2] / 2 - P.x, o.r[1] + o.r[3] / 2 - P.y); }

/* =================== ACTUALIZACIÓN =================== */
const FX = { flash: 0, nextBolt: 8, thunderAt: -1, t: 0 };
function update(dt) {
  FX.t += dt;
  FX.flash = Math.max(0, FX.flash - dt * 2.5);
  FX.nextBolt -= dt;
  if (FX.nextBolt <= 0) { FX.flash = 1; FX.nextBolt = 14 + Math.random() * 16; FX.thunderAt = FX.t + 0.6 + Math.random(); }
  if (FX.thunderAt > 0 && FX.t >= FX.thunderAt) { FX.thunderAt = -1; thunder(); }

  if (DLG.cur && DLG.shown < DLG.cur.text.length) {
    const before = Math.floor(DLG.shown);
    DLG.shown = Math.min(DLG.cur.text.length, DLG.shown + dt * 55);
    if (Math.floor(DLG.shown) !== before) { if ((DLG.tick++ % 3) === 0) sfx('type'); renderDlgText(); }
  }

  if (uiBlocked()) { P.moving = false; S.focus = null; return; }
  // Teclado en direcciones de pantalla, convertidas al suelo isométrico
  let ix = 0, iy = 0;
  if (keys['a'] || keys['arrowleft']) ix--;
  if (keys['d'] || keys['arrowright']) ix++;
  if (keys['w'] || keys['arrowup']) iy--;
  if (keys['s'] || keys['arrowdown']) iy++;
  let dx = 0, dy = 0;
  if (ix || iy) { dx = ix / 2 + iy; dy = iy - ix / 2; P.path = null; P.pending = null; }
  else if (P.path) {
    const p = P.path[0];
    const vx = p.x - P.x, vy = p.y - P.y, d = Math.hypot(vx, vy);
    if (d < 1.2) {
      P.path.shift();
      if (!P.path.length) {
        P.path = null;
        if (P.pending) { const o = P.pending; P.pending = null; faceTo(o); interact(o); }
      }
    } else { dx = vx / d; dy = vy / d; }
  }
  if (dx || dy) {
    const l = Math.hypot(dx, dy); dx /= l; dy /= l;
    const sp = 44 * dt, ox = P.x, oy = P.y;
    const lim = P.path ? Math.min(sp, Math.hypot(P.path[0].x - P.x, P.path[0].y - P.y)) : sp;
    const nx = P.x + dx * lim, ny = P.y + dy * lim;
    if (!blocked(nx, P.y)) P.x = nx;
    if (!blocked(P.x, ny)) P.y = ny;
    setDir(dx, dy);
    P.moving = true; P.anim += dt;
    if (P.x === ox && P.y === oy) { P.stuck += dt; if (P.stuck > .4) { P.path = null; P.pending = null; P.stuck = 0; } } else P.stuck = 0;
  } else P.moving = false;

  let best = null, bd = REACH;
  for (const o of OBJS) { const d = reachOf(o); if (d <= bd) { bd = d; best = o; } }
  S.focus = best;
}

/* =================== RENDER ISOMÉTRICO =================== */
// Todo se rasteriza a mano en píxeles enteros para que los bordes queden nítidos, sin antialias.
let X = ctx;
const shCache = {};
function sh(c, f) {
  const k = c + f; if (shCache[k]) return shCache[k];
  const n = parseInt(c.slice(1), 16), cl = v => Math.max(0, Math.min(255, Math.round(v * f)));
  return shCache[k] = '#' + ((1 << 24) | (cl(n >> 16) << 16) | (cl((n >> 8) & 255) << 8) | cl(n & 255)).toString(16).slice(1);
}
function poly(c, pts) {
  const ps = pts.map(p => proj(p[0], p[1], p[2] || 0));
  X.fillStyle = c;
  let y0 = Infinity, y1 = -Infinity;
  for (const p of ps) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
    const yc = y + .5; let xl = Infinity, xr = -Infinity;
    for (let i = 0, j = ps.length - 1; i < ps.length; j = i++) {
      const a = ps[j], b = ps[i];
      if ((a[1] <= yc) !== (b[1] <= yc)) { const x = a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0]); if (x < xl) xl = x; if (x > xr) xr = x; }
    }
    const L = Math.round(xl), Rr = Math.round(xr);
    if (Rr > L) X.fillRect(L, y, Rr - L, 1);
  }
}
const top = (x, y, w, d, z, c) => poly(c, [[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]]);
const faceY = (y, x, w, z, h, c) => poly(c, [[x, y, z], [x + w, y, z], [x + w, y, z + h], [x, y, z + h]]);
const faceX = (x, y, d, z, h, c) => poly(c, [[x, y, z], [x, y + d, z], [x, y + d, z + h], [x, y, z + h]]);
function box(x, y, z, w, d, h, c, cl, cr) { faceY(y + d, x, w, z, h, cl || sh(c, .84)); faceX(x + w, y, d, z, h, cr || sh(c, .68)); top(x, y, w, d, z + h, c); }
const ring = (cx, cy, r, n = 10) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * 6.283) * r, cy + Math.sin(i / n * 6.283) * r]);
const wallDisc = (u, z, r, c) => poly(c, Array.from({ length: 10 }, (_, i) => [u + Math.cos(i / 10 * 6.283) * r, 0, z + Math.sin(i / 10 * 6.283) * r]));
function px(x, y, z, c) { const [sx, sy] = proj(x, y, z); X.fillStyle = c; X.fillRect(Math.round(sx), Math.round(sy), 1, 1); }

const PAL = {
  bg: '#a3a197', floor: '#8b765b', floor2: '#86715a', seam: '#74614b',
  wallR: '#7f887e', wallL: '#6e766d', wainR: '#6e6354', wainL: '#5e5547', cap: '#4b4842',
  wood: '#6c533e', dark: '#2b2622', skin: '#c9a184'
};
const BOOKC = ['#7a4a44', '#4a5a6a', '#7a6a46', '#4e6a4e', '#5e4e6a', '#3e3c3a', '#8a6e4a', '#4e6e6e', '#8a5a4a', '#6a6a5a'];

/* ---- Fondo estático: suelo, paredes y lo que cuelga de ellas ---- */
const bgCv = document.createElement('canvas'); bgCv.width = W; bgCv.height = H;
const bgx = bgCv.getContext('2d');
function drawBG() {
  X = bgx;
  X.fillStyle = PAL.bg; X.fillRect(0, 0, W, H);
  // losa del diorama
  faceY(RY, -4, RX + 4, -7, 7, '#6f5d47'); faceX(RX, -4, RY + 4, -7, 7, '#5b4b3a');
  // suelo de tarima
  top(0, 0, RX, RY, 0, PAL.floor);
  for (let j = 0; j < RY; j += 8) {
    top(0, j, RX, 7, 0, (j / 8) % 2 ? PAL.floor2 : PAL.floor);
    top(0, j + 7, RX, 1, 0, PAL.seam);
    for (let k = 0; k < 4; k++) { const x = Math.floor(rnd(j + k * 31) * (RX - 8)) + 4; top(x, j, 1, 7, 0, PAL.seam); }
  }
  // pared derecha (plano y=0)
  faceY(0, 0, RX, 0, WALLH, PAL.wallR);
  for (let u = 6; u < RX; u += 8) faceY(0, u, 1, 20, WALLH - 20, sh(PAL.wallR, .95));
  faceY(0, 0, RX, 0, 18, PAL.wainR); faceY(0, 0, RX, 18, 2, sh(PAL.wainR, .8)); faceY(0, 0, RX, 0, 3, sh(PAL.wainR, .7));
  // pared izquierda (plano x=0)
  faceX(0, 0, RY, 0, WALLH, PAL.wallL);
  for (let u = 6; u < RY; u += 8) faceX(0, u, 1, 20, WALLH - 20, sh(PAL.wallL, .95));
  faceX(0, 0, RY, 0, 18, PAL.wainL); faceX(0, 0, RY, 18, 2, sh(PAL.wainL, .8)); faceX(0, 0, RY, 0, 3, sh(PAL.wainL, .7));
  // azulejos de la cocina
  faceX(0, 24, 42, 21, 17, '#9b9a90');
  for (let u = 24; u < 66; u += 5) faceX(0, u, .6, 21, 17, '#86857c');
  for (let z = 25; z < 38; z += 5) faceX(0, 24, 42, z, .6, '#86857c');
  // grosor de los muros
  top(-4, -4, RX + 4, 4, WALLH, PAL.cap); top(-4, 0, 4, RY, WALLH, PAL.cap);
  faceX(RX, -4, 4, 0, WALLH, sh(PAL.cap, .8)); faceY(RY, -4, 4, 0, WALLH, sh(PAL.cap, .9));
  // ventana
  faceY(0, 22, 40, 24, 34, '#6b5a46');
  faceY(0, 25, 34, 27, 28, '#273039');
  [[27, 8, 12], [33, 6, 17], [40, 9, 9], [47, 7, 14], [53, 6, 11]].forEach(([u, w, h], i) => {
    faceY(0, u, w, 27, h, '#1e252d');
    if (i % 2 === 0) { faceY(0, u + 2, 1, 27 + h - 4, 1.4, '#a68f58'); faceY(0, u + w - 3, 1, 27 + h - 8, 1.4, '#a68f58'); }
  });
  faceY(0, 25, 4, 27, 28, '#56636a'); faceY(0, 55, 4, 27, 28, '#56636a');
  faceY(0, 41, 2, 27, 28, '#6b5a46');
  box(21, 0, 22, 42, 3, 2, '#8d887c');
  // reloj (parado a las 22:15)
  wallDisc(75, 50, 7, '#3e3026'); wallDisc(75, 50, 5.2, '#cfc8b6');
  faceY(0, 75, 4, 49.5, 1.2, '#2a2420'); faceY(0, 73, 2.5, 50.5, 1.2, '#2a2420'); faceY(0, 72, 1.5, 51.5, 1.2, '#2a2420'); faceY(0, 74.5, 1.2, 49.5, 1.2, '#7a2f2c');
  // cuadro sobre el escritorio
  faceY(0, 140, 24, 32, 16, '#8a7550'); faceY(0, 142, 20, 34, 12, '#5d6c64');
  faceY(0, 144, 8, 34, 5, '#4b5a52'); faceY(0, 150, 10, 34, 7, '#55665d'); faceY(0, 156, 3, 42, 2, '#c9c0a0');
  // colgador de llaves y puerta (plano x=0)
  faceX(0, 84, 13, 36, 3, '#6b5640');
  faceX(0, 87, 1, 33, 3, PAL.dark); faceX(0, 86, 3, 29, 4, '#b39a52');
  faceX(0, 93, 1, 33, 3, PAL.dark);
  faceX(0, 102, 32, 0, 56, '#4e4337'); faceX(0, 104, 28, 0, 53, '#725e4a');
  [[107, 29], [120, 29], [107, 6], [120, 6]].forEach(([u, z]) => faceX(0, u, 9, z, z > 20 ? 19 : 20, '#67543f'));
  faceX(0, 129, 2, 25, 2, '#c4a452');
  // alfombra
  top(50, 40, 84, 70, 0, '#8a6c50'); top(53, 43, 78, 64, 0, '#6d4643');
  top(58, 48, 68, 54, 0, '#7c534a'); top(60, 50, 64, 50, 0, '#6d4643');
  for (let i = 0; i < 5; i++) top(66 + i * 12, 74, 4, 4, 0, '#7c534a');
  // charco bajo la ventana
  poly('#5d6b71', ring(0, 0, 1).map(([a, b]) => [41 + a * 12, 8 + b * 4])); poly('#68777d', ring(0, 0, 1).map(([a, b]) => [40 + a * 7, 7 + b * 2]));
  // sangre, café derramado y luz de la lámpara
  poly('#5a2525', [[94, 54], [103, 50], [112, 55], [115, 63], [109, 70], [99, 70], [93, 63]]);
  poly('#4f2020', [[97, 58], [106, 55], [110, 62], [104, 66]]);
  poly('#4a3626', [[102, 72], [110, 71], [113, 75], [107, 78], [103, 76]]);
  poly('rgba(255,228,170,.13)', ring(182, 54, 24, 14));
  poly('rgba(255,228,170,.08)', ring(150, 30, 22, 14));
}

/* ---- Personajes: figuras altas y finas, sombreado plano ---- */
const DETECTIVE = { coat: '#9a8a6c', pants: '#3a3a40', shoe: '#26221f', shirt: '#d9d5c9', tie: '#8c2f2c', skin: '#c9a184', hair: '#4e3b2b', long: true };
const RUIZ = { coat: '#36425c', pants: '#2a3040', shoe: '#1e1e22', shirt: '#9aaabb', tie: '#23283a', skin: '#b88a6c', hair: '#2a2420', cap: '#2b3652', badge: '#c4a24a' };
function person(fx, fy, L, dir, frame) {
  const back = dir[0] === 'n', flip = dir[1] === 'w';
  const p = (dx, dy, w, h, c) => { X.fillStyle = c; X.fillRect(flip ? fx - dx - w + 1 : fx + dx, fy + dy, w, h); };
  X.fillStyle = 'rgba(50,42,34,.22)'; X.fillRect(fx - 6, fy - 1, 13, 2); X.fillRect(fx - 4, fy - 2, 9, 1);
  const lL = frame === 0 ? 1 : 0, lR = frame === 2 ? 1 : 0;
  const aL = frame === 0 ? 1 : frame === 2 ? -1 : 0, aR = -aL;
  const pd = sh(L.pants, .75), cd = sh(L.coat, .78), cm = sh(L.coat, .9), kd = sh(L.skin, .85);
  // piernas y zapatos
  p(-3, -21, 3, 19 - lL, L.pants); p(1, -21, 3, 19 - lR, L.pants);
  p(-1, -21, 1, 19 - lL, pd); p(3, -21, 1, 19 - lR, pd);
  p(-4, -2 - lL, 4, 2, L.shoe); p(1, -2 - lR, 4, 2, L.shoe);
  // abrigo / chaqueta
  const hem = L.long ? -14 : -21, ch = hem + 37;
  p(-4, -37, 9, ch, L.coat); p(-3, -38, 7, 1, L.coat); p(4, -37, 1, ch, cd);
  if (L.long) { p(-4, -26, 9, 1, sh(L.coat, .7)); p(-4, hem - 1, 9, 1, cm); }
  // brazos y manos
  p(-5, -36 + aL, 1, 15, cm); p(5, -36 + aR, 1, 15, cd);
  p(-5, -21 + aL, 1, 2, L.skin); p(5, -21 + aR, 1, 2, kd);
  // cuello y cabeza
  p(-1, -40, 3, 2, kd);
  p(-3, -48, 7, 8, L.skin); p(3, -48, 1, 8, kd);
  if (back) {
    p(-1, -34, 1, ch - 3, cd); p(-2, -38, 5, 1, cd);
    p(-3, -50, 7, 9, L.hair); p(-2, -51, 5, 1, L.hair);
  } else {
    p(0, -38, 3, 6, L.shirt); p(1, -37, 1, 11, L.tie);
    if (L.long) p(1, -26, 1, hem + 26, cd);
    if (L.badge) p(-3, -34, 1, 2, L.badge);
    p(-3, -50, 7, 3, L.hair); p(-2, -51, 5, 1, L.hair); p(-3, -47, 2, 3, L.hair);
    p(1, -45, 1, 1, PAL.dark); p(3, -45, 1, 1, PAL.dark);
    p(2, -42, 2, 1, kd);
  }
  if (L.cap) {
    p(-3, -53, 7, 3, L.cap); p(-2, -54, 5, 1, L.cap);
    if (!back) { p(0, -50, 5, 1, sh(L.cap, .6)); p(0, -52, 1, 1, L.badge); }
  }
}
function drawDetective() {
  const [sx, sy] = proj(P.x, P.y);
  person(Math.round(sx), Math.round(sy), DETECTIVE, P.dir, P.moving ? Math.floor(P.anim * 7) % 4 : 1);
}

/* ---- Muebles y objetos (se dibujan ordenados por profundidad) ---- */
const PROPS = [
  { b: [0, 2, 0, 18, 22, 54], f() { // nevera
      box(0, 2, 0, 18, 22, 54, '#c6c4bb');
      faceX(18, 2, 22, 35, 1, '#a19f97'); faceX(18, 19, 1, 39, 10, '#86857e'); faceX(18, 19, 1, 22, 9, '#86857e');
    } },
  { b: [0, 24, 0, 18, 42, 54], f(t) { // encimera, fregadero, cafetera y armario alto
      box(0, 24, 0, 18, 42, 21, '#7a6650');
      [38, 52].forEach(y => faceX(18, y, .8, 2, 17, '#5e4e3e'));
      [35, 41, 49, 55].forEach(y => faceX(18, y, 1, 13, 4, '#b0a890'));
      box(0, 24, 21, 19, 42, 2, '#a7a296');
      top(3, 46, 12, 15, 23, '#6f767a'); top(4, 47, 10, 13, 23, '#5c6266');
      box(1, 52, 23, 2, 2, 7, '#a9aeb0'); box(1, 52, 29, 6, 2, 1, '#a9aeb0');
      box(4, 30, 23, 8, 7, 10, '#2e2e33'); box(5, 31, 33, 4, 4, 2, '#3c3c42');
      px(12, 33, 29, (Math.floor(t * 2) % 2) ? '#7fe08a' : '#3a5a3e');
      box(0, 24, 38, 9, 42, 16, '#7a6650'); faceX(9, 45, .8, 38, 16, '#5e4e3e');
    } },
  { b: [86, 0, 0, 40, 12, 58], f() { // estantería
      box(86, 0, 0, 40, 12, 58, '#5c4636');
      for (let r = 0; r < 4; r++) {
        const z0 = 3 + r * 14;
        faceY(12, 88, 36, z0, 12, '#33271f');
        let u = 88, k = r * 17;
        while (u < 122) {
          const w = 2 + Math.floor(rnd(k) * 2), h = 8 + Math.floor(rnd(k + 40) * 4);
          if (rnd(k + 9) > .86) { u += 3; k++; continue; }
          faceY(12, u, Math.min(w, 124 - u), z0, h, BOOKC[k % BOOKC.length]); u += w; k++;
        }
        faceY(12, 86, 40, z0 - 2, 2, '#6e5644');
      }
    } },
  { b: [134, 0, 0, 42, 22, 30], f() { // escritorio
      box(134, 0, 0, 42, 22, 18, PAL.wood);
      faceY(22, 138, 16, 4, 11, '#5e4836');
      if (S.flags.cajon) faceY(22, 139, 14, 5, 9, '#231a13'); else faceY(22, 145, 2, 9, 2, '#c4a452');
      faceY(22, 157, 16, 4, 11, '#5e4836'); faceY(22, 164, 2, 9, 2, '#c4a452');
      if (!S.flags.periodico) { top(139, 7, 13, 10, 18.2, '#d4d0c4'); top(140, 8, 11, 2, 18.3, '#4a4a4a'); top(140, 11, 6, 5, 18.3, '#9a978e'); }
      else { top(140, 8, 9, 9, 18.2, S.flags.nota ? '#8a8a86' : '#d8c66a'); top(152, 12, 12, 8, 18.2, '#d4d0c4'); top(153, 13, 10, 2, 18.3, '#4a4a4a'); }
      box(158, 3, 18, 3, 3, 5, '#3a3a40'); box(159, 4, 23, 1, 1, 3, '#8a3a3a');
      box(148, 1, 18, 5, 1, 6, '#a08a50');
      box(166, 4, 18, 5, 5, 1, '#3a4a40'); box(168, 6, 19, 1, 1, 9, '#8a8a84'); box(165, 3, 27, 7, 7, 4, '#4f7a5c');
    } },
  { b: [146, 24, 0, 12, 10, 21], f() { box(146, 24, 0, 12, 10, 9, '#4b3b2f'); box(146, 32, 9, 12, 2, 12, '#4b3b2f'); } },
  { b: [178, 2, 0, 13, 13, 30], f() { // planta
      box(180, 4, 0, 9, 9, 8, '#8a5d43');
      box(178, 2, 8, 13, 13, 8, '#566f4e'); box(180, 4, 16, 9, 9, 7, '#5f7a55'); box(182, 6, 23, 5, 5, 5, '#6a865e');
    } },
  { b: [178, 26, 0, 8, 8, 12], f() { box(178, 26, 0, 8, 8, 10, '#5d6166'); top(179, 27, 6, 6, 10, '#3a3d40'); box(180, 28, 9, 3, 3, 3, '#dcd7c9'); box(182, 30, 9, 3, 2, 2, '#c9c3b2'); } },
  { b: [54, 49, 0, 50, 24, 7], f() { // Daniel Varela
      const J = '#46536a', SW = '#7a3e3a';
      box(53, 54.5, 0, 3, 3.5, 4, PAL.dark); box(53, 61.5, 0, 3, 3.5, 4, PAL.dark);
      box(56, 54, 0, 20, 4, 2.5, J); box(56, 61, 0, 20, 4, 2.5, J);
      box(75, 54, 0, 5, 11, 3, sh(J, .85));
      box(86, 48, 0, 13, 3.5, 2.5, SW); box(99, 48, 0, 3, 3.5, 2, PAL.skin);
      box(79, 53, 0, 15, 13, 4, SW); top(81, 55, 3, 3, 4, '#6e3532');
      box(94, 55.5, 0, 7, 7, 5, PAL.skin); box(95, 55.5, 0, 6, 7, 5.6, '#4a3a2a');
      box(84, 66, 0, 13, 3.5, 2.5, SW); box(97, 66.5, 0, 3, 3, 2, PAL.skin);
      box(104, 69, 0, 4, 3, 3, '#dcdad2');
    } },
  { b: [111, 66, 0, 6, 6, 9], f() { box(111, 66, 0, 6, 6, 3, '#4a3a2a'); box(112.5, 67.5, 3, 3, 3, 6, '#a68a44'); top(111, 66, 2, 2, 3.1, '#6a1f1f'); } },
  { b: [66, 84, 0, 38, 18, 14], f() { // mesa con dos tazas
      [[67, 85], [101, 85], [67, 99], [101, 99]].forEach(([x, y]) => box(x, y, 0, 2, 2, 8, '#4a382a'));
      box(66, 84, 8, 38, 18, 3, '#5e4836');
      [[72, 88], [96, 95]].forEach(([x, y]) => { box(x, y, 11, 3, 3, 3, '#dedbd2'); top(x + .5, y + .5, 2, 2, 14, '#3a2414'); });
      top(83, 90, 8, 6, 11.1, '#cfcabd');
    } },
  { b: [60, 114, 0, 52, 20, 22], f() { // sofá
      const SO = '#4b566a';
      box(60, 114, 0, 52, 14, 8, SO); box(66, 114, 8, 40, 14, 3, '#57637a');
      top(86, 115, .8, 12, 11, '#4b566a');
      box(60, 114, 0, 6, 14, 15, sh(SO, .95)); box(106, 114, 0, 6, 14, 15, sh(SO, .95));
      box(60, 128, 0, 52, 6, 22, SO);
    } },
  { b: [177, 49, 0, 10, 10, 52], f() { box(179, 51, 0, 6, 6, 1, '#3a3a3a'); box(181.5, 53.5, 1, 1, 1, 41, '#7a7a74'); box(177, 49, 42, 10, 10, 10, '#d8cca4'); } },
  { b: [16, 113, 0, 8, 8, 52], f() { const [sx, sy] = proj(20, 117); person(Math.round(sx), Math.round(sy), RUIZ, 'se', 1); } }
];
function boundsOf(b) {
  const [x, y, z, w, d, h] = b;
  const hull = [[x, y, z + h], [x + w, y, z + h], [x + w, y, z], [x + w, y + d, z], [x, y + d, z], [x, y + d, z + h]].map(p => proj(...p));
  const xs = hull.map(p => p[0]), ys = hull.map(p => p[1]);
  return { hull, sb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], x0: x, y0: y, x1: x + w, y1: y + d };
}
PROPS.forEach(p => Object.assign(p, boundsOf(p.b)));
OBJS.forEach(o => {
  const B = boundsOf(o.b);
  o.r = [o.b[0], o.b[1], o.b[3], o.b[4]]; o.hull = B.hull; o.bb = B.sb;
  o.depth = o.b[0] + o.b[3] / 2 + o.b[1] + o.b[4] / 2 + (o.b[3] < 2 || o.b[4] < 2 ? -400 : 0);
});

// Orden de pintado: separación en x, luego en y, y si se solapan, por el centro
function depthSort(items) {
  const n = items.length, behind = items.map(() => []);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = items[i], b = items[j];
    if (a.sb[0] >= b.sb[2] || b.sb[0] >= a.sb[2] || a.sb[1] >= b.sb[3] || b.sb[1] >= a.sb[3]) continue;
    let aFirst;
    if (a.x1 <= b.x0) aFirst = true; else if (b.x1 <= a.x0) aFirst = false;
    else if (a.y1 <= b.y0) aFirst = true; else if (b.y1 <= a.y0) aFirst = false;
    else aFirst = (a.x0 + a.x1 + a.y0 + a.y1) <= (b.x0 + b.x1 + b.y0 + b.y1);
    if (aFirst) behind[j].push(i); else behind[i].push(j);
  }
  const out = [], st = new Uint8Array(n);
  const visit = i => { if (st[i]) return; st[i] = 1; for (const k of behind[i]) visit(k); out.push(items[i]); };
  for (let i = 0; i < n; i++) visit(i);
  return out;
}

function drawWindowFx(t) {
  X.fillStyle = 'rgba(150,170,190,.75)';
  for (let i = 0; i < 12; i++) {
    const u = 26 + ((i * 11 + t * 9) % 32), z = 52 - ((i * 17 + t * 90) % 22);
    if (u > 40 && u < 44) continue;
    const [sx, sy] = proj(u, 0, z); X.fillRect(Math.round(sx), Math.round(sy), 1, 3);
  }
  if (FX.flash > 0) faceY(0, 25, 34, 27, 28, `rgba(215,225,240,${FX.flash * .8})`);
  const [rx, ry] = proj(41 + Math.sin(t * 2) * 4, 8); X.fillStyle = '#7d8c92'; X.fillRect(Math.round(rx), Math.round(ry), 3, 1);
}

function drawMarkers(t) {
  X = ctx;
  for (const o of OBJS) {
    if (!o.key || S.examined.has(o.id)) continue;
    const cx = Math.round((o.bb[0] + o.bb[2]) / 2), top = Math.max(4, Math.round(o.bb[1]) - 4 + Math.round(Math.sin(t * 4 + o.bb[0]) * 1.5));
    ctx.fillStyle = 'rgba(255,236,170,.9)'; ctx.fillRect(cx, top - 3, 1, 3); ctx.fillRect(cx, top + 1, 1, 1);
  }
  const f = S.focus || S.hoverObj;
  if (f && !uiBlocked()) {
    const cx = Math.round((f.bb[0] + f.bb[2]) / 2), y = Math.max(7, Math.round(f.bb[1]) - 3 + (Math.floor(t * 3) % 2));
    ctx.fillStyle = '#fff3c4'; ctx.fillRect(cx - 2, y - 6, 5, 1); ctx.fillRect(cx - 1, y - 5, 3, 1); ctx.fillRect(cx, y - 4, 1, 1);
  }
}

function updatePrompt() {
  const el = $('prompt'), f = S.focus;
  if (!f || uiBlocked()) { el.hidden = true; return; }
  const txt = S.selected ? `[E] Usar ${C.items[S.selected].name} con ${f.name}` : (f.id === 'ruiz' ? '[E] Hablar con Ruiz' : `[E] Examinar ${f.name}`);
  if (el.textContent !== txt) el.textContent = txt;
  const cx = (f.bb[0] + f.bb[2]) / 2 / W * 100, top = (f.bb[1] - 8) / H * 100;
  el.style.left = Math.min(85, Math.max(15, cx)) + '%';
  if (top < 10) { el.style.top = (f.bb[3] / H * 100) + '%'; el.style.transform = 'translate(-50%, 15%)'; }
  else { el.style.top = top + '%'; el.style.transform = 'translate(-50%, -115%)'; }
  el.hidden = false;
}

const PLAYER = { f: drawDetective };
function render(t) {
  drawBG.done || (drawBG(), drawBG.done = true);
  X = ctx;
  ctx.drawImage(bgCv, 0, 0);
  drawWindowFx(t);
  const [sx, sy] = proj(P.x, P.y);
  Object.assign(PLAYER, { sb: [sx - 7, sy - 55, sx + 7, sy + 1], x0: P.x - PR, x1: P.x + PR, y0: P.y - PR, y1: P.y + PR });
  depthSort([...PROPS, PLAYER]).forEach(d => { X = ctx; d.f(t); });
  if (FX.flash > 0) { ctx.fillStyle = `rgba(220,228,240,${FX.flash * .22})`; ctx.fillRect(0, 0, W, H); }
  drawMarkers(t);
  updatePrompt();
  drawCloseup(t);
}

/* =================== BUCLE =================== */
let lastT = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  update(dt);
  render(now / 1000);
  requestAnimationFrame(loop);
}
buildGrid();
updateHud();
requestAnimationFrame(loop);

/* =================== INICIO =================== */
$('btn-start').onclick = () => {
  audioInit(); musicStart();
  $('title-screen').hidden = true;
  $('blackout').hidden = false; $('blackout').classList.remove('fade');
  S.started = true;
  say(C.intro, () => {
    $('blackout').classList.add('fade');
    setTimeout(() => { $('blackout').hidden = true; }, 1500);
    S.t0 = performance.now();
    P.dir = 'se';
    say(C.briefing, () => { S.flags.briefed = true; $('btn-nb').classList.add('pulse'); });
  });
};
$('btn-again').onclick = () => location.reload();

/* API de depuración (para pruebas automáticas) */
window.__G = { S, C, P, OBJS, PROPS, PLAYER, depthSort, interact: id => interact(OBJ(id)), openCloseup, useHot, CU, CU_DEFS, advance, combine, connect, startAccuse, answer, examineItem, clickSlot, closeModal, rubDone, startRub, hint, hintText, finish, AC, MUS, AU, renderBoard };
})();
