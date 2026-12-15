// Banco di lavoro: becher su piastra riscaldante/agitatore, reagenti, strumenti di misura e diario.
import { Solution, AMBIENT_T, settings } from '../chem/solution.js';
import { REAGENTS, METALS, SOLIDS, COMPONENTS, INDICATORS } from '../chem/species.js';
import { massOf, prettyFormula } from '../chem/formula.js';
import { h, $, toast, fmt, sci, rgb, gauss, timeStr } from './util.js';
import { EXPERIMENTS } from './experiments.js';

const CAPACITY_ML = 250;
const PX_PER_ML = 1.0;
const BOTTOM_Y = 428;

// Strumenti per prelevare liquidi: tolleranza tipica (classe A per le pipette)
const PIPETTES = [1, 2, 5, 10, 20, 25, 50].map(v => ({ v, tol: { 1: 0.006, 2: 0.006, 5: 0.01, 10: 0.02, 20: 0.03, 25: 0.03, 50: 0.05 }[v] }));

let sol, root, state, els;

export function init(container) {
  root = container;
  sol = new Solution();
  state = {
    selected: null, conc: null, instrument: 'pipette', pipette: 25, cylVolume: 50, drops: 3,
    balance: 0, balanceTarget: '', heaterW: 0, stirring: true, speed: 1, paused: false,
    simTime: 0, bubbles: [], showAnalysis: true, lastUi: 0, expId: null,
  };
  render();
  requestAnimationFrame(loop);
}

export function onShow() {}

function render() {
  root.innerHTML = '';
  const layout = h('div', { class: 'layout' });
  // --- colonna sinistra: scaffale + prelievo
  const left = h('div', { class: 'col' });
  const shelf = h('div', { class: 'panel grow', style: { minHeight: '340px' } },
    h('h3', {}, 'Scaffale dei reagenti'),
    h('input', { type: 'text', class: 'shelf-search', placeholder: 'Cerca (nome o formula)…', oninput: e => renderShelf(e.target.value) }),
    h('div', { id: 'shelf-list', style: { overflow: 'auto', flex: 1 } }));
  const take = h('div', { class: 'panel', id: 'take-panel' });
  left.append(shelf, take);

  // --- colonna centrale: banco
  const center = h('div', { class: 'col' });
  const controls = h('div', { class: 'panel' },
    h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '14px' } },
      h('div', { style: { flex: '2 1 220px' } },
        h('div', { class: 'small muted' }, 'Piastra riscaldante: ', h('b', { id: 'heater-lbl' }, '0 W')),
        h('input', { type: 'range', min: 0, max: 600, step: 10, value: 0, style: { width: '100%' }, oninput: e => { state.heaterW = +e.target.value; $('#heater-lbl').textContent = state.heaterW + ' W'; } })),
      h('div', { class: 'btn-row', style: { flex: '1 1 auto' } },
        h('button', { class: 'btn active', id: 'stir-btn', onclick: toggleStir }, 'Agitatore: ON'),
        ...[1, 10, 60].map(sp => h('button', { class: 'btn' + (sp === 1 ? ' active' : ''), 'data-speed': sp, onclick: () => setSpeed(sp) }, `×${sp}`)),
        h('button', { class: 'btn', id: 'pause-btn', onclick: togglePause }, '⏸ Pausa'),
        h('button', { class: 'btn danger', onclick: emptyBeaker }, 'Svuota becher'))));
  const stage = h('div', { class: 'stage', style: { flex: 1, minHeight: '420px' } });
  stage.innerHTML = beakerSVG();
  const readouts = h('div', { class: 'readouts' },
    readout('pH-metro', 'r-ph', ''), readout('Termometro', 'r-t', '°C'), readout('Volume (becher)', 'r-v', 'mL'));
  const readouts2 = h('div', { class: 'readouts' },
    readout('Tempo', 'r-time', ''), readout('Gas sviluppato', 'r-gas', 'mmol'), readout('Precipitato', 'r-pp', 'mg'));
  center.append(controls, stage, h('div', { class: 'panel' }, readouts, h('div', { style: { height: '8px' } }), readouts2));

  // --- colonna destra: esperimenti, diario, analisi
  const right = h('div', { class: 'col' });
  const exp = h('div', { class: 'panel' },
    h('h3', {}, 'Esperimenti guidati'),
    h('select', { style: { width: '100%' }, onchange: e => showExperiment(e.target.value) },
      h('option', { value: '' }, '— Laboratorio libero —'),
      ...EXPERIMENTS.map(x => h('option', { value: x.id }, x.title))),
    h('div', { id: 'exp-body', class: 'small', style: { marginTop: '8px' } }));
  const log = h('div', { class: 'panel grow', style: { minHeight: '220px' } },
    h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('h3', { style: { margin: 0, flex: 'none' } }, 'Diario di laboratorio'),
      h('button', { class: 'btn small', style: { flex: 'none' }, onclick: () => { $('#log').innerHTML = ''; } }, 'Pulisci')),
    h('div', { class: 'log', id: 'log', style: { marginTop: '8px' } }));
  const analysis = h('div', { class: 'panel' },
    h('div', { class: 'row', style: { justifyContent: 'space-between' } },
      h('h3', { style: { margin: 0, flex: 'none' } }, 'Composizione (vista del chimico)'),
      h('button', { class: 'btn small', style: { flex: 'none' }, onclick: e => { state.showAnalysis = !state.showAnalysis; e.target.textContent = state.showAnalysis ? 'Nascondi' : 'Mostra'; updateAnalysis(); } }, 'Nascondi')),
    h('label', { class: 'field', style: { marginTop: '8px' } }, 'Modello delle soluzioni',
      h('select', { id: 'act-model', onchange: e => { settings.activity = e.target.value === 'davies'; sol.dirty = true; sol.lastI = 0; sol.equilibrate(true); updateAnalysis(); } },
        h('option', { value: 'davies' }, 'Reale: coefficienti di attività (Davies)'),
        h('option', { value: 'ideal' }, 'Ideale: attività = concentrazione'))),
    h('div', { id: 'analysis', class: 'small', style: { marginTop: '8px' } }));
  right.append(exp, log, analysis);

  layout.append(left, center, right);
  root.append(layout);
  els = {
    liquid: $('#liquid', root), turb: $('#turbid', root), sediment: $('#sediment', root), surface: $('#surface', root),
    bubbles: $('#bubbles', root), metals: $('#metals', root), stir: $('#stirbar', root), glow: $('#glow', root),
    steam: $('#steam', root), solids: $('#solid-heap', root), level: $('#level-lbl', root),
  };
  renderShelf('');
  renderTake();
  addLog('add', 'Becher da 250 mL pulito e asciutto sulla piastra. Scegli un reagente dallo scaffale.');
  updateAnalysis();
}

function readout(label, id, unit) {
  return h('div', { class: 'readout' }, h('div', { class: 'lbl' }, label), h('div', { class: 'val', id }, '—'), h('div', { class: 'unit' }, unit));
}

// ---------- Scaffale ----------
function bottleColor(r) {
  if (r.kind === 'water') return '#cfe8ff';
  if (r.kind === 'metal') return METALS[r.metal].color;
  if (r.kind === 'indicator') return { phenolphthalein: '#f8f8f8', methylorange: '#ff7043', methylred: '#e53935', bromothymol: '#66bb6a', universal: '#7e57c2' }[r.ind];
  if (r.color) return r.color;
  if (r.comps?.Cu) return '#4f9de0';
  if (r.comps?.Fe3) return '#d89b2b';
  if (r.comps?.Ni) return '#6fcf73';
  if (r.comps?.Fe2) return '#c8e6c9';
  if (r.comps?.chromate) return '#f5d000';
  return r.kind === 'solid' ? '#e9e9e9' : '#d9ecf7';
}

function renderShelf(q) {
  const list = $('#shelf-list', root);
  list.innerHTML = '';
  const query = q.trim().toLowerCase();
  let cat = null;
  for (const r of REAGENTS) {
    if (query && !(r.name.toLowerCase().includes(query) || (r.formula || '').toLowerCase().includes(query))) continue;
    if (r.cat !== cat) { cat = r.cat; list.append(h('div', { class: 'shelf-cat' }, cat)); }
    list.append(h('div', { class: 'reagent' + (state.selected === r ? ' selected' : ''), onclick: () => selectReagent(r) },
      h('span', { class: 'bottle', style: { background: bottleColor(r) } }),
      h('span', { class: 'rname' }, r.name),
      r.formula ? h('span', { class: 'rformula', html: prettyFormula(r.formula) }) : null));
  }
}

function selectReagent(r) {
  state.selected = r;
  state.conc = r.conc ? r.conc[Math.min(1, r.conc.length - 1)] : null;
  state.balance = 0;
  if (r.kind === 'water') state.instrument = 'cylinder';
  else if (r.kind === 'solution' && state.instrument === 'balance') state.instrument = 'pipette';
  renderShelf($('.shelf-search', root).value);
  renderTake();
}

// ---------- Prelievo / misura ----------
function renderTake() {
  const p = $('#take-panel', root);
  p.innerHTML = '';
  const r = state.selected;
  p.append(h('h3', {}, 'Prelievo e misura'));
  if (!r) { p.append(h('div', { class: 'hint' }, 'Seleziona un reagente dallo scaffale per prelevarlo con lo strumento adatto: pipetta tarata, cilindro graduato, contagocce o bilancia analitica.')); return; }
  p.append(h('div', { style: { fontWeight: 600 } }, r.name, ' ', r.formula ? h('span', { class: 'muted', html: '(' + prettyFormula(r.formula) + ')' }) : ''));
  if (r.formula && r.kind !== 'water') p.append(h('div', { class: 'small muted' }, `Massa molare: ${fmt(massOf(r.formula), 2)} g/mol`));
  if (r.hazard) p.append(h('div', { class: 'hazard' }, '⚠ ' + r.hazard));
  p.append(h('div', { class: 'hr' }));

  if (r.kind === 'solution' || r.kind === 'water') {
    if (r.kind === 'solution') {
      p.append(h('label', { class: 'field' }, 'Concentrazione',
        h('select', { onchange: e => { state.conc = +e.target.value; } }, ...r.conc.map(c => h('option', { value: c, selected: c === state.conc }, r.concLabel?.[c] || `${fmt(c, c < 0.1 ? 3 : c < 1 ? 2 : 1)} mol/L`)))));
    }
    p.append(h('div', { class: 'btn-row', style: { marginBottom: '8px' } },
      ...[['pipette', 'Pipetta tarata'], ['cylinder', 'Cilindro graduato'], ['dropper', 'Contagocce']].map(([k, n]) =>
        h('button', { class: 'btn small' + (state.instrument === k ? ' active' : ''), onclick: () => { state.instrument = k; renderTake(); } }, n))));
    const m = h('div', { class: 'measure' });
    if (state.instrument === 'pipette') {
      m.append(h('label', { class: 'field' }, 'Pipetta tarata (classe A)',
        h('select', { onchange: e => { state.pipette = +e.target.value; renderTake(); } }, ...PIPETTES.map(x => h('option', { value: x.v, selected: x.v === state.pipette }, `${x.v} mL  (± ${fmt(x.tol, 3)} mL)`)))),
        h('div', { class: 'hint' }, 'La pipetta tarata eroga un volume fisso con grande precisione. Si usa per prelevare volumi esatti di analiti e soluzioni standard.'));
    } else if (state.instrument === 'cylinder') {
      m.append(h('label', { class: 'field' }, 'Volume da misurare (mL)',
        h('input', { type: 'number', min: 1, max: 250, step: 1, value: state.cylVolume, oninput: e => { state.cylVolume = +e.target.value; } })),
        h('div', { class: 'hint' }, 'Il cilindro graduato è comodo ma poco preciso (≈ ±1%): va bene per l\'acqua e i reagenti in eccesso, non per le analisi quantitative.'));
    } else {
      m.append(h('label', { class: 'field' }, 'Numero di gocce (1 goccia ≈ 0,05 mL)',
        h('input', { type: 'number', min: 1, max: 100, step: 1, value: state.drops, oninput: e => { state.drops = +e.target.value; } })));
    }
    m.append(h('button', { class: 'btn primary', style: { width: '100%', marginTop: '6px' }, onclick: pourLiquid }, 'Versa nel becher'));
    p.append(m);
  } else if (r.kind === 'solid' || r.kind === 'metal') {
    const m = h('div', { class: 'measure' },
      h('div', { class: 'small muted', style: { marginBottom: '4px' } }, 'Bilancia analitica (risoluzione 0,1 mg)'),
      h('div', { class: 'balance-display', id: 'balance' }, fmt(state.balance, 4) + ' g'),
      h('div', { class: 'btn-row', style: { margin: '8px 0' } },
        h('button', { class: 'btn small', onclick: () => spatula(0.05) }, '+ punta di spatola'),
        h('button', { class: 'btn small', onclick: () => spatula(0.5) }, '+ spatola'),
        h('button', { class: 'btn small', onclick: () => spatula(2) }, '+ cucchiaio'),
        h('button', { class: 'btn small', onclick: () => { state.balance = 0; updateBalance(); } }, 'Tara / svuota')),
      h('div', { class: 'row' },
        h('input', { type: 'number', min: 0.001, step: 0.001, placeholder: 'Massa esatta (g)', value: state.balanceTarget, oninput: e => { state.balanceTarget = e.target.value; } }),
        h('button', { class: 'btn small', style: { flex: 'none' }, onclick: () => { const v = parseFloat(state.balanceTarget); if (v > 0) { state.balance = Math.round(v * 1e4) / 1e4; updateBalance(); } } }, 'Pesa')),
      h('div', { class: 'small muted', id: 'balance-mol', style: { marginTop: '6px' } }),
      h('button', { class: 'btn primary', style: { width: '100%', marginTop: '8px' }, onclick: transferSolid }, 'Trasferisci nel becher'));
    p.append(m);
    updateBalance();
  } else if (r.kind === 'indicator') {
    const ind = INDICATORS[r.ind];
    p.append(h('div', { class: 'small' }, `Viraggio: ${ind.colors}`), h('div', { class: 'small muted' }, `Intervallo: pH ${fmt(ind.range[0], 1)} – ${fmt(ind.range[1], 1)}`),
      h('label', { class: 'field', style: { marginTop: '8px' } }, 'Gocce', h('input', { type: 'number', min: 1, max: 10, value: 3, id: 'ind-drops' })),
      h('button', { class: 'btn primary', style: { width: '100%' }, onclick: () => addIndicator(r, +$('#ind-drops', root).value || 3) }, 'Aggiungi con il contagocce'));
  }
}

function spatula(nominal) {
  // la quantità presa con la spatola non è mai esatta
  const amount = nominal * (0.6 + 0.8 * Math.random());
  state.balance = Math.round((state.balance + amount) * 1e4) / 1e4;
  updateBalance();
}

function updateBalance() {
  const d = $('#balance', root);
  if (!d) return;
  d.textContent = fmt(state.balance, 4) + ' g';
  const r = state.selected;
  const M = massOf(r.kind === 'metal' ? METALS[r.metal].symbol : r.formula);
  $('#balance-mol', root).innerHTML = state.balance > 0 ? `n = m / M = ${fmt(state.balance, 4)} g / ${fmt(M, 2)} g/mol = <b>${fmt(state.balance / M * 1000, 3)} mmol</b>` : '';
}

function currentVolumeML() { return sol.V * 1000; }

function pourLiquid() {
  const r = state.selected;
  let mL, desc;
  if (state.instrument === 'pipette') {
    const p = PIPETTES.find(x => x.v === state.pipette);
    mL = p.v + gauss(p.tol / 2.5);
    desc = `pipetta tarata da ${p.v} mL`;
  } else if (state.instrument === 'cylinder') {
    const v = state.cylVolume;
    if (!(v > 0)) return toast('Indica un volume valido', 'error');
    mL = v * (1 + gauss(0.004)) + gauss(0.1);
    desc = 'cilindro graduato';
  } else {
    const n = Math.max(1, Math.round(state.drops));
    mL = n * 0.05 * (1 + gauss(0.05));
    desc = `${n} gocce`;
  }
  mL = Math.max(0.01, mL);
  if (currentVolumeML() + mL > CAPACITY_ML) return toast('Il becher traboccherebbe! Svuotalo o usa meno liquido.', 'error');
  const T0 = sol.T;
  const res = r.kind === 'water' ? sol.addWater(mL / 1000) : sol.addSolution(r, state.conc, mL / 1000);
  const shown = state.instrument === 'pipette' ? `${fmt(state.pipette, 2)} mL` : state.instrument === 'cylinder' ? `${fmt(Math.round(mL), 0)} mL` : `${fmt(mL, 2)} mL`;
  addLog('add', `Aggiunti ${shown} di ${r.kind === 'water' ? 'acqua distillata' : `${r.name} ${fmt(state.conc, state.conc < 0.1 ? 3 : 2)} M`} (${desc})` +
    (r.kind === 'solution' ? ` → ${fmt(state.conc * mL, 3)} mmol` : ''));
  afterAddition(res, T0);
}

function transferSolid() {
  const r = state.selected;
  const m = state.balance;
  if (!(m > 0)) return toast('Prima pesa il solido sulla bilancia', 'error');
  const T0 = sol.T;
  if (r.kind === 'metal') {
    sol.addMetal(r.metal, m);
    drainEvents();
  } else {
    const res = sol.addSolid(r, m);
    addLog('add', `Aggiunti ${fmt(m, 4)} g di ${r.name} (${fmt(res.n * 1000, 3)} mmol)` + (sol.V <= 0 ? ' nel becher asciutto: si scioglierà quando aggiungerai acqua.' : ''));
    afterAddition(res, T0);
  }
  state.balance = 0;
  updateBalance();
}

function addIndicator(r, drops) {
  if (sol.V <= 0) return toast('Prima metti del liquido nel becher', 'error');
  sol.addIndicator(r.ind, drops);
  addLog('add', `Aggiunte ${drops} gocce di ${r.name}`);
}

function afterAddition(res, T0) {
  drainEvents();
  if (res && Math.abs(sol.T - T0) >= 0.3 && sol.V > 0) {
    const up = sol.T > T0;
    addLog(up ? 'heat' : 'cold', `La temperatura ${up ? 'sale' : 'scende'} da ${fmt(T0, 1)} a ${fmt(sol.T, 1)} °C (${up ? 'processo esotermico' : 'processo endotermico'}; q ≈ ${fmt(Math.abs(res.q), 2)} kJ)`);
  }
  updateAnalysis();
}

function drainEvents() {
  while (sol.events.length) {
    const e = sol.events.shift();
    addLog(e.type, e.text, e.eq);
  }
}

function emptyBeaker() {
  sol = new Solution();
  state.bubbles = [];
  addLog('add', 'Becher svuotato nel contenitore dei rifiuti, lavato e asciugato.');
  updateAnalysis();
}

function toggleStir(e) {
  state.stirring = !state.stirring;
  e.target.textContent = 'Agitatore: ' + (state.stirring ? 'ON' : 'OFF');
  e.target.classList.toggle('active', state.stirring);
}
function setSpeed(sp) {
  state.speed = sp;
  root.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('active', +b.dataset.speed === sp));
}
function togglePause(e) {
  state.paused = !state.paused;
  e.target.textContent = state.paused ? '▶ Riprendi' : '⏸ Pausa';
}

function addLog(type, text, eq) {
  const log = $('#log', root);
  if (!log) return;
  const e = h('div', { class: 'entry ' + type }, h('div', { class: 't' }, timeStr(state.simTime)), h('div', {}, text), eq ? h('div', { class: 'eq' }, eq) : null);
  log.append(e);
  log.scrollTop = log.scrollHeight;
}

function showExperiment(id) {
  const box = $('#exp-body', root);
  box.innerHTML = '';
  const x = EXPERIMENTS.find(e => e.id === id);
  if (!x) return;
  box.append(h('div', { style: { marginBottom: '6px' } }, h('b', {}, 'Obiettivo: '), x.goal),
    h('ol', { style: { paddingLeft: '18px', margin: '6px 0' } }, ...x.steps.map(s => h('li', { style: { marginBottom: '3px' } }, s))),
    h('details', {}, h('summary', { style: { cursor: 'pointer', color: 'var(--accent)' } }, 'Spiegazione teorica'), h('p', { class: 'hint' }, x.theory)));
}

// ---------- Analisi ----------
function updateAnalysis() {
  const box = $('#analysis', root);
  if (!box) return;
  if (!state.showAnalysis) { box.innerHTML = '<span class="muted">Nascosta: prova a dedurre la composizione dalle osservazioni!</span>'; return; }
  const s = sol.summary();
  if (sol.V <= 0 && !s.metals.length && !s.solids.length) { box.innerHTML = '<span class="muted">Becher vuoto.</span>'; return; }
  let html = '';
  if (s.pH != null) {
    html += `<div>pH calcolato: <b>${fmt(s.pH, 3)}</b> &nbsp; [H⁺] = ${sci(s.h)} M &nbsp; [OH⁻] = ${sci(s.oh)} M</div>`;
    if (s.activity) {
      html += `<div>Forza ionica I = <b>${fmt(s.I, 4)}</b> mol/L &nbsp; γ(z=±1) = ${fmt(s.gamma1, 3)} &nbsp; a(H⁺) = ${sci(s.h * s.gamma1)}</div>`;
      if (s.outOfRange) html += `<div class="warn" style="color:var(--warn,#f0b429)">⚠ I &gt; 0,5 mol/L: l'equazione di Davies è fuori dal suo campo di validità, i valori sono solo indicativi (servirebbe il modello di Pitzer).</div>`;
    }
  }
  if (s.species.length) {
    html += `<table class="data" style="margin-top:6px"><tr><th>Specie in soluzione</th><th style="text-align:right">mol/L</th>${s.activity ? '<th style="text-align:right">γ</th>' : ''}</tr>`;
    for (const sp of s.species.slice(0, 14)) html += `<tr><td>${sp.name}</td><td class="num">${sci(sp.c)}</td>${s.activity ? `<td class="num">${fmt(sp.gamma, 3)}</td>` : ''}</tr>`;
    html += '</table>';
  }
  if (s.solids.length) {
    html += '<div style="margin-top:6px"><b>Precipitati</b></div>';
    for (const x of s.solids) html += `<div>${prettyFormula(x.formula)} — ${fmt(x.mass * 1000, 1)} mg (${x.desc}) · K<sub>sp</sub> = ${sci(x.ksp)}</div>`;
  }
  if (s.metals.length) {
    html += '<div style="margin-top:6px"><b>Metalli</b></div>';
    for (const m of s.metals) html += `<div>${m.symbol}: ${fmt(m.mass, 4)} g</div>`;
  }
  const g = sol.gasOut;
  const GAS = { H2: 'H₂', CO2: 'CO₂', NO: 'NO', NO2: 'NO₂ (bruno, tossico)', SO2: 'SO₂ (pungente, tossico)' };
  const gl = Object.entries(GAS).filter(([k]) => g[k] > 1e-7).map(([k, n]) => `${n} ${fmt(g[k] * 1000, 2)} mmol (≈ ${fmt(g[k] * 24465, 1)} mL a 25 °C, 1 atm)`);
  if (gl.length) html += `<div style="margin-top:6px"><b>Gas liberati</b>: ${gl.join(' · ')}</div>`;
  if (sol.Tb > 100.5) html += `<div style="margin-top:6px">Temperatura di ebollizione della soluzione: <b>${fmt(sol.Tb, 0)} °C</b> (l'acido concentrato innalza il punto di ebollizione)</div>`;
  if (s.complexes?.length) html += `<div style="margin-top:6px"><b>Ioni complessi</b>: ${s.complexes.map(x => x.name.split(' (')[0]).join(', ')}</div>`;
  html += s.activity
    ? `<div class="hint" style="margin-top:8px">Modello: equilibri esatti (bilancio di carica, K<sub>a</sub>, K<sub>w</sub>(T), K<sub>sp</sub>) scritti sulle attività a = γ·c. γ dall'equazione di Davies: log γ = −A z² (√I/(1+√I) − 0,3·I). Il pH è −log a(H⁺), ciò che misura un pH-metro.</div>`
    : `<div class="hint" style="margin-top:8px">Modello: equilibri esatti (bilancio di carica, K<sub>a</sub>, K<sub>w</sub>(T), K<sub>sp</sub>) in soluzione ideale (attività = concentrazioni), come negli esercizi dei libri di testo.</div>`;
  box.innerHTML = html;
}

// ---------- Disegno ----------
function beakerSVG() {
  let ticks = '';
  for (let v = 25; v <= 250; v += 25) {
    const y = BOTTOM_Y - v * PX_PER_ML;
    const major = v % 50 === 0;
    ticks += `<line x1="208" x2="${major ? 232 : 222}" y1="${y}" y2="${y}" stroke="#cfe3f3" stroke-opacity=".7" stroke-width="1.3"/>`;
    if (major) ticks += `<text x="236" y="${y + 4}" text-anchor="start" font-size="11" fill="#cfe3f3" fill-opacity=".8">${v}</text>`;
  }
  return `
<svg viewBox="0 0 600 520" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="position:absolute;inset:0">
  <defs>
    <clipPath id="beaker-inner"><path d="M204 150 L204 418 Q204 428 214 428 L386 428 Q396 428 396 418 L396 150 Z"/></clipPath>
    <linearGradient id="glass" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".15" stop-color="#fff" stop-opacity=".05"/><stop offset=".85" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#fff" stop-opacity=".16"/></linearGradient>
    <linearGradient id="plate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7dde3"/><stop offset="1" stop-color="#8f9aa5"/></linearGradient>
    <radialGradient id="glowg"><stop offset="0" stop-color="#ff5722" stop-opacity=".9"/><stop offset="1" stop-color="#ff5722" stop-opacity="0"/></radialGradient>
  </defs>
  <!-- piastra riscaldante / agitatore -->
  <rect x="140" y="440" width="320" height="56" rx="8" fill="#3a4653"/>
  <rect x="150" y="432" width="300" height="12" rx="3" fill="url(#plate)"/>
  <ellipse id="glow" cx="300" cy="438" rx="150" ry="10" fill="url(#glowg)" opacity="0"/>
  <circle cx="190" cy="470" r="11" fill="#1e252c" stroke="#5d6b78"/><line x1="190" y1="470" x2="190" y2="461" stroke="#ffb74d" stroke-width="2"/>
  <circle cx="410" cy="470" r="11" fill="#1e252c" stroke="#5d6b78"/><line x1="410" y1="470" x2="417" y2="463" stroke="#4fc3f7" stroke-width="2"/>
  <text x="190" y="492" font-size="9" fill="#9fb0c0" text-anchor="middle">CALORE</text>
  <text x="410" y="492" font-size="9" fill="#9fb0c0" text-anchor="middle">AGITAZIONE</text>
  <!-- vapore -->
  <g id="steam" opacity="0" fill="none" stroke="#e6f2ff" stroke-width="6" stroke-linecap="round" stroke-opacity=".25">
    <path d="M260 140 q-12 -25 0 -50 t0 -50"/><path d="M300 140 q12 -25 0 -50 t0 -50"/><path d="M340 140 q-12 -25 0 -50 t0 -50"/>
  </g>
  <!-- fumi di NO₂ (bruno-rossastri) sopra il becher -->
  <defs><radialGradient id="fumeg"><stop offset="0" stop-color="#a0522d" stop-opacity=".75"/><stop offset="1" stop-color="#a0522d" stop-opacity="0"/></radialGradient></defs>
  <g id="fumes" opacity="0">
    <ellipse cx="270" cy="130" rx="70" ry="28" fill="url(#fumeg)"/><ellipse cx="330" cy="105" rx="80" ry="30" fill="url(#fumeg)"/><ellipse cx="300" cy="75" rx="90" ry="30" fill="url(#fumeg)"/>
  </g>
  <!-- contenuto -->
  <g clip-path="url(#beaker-inner)">
    <rect id="liquid" x="204" y="${BOTTOM_Y}" width="192" height="0" fill="#e8f2fa" fill-opacity=".85"/>
    <rect id="turbid" x="204" y="${BOTTOM_Y}" width="192" height="0" fill="#fff" opacity="0"/>
    <rect id="sediment" x="204" y="${BOTTOM_Y}" width="192" height="0" fill="#fff"/>
    <g id="solid-heap"></g>
    <g id="metals"></g>
    <g id="bubbles" fill="none" stroke="#ffffff" stroke-opacity=".8"></g>
    <rect id="stirbar" x="280" y="418" width="40" height="8" rx="4" fill="#f5f5f5" stroke="#999"/>
    <line id="surface" x1="204" x2="396" y1="${BOTTOM_Y}" y2="${BOTTOM_Y}" stroke="#fff" stroke-opacity="0" stroke-width="2"/>
  </g>
  <!-- sonde -->
  <g>
    <line x1="282" y1="70" x2="282" y2="404" stroke="#d0d7de" stroke-width="5" stroke-linecap="round" stroke-opacity=".9"/>
    <line id="thermo-col" x1="282" y1="300" x2="282" y2="404" stroke="#e53935" stroke-width="2"/>
    <circle cx="282" cy="406" r="5" fill="#e53935"/>
    <text x="272" y="64" font-size="11" fill="#9fb0c0" text-anchor="middle">termometro</text>
    <rect x="352" y="60" width="14" height="330" rx="6" fill="#30404f" stroke="#7f93a6"/>
    <ellipse cx="359" cy="398" rx="9" ry="12" fill="#c9e4f5" fill-opacity=".6" stroke="#7f93a6"/>
    <text x="372" y="54" font-size="11" fill="#9fb0c0" text-anchor="middle">elettrodo pH</text>
    <path d="M359 60 C 359 30, 470 30, 500 70" stroke="#222" stroke-width="3" fill="none"/>
    <rect x="470" y="70" width="90" height="56" rx="6" fill="#26323e" stroke="#5d6b78"/>
    <rect x="478" y="80" width="74" height="26" rx="3" fill="#0b1a10"/>
    <text id="meter-ph" x="515" y="99" font-size="16" fill="#8fe39a" text-anchor="middle" font-family="Consolas, monospace">--.--</text>
    <text x="515" y="119" font-size="9" fill="#9fb0c0" text-anchor="middle">pH-metro</text>
  </g>
  <!-- becher -->
  <path d="M196 148 Q204 150 204 158 L204 418 Q204 432 218 432 L382 432 Q396 432 396 418 L396 158 Q396 150 404 148" fill="url(#glass)" stroke="#d9ecf7" stroke-opacity=".75" stroke-width="3" stroke-linejoin="round"/>
  ${ticks}
  <text x="300" y="168" font-size="10" fill="#cfe3f3" fill-opacity=".6" text-anchor="middle">250 mL</text>
  <text id="level-lbl" x="300" y="512" font-size="11" fill="#9fb0c0" text-anchor="middle"></text>
</svg>`;
}

function drawBeaker(dtReal) {
  const V = sol.V * 1000;
  const hL = Math.min(CAPACITY_ML, V) * PX_PER_ML;
  const top = BOTTOM_Y - hL;
  const ap = sol.appearance();
  els.liquid.setAttribute('y', top); els.liquid.setAttribute('height', hL);
  els.liquid.setAttribute('fill', rgb(ap.color));
  els.surface.setAttribute('y1', top); els.surface.setAttribute('y2', top);
  els.surface.setAttribute('stroke-opacity', V > 0.5 ? 0.35 : 0);
  els.turb.setAttribute('y', top); els.turb.setAttribute('height', hL);
  els.turb.setAttribute('fill', rgb(ap.solidColor.map(Math.round)));
  els.turb.setAttribute('opacity', Math.min(0.92, ap.turbidity * 0.92));
  // sedimento sul fondo
  let settledVol = 0, sc = [0, 0, 0], wsum = 0;
  for (const [sid, n] of Object.entries(sol.settled)) {
    if (!(n > 0)) continue;
    const mass = n * massOf(SOLIDS[sid].formula);
    settledVol += mass;
    for (let k = 0; k < 3; k++) sc[k] += SOLIDS[sid].color[k] * mass;
    wsum += mass;
  }
  const sedH = wsum > 0 ? Math.min(30, 2 + Math.sqrt(settledVol) * 4) : 0;
  els.sediment.setAttribute('y', BOTTOM_Y - sedH); els.sediment.setAttribute('height', sedH);
  if (wsum > 0) els.sediment.setAttribute('fill', rgb(sc.map(v => Math.round(v / wsum))));
  // agitatore
  const t = performance.now() / 1000;
  const w = state.stirring ? 40 * Math.abs(Math.cos(t * 12)) + 6 : 40;
  els.stir.setAttribute('width', w); els.stir.setAttribute('x', 300 - w / 2);
  els.glow.setAttribute('opacity', Math.min(1, state.heaterW / 500));
  const tcol = $('#thermo-col', root);
  if (tcol) tcol.setAttribute('y1', 404 - Math.max(4, Math.min(320, (sol.V > 0 ? sol.T : AMBIENT_T) * 3)));
  els.steam.setAttribute('opacity', sol.boiling ? 0.9 : sol.T > 70 && V > 0 ? (sol.T - 70) / 60 : 0);
  els.level.textContent = V > 0 ? `≈ ${Math.round(V)} mL` : '';
  drawMetals();
  drawBubbles(dtReal, top);
}

function drawMetals() {
  const g = els.metals;
  const items = Object.entries(sol.metals).filter(([, n]) => n > 1e-7);
  let html = '';
  items.forEach(([mid, n], idx) => {
    const m = METALS[mid];
    const mass = n * massOf(m.symbol);
    const size = Math.max(2, Math.cbrt(mass) * 9);
    const cx = 250 + idx * 45;
    for (let k = 0; k < 5; k++) {
      const x = cx + (k - 2) * size * 0.9 + ((k * 37) % 7);
      html += mid === 'Mg' ? `<rect x="${x - size}" y="${BOTTOM_Y - 3}" width="${size * 1.6}" height="2.5" fill="${m.color}" transform="rotate(${k * 13 - 20} ${x} ${BOTTOM_Y - 2})"/>`
        : `<circle cx="${x}" cy="${BOTTOM_Y - size * 0.45}" r="${size * 0.5}" fill="${m.color}" stroke="#333" stroke-width=".5"/>`;
    }
  });
  g.innerHTML = html;
}

function drawBubbles(dt, top) {
  const gr = sol.gasRate;
  const rate = gr.H2 + gr.CO2 + gr.NO + gr.NO2 + gr.SO2; // mol/s (tempo simulato)
  // NO₂ è bruno; NO è incolore ma all'uscita dal liquido reagisce con l'ossigeno dell'aria e imbrunisce
  const brown = gr.NO2 + 0.7 * gr.NO;
  state.fume = (state.fume || 0) + (Math.min(1, brown * 6000) - (state.fume || 0)) * Math.min(1, dt * (brown > 0 ? 1.5 : 0.25));
  $('#fumes', root)?.setAttribute('opacity', state.paused ? state.fume : state.fume.toFixed(3));
  if (sol.V > 0 && rate > 0 && !state.paused) {
    const n = Math.min(12, rate * state.speed * 4000 * dt + Math.random());
    const metalX = Object.keys(sol.metals).length ? 250 : null;
    for (let i = 0; i < Math.floor(n); i++) state.bubbles.push({ x: (metalX ?? 215) + Math.random() * (metalX ? 90 : 170), y: BOTTOM_Y - 4, r: 1.2 + Math.random() * 3, v: 30 + Math.random() * 50 });
  }
  if (sol.boiling) for (let i = 0; i < 3; i++) state.bubbles.push({ x: 215 + Math.random() * 170, y: BOTTOM_Y - 4, r: 2 + Math.random() * 5, v: 60 + Math.random() * 80 });
  state.bubbles = state.bubbles.filter(b => (b.y -= b.v * dt, b.x += Math.sin(b.y / 9) * 0.3, b.y > top + 2)).slice(-200);
  els.bubbles.innerHTML = state.bubbles.map(b => `<circle cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="${b.r.toFixed(1)}"/>`).join('');
}

// ---------- Ciclo di simulazione ----------
let last = performance.now();
let uiAcc = 0;
function loop(now) {
  const dtReal = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (root.classList.contains('active') || true) {
    if (!state.paused) {
      let simDt = dtReal * state.speed;
      state.simTime += simDt;
      while (simDt > 1e-6) {
        const d = Math.min(simDt, 0.5);
        sol.step(d, { heaterW: state.heaterW, stirring: state.stirring, ambient: AMBIENT_T });
        simDt -= d;
      }
      if (sol.events.length) { drainEvents(); updateAnalysis(); }
    }
    if (root.classList.contains('active')) {
      drawBeaker(dtReal);
      uiAcc += dtReal;
      if (uiAcc > 0.25) { uiAcc = 0; updateReadouts(); }
    }
  }
  requestAnimationFrame(loop);
}

let analysisAcc = 0;
function updateReadouts() {
  const V = sol.V * 1000;
  const r = sol.result;
  const phv = r ? r.pH + gauss(0.004) : 0;
  const ph = V >= 15 && r ? (Math.abs(phv) < 0.005 ? 0 : phv).toFixed(2).replace('.', ',') : '--,--';
  $('#r-ph', root).textContent = V >= 15 ? ph : '—';
  $('#meter-ph', root).textContent = ph;
  $('#r-t', root).textContent = V > 2 ? fmt(sol.T + gauss(0.02), 1) : fmt(AMBIENT_T, 1);
  $('#r-v', root).textContent = V > 0 ? '≈ ' + fmt(V, 0) : '0';
  $('#r-time', root).textContent = timeStr(state.simTime);
  $('#r-gas', root).textContent = fmt(Object.values(sol.gasOut).reduce((a, b) => a + b, 0) * 1000, 2);
  let pp = 0;
  for (const sid of Object.keys(sol.solids)) pp += sol.solidMass(sid);
  $('#r-pp', root).textContent = fmt(pp * 1000, 1);
  analysisAcc++;
  if (analysisAcc % 4 === 0) updateAnalysis();
}
