// Tavola periodica interattiva
import { ELEMENTS, CATEGORIES, BY_Z, configString, electronConfig, shells } from '../chem/elements.js';
import { h, $, fmt } from './util.js';

let root, mode = 'category', selected = 6;

const MODES = {
  category: 'Categoria',
  en: 'Elettronegatività',
  mass: 'Massa atomica',
  block: 'Blocco (s, p, d, f)',
  state: 'Stato a 25 °C',
};
const BLOCK_COL = { s: '#ff8a65', p: '#fff176', d: '#64b5f6', f: '#81c784' };
const STATE_COL = { solido: '#b0bec5', liquido: '#4fc3f7', gas: '#ffcc80', sconosciuto: '#616161' };

function heat(t) {
  // scala viridis semplificata
  const stops = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
  const x = Math.max(0, Math.min(0.9999, t)) * (stops.length - 1);
  const i = Math.floor(x), f = x - i;
  const c = stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * f));
  return `rgb(${c})`;
}

function colorOf(e) {
  switch (mode) {
    case 'en': return e.en == null ? '#3b4a5a' : heat((e.en - 0.7) / 3.3);
    case 'mass': return heat(Math.log(e.mass) / Math.log(300));
    case 'block': return BLOCK_COL[e.block];
    case 'state': return STATE_COL[e.state];
    default: return CATEGORIES[e.category].color;
  }
}

export function init(container) {
  root = container;
  root.innerHTML = '';
  const wrap = h('div', { class: 'pt-wrap' });
  const left = h('div', { class: 'col' },
    h('div', { class: 'panel' },
      h('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '10px' } },
        h('h3', { style: { margin: 0, flex: 'none' } }, 'Tavola periodica degli elementi'),
        h('select', { style: { flex: 'none' }, onchange: e => { mode = e.target.value; draw(); } }, ...Object.entries(MODES).map(([k, v]) => h('option', { value: k }, 'Colora per: ' + v)))),
      h('div', { class: 'pt-grid', id: 'pt-grid' }),
      h('div', { class: 'pt-legend', id: 'pt-legend' }),
      h('div', { class: 'hint', style: { marginTop: '10px' } }, 'Masse atomiche standard IUPAC (abbreviate); tra parentesi quadre il numero di massa dell\'isotopo più stabile per gli elementi senza massa standard. Elettronegatività nella scala di Pauling.')));
  const right = h('div', { class: 'col' }, h('div', { class: 'panel', id: 'pt-detail' }));
  wrap.append(left, right);
  root.append(wrap);
  draw();
  showDetail(selected);
}

function draw() {
  const grid = $('#pt-grid', root);
  grid.innerHTML = '';
  const cell = e => {
    const d = h('div', { class: 'pt-cell' + (e.Z === selected ? ' sel' : ''), style: { background: colorOf(e), color: mode === 'en' || mode === 'mass' ? '#fff' : '#111' }, title: e.name, onclick: () => { selected = e.Z; draw(); showDetail(e.Z); } },
      h('div', { class: 'z' }, e.Z), h('div', { class: 's' }, e.symbol), h('div', { class: 'm' }, e.massLabel.replace('.', ',')));
    return d;
  };
  for (const e of ELEMENTS) {
    let row, col;
    if (e.group) { row = e.period; col = e.group; }
    else if (e.Z >= 57 && e.Z <= 71) { row = 9; col = e.Z - 57 + 3; }
    else { row = 10; col = e.Z - 89 + 3; }
    const c = cell(e);
    c.style.gridRow = row; c.style.gridColumn = col;
    grid.append(c);
  }
  const ph = (row, txt) => { const d = h('div', { class: 'pt-cell placeholder' }, txt); d.style.gridRow = row; d.style.gridColumn = 3; return d; };
  grid.append(ph(6, '57–71'), ph(7, '89–103'));
  const gap = h('div', { class: 'pt-gap' }); gap.style.gridRow = 8; grid.append(gap);
  // numeri dei gruppi
  const leg = $('#pt-legend', root);
  leg.innerHTML = '';
  if (mode === 'category') for (const [k, c] of Object.entries(CATEGORIES)) leg.append(h('span', {}, h('i', { style: { background: c.color } }), c.name));
  else if (mode === 'block') for (const [k, c] of Object.entries(BLOCK_COL)) leg.append(h('span', {}, h('i', { style: { background: c } }), 'blocco ' + k));
  else if (mode === 'state') for (const [k, c] of Object.entries(STATE_COL)) leg.append(h('span', {}, h('i', { style: { background: c } }), k));
  else leg.append(h('span', {}, h('i', { style: { background: heat(0) } }), mode === 'en' ? 'bassa (0,7)' : 'leggera'), h('span', {}, h('i', { style: { background: heat(1) } }), mode === 'en' ? 'alta (4,0)' : 'pesante'));
}

function bohrSVG(z) {
  const sh = shells(z);
  const R0 = 26, dR = 17;
  const size = 2 * (R0 + dR * (sh.length - 1)) + 40;
  const c = size / 2;
  let s = `<svg viewBox="0 0 ${size} ${size}" width="100%" style="max-width:300px;display:block;margin:auto">`;
  s += `<circle cx="${c}" cy="${c}" r="12" fill="#ef5350"/><text x="${c}" y="${c + 4}" font-size="10" text-anchor="middle" fill="#fff" font-weight="700">${z}+</text>`;
  sh.forEach((n, k) => {
    const r = R0 + dR * k;
    s += `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#4a6378"/>`;
    s += `<g><animateTransform attributeName="transform" type="rotate" from="0 ${c} ${c}" to="${k % 2 ? -360 : 360} ${c} ${c}" dur="${8 + k * 4}s" repeatCount="indefinite"/>`;
    for (let i = 0; i < n; i++) {
      const t = 2 * Math.PI * i / n;
      s += `<circle cx="${(c + r * Math.cos(t)).toFixed(1)}" cy="${(c + r * Math.sin(t)).toFixed(1)}" r="3" fill="#4fc3f7"/>`;
    }
    s += '</g>';
    s += `<text x="${c + r * 0.72}" y="${c - r * 0.72}" font-size="9" fill="#94a6b8">${n}</text>`;
  });
  return s + '</svg>';
}

function orbitalBoxes(z) {
  const conf = electronConfig(z);
  if (!conf.length) return '';
  const maxN = Math.max(...conf.map(o => o.shell));
  // sottolivelli di valenza: guscio esterno + d/f non completi
  const cap = { s: 2, p: 6, d: 10, f: 14 };
  const shown = conf.filter(o => o.shell === maxN || (o.n < cap[o.l]) || (o.l === 'd' && o.shell === maxN - 1 && z > 20 && z < 31) );
  return '<div class="orbitals">' + shown.map(o => {
    const boxes = cap[o.l] / 2;
    const arr = Array(boxes).fill(0);
    // regola di Hund: prima un elettrone per orbitale (spin paralleli), poi l'accoppiamento
    for (let e = 0; e < o.n; e++) arr[e % boxes] += 1;
    return `<div class="orb"><div class="boxes">${arr.map(k => `<div class="box">${k === 2 ? '↑↓' : k === 1 ? '↑' : ''}</div>`).join('')}</div><div class="name">${o.orb}</div></div>`;
  }).join('') + '</div>';
}

function showDetail(z) {
  const e = BY_Z[z];
  const d = $('#pt-detail', root);
  const unpaired = electronConfig(z).reduce((s, o) => { const b = { s: 1, p: 3, d: 5, f: 7 }[o.l]; return s + (o.n <= b ? o.n : 2 * b - o.n); }, 0);
  d.innerHTML = `
    <div class="el-big">
      <div class="tile" style="background:${CATEGORIES[e.category].color}"><div>${e.Z}</div><div class="s">${e.symbol}</div><div style="font-size:.75rem;text-align:center">${e.massLabel.replace('.', ',')}</div></div>
      <div><div style="font-size:1.5rem;font-weight:600">${e.name}</div><div class="muted">${CATEGORIES[e.category].name}</div>
      ${e.radioactive ? '<div class="badge warn">radioattivo</div>' : ''}${e.synthetic ? '<div class="badge">sintetico</div>' : ''}</div>
    </div>
    <dl class="kv" style="margin-top:12px">
      <dt>Numero atomico (Z)</dt><dd>${e.Z} protoni, ${e.Z} elettroni</dd>
      <dt>Massa atomica</dt><dd>${e.massLabel.replace('.', ',')} u ${e.massIsStable ? '' : '(isotopo più stabile)'}</dd>
      <dt>Gruppo / Periodo</dt><dd>${e.group ?? '—'} / ${e.period}</dd>
      <dt>Blocco</dt><dd>${e.block}</dd>
      <dt>Configurazione</dt><dd>${configString(z)}</dd>
      <dt>Elettroni di valenza</dt><dd>${e.valenceElectrons ?? '—'}</dd>
      <dt>Elettroni spaiati</dt><dd>${unpaired} ${unpaired ? '(paramagnetico)' : '(diamagnetico)'}</dd>
      <dt>Elettronegatività</dt><dd>${e.en != null ? fmt(e.en, 2) : 'non definita'}</dd>
      <dt>Stato a 25 °C</dt><dd>${e.state}</dd>
    </dl>
    <h3 style="margin-top:14px">Modello di Bohr (elettroni per guscio)</h3>
    ${bohrSVG(z)}
    <h3 style="margin-top:10px">Orbitali di valenza (regola di Hund)</h3>
    ${orbitalBoxes(z)}
    <div class="hint" style="margin-top:8px">Il modello di Bohr mostra i gusci (n = 1, 2, 3…). La descrizione corretta è quella degli orbitali: gli elettroni riempiono i sottolivelli secondo il principio di Aufbau, il principio di esclusione di Pauli e la regola di Hund${[24, 29, 41, 42, 44, 45, 46, 47, 57, 58, 64, 78, 79, 89, 90, 91, 92, 93, 96, 103].includes(z) ? '. <b>Questo elemento è un\'eccezione</b> all\'ordine di riempimento (stabilità dei sottolivelli semipieni o pieni)' : ''}.</div>`;
}
