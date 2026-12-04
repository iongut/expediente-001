/* =========================================================
   EXPEDIENTE 001 · LA ÚLTIMA VISITA — motor del juego
   ========================================================= */
(() => {
'use strict';
const C = window.CASE;
const W = 320, H = 192;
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
  const s = Math.max(1, Math.floor(Math.min(innerWidth / 330, (innerHeight - 10) / 222) * 2) / 2);
  document.documentElement.style.setProperty('--s', s);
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

/* =================== MAPA Y COLISIONES =================== */
const SOLIDS = [
  [0, 0, 320, 38], [0, 0, 18, 192], [302, 0, 18, 192], [0, 174, 320, 18],
  [18, 34, 14, 18],    // planta
  [176, 0, 64, 46],    // estantería
  [272, 0, 32, 80],    // encimera
  [274, 80, 30, 34],   // nevera
  [32, 92, 48, 28],    // escritorio
  [84, 110, 11, 10],   // papelera
  [88, 72, 34, 16],    // cuerpo
  [144, 102, 48, 16],  // mesa
  [136, 130, 64, 20],  // sofá
  [208, 138, 10, 10],  // lámpara
  [249, 160, 14, 10]   // Ruiz
];
function blocked(x, y) {
  const bx = x - 4, by = y - 4, bw = 8, bh = 4;
  for (const r of SOLIDS) if (bx < r[0] + r[2] && bx + bw > r[0] && by < r[1] + r[3] && by + bh > r[1]) return true;
  return false;
}
function distRect(px, py, r) {
  const dx = Math.max(r[0] - px, 0, px - (r[0] + r[2]));
  const dy = Math.max(r[1] - py, 0, py - (r[1] + r[3]));
  return Math.hypot(dx, dy);
}
const REACH = 14;
const reachOf = (o, x = P.x, y = P.y) => distRect(x, y - 4, o.r);

/* Búsqueda de caminos (BFS en rejilla de 4 px) */
const CELL = 4, GW = W / CELL, GH = H / CELL;
const walk = new Uint8Array(GW * GH);
function buildGrid() { for (let cy = 0; cy < GH; cy++) for (let cx = 0; cx < GW; cx++) { const x = cx * CELL + 2, y = cy * CELL + 2; walk[cy * GW + cx] = (blocked(x, y) || blocked(x - 1.5, y) || blocked(x + 1.5, y) || blocked(x, y - 1.5) || blocked(x, y + 1.5)) ? 0 : 1; } }
function bfs(goal) {
  const sx = Math.floor(P.x / CELL), sy = Math.floor(P.y / CELL);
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
const P = { x: 230, y: 152, dir: 'u', anim: 0, moving: false, path: null, pending: null, stuck: 0 };

/* =================== OBJETOS DE LA ESCENA =================== */
const OBJS = [
  { id: 'ventana', name: 'Ventana', key: 1, r: [40, 4, 48, 30], act: () => openCloseup('ventana') },
  { id: 'reloj', name: 'Reloj de pared', key: 1, r: [134, 8, 16, 22], act: () => openCloseup('reloj') },
  { id: 'estanteria', name: 'Estantería', key: 1, r: [176, 2, 64, 42], act: () => openCloseup('estanteria') },
  { id: 'cafetera', name: 'Cafetera', key: 1, r: [277, 38, 14, 14], act: () =>
      say(['DETECTIVE|Una cafetera de cápsulas. La pantalla sigue encendida: «ÚLTIMO CAFÉ 22:58».',
           'DETECTIVE|Alguien se preparó un café a las 22:58.'], () => addClue('cafetera')) },
  { id: 'fregadero', name: 'Fregadero', r: [276, 58, 24, 16], act: () =>
      say(['DETECTIVE|Seco. Nadie ha fregado nada esta noche.']) },
  { id: 'nevera', name: 'Nevera', r: [274, 82, 28, 30], act: () =>
      say(['DETECTIVE|Leche, dos cervezas y un táper de lentejas. La nevera de un hombre que vive solo.']) },
  { id: 'escritorio', name: 'Escritorio', key: 1, r: [32, 90, 48, 30], act: () => openCloseup('escritorio'),
    use: { llave: () => openDrawer(), lapiz: () => S.flags.periodico ? startRub() : say(['DETECTIVE|Primero veamos qué hay sobre el escritorio.']) } },
  { id: 'papelera', name: 'Papelera', key: 1, r: [84, 106, 11, 14], act: () => {
      if (!S.flags.pilaCogida) {
        S.flags.pilaCogida = true;
        say(['DETECTIVE|Papeles arrugados, un ticket del súper... y una pila AA.',
             'DETECTIVE|Todavía tiene carga. ¿Quién tira una pila buena a la papelera?'], () => { addClue('pila'); addItem('pila'); });
      } else say(['DETECTIVE|Solo papeles arrugados.']);
    } },
  { id: 'cuerpo', name: 'Daniel Varela', key: 1, r: [88, 70, 34, 20], act: () => openCloseup('cuerpo') },
  { id: 'trofeo', name: 'Trofeo', key: 1, r: [124, 77, 10, 11], act: () =>
      say(['DETECTIVE|Un trofeo de bronce: «Premio Pluma de Oro 2009». Hay sangre en la base. Es el arma.',
           'DETECTIVE|El grabado dice: «A Daniel Varela y Martín Salas, por la serie sobre el caso Llobet».'], () => addClue('arma')) },
  { id: 'tazas', name: 'Mesa del salón', key: 1, r: [144, 100, 48, 20], act: () =>
      say(['DETECTIVE|Dos tazas de café usadas, una frente a la otra. Los restos del fondo ya están secos.',
           'DETECTIVE|Daniel vivía solo. Alguien se sentó aquí a tomar café con él.'], () => addClue('tazas')) },
  { id: 'sofa', name: 'Sofá', r: [136, 126, 64, 24], act: () =>
      say(['DETECTIVE|Entre los cojines, solo migas y el mando de la tele.']) },
  { id: 'planta', name: 'Planta', r: [18, 30, 14, 22], act: () =>
      say(['DETECTIVE|Un potus medio mustio. Nadie lo ha movido en semanas.']) },
  { id: 'lampara', name: 'Lámpara', r: [207, 122, 12, 28], act: () =>
      say(['DETECTIVE|Una lámpara de pie, encendida. Daniel estaba despierto, trabajando.']) },
  { id: 'colgador', name: 'Colgador de llaves', key: 1, r: [214, 172, 20, 16], act: () =>
      say(['DETECTIVE|Un colgador con dos ganchos rotulados: «CASA» y «COPIA».',
           'DETECTIVE|En «CASA» cuelgan las llaves de Daniel. El gancho de la copia está vacío.'], () => addClue('colgador')) },
  { id: 'puerta', name: 'Puerta', key: 1, r: [240, 172, 32, 20], act: () =>
      say(['DETECTIVE|La cerradura está intacta. Ni un arañazo. Quien cerró esta puerta tenía llave.'], () => addClue('puerta')) },
  { id: 'ruiz', name: 'Agente Ruiz', r: [248, 146, 16, 24], act: () => talkRuiz() }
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
  { t: 'Manual de estilo', c: '#7a2f2f' }, { t: 'Verdades incómodas', c: '#2f5a7a' },
  { t: 'Diario de un reportero', c: '#6b5a2a', hollow: true }, { t: 'La gran mentira', c: '#3a6b3a' },
  { t: 'Atlas de Europa', c: '#5a3a6b' }, { t: 'Crónica negra', c: '#2a2a2a' },
  { t: 'Silencio de redacción', c: '#7a5a2f' }, { t: 'Toda la verdad', c: '#2f6b6b' },
  { t: 'Mentiras piadosas', c: '#6b2f5a', row: 1 }, { t: 'Periodismo y poder', c: '#3a3a6b', row: 1 },
  { t: 'Guía de Lisboa', c: '#a07a3a', row: 1 }, { t: 'Anuario de prensa 2009', c: '#8a1f1f', row: 1, flavor: 'Un anuario de 2009. En la portada, Daniel y Martín recogen juntos la Pluma de Oro.' },
  { t: 'El arte de preguntar', c: '#2f4a2f', row: 1 }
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
  GR(0, 0, 240, 135, '#2f4a4a');
  for (let x = 0; x < 240; x += 8) GR(x, 0, 1, 106, '#2a4242');
  GR(40, 10, 160, 76, '#0b1428');
  for (let i = 0; i < 6; i++) { const bx = 44 + i * 27, bh = 20 + rnd(i) * 30; GR(bx, 86 - bh, 22, bh, '#141c30'); for (let k = 0; k < 4; k++) if (rnd(i * 9 + k) > .55) GR(bx + 4 + (k % 2) * 9, 90 - bh + Math.floor(k / 2) * 8, 4, 3, '#c9a64a'); }
  if (FX.flash > 0) GR(40, 10, 160, 76, `rgba(200,220,255,${FX.flash * .6})`);
  g.strokeStyle = 'rgba(120,150,210,.6)'; g.lineWidth = 1; g.beginPath();
  for (let i = 0; i < 30; i++) { const x = 40 + ((i * 37 + t * 40) % 160), y = 10 + ((i * 53 + t * 300) % 76); g.moveTo(x, y); g.lineTo(x - 2, y + 7); }
  g.stroke();
  GR(36, 6, 168, 5, '#6b4a2b'); GR(36, 6, 5, 80, '#6b4a2b'); GR(199, 6, 5, 80, '#6b4a2b');
  // hojas abiertas
  GR(40, 10, 24, 74, '#5a3d22'); GR(44, 14, 16, 66, 'rgba(60,90,140,.45)');
  GR(176, 10, 24, 74, '#5a3d22'); GR(180, 14, 16, 66, 'rgba(60,90,140,.45)');
  // telaraña
  g.strokeStyle = 'rgba(225,225,235,.75)'; g.beginPath();
  const cx = 198, cy = 12;
  for (let a = 0; a < 6; a++) { const an = Math.PI / 2 + a * (Math.PI / 2) / 5; g.moveTo(cx, cy); g.lineTo(cx + Math.cos(an) * 30, cy + Math.sin(an) * 30); }
  for (let rr = 6; rr < 30; rr += 6) { for (let a = 0; a < 5; a++) { const a1 = Math.PI / 2 + a * (Math.PI / 2) / 5, a2 = a1 + (Math.PI / 2) / 5; g.moveTo(cx + Math.cos(a1) * rr, cy + Math.sin(a1) * rr); g.lineTo(cx + Math.cos(a2) * rr, cy + Math.sin(a2) * rr); } }
  g.stroke();
  // alféizar con polvo
  GR(28, 84, 184, 12, '#9a958a'); GR(28, 94, 184, 2, '#6d6960');
  for (let i = 0; i < 160; i++) GR(30 + Math.floor(rnd(i) * 180), 85 + Math.floor(rnd(i + 99) * 8), 1, 1, rnd(i + 5) > .5 ? '#b9b3a6' : '#86827a');
  GR(0, 96, 240, 10, '#24302f');
  GR(0, 106, 240, 29, '#5b3c25'); for (let y = 106; y < 135; y += 7) GR(0, y, 240, 1, '#3f2817');
  g.fillStyle = '#3b5a7a'; g.beginPath(); g.ellipse(120, 118, 22, 5, 0, 0, Math.PI * 2); g.fill();
  GR(110 + Math.sin(t * 2) * 6, 116, 6, 1, '#7fa2c8');
}
function drawCuReloj(t) {
  GR(0, 0, 240, 135, '#2f4a4a');
  for (let x = 0; x < 240; x += 8) GR(x, 0, 1, 135, '#2a4242');
  const cx = 120, cy = 52;
  if (CU.view === 'front') {
    g.fillStyle = '#4a3020'; g.beginPath(); g.arc(cx, cy, 44, 0, 7); g.fill();
    g.fillStyle = '#ddd6c2'; g.beginPath(); g.arc(cx, cy, 38, 0, 7); g.fill();
    g.fillStyle = '#333';
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillRect(Math.round(cx + Math.sin(a) * 32) - 1, Math.round(cy - Math.cos(a) * 32) - 1, i % 3 ? 2 : 3, i % 3 ? 2 : 3); }
    const hand = (a, len, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * len, cy - Math.cos(a) * len); g.stroke(); };
    hand(10.25 / 12 * Math.PI * 2, 20, 3, '#222');
    hand(15 / 60 * Math.PI * 2, 30, 2, '#222');
    g.fillStyle = '#7a2f2f'; g.beginPath(); g.arc(cx, cy, 3, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.ellipse(cx - 12, cy - 16, 14, 6, -0.6, 0, 7); g.fill();
  } else {
    g.fillStyle = '#3a2416'; g.beginPath(); g.arc(cx, cy, 44, 0, 7); g.fill();
    g.fillStyle = '#4a3020'; g.beginPath(); g.arc(cx, cy, 36, 0, 7); g.fill();
    GR(92, 36, 56, 34, '#151515'); GR(94, 38, 52, 30, '#222');
    GR(96, 50, 4, 6, '#aaa'); GR(140, 50, 4, 6, '#aaa');
    g.fillStyle = '#888'; g.font = '7px monospace'; g.fillText('+  AA 1.5V  -', 98, 78);
    if (CU.hover && CU.hover.r[0] === 92) { g.strokeStyle = '#ffd76a'; g.lineWidth = 1; g.strokeRect(92.5, 36.5, 55, 33); }
  }
  GR(174, 104, 60, 24, '#1d2130'); g.strokeStyle = '#ffd76a'; g.lineWidth = 1; g.strokeRect(174.5, 104.5, 59, 23);
  g.fillStyle = '#ffd76a'; g.font = '8px monospace'; g.fillText('↻ GIRAR', 184, 119);
}
function drawCuCuerpo(t) {
  GR(0, 0, 240, 135, '#5b3c25');
  for (let y = 0; y < 135; y += 9) { GR(0, y + 8, 240, 1, '#3f2817'); const off = (y * 7) % 40; for (let x = off; x < 240; x += 40) GR(x, y, 1, 8, '#45301d'); }
  g.fillStyle = '#4a0b0b'; g.beginPath(); g.ellipse(184, 64, 26, 22, 0.3, 0, 7); g.fill();
  GR(14, 50, 8, 12, '#111'); GR(14, 68, 8, 12, '#111');
  GR(22, 50, 80, 12, '#2a3550'); GR(22, 68, 80, 12, '#2a3550'); GR(22, 61, 80, 7, '#242e46');
  GR(100, 40, 58, 52, '#6e2b2b'); GR(100, 40, 58, 3, '#5a2222'); GR(126, 40, 2, 52, '#5a2222');
  GR(110, 22, 34, 18, '#6e2b2b'); GR(140, 18, 10, 8, '#d8a880');
  GR(78, 80, 24, 10, '#6e2b2b'); GR(56, 78, 24, 12, '#d8a880'); GR(58, 80, 6, 3, '#1f2a5a'); GR(66, 84, 5, 2, '#1f2a5a');
  GR(106, 50, 20, 14, '#5e2424');
  if (!S.flags.lapiz) { GR(110, 42, 3, 12, '#e2b23a'); GR(110, 42, 3, 2, '#333'); }
  GR(158, 48, 32, 32, '#d8a880'); GR(176, 48, 14, 32, '#4a3a2a'); GR(160, 56, 3, 3, '#3a2a1a'); GR(160, 68, 3, 3, '#3a2a1a');
  GR(184, 58, 6, 8, '#6a0f0f');
  GR(200, 86, 16, 12, '#e8e8e8'); GR(216, 89, 5, 6, '#e8e8e8'); GR(202, 88, 12, 8, '#d0d0d0');
  g.fillStyle = '#3a2414'; g.beginPath(); g.ellipse(212, 104, 16, 5, 0.2, 0, 7); g.fill();
}
function drawCuEscritorio(t) {
  GR(0, 0, 240, 135, '#6e4a2c');
  for (let y = 0; y < 100; y += 6) GR(0, y, 240, 1, '#634127');
  GR(0, 100, 240, 35, '#4a3020');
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
  GR(160, 38, 28, 30, '#c9a227'); GR(163, 41, 22, 24, '#56708a'); GR(167, 48, 6, 12, '#d8a880'); GR(175, 48, 6, 12, '#d8a880'); GR(172, 44, 4, 5, '#ffd76a');
  g.fillStyle = 'rgba(255,230,150,.18)'; g.beginPath(); g.arc(212, 40, 40, 0, 7); g.fill();
  GR(196, 10, 32, 18, '#2f6b3a'); GR(210, 28, 4, 24, '#888'); GR(202, 52, 20, 5, '#555');
  if (S.flags.cajon) { GR(60, 104, 120, 26, '#1a120b'); GR(64, 108, 112, 18, '#2a1c12'); }
  else { GR(60, 104, 120, 26, '#5a3a22'); GR(60, 104, 120, 2, '#7a5232'); GR(116, 112, 8, 8, '#c9a227'); GR(119, 114, 2, 4, '#111'); }
}
function drawCuEstanteria(t) {
  GR(0, 0, 240, 135, '#2a1a10');
  GR(0, 58, 240, 6, '#5a3a22'); GR(0, 118, 240, 6, '#5a3a22'); GR(0, 0, 8, 135, '#4a2f1c'); GR(232, 0, 8, 135, '#4a2f1c');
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
function objAt(x, y) {
  let best = null;
  for (const o of OBJS) { const r = o.r; if (x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3]) { if (!best || r[2] * r[3] < best.r[2] * best.r[3]) best = o; } }
  return best;
}
cv.addEventListener('mousemove', e => { const [x, y] = canvasPos(e); S.hoverObj = uiBlocked() ? null : objAt(x, y); });
cv.addEventListener('click', e => {
  if (DLG.cur) { advance(); return; }
  if (uiBlocked()) return;
  const [x, y] = canvasPos(e);
  const o = objAt(x, y);
  if (o) {
    if (reachOf(o) <= REACH) { faceTo(o); interact(o); return; }
    const p = bfs((cx, cy) => reachOf(o, cx, cy) <= REACH - 1);
    if (p) { P.path = p; P.pending = o; }
    return;
  }
  const tx = Math.floor(x / CELL), ty = Math.floor(y / CELL);
  const p = bfs((cx, cy) => Math.hypot(cx - x, cy - y) < 5) || bfs((cx, cy) => Math.abs(Math.floor(cx / CELL) - tx) + Math.abs(Math.floor(cy / CELL) - ty) < 4);
  if (p) { P.path = p; P.pending = null; }
});
function faceTo(o) {
  const cx = o.r[0] + o.r[2] / 2, cy = o.r[1] + o.r[3] / 2, dx = cx - P.x, dy = cy - (P.y - 6);
  P.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'r' : 'l') : (dy > 0 ? 'd' : 'u');
}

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
  let dx = 0, dy = 0;
  if (keys['a'] || keys['arrowleft']) dx--;
  if (keys['d'] || keys['arrowright']) dx++;
  if (keys['w'] || keys['arrowup']) dy--;
  if (keys['s'] || keys['arrowdown']) dy++;
  if (dx || dy) { P.path = null; P.pending = null; }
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
    const sp = 58 * dt, ox = P.x, oy = P.y;
    const nx = P.x + dx * Math.min(sp, P.path ? Math.hypot(P.path[0].x - P.x, P.path[0].y - P.y) : sp);
    const ny = P.y + dy * Math.min(sp, P.path ? Math.hypot(P.path[0].x - P.x, P.path[0].y - P.y) : sp);
    if (!blocked(nx, P.y)) P.x = nx;
    if (!blocked(P.x, ny)) P.y = ny;
    P.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'r' : 'l') : (dy > 0 ? 'd' : 'u');
    P.moving = true; P.anim += dt;
    if (P.x === ox && P.y === oy) { P.stuck += dt; if (P.stuck > .4) { P.path = null; P.pending = null; P.stuck = 0; } } else P.stuck = 0;
  } else P.moving = false;

  let best = null, bd = REACH;
  for (const o of OBJS) { const d = reachOf(o); if (d <= bd) { bd = d; best = o; } }
  S.focus = best;
}

/* =================== RENDER DE LA ESCENA =================== */
function R(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }
const light = document.createElement('canvas'); light.width = W; light.height = H;
const lc = light.getContext('2d');

function drawRoomBase(t) {
  R(0, 0, W, H, '#0c0e15');
  for (let row = 0; row < 18; row++) {
    const y = 32 + row * 8;
    R(16, y, 288, 8, row % 2 ? '#5b3c25' : '#61422a'); R(16, y + 7, 288, 1, '#3f2817');
    const off = (row * 13) % 32; for (let x = 16 + off; x < 304; x += 32) R(x, y, 1, 7, '#45301d');
  }
  for (let y = 32; y < 120; y += 8) for (let x = 256; x < 304; x += 8) R(x, y, 8, 8, ((x + y) / 8) % 2 ? '#8e8a80' : '#a9a497');
  R(256, 32, 1, 88, '#3f2817');
  // alfombra
  R(128, 96, 80, 64, '#7a3a45'); R(131, 99, 74, 58, '#5a2333');
  for (let i = 0; i < 6; i++) R(140 + i * 11, 104 + (i % 2) * 40, 5, 5, '#7a3a45');
  // muros
  R(0, 0, W, 16, '#151820'); R(16, 16, 288, 16, '#2f4a4a');
  for (let x = 16; x < 304; x += 6) R(x, 16, 1, 14, '#2a4242');
  R(16, 30, 288, 2, '#1d1410');
  R(0, 0, 16, H, '#151820'); R(304, 0, 16, H, '#151820'); R(15, 16, 1, 160, '#24302f'); R(304, 16, 1, 160, '#24302f');
  R(0, 176, W, 16, '#151820'); R(16, 176, 288, 2, '#2f4a4a');
  // ventana (abierta, con lluvia)
  R(38, 4, 52, 28, '#6b4a2b'); R(42, 7, 44, 23, '#0b1428');
  if (FX.flash > 0) R(42, 7, 44, 23, `rgba(200,220,255,${FX.flash * .7})`);
  ctx.fillStyle = 'rgba(120,150,210,.7)';
  for (let i = 0; i < 12; i++) { const x = 42 + ((i * 11 + t * 25) % 44), y = 7 + ((i * 17 + t * 160) % 21); ctx.fillRect(x | 0, y | 0, 1, 3); }
  R(42, 7, 6, 23, '#5a3d22'); R(80, 7, 6, 23, '#5a3d22');
  R(38, 30, 52, 3, '#9a958a');
  // charco
  R(52, 34, 22, 5, '#3b5a7a'); R(56, 33, 14, 1, '#3b5a7a'); R(58 + Math.sin(t * 2) * 4, 35, 4, 1, '#7fa2c8');
  // reloj
  ctx.fillStyle = '#4a3020'; ctx.beginPath(); ctx.arc(142, 19, 8, 0, 7); ctx.fill();
  ctx.fillStyle = '#ddd6c2'; ctx.beginPath(); ctx.arc(142, 19, 6, 0, 7); ctx.fill();
  R(142, 15, 1, 4, '#222'); R(142, 19, 4, 1, '#222'); R(139, 17, 3, 1, '#222');
  // cuadro
  R(100, 18, 18, 10, '#c9a227'); R(101, 19, 16, 8, '#3a5a4a');
  // colgador y puerta
  R(216, 177, 16, 6, '#6b4a2b'); R(219, 183, 1, 3, '#c9a227'); R(218, 185, 3, 2, '#c9a227'); R(228, 183, 1, 2, '#888');
  R(240, 176, 32, 16, '#e0c070'); R(240, 176, 4, 16, '#5b3a22'); R(268, 176, 4, 16, '#5b3a22');
}

function drawPlanta() { R(20, 44, 10, 8, '#7a4a2a'); R(19, 43, 12, 2, '#8a5a3a'); ctx.fillStyle = '#2f6b3a'; [[25, 38, 6], [21, 36, 4], [29, 36, 4], [25, 33, 4]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }); R(23, 35, 2, 2, '#4a9a5a'); }
function drawEstanteria() {
  R(176, 0, 64, 46, '#4a2f1c'); R(176, 40, 64, 6, '#6b4a2b');
  for (let s = 0; s < 3; s++) {
    const y = 4 + s * 12; R(178, y + 9, 60, 2, '#2a1a10');
    let x = 179; let i = s * 9;
    while (x < 236) { const w = 3 + Math.floor(rnd(i) * 3), h = 6 + Math.floor(rnd(i + 50) * 3); R(x, y + 9 - h, w, h, ['#7a2f2f', '#2f5a7a', '#6b5a2a', '#3a6b3a', '#5a3a6b', '#7a5a2f', '#2f6b6b'][i % 7]); x += w + 1; i++; }
  }
}
function drawCocina(t) {
  R(272, 32, 32, 48, '#6e675e'); R(274, 34, 28, 44, '#7d766b'); R(272, 78, 32, 2, '#4a443d');
  R(278, 40, 11, 12, '#1d1d22'); R(280, 42, 7, 3, '#0f0f12'); R(281, 43, 5, 1, (Math.floor(t * 2) % 2) ? '#5f5' : '#3a3');
  R(278, 60, 22, 13, '#9aa3a8'); R(280, 62, 18, 9, '#6d777c'); R(288, 58, 2, 4, '#ccc');
  R(274, 82, 28, 30, '#c8cdd0'); R(274, 96, 28, 1, '#8a9094'); R(298, 86, 2, 8, '#888'); R(298, 99, 2, 8, '#888'); R(274, 110, 28, 2, '#8a9094');
}
function drawEscritorio() {
  R(32, 92, 48, 22, '#6e4a2c'); R(32, 114, 48, 6, '#4a3020'); R(54, 115, 8, 3, '#c9a227');
  if (!S.flags.periodico) { R(37, 95, 15, 11, '#d8d3c4'); R(38, 96, 13, 2, '#333'); } else { R(38, 96, 10, 8, '#e8d77a'); R(52, 100, 12, 6, '#cfcabd'); }
  R(56, 94, 4, 5, '#2b2b33'); R(57, 92, 1, 2, '#3a5ac0');
  R(67, 93, 9, 4, '#2f6b3a'); R(71, 97, 1, 4, '#888');
  R(48, 121, 14, 10, '#3a2a20'); R(48, 121, 14, 2, '#4a3628');
}
function drawPapelera() { R(84, 108, 11, 12, '#4a4d55'); R(84, 108, 11, 2, '#6a6d75'); R(86, 107, 3, 2, '#ddd'); R(90, 106, 3, 3, '#cfc9b6'); }
function drawCuerpo() {
  R(118, 73, 10, 12, '#4a0b0b'); R(122, 71, 6, 4, '#4a0b0b'); R(124, 84, 5, 3, '#4a0b0b');
  R(86, 76, 3, 3, '#111'); R(86, 81, 3, 3, '#111');
  R(89, 76, 15, 3, '#2a3550'); R(89, 81, 15, 3, '#2a3550');
  R(104, 74, 12, 12, '#6e2b2b'); R(106, 72, 8, 2, '#6e2b2b'); R(113, 70, 3, 2, '#d8a880');
  R(100, 86, 8, 2, '#6e2b2b'); R(97, 86, 3, 2, '#d8a880');
  R(116, 76, 6, 7, '#d8a880'); R(119, 76, 3, 7, '#4a3a2a');
  R(112, 88, 3, 3, '#e8e8e8'); R(115, 89, 5, 2, '#3a2414');
}
function drawTrofeo() { R(126, 84, 6, 2, '#5a4a2a'); R(127, 80, 4, 4, '#c9a227'); R(126, 79, 6, 1, '#e0c050'); R(126, 86, 2, 1, '#7a0f0f'); }
function drawMesa() {
  R(144, 102, 48, 14, '#4f3624'); R(144, 114, 48, 3, '#3d2a1c');
  [[152, 106], [182, 107]].forEach(([x, y]) => { R(x, y, 5, 5, '#e8e8e8'); R(x + 1, y + 1, 3, 3, '#3a2414'); R(x + 5, y + 1, 2, 2, '#e8e8e8'); });
  R(166, 105, 7, 5, '#cfcabd');
}
function drawSofa() { R(136, 130, 64, 20, '#2e3d5c'); R(140, 130, 56, 12, '#3d5080'); R(136, 128, 6, 22, '#26334d'); R(194, 128, 6, 22, '#26334d'); R(167, 131, 1, 10, '#2e3d5c'); }
function drawLampara() { R(209, 146, 8, 2, '#333'); R(212, 128, 2, 18, '#777'); R(207, 122, 12, 7, '#d8c890'); R(208, 128, 10, 1, '#b8a870'); }
function drawRuiz(t) {
  const x = 256, y = 170;
  R(x - 5, y - 1, 10, 2, 'rgba(0,0,0,.35)');
  R(x - 3, y - 4, 2, 4, '#141a2a'); R(x + 1, y - 4, 2, 4, '#141a2a');
  R(x - 4, y - 11, 8, 8, '#24345a'); R(x - 4, y - 7, 8, 1, '#141a2a'); R(x - 5, y - 10, 1, 5, '#1e2c4c'); R(x + 4, y - 10, 1, 5, '#1e2c4c');
  R(x + 1, y - 10, 2, 2, '#c9a227');
  R(x - 3, y - 15, 6, 4, '#c99a74'); R(x - 2, y - 13, 1, 1, '#222'); R(x + 1, y - 13, 1, 1, '#222');
  R(x - 4, y - 17, 8, 2, '#141a2a'); R(x - 3, y - 18, 6, 1, '#1a2440'); R(x - 1, y - 17, 2, 1, '#c9a227');
}
function drawDetective() {
  const x = Math.round(P.x), y = Math.round(P.y), dir = P.dir;
  const step = P.moving ? Math.floor(P.anim * 8) % 2 : -1;
  R(x - 5, y - 1, 10, 2, 'rgba(0,0,0,.4)');
  const L = '#1d1d24';
  if (dir === 'l' || dir === 'r') { R(x - 2 + (step === 0 ? -1 : step === 1 ? 1 : 0), y - 4, 2, 4, L); R(x + (step === 0 ? 1 : step === 1 ? -1 : 0), y - 4, 2, 4, L); }
  else { R(x - 3, y - 4, 2, step === 0 ? 3 : 4, L); R(x + 1, y - 4, 2, step === 1 ? 3 : 4, L); }
  R(x - 4, y - 11, 8, 8, '#8a6a3e'); R(x - 4, y - 4, 8, 1, '#6e5230'); R(x - 4, y - 8, 8, 1, '#5a4226');
  if (dir === 'd') { R(x, y - 11, 1, 7, '#6e5230'); }
  const sw = step >= 0 ? (step ? 1 : -1) : 0;
  R(x - 5, y - 10 + (dir === 'l' || dir === 'r' ? 0 : sw), 1, 5, '#7a5c34'); R(x + 4, y - 10 - (dir === 'l' || dir === 'r' ? 0 : sw), 1, 5, '#7a5c34');
  R(x - 2, y - 11, 4, 1, '#c9b48a');
  R(x - 3, y - 15, 6, 4, '#e0b48a');
  if (dir === 'd') { R(x - 2, y - 13, 1, 1, '#222'); R(x + 1, y - 13, 1, 1, '#222'); }
  else if (dir === 'l') { R(x - 3, y - 13, 1, 1, '#222'); R(x + 1, y - 15, 2, 3, '#3a2a1a'); }
  else if (dir === 'r') { R(x + 2, y - 13, 1, 1, '#222'); R(x - 3, y - 15, 2, 3, '#3a2a1a'); }
  else R(x - 3, y - 15, 6, 3, '#3a2a1a');
  R(x - 5, y - 16, 10, 2, '#2b2420'); R(x - 3, y - 19, 6, 3, '#3a302a'); R(x - 3, y - 17, 6, 1, '#7a2f2f');
}

const DRAWABLES = [
  { y: 52, f: drawPlanta }, { y: 46, f: drawEstanteria }, { y: 112, f: drawCocina }, { y: 131, f: drawEscritorio },
  { y: 120, f: drawPapelera }, { y: 88, f: drawCuerpo }, { y: 87, f: drawTrofeo }, { y: 117, f: drawMesa },
  { y: 150, f: drawSofa }, { y: 148, f: drawLampara }, { y: 170, f: drawRuiz }, { y: () => P.y, f: drawDetective }
];

function drawLighting(t) {
  lc.globalCompositeOperation = 'source-over';
  lc.clearRect(0, 0, W, H);
  lc.fillStyle = 'rgba(4,6,18,0.6)'; lc.fillRect(0, 0, W, H);
  lc.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, a) => { const gr = lc.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); lc.fillStyle = gr; lc.fillRect(x - r, y - r, r * 2, r * 2); };
  hole(P.x, P.y - 8, 46, .85);
  hole(72, 98, 44, .9 + Math.sin(t * 9) * .02);
  hole(213, 126, 42, .85);
  hole(64, 34, 28, .5);
  hole(256, 182, 34, .8);
  hole(286, 48, 22, .5);
  ctx.drawImage(light, 0, 0);
  // reflejo cálido de lámparas
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(60,40,10,.12)'; ctx.beginPath(); ctx.arc(72, 98, 26, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(213, 128, 22, 0, 7); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  if (FX.flash > 0) { ctx.fillStyle = `rgba(190,210,255,${FX.flash * .25})`; ctx.fillRect(0, 0, W, H); }
}

function drawMarkers(t) {
  for (const o of OBJS) {
    if (!o.key || S.examined.has(o.id)) continue;
    const cx = Math.round(o.r[0] + o.r[2] / 2), top = Math.max(2, o.r[1] - 4 + Math.round(Math.sin(t * 4 + o.r[0]) * 1.5));
    ctx.fillStyle = 'rgba(255,215,106,.85)'; ctx.fillRect(cx, top - 3, 1, 3); ctx.fillRect(cx, top + 1, 1, 1);
  }
  const f = S.focus || S.hoverObj;
  if (f && !uiBlocked()) {
    const r = f.r; ctx.strokeStyle = (Math.floor(t * 4) % 2) ? '#ffd76a' : '#fff3c4'; ctx.lineWidth = 1;
    ctx.strokeRect(r[0] + .5, r[1] + .5, r[2] - 1, r[3] - 1);
  }
}

function updatePrompt() {
  const el = $('prompt'), f = S.focus;
  if (!f || uiBlocked()) { el.hidden = true; return; }
  const txt = S.selected ? `[E] Usar ${C.items[S.selected].name} con ${f.name}` : (f.id === 'ruiz' ? '[E] Hablar con Ruiz' : `[E] Examinar ${f.name}`);
  if (el.textContent !== txt) el.textContent = txt;
  const cx = (f.r[0] + f.r[2] / 2) / W * 100, top = f.r[1] / H * 100;
  el.style.left = Math.min(85, Math.max(15, cx)) + '%';
  if (top < 12) { el.style.top = ((f.r[1] + f.r[3]) / H * 100) + '%'; el.style.transform = 'translate(-50%, 15%)'; }
  else { el.style.top = top + '%'; el.style.transform = 'translate(-50%, -115%)'; }
  el.hidden = false;
}

function render(t) {
  drawRoomBase(t);
  DRAWABLES.map(d => ({ y: typeof d.y === 'function' ? d.y() : d.y, f: d.f })).sort((a, b) => a.y - b.y).forEach(d => d.f(t));
  drawLighting(t);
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
    P.dir = 'r';
    say(C.briefing, () => { S.flags.briefed = true; $('btn-nb').classList.add('pulse'); });
  });
};
$('btn-again').onclick = () => location.reload();

/* API de depuración (para pruebas automáticas) */
window.__G = { S, C, P, OBJS, interact: id => interact(OBJ(id)), openCloseup, useHot, CU, CU_DEFS, advance, combine, connect, startAccuse, answer, examineItem, clickSlot, closeModal, rubDone, startRub, hint, hintText, finish, AC, MUS, AU, renderBoard };
})();
