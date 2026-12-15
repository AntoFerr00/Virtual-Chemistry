// Titolazione acido-base con buretta, beuta, indicatore e pH-metro; curva in tempo reale.
import { Solution, pHof } from '../chem/solution.js';
import { REAGENT_BY_ID, INDICATORS, COMPONENTS } from '../chem/species.js';
import { prettyFormula } from '../chem/formula.js';
import { h, $, toast, fmt, rgb, gauss } from './util.js';

// Analiti: componente titolabile, numero di equivalenti osservabili e titolante adatto
const ANALYTES = [
  { id: 'HCl', label: 'HCl (acido forte)', titrant: 'NaOH', eq: [1], note: 'Acido forte con base forte: salto di pH ampio, pH all\'equivalenza = 7.' },
  { id: 'CH3COOH', label: 'CH₃COOH (acido debole)', titrant: 'NaOH', eq: [1], note: 'Acido debole: zona tampone, a metà titolazione pH ≈ pKa = 4,76 (un po\' meno per la forza ionica); all\'equivalenza pH > 7 (idrolisi di CH₃COO⁻).' },
  { id: 'H3PO4', label: 'H₃PO₄ (acido triprotico)', titrant: 'NaOH', eq: [1, 2], note: 'Due salti visibili (pKa 2,15 e 7,20). Il terzo protone (pKa 12,35) non dà un salto apprezzabile in acqua.' },
  { id: 'citric', label: 'Acido citrico (triprotico)', titrant: 'NaOH', eq: [3], note: 'I tre pKa (3,13 – 4,76 – 6,40) sono troppo vicini: si osserva un solo salto, dopo 3 equivalenti di NaOH.' },
  { id: 'NH3', label: 'NH₃ (base debole)', titrant: 'HCl', eq: [1], note: 'Base debole con acido forte: all\'equivalenza pH < 7 (NH₄⁺ è un acido debole). Usa il rosso metile.' },
  { id: 'Na2CO3', label: 'Na₂CO₃ (base biprotica)', titrant: 'HCl', eq: [1, 2], note: 'Due equivalenze: CO₃²⁻ → HCO₃⁻ (fenolftaleina) e HCO₃⁻ → H₂CO₃ (metilarancio).' },
  { id: 'NaOH', label: 'NaOH (base forte)', titrant: 'HCl', eq: [1], note: 'Base forte con acido forte: curva speculare a quella di HCl.' },
];
const TITRANTS = { NaOH: REAGENT_BY_ID.NaOH, HCl: REAGENT_BY_ID.HCl };
const BURETTE_ML = 50;

let root, st;

export function init(container) {
  root = container;
  st = {
    analyte: ANALYTES[1], conc: 0.1, unknown: false, trueConc: 0.1, Va: 25, water: 50, indicator: 'phenolphthalein',
    cT: 0.1, sol: null, Vb: 0, points: [], flow: 0, showTheory: true, showDeriv: false, drop: 0, lastRec: -1, revealed: false,
  };
  render();
  prepare();
  requestAnimationFrame(loop);
}
export function onShow() { drawChart(); }

function render() {
  root.innerHTML = '';
  const layout = h('div', { class: 'layout', style: { gridTemplateColumns: '300px minmax(0,1fr) minmax(0,1.2fr)' } });
  const left = h('div', { class: 'col' },
    h('div', { class: 'panel' },
      h('h3', {}, 'Preparazione'),
      h('label', { class: 'field' }, 'Analita (nella beuta)', h('select', { id: 'ti-an', onchange: e => { st.analyte = ANALYTES.find(a => a.id === e.target.value); suggestIndicator(); } },
        ...ANALYTES.map(a => h('option', { value: a.id, selected: a === st.analyte }, a.label)))),
      h('div', { class: 'row' },
        h('label', { class: 'field' }, 'Concentrazione (M)', h('input', { type: 'number', id: 'ti-c', step: 0.01, min: 0.001, max: 1, value: st.conc })),
        h('label', { class: 'field' }, 'Pipetta (mL)', h('select', { id: 'ti-va' }, ...[10, 20, 25].map(v => h('option', { value: v, selected: v === st.Va }, v))))),
      h('label', { class: 'field', style: { flexDirection: 'row', alignItems: 'center', gap: '8px' } },
        h('input', { type: 'checkbox', id: 'ti-unk' }), 'Campione a concentrazione incognita (esercizio)'),
      h('div', { class: 'row' },
        h('label', { class: 'field' }, 'Acqua aggiunta (mL)', h('input', { type: 'number', id: 'ti-w', step: 5, min: 0, max: 150, value: st.water })),
        h('label', { class: 'field' }, 'Titolante (M)', h('select', { id: 'ti-ct' }, ...[0.05, 0.1, 0.2].map(c => h('option', { value: c, selected: c === st.cT }, fmt(c, 2)))))),
      h('label', { class: 'field' }, 'Indicatore', h('select', { id: 'ti-ind' },
        h('option', { value: '' }, 'nessuno (solo pH-metro)'),
        ...Object.entries(INDICATORS).filter(([k]) => k !== 'universal').map(([k, v]) => h('option', { value: k, selected: k === st.indicator }, `${v.name} (${fmt(v.range[0], 1)}–${fmt(v.range[1], 1)})`)))),
      h('button', { class: 'btn primary', style: { width: '100%' }, onclick: prepare }, 'Prepara una nuova titolazione'),
      h('div', { class: 'hint', id: 'ti-note', style: { marginTop: '10px' } })),
    h('div', { class: 'panel', id: 'ti-unknown-panel' }));
  const center = h('div', { class: 'col' },
    h('div', { class: 'stage', style: { flex: 1, minHeight: '480px' }, html: rigSVG() }),
    h('div', { class: 'panel' },
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn', onclick: () => dispense(0.05) }, '1 goccia'),
        h('button', { class: 'btn', onclick: () => dispense(0.1) }, '+0,1 mL'),
        h('button', { class: 'btn', onclick: () => dispense(0.5) }, '+0,5 mL'),
        h('button', { class: 'btn', onclick: () => dispense(1) }, '+1 mL'),
        h('button', { class: 'btn', onclick: () => dispense(5) }, '+5 mL'),
        h('button', { class: 'btn', id: 'flow-slow', onclick: () => setFlow(0.1) }, 'Rubinetto: lento'),
        h('button', { class: 'btn', id: 'flow-fast', onclick: () => setFlow(0.6) }, 'Rubinetto: veloce'),
        h('button', { class: 'btn', onclick: () => setFlow(0) }, 'Chiudi')),
      h('div', { class: 'readouts', style: { marginTop: '10px' } },
        h('div', { class: 'readout' }, h('div', { class: 'lbl' }, 'Lettura buretta'), h('div', { class: 'val', id: 'ti-vb' }, '0,00'), h('div', { class: 'unit' }, 'mL')),
        h('div', { class: 'readout' }, h('div', { class: 'lbl' }, 'pH-metro'), h('div', { class: 'val', id: 'ti-ph' }, '—'), h('div', { class: 'unit' }, '')),
        h('div', { class: 'readout' }, h('div', { class: 'lbl' }, 'Volume nella beuta'), h('div', { class: 'val', id: 'ti-vt' }, '—'), h('div', { class: 'unit' }, 'mL')))));
  const right = h('div', { class: 'col' },
    h('div', { class: 'panel grow', style: { minHeight: '360px' } },
      h('div', { class: 'row', style: { justifyContent: 'space-between' } },
        h('h3', { style: { margin: 0, flex: 'none' } }, 'Curva di titolazione'),
        h('div', { class: 'btn-row', style: { flex: 'none' } },
          h('button', { class: 'btn small active', id: 'b-theory', onclick: e => { st.showTheory = !st.showTheory; e.target.classList.toggle('active', st.showTheory); drawChart(); } }, 'Curva teorica'),
          h('button', { class: 'btn small', id: 'b-deriv', onclick: e => { st.showDeriv = !st.showDeriv; e.target.classList.toggle('active', st.showDeriv); drawChart(); } }, 'Derivata dpH/dV'))),
      h('div', { class: 'chart-wrap' }, h('canvas', { class: 'chart', id: 'ti-chart' }))),
    h('div', { class: 'panel', style: { maxHeight: '32vh', overflow: 'auto' } },
      h('h3', {}, 'Tabella delle misure'),
      h('table', { class: 'data', id: 'ti-table' })));
  layout.append(left, center, right);
  root.append(layout);
  new ResizeObserver(() => drawChart()).observe($('#ti-chart', root).parentElement);
}

function suggestIndicator() {
  const best = { HCl: 'phenolphthalein', CH3COOH: 'phenolphthalein', H3PO4: 'bromothymol', citric: 'phenolphthalein', NH3: 'methylred', Na2CO3: 'methylorange', NaOH: 'methylred' }[st.analyte.id];
  $('#ti-ind', root).value = best;
}

function prepare() {
  st.analyte = ANALYTES.find(a => a.id === $('#ti-an', root).value);
  st.conc = Math.max(0.001, +$('#ti-c', root).value || 0.1);
  st.Va = +$('#ti-va', root).value;
  st.water = Math.max(0, +$('#ti-w', root).value || 0);
  st.cT = +$('#ti-ct', root).value;
  st.indicator = $('#ti-ind', root).value;
  st.unknown = $('#ti-unk', root).checked;
  st.trueConc = st.unknown ? Math.round((0.04 + Math.random() * 0.12) * 10000) / 10000 : st.conc;
  st.revealed = false;
  // la pipetta tarata ha una piccola incertezza
  const Va = st.Va + gauss(0.01);
  const sol = new Solution();
  sol.addSolution(REAGENT_BY_ID[st.analyte.id], st.trueConc, Va / 1000);
  if (st.water > 0) sol.addWater(st.water / 1000);
  if (st.indicator) sol.addIndicator(st.indicator, 3);
  st.sol = sol; st.VaReal = Va;
  st.Vb = 0; st.points = []; st.flow = 0; st.lastRec = -1;
  record();
  const tit = TITRANTS[st.analyte.titrant];
  $('#ti-note', root).innerHTML = `<b>Titolante:</b> ${tit.name} ${fmt(st.cT, 2)} M nella buretta.<br>${st.analyte.note}` +
    (st.unknown ? '' : `<br><b>Volume/i di equivalenza attesi:</b> ${eqVolumes().map(v => fmt(v, 2) + ' mL').join(', ')}`);
  renderUnknown();
  updateRig(); drawChart(); updateTable();
}

function renderUnknown() {
  const p = $('#ti-unknown-panel', root);
  p.innerHTML = '';
  if (!st.unknown) { p.style.display = 'none'; return; }
  p.style.display = '';
  p.append(h('h3', {}, 'Esercizio: determina la concentrazione'),
    h('div', { class: 'hint' }, `Hai prelevato ${st.Va} mL di analita. Individua il volume di equivalenza dal viraggio o dalla curva, poi calcola: C = (C_titolante · V_eq · n_staz) / V_analita.`),
    h('div', { class: 'row', style: { marginTop: '8px' } },
      h('input', { type: 'number', id: 'ti-guess', step: 0.0001, placeholder: 'C stimata (mol/L)' }),
      h('button', { class: 'btn primary', style: { flex: 'none' }, onclick: checkGuess }, 'Verifica')),
    h('div', { id: 'ti-result', class: 'small', style: { marginTop: '6px' } }));
}

function checkGuess() {
  const g = parseFloat($('#ti-guess', root).value);
  if (!(g > 0)) return toast('Inserisci una concentrazione', 'error');
  const err = (g - st.trueConc) / st.trueConc * 100;
  const verdict = Math.abs(err) < 1 ? '🎯 Ottimo! Errore entro l\'1%.' : Math.abs(err) < 3 ? '👍 Buono, errore inferiore al 3%.' : Math.abs(err) < 10 ? 'Si può migliorare: rivedi il volume di equivalenza.' : 'Errore grande: controlla la stechiometria della reazione.';
  $('#ti-result', root).innerHTML = `Valore vero: <b>${fmt(st.trueConc, 4)} M</b> — errore ${fmt(err, 2)}%<br>${verdict}`;
  st.revealed = true;
  drawChart();
}

function eqVolumes(conc = st.trueConc) {
  const nA = conc * st.Va / 1000;
  return st.analyte.eq.map(k => k * nA / st.cT * 1000);
}

function setFlow(rate) {
  st.flow = rate;
  $('#flow-slow', root).classList.toggle('active', rate > 0 && rate < 0.5);
  $('#flow-fast', root).classList.toggle('active', rate >= 0.5);
}

function dispense(mL) {
  if (!st.sol) return;
  const left = BURETTE_ML - st.Vb;
  if (left <= 0.0001) { setFlow(0); return toast('La buretta è vuota: ricomincia o riempila con "Prepara".', 'error'); }
  const v = Math.min(mL, left);
  st.sol.addSolution(TITRANTS[st.analyte.titrant], st.cT, v / 1000);
  st.sol.events.length = 0;
  st.Vb += v;
  st.drop = 1;
  if (mL >= 0.05 || st.Vb - st.lastRec >= 0.1 || st.flow === 0) record();
  updateRig();
}

function record() {
  const r = st.sol.result;
  st.points.push({ V: st.Vb, pH: r.pH + gauss(0.003) });
  st.lastRec = st.Vb;
  drawChart();
  updateTable();
}

function updateTable() {
  const t = $('#ti-table', root);
  if (!t) return;
  const rows = st.points.slice(-60).reverse();
  t.innerHTML = '<tr><th>V titolante (mL)</th><th style="text-align:right">pH</th><th style="text-align:right">ΔpH/ΔV</th></tr>' +
    rows.map((p, i) => {
      const prev = rows[i + 1];
      const d = prev && p.V - prev.V > 1e-6 ? (p.pH - prev.pH) / (p.V - prev.V) : null;
      return `<tr><td class="num" style="text-align:left">${fmt(p.V, 2)}</td><td class="num">${fmt(p.pH, 2)}</td><td class="num">${d == null ? '' : fmt(d, 2)}</td></tr>`;
    }).join('');
}

// ---------- Apparato ----------
const B_TOP = 50, B_BOT = 330; // 50 mL su 280 px
function rigSVG() {
  let ticks = '';
  for (let v = 0; v <= 50; v++) {
    const y = B_TOP + v * (B_BOT - B_TOP) / BURETTE_ML;
    const major = v % 5 === 0;
    ticks += `<line x1="${major ? 286 : 291}" x2="300" y1="${y}" y2="${y}" stroke="#d9ecf7" stroke-opacity=".8" stroke-width="${major ? 1.2 : .7}"/>`;
    if (major) ticks += `<text x="282" y="${y + 3.5}" font-size="9" fill="#cfe3f3" text-anchor="end">${v}</text>`;
  }
  return `<svg viewBox="0 0 500 540" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="position:absolute;inset:0">
    <rect x="80" y="20" width="10" height="500" fill="#59646f"/>
    <rect x="40" y="515" width="200" height="12" rx="3" fill="#59646f"/>
    <rect x="88" y="150" width="200" height="8" fill="#7c8894"/>
    <rect x="270" y="140" width="40" height="28" rx="4" fill="none" stroke="#7c8894" stroke-width="4"/>
    <!-- buretta -->
    <clipPath id="bur-clip"><rect x="286" y="${B_TOP - 30}" width="14" height="${B_BOT - B_TOP + 34}"/></clipPath>
    <rect id="bur-liq" x="286" y="${B_TOP}" width="14" height="${B_BOT - B_TOP}" fill="#cfe7fb" fill-opacity=".85" clip-path="url(#bur-clip)"/>
    <rect x="284" y="${B_TOP - 30}" width="18" height="${B_BOT - B_TOP + 34}" rx="3" fill="none" stroke="#d9ecf7" stroke-opacity=".8" stroke-width="2"/>
    ${ticks}
    <text x="293" y="${B_TOP - 36}" font-size="10" fill="#9fb0c0" text-anchor="middle">buretta 50 mL</text>
    <path d="M286 ${B_BOT + 4} L288 ${B_BOT + 22} L298 ${B_BOT + 22} L300 ${B_BOT + 4}" fill="#cfe7fb" fill-opacity=".6" stroke="#d9ecf7"/>
    <rect id="stopcock" x="276" y="${B_BOT + 22}" width="34" height="8" rx="3" fill="#1976d2"/>
    <path d="M290 ${B_BOT + 30} L292 ${B_BOT + 52} L294 ${B_BOT + 52} L296 ${B_BOT + 30}" fill="#cfe7fb" fill-opacity=".6" stroke="#d9ecf7"/>
    <circle id="drop" cx="293" cy="${B_BOT + 56}" r="2.6" fill="#cfe7fb" opacity="0"/>
    <!-- beuta -->
    <clipPath id="flask-clip"><path d="M280 400 L280 430 L222 505 Q216 515 228 515 L358 515 Q370 515 364 505 L306 430 L306 400 Z"/></clipPath>
    <rect id="flask-liq" x="200" y="460" width="200" height="60" fill="#e8f2fa" clip-path="url(#flask-clip)"/>
    <path d="M278 398 L278 430 L220 505 Q213 517 228 517 L358 517 Q373 517 366 505 L308 430 L308 398" fill="none" stroke="#d9ecf7" stroke-opacity=".85" stroke-width="2.5" stroke-linejoin="round"/>
    <text x="293" y="535" font-size="10" fill="#9fb0c0" text-anchor="middle">beuta</text>
    <!-- elettrodo -->
    <path d="M320 380 L304 492" stroke="#30404f" stroke-width="7" stroke-linecap="round"/>
    <path d="M320 380 C 340 340, 400 330, 420 300" stroke="#222" stroke-width="3" fill="none"/>
    <rect x="390" y="250" width="96" height="58" rx="6" fill="#26323e" stroke="#5d6b78"/>
    <rect x="398" y="260" width="80" height="28" rx="3" fill="#0b1a10"/>
    <text id="ti-meter" x="438" y="280" font-size="17" fill="#8fe39a" text-anchor="middle" font-family="Consolas, monospace">--.--</text>
    <text x="438" y="300" font-size="9" fill="#9fb0c0" text-anchor="middle">pH-metro</text>
  </svg>`;
}

function updateRig() {
  if (!st.sol) return;
  const lvl = B_TOP + st.Vb * (B_BOT - B_TOP) / BURETTE_ML;
  const bl = $('#bur-liq', root);
  bl.setAttribute('y', lvl); bl.setAttribute('height', Math.max(0, B_BOT + 4 - lvl));
  const V = st.sol.V * 1000;
  // la beuta da 250 mL: altezza approssimata
  const hL = Math.min(110, 12 + V * 0.5);
  const fl = $('#flask-liq', root);
  fl.setAttribute('y', 515 - hL); fl.setAttribute('height', hL);
  fl.setAttribute('fill', rgb(st.sol.appearance().color));
  const ph = st.sol.result.pH + gauss(0.003);
  const txt = ph.toFixed(2).replace('.', ',');
  $('#ti-meter', root).textContent = txt;
  $('#ti-ph', root).textContent = txt;
  // la buretta si legge al centesimo stimando tra due tacche da 0,1 mL
  $('#ti-vb', root).textContent = fmt(Math.round(st.Vb * 50) / 50, 2);
  $('#ti-vt', root).textContent = fmt(V, 1);
  $('#stopcock', root).setAttribute('transform', st.flow > 0 ? `rotate(90 293 ${B_BOT + 26})` : '');
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (st.flow > 0 && st.sol) dispense(st.flow * dt);
  if (st.drop > 0) {
    st.drop = Math.max(0, st.drop - dt * 4);
    const d = $('#drop', root);
    if (d) { d.setAttribute('opacity', st.drop); d.setAttribute('cy', B_BOT + 56 + (1 - st.drop) * 50); }
  }
  requestAnimationFrame(loop);
}

// ---------- Grafico ----------
function theoryCurve(Vmax) {
  const an = REAGENT_BY_ID[st.analyte.id], tit = TITRANTS[st.analyte.titrant];
  const nA = st.trueConc * (st.VaReal ?? st.Va) / 1000;
  const pts = [];
  const N = 400;
  for (let i = 0; i <= N; i++) {
    const Vb = Vmax * i / N;
    const comps = {};
    for (const [k, v] of Object.entries(an.comps)) comps[k] = (comps[k] || 0) + v * nA;
    for (const [k, v] of Object.entries(tit.comps)) comps[k] = (comps[k] || 0) + v * st.cT * Vb / 1000;
    pts.push({ V: Vb, pH: pHof(comps, ((st.VaReal ?? st.Va) + st.water + Vb) / 1000) });
  }
  return pts;
}

function drawChart() {
  const cv = $('#ti-chart', root);
  if (!cv || !st.sol) return;
  const box = cv.parentElement.getBoundingClientRect();
  if (box.width < 10) return;
  const dpr = window.devicePixelRatio || 1;
  cv.width = box.width * dpr; cv.height = box.height * dpr;
  cv.style.width = box.width + 'px'; cv.style.height = box.height + 'px';
  const g = cv.getContext('2d');
  g.scale(dpr, dpr);
  const W = box.width, H = box.height;
  const m = { l: 44, r: st.showDeriv ? 46 : 14, t: 12, b: 36 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const eqs = eqVolumes();
  const Vmax = Math.min(BURETTE_ML, Math.max(10, Math.ceil(Math.max(...eqs) * 1.6 / 5) * 5, Math.ceil((st.Vb + 1) / 5) * 5));
  const X = v => m.l + v / Vmax * pw, Y = p => m.t + (14 - p) / 14 * ph;
  g.clearRect(0, 0, W, H);
  g.font = '11px Segoe UI, sans-serif';
  // griglia
  g.strokeStyle = '#2a3b4e'; g.fillStyle = '#94a6b8'; g.lineWidth = 1;
  for (let p = 0; p <= 14; p += 2) { g.beginPath(); g.moveTo(m.l, Y(p)); g.lineTo(W - m.r, Y(p)); g.stroke(); g.fillText(p, m.l - 20, Y(p) + 4); }
  const step = Vmax <= 20 ? 2 : 5;
  for (let v = 0; v <= Vmax; v += step) { g.beginPath(); g.moveTo(X(v), m.t); g.lineTo(X(v), H - m.b); g.stroke(); g.fillText(v, X(v) - 6, H - m.b + 14); }
  g.fillText('V titolante (mL)', m.l + pw / 2 - 40, H - 6);
  g.save(); g.translate(12, m.t + ph / 2 + 10); g.rotate(-Math.PI / 2); g.fillText('pH', 0, 0); g.restore();
  // intervallo di viraggio
  if (st.indicator) {
    const ind = INDICATORS[st.indicator];
    g.fillStyle = 'rgba(255, 183, 77, 0.10)';
    g.fillRect(m.l, Y(ind.range[1]), pw, Y(ind.range[0]) - Y(ind.range[1]));
    g.fillStyle = '#ffb74d'; g.fillText(`viraggio ${ind.name.toLowerCase()}`, W - m.r - 150, Y(ind.range[1]) - 3);
  }
  const showAnswers = !st.unknown || st.revealed;
  // equivalenze
  if (showAnswers) {
    g.setLineDash([4, 4]); g.strokeStyle = '#81c784';
    for (const v of eqs) if (v <= Vmax) { g.beginPath(); g.moveTo(X(v), m.t); g.lineTo(X(v), H - m.b); g.stroke(); g.fillStyle = '#81c784'; g.fillText(`V_eq = ${fmt(v, 2)}`, X(v) + 4, m.t + 12); }
    g.setLineDash([]);
  }
  // curva teorica
  let theory = null;
  if (st.showTheory && showAnswers) {
    theory = theoryCurve(Vmax);
    g.strokeStyle = 'rgba(79,195,247,.55)'; g.lineWidth = 2;
    g.beginPath(); theory.forEach((p, i) => i ? g.lineTo(X(p.V), Y(p.pH)) : g.moveTo(X(p.V), Y(p.pH))); g.stroke();
  }
  // derivata
  if (st.showDeriv) {
    const src = theory && showAnswers ? theory : st.points;
    const d = [];
    for (let i = 1; i < src.length; i++) { const dv = src[i].V - src[i - 1].V; if (dv > 1e-6) d.push({ V: (src[i].V + src[i - 1].V) / 2, d: (src[i].pH - src[i - 1].pH) / dv }); }
    const dmax = Math.max(1, ...d.map(x => x.d));
    const Yd = x => m.t + ph - x / dmax * ph;
    g.strokeStyle = '#ce93d8'; g.lineWidth = 1.5;
    g.beginPath(); d.forEach((p, i) => i ? g.lineTo(X(p.V), Yd(p.d)) : g.moveTo(X(p.V), Yd(p.d))); g.stroke();
    g.fillStyle = '#ce93d8'; g.fillText('dpH/dV', W - m.r + 4, m.t + 10); g.fillText(fmt(dmax, 0), W - m.r + 4, m.t + 24);
  }
  // punti sperimentali
  g.fillStyle = '#ffe082';
  for (const p of st.points) { g.beginPath(); g.arc(X(p.V), Y(p.pH), 2.6, 0, Math.PI * 2); g.fill(); }
}
