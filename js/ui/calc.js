// Strumenti di calcolo: bilanciamento e stechiometria, massa molare, soluzioni, gas ideali.
import { balance } from '../chem/balancer.js';
import { parseFormula, molarMass, percentComposition, prettyFormula, hillFormula } from '../chem/formula.js';
import { BY_SYMBOL } from '../chem/elements.js';
import { Solution, settings } from '../chem/solution.js';
import { REAGENTS } from '../chem/species.js';
import { h, $, fmt, sci } from './util.js';

let root;
const EXAMPLES = [
  'C3H8 + O2 -> CO2 + H2O',
  'Fe + O2 -> Fe2O3',
  'Al + HCl -> AlCl3 + H2',
  'C6H12O6 + O2 -> CO2 + H2O',
  'Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O',
  'KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O',
  'MnO4^- + Fe^2+ + H^+ -> Mn^2+ + Fe^3+ + H2O',
  'Cu + HNO3 -> Cu(NO3)2 + NO + H2O',
  'NH3 + O2 -> NO + H2O',
  'CuSO4*5H2O -> CuSO4 + H2O',
];

export function init(container) {
  root = container;
  root.innerHTML = '';
  const wrap = h('div', { class: 'calc-wrap' });
  wrap.append(balancerPanel(), molarPanel(), solutionPanel(), phPanel(), gasPanel());
  root.append(wrap);
  doBalance();
  doMolar();
  doSolution();
  doPH();
  doGas();
}

// ---------- Bilanciamento + stechiometria ----------
let lastBalance = null;
function balancerPanel() {
  return h('div', { class: 'panel', style: { gridColumn: '1 / -1' } },
    h('h3', {}, 'Bilanciamento delle equazioni e stechiometria'),
    h('div', { class: 'row' },
      h('input', { type: 'text', id: 'eq-in', value: EXAMPLES[0], style: { flex: 4 }, onkeydown: e => { if (e.key === 'Enter') doBalance(); } }),
      h('button', { class: 'btn primary', style: { flex: 'none' }, onclick: doBalance }, 'Bilancia')),
    h('div', { class: 'btn-row', style: { marginTop: '6px' } }, ...EXAMPLES.map(x => h('button', { class: 'btn small', onclick: () => { $('#eq-in', root).value = x; doBalance(); } }, x.split('->')[0].trim() + ' →'))),
    h('div', { class: 'hint', style: { marginTop: '6px' } }, 'Scrivi le formule separate da "+" e una freccia "->". Cariche con ^ (es. Fe^3+, MnO4^-), idrati con * (CuSO4*5H2O). Il bilanciamento è esatto: si risolve il sistema lineare di conservazione di ogni elemento e della carica.'),
    h('div', { id: 'eq-out' }),
    h('div', { id: 'stoich' }));
}

function eqHTML(b) {
  const side = arr => arr.map(x => `${x.coeff > 1 ? `<span class="coef">${x.coeff}</span>` : ''}${prettyFormula(x.formula)}`).join(' + ');
  return `${side(b.reactants)} → ${side(b.products)}`;
}

function doBalance() {
  const out = $('#eq-out', root), st = $('#stoich', root);
  try {
    const b = balance($('#eq-in', root).value);
    lastBalance = b;
    // verifica atomo per atomo
    const tally = side => { const t = {}; for (const x of side) for (const [el, n] of Object.entries(x.parsed.counts)) t[el] = (t[el] || 0) + n * x.coeff; return t; };
    const L = tally(b.reactants), R = tally(b.products);
    const qL = b.reactants.reduce((s, x) => s + x.coeff * x.parsed.charge, 0), qR = b.products.reduce((s, x) => s + x.coeff * x.parsed.charge, 0);
    out.innerHTML = `<div class="eq-result">${eqHTML(b)}</div>
      <div class="small muted">Verifica: ${b.elements.map(el => `${el} ${L[el]}=${R[el]}`).join(' · ')}${qL || qR ? ` · carica ${qL}=${qR}` : ''}</div>`;
    renderStoich(b);
  } catch (e) {
    out.innerHTML = `<div class="eq-result error-text">${e.message}</div>`;
    st.innerHTML = '';
  }
}

function renderStoich(b) {
  const st = $('#stoich', root);
  const all = [...b.reactants.map(x => ({ ...x, side: 'R' })), ...b.products.map(x => ({ ...x, side: 'P' }))];
  const hasCharges = all.some(x => x.parsed.charge !== 0 || !Object.keys(x.parsed.counts).length);
  if (hasCharges) { st.innerHTML = '<div class="hint" style="margin-top:8px">Per le equazioni ioniche la tabella stechiometrica non è disponibile.</div>'; return; }
  st.innerHTML = '';
  const table = h('table', { class: 'data', style: { marginTop: '10px' } });
  table.innerHTML = `<tr><th>Specie</th><th style="text-align:right">coeff.</th><th style="text-align:right">M (g/mol)</th><th style="text-align:right">massa disponibile (g)</th><th style="text-align:right">moli</th><th style="text-align:right">moli / coeff.</th><th style="text-align:right">consumate / prodotte (g)</th><th style="text-align:right">restano (g)</th></tr>`;
  all.forEach((x, k) => {
    const M = molarMass(x.parsed.counts);
    const tr = h('tr', {},
      h('td', { html: prettyFormula(x.formula) + (x.side === 'P' ? ' <span class="muted">(prodotto)</span>' : '') }),
      h('td', { class: 'num' }, x.coeff), h('td', { class: 'num' }, fmt(M, 3)),
      h('td', { class: 'num' }, x.side === 'R' ? h('input', { type: 'number', min: 0, step: 'any', 'data-k': k, style: { width: '90px', textAlign: 'right' }, placeholder: '—', oninput: () => computeStoich(all) }) : ''),
      h('td', { class: 'num', id: 'n' + k }), h('td', { class: 'num', id: 'r' + k }), h('td', { class: 'num', id: 'c' + k }), h('td', { class: 'num', id: 'l' + k }));
    table.append(tr);
  });
  st.append(table, h('div', { id: 'stoich-sum', class: 'small', style: { marginTop: '8px' } }),
    h('div', { class: 'hint' }, 'Inserisci le masse dei reagenti: il reagente limitante è quello con il rapporto moli/coefficiente più piccolo. Lascia vuoto un reagente per considerarlo in eccesso.'));
}

function computeStoich(all) {
  const masses = {};
  root.querySelectorAll('#stoich input[data-k]').forEach(inp => { const v = parseFloat(inp.value); if (v > 0) masses[+inp.dataset.k] = v; });
  let xi = Infinity, lim = null;
  all.forEach((x, k) => {
    const M = molarMass(x.parsed.counts);
    ['n', 'r', 'c', 'l'].forEach(p => { $('#' + p + k, root).textContent = ''; });
    if (x.side === 'R' && masses[k] != null) {
      const n = masses[k] / M;
      $('#n' + k, root).textContent = fmt(n, 4);
      $('#r' + k, root).textContent = fmt(n / x.coeff, 4);
      if (n / x.coeff < xi) { xi = n / x.coeff; lim = k; }
    }
  });
  const sum = $('#stoich-sum', root);
  if (lim == null) { sum.innerHTML = ''; return; }
  let mR = 0, mP = 0;
  all.forEach((x, k) => {
    const M = molarMass(x.parsed.counts);
    const n = xi * x.coeff;
    $('#c' + k, root).textContent = fmt(n * M, 3);
    if (x.side === 'R') { mR += n * M; if (masses[k] != null) $('#l' + k, root).textContent = fmt(masses[k] - n * M, 3); }
    else mP += n * M;
  });
  sum.innerHTML = `Reagente limitante: <b>${prettyFormula(all[lim].formula)}</b> · avanzamento ξ = ${fmt(xi, 4)} mol · massa dei reagenti consumati ${fmt(mR, 3)} g = massa dei prodotti ${fmt(mP, 3)} g (legge di Lavoisier)`;
}

// ---------- Massa molare ----------
function molarPanel() {
  return h('div', { class: 'panel' },
    h('h3', {}, 'Massa molare e composizione'),
    h('div', { class: 'row' },
      h('label', { class: 'field' }, 'Formula', h('input', { type: 'text', id: 'mm-f', value: 'CuSO4*5H2O', oninput: doMolar })),
      h('label', { class: 'field' }, 'Massa (g)', h('input', { type: 'number', id: 'mm-m', value: 10, step: 'any', oninput: doMolar }))),
    h('div', { id: 'mm-out' }));
}
function doMolar() {
  const out = $('#mm-out', root);
  try {
    const p = parseFormula($('#mm-f', root).value);
    const M = molarMass(p.counts);
    const m = parseFloat($('#mm-m', root).value);
    const comp = percentComposition(p.counts);
    const n = m / M;
    out.innerHTML = `<div class="eq-result">M(${hillFormula(p.counts)}) = <b>${fmt(M, 3)} g/mol</b></div>
      ${m > 0 ? `<div class="small">${fmt(m, 3)} g = <b>${fmt(n, 5)} mol</b> = ${sci(n * 6.02214076e23, 3)} unità formula (N<sub>A</sub> = 6,022·10<sup>23</sup> mol<sup>−1</sup>)</div>` : ''}
      <table class="data" style="margin-top:8px"><tr><th>Elemento</th><th style="text-align:right">atomi</th><th style="text-align:right">massa (g/mol)</th><th style="text-align:right">%</th></tr>
      ${comp.map(c => `<tr><td>${BY_SYMBOL[c.el].name}</td><td class="num">${c.n}</td><td class="num">${fmt(c.mass, 3)}</td><td class="num">${fmt(c.pct, 2)}</td></tr>`).join('')}</table>`;
  } catch (e) { out.innerHTML = `<div class="error-text small" style="margin-top:6px">${e.message}</div>`; }
}

// ---------- Soluzioni ----------
function solutionPanel() {
  return h('div', { class: 'panel' },
    h('h3', {}, 'Preparazione e diluizione di soluzioni'),
    h('div', { class: 'row' },
      h('label', { class: 'field' }, 'Soluto (formula)', h('input', { type: 'text', id: 'sp-f', value: 'NaCl', oninput: doSolution })),
      h('label', { class: 'field' }, 'Concentrazione (mol/L)', h('input', { type: 'number', id: 'sp-c', value: 0.1, step: 'any', oninput: doSolution })),
      h('label', { class: 'field' }, 'Volume (mL)', h('input', { type: 'number', id: 'sp-v', value: 250, step: 'any', oninput: doSolution }))),
    h('div', { id: 'sp-out', class: 'small' }),
    h('div', { class: 'hr' }),
    h('div', { class: 'small muted', style: { marginBottom: '6px' } }, 'Diluizione: C₁·V₁ = C₂·V₂'),
    h('div', { class: 'row' },
      h('label', { class: 'field' }, 'C₁ (M)', h('input', { type: 'number', id: 'dl-c1', value: 6, step: 'any', oninput: doSolution })),
      h('label', { class: 'field' }, 'C₂ (M)', h('input', { type: 'number', id: 'dl-c2', value: 0.1, step: 'any', oninput: doSolution })),
      h('label', { class: 'field' }, 'V₂ (mL)', h('input', { type: 'number', id: 'dl-v2', value: 500, step: 'any', oninput: doSolution }))),
    h('div', { id: 'dl-out', class: 'small' }));
}
function doSolution() {
  const out = $('#sp-out', root);
  try {
    const M = molarMass(parseFormula($('#sp-f', root).value).counts);
    const c = +$('#sp-c', root).value, V = +$('#sp-v', root).value;
    const m = c * V / 1000 * M;
    out.innerHTML = `Pesa <b>${fmt(m, 4)} g</b> di soluto (n = ${fmt(c * V / 1000, 5)} mol, M = ${fmt(M, 2)} g/mol), scioglili in poca acqua e porta a volume in un matraccio tarato da ${fmt(V, 0)} mL.`;
  } catch (e) { out.innerHTML = `<span class="error-text">${e.message}</span>`; }
  const c1 = +$('#dl-c1', root).value, c2 = +$('#dl-c2', root).value, v2 = +$('#dl-v2', root).value;
  const v1 = c2 * v2 / c1;
  $('#dl-out', root).innerHTML = c1 > 0 && c2 > 0 && c2 <= c1 ? `Preleva <b>${fmt(v1, 2)} mL</b> della soluzione madre e porta a ${fmt(v2, 0)} mL con acqua distillata. ${c1 >= 2 ? '<br>⚠ Con gli acidi concentrati: versa sempre l\'acido nell\'acqua, mai il contrario.' : ''}` : '<span class="error-text">C₂ deve essere minore di C₁</span>';
}

// ---------- pH ----------
function phPanel() {
  const sols = REAGENTS.filter(r => r.kind === 'solution');
  return h('div', { class: 'panel' },
    h('h3', {}, 'Calcolatore di pH (equilibri esatti)'),
    h('div', { class: 'row' },
      h('label', { class: 'field' }, 'Sostanza', h('select', { id: 'ph-s', onchange: doPH }, ...sols.map(r => h('option', { value: r.id, selected: r.id === 'CH3COOH' }, r.name)))),
      h('label', { class: 'field' }, 'C (mol/L)', h('input', { type: 'number', id: 'ph-c', value: 0.1, step: 'any', oninput: doPH })),
      h('label', { class: 'field' }, 'T (°C)', h('input', { type: 'number', id: 'ph-t', value: 25, step: 1, min: 0, max: 95, oninput: doPH }))),
    h('div', { id: 'ph-out', class: 'small' }));
}
function doPH() {
  const r = REAGENTS.find(x => x.id === $('#ph-s', root).value);
  const c = +$('#ph-c', root).value, T = +$('#ph-t', root).value;
  if (!(c > 0)) return;
  const run = act => {
    const keep = settings.activity; settings.activity = act;
    const s = new Solution(); s.addSolution(r, c, 1);
    s.T = T; s.dirty = true; s.lastI = 0; s.equilibrate(true);
    settings.activity = keep; return s;
  };
  const s = run(true), sid = run(false);
  const sum = s.summary();
  const Ii = s.result.I;
  $('#ph-out', root).innerHTML = `<div class="eq-result">pH = <b>${fmt(sum.pH, 3)}</b> &nbsp; <span class="muted small">pOH = ${fmt(s.result.pKw - sum.pH, 3)} · pK<sub>w</sub>(${fmt(T, 0)} °C) = ${fmt(s.result.pKw, 3)}</span></div>
    <div class="small">Soluzione ideale (γ = 1, come nei libri di testo): pH = <b>${fmt(sid.result.pH, 3)}</b> &nbsp;·&nbsp; differenza ${fmt(sum.pH - sid.result.pH, 3)}</div>
    <div class="small">Forza ionica I = ${fmt(Ii, 4)} mol/L · γ(±1) = ${fmt(s.result.gamma1, 3)} · γ(±2) = ${fmt(s.result.gamma2, 3)}${s.result.outOfRange ? ' · <span style="color:#f0b429">⚠ I &gt; 0,5: Davies solo indicativa</span>' : ''}</div>
    <table class="data"><tr><th>Specie</th><th style="text-align:right">mol/L</th><th style="text-align:right">γ</th></tr>
    <tr><td>H⁺</td><td class="num">${sci(sum.h)}</td><td class="num">${fmt(s.result.gamma1, 3)}</td></tr><tr><td>OH⁻</td><td class="num">${sci(sum.oh)}</td><td class="num">${fmt(s.result.gamma1, 3)}</td></tr>
    ${sum.species.map(x => `<tr><td>${x.name}</td><td class="num">${sci(x.c)}</td><td class="num">${fmt(x.gamma, 3)}</td></tr>`).join('')}</table>
    ${sum.solids.length ? `<div class="small">Precipita: ${sum.solids.map(x => prettyFormula(x.formula)).join(', ')}</div>` : ''}
    <div class="hint" style="margin-top:6px">Calcolo senza approssimazioni (nessuna "x trascurabile"): si risolve numericamente il bilancio di carica con tutte le costanti di equilibrio, scritte sulle attività (a = γ·c, equazione di Davies). Il pH "reale" è quello che misurerebbe un pH-metro; quello ideale è quello degli esercizi.</div>`;
}

// ---------- Gas ideali ----------
function gasPanel() {
  return h('div', { class: 'panel' },
    h('h3', {}, 'Gas ideali: PV = nRT'),
    h('div', { class: 'row' },
      h('label', { class: 'field' }, 'Calcola', h('select', { id: 'gs-x', onchange: doGas }, ...[['V', 'Volume V'], ['P', 'Pressione P'], ['n', 'Moli n'], ['T', 'Temperatura T']].map(([k, v]) => h('option', { value: k }, v))))),
    h('div', { class: 'row' },
      h('label', { class: 'field' }, 'P (atm)', h('input', { type: 'number', id: 'gs-P', value: 1, step: 'any', oninput: doGas })),
      h('label', { class: 'field' }, 'V (L)', h('input', { type: 'number', id: 'gs-V', value: 22.4, step: 'any', oninput: doGas })),
      h('label', { class: 'field' }, 'n (mol)', h('input', { type: 'number', id: 'gs-n', value: 1, step: 'any', oninput: doGas })),
      h('label', { class: 'field' }, 'T (°C)', h('input', { type: 'number', id: 'gs-T', value: 25, step: 'any', oninput: doGas }))),
    h('div', { id: 'gs-out', class: 'small' }));
}
function doGas() {
  const R = 0.082057366;
  const x = $('#gs-x', root).value;
  const P = +$('#gs-P', root).value, V = +$('#gs-V', root).value, n = +$('#gs-n', root).value, Tc = +$('#gs-T', root).value;
  const T = Tc + 273.15;
  let res;
  if (x === 'V') res = `V = nRT/P = <b>${fmt(n * R * T / P, 3)} L</b>`;
  if (x === 'P') res = `P = nRT/V = <b>${fmt(n * R * T / V, 4)} atm</b> = ${fmt(n * R * T / V * 101.325, 2)} kPa`;
  if (x === 'n') res = `n = PV/RT = <b>${fmt(P * V / (R * T), 5)} mol</b>`;
  if (x === 'T') { const t = P * V / (n * R); res = `T = PV/nR = <b>${fmt(t, 2)} K</b> = ${fmt(t - 273.15, 2)} °C`; }
  $('#gs-out', root).innerHTML = `<div class="eq-result">${res}</div><div class="hint">R = 0,082057 L·atm/(mol·K) = 8,3145 J/(mol·K). A 0 °C e 1 atm il volume molare è 22,414 L; a 25 °C e 1 atm è 24,465 L.</div>`;
}
