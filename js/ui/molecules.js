// Costruttore e visualizzatore di molecole 3D (rendering su canvas 2D, nessuna libreria esterna).
import { Molecule, parseSmiles, optimize, layout, BUILDER_ELEMENTS, CPK, VDW, bondLength, freeDirection, allowedValences, add, scale, sub, norm } from '../chem/molecule.js';
import { BY_SYMBOL } from '../chem/elements.js';
import { hillFormula, molarMass, percentComposition } from '../chem/formula.js';
import { h, $, toast, fmt } from './util.js';

const PRESETS = [
  ['Acqua', 'O'], ['Ammoniaca', 'N'], ['Metano', 'C'], ['Anidride carbonica', 'O=C=O'],
  ['Etanolo', 'CCO'], ['Acido acetico', 'CC(=O)O'], ['Acetone', 'CC(C)=O'], ['Formaldeide', 'C=O'],
  ['Etilene', 'C=C'], ['Acetilene', 'C#C'], ['Benzene', 'c1ccccc1'], ['Cicloesano', 'C1CCCCC1'],
  ['Glucosio (aperto)', 'OCC(O)C(O)C(O)C(O)C=O'], ['Glicina', 'NCC(=O)O'], ['Urea', 'NC(=O)N'], ['Caffeina', 'CN1C=NC2=C1C(=O)N(C(=O)N2C)C'],
  ['Aspirina', 'CC(=O)Oc1ccccc1C(=O)O'], ['Paracetamolo', 'CC(=O)Nc1ccc(O)cc1'], ['Naftalene', 'c1ccc2ccccc2c1'], ['Piridina', 'c1ccncc1'],
  ['Etere dietilico', 'CCOCC'], ['Acetonitrile', 'CC#N'], ['Cloroformio', 'ClC(Cl)Cl'], ['Tetracloruro di C', 'ClC(Cl)(Cl)Cl'],
  ['Acido solforico', 'OS(=O)(=O)O'], ['Acido fosforico', 'OP(=O)(O)O'], ['Acido nitrico', 'O[N+](=O)[O-]'], ['Anidride solforosa', 'O=S=O'],
  ['Ozono', '[O-][O+]=O'], ['Ione ammonio', '[NH4+]'], ['Ione ossonio', '[OH3+]'], ['Ione carbonato', '[O-]C(=O)[O-]'],
  ['Trifluoruro di boro', 'FB(F)F'], ['Pentacloruro di P', 'ClP(Cl)(Cl)(Cl)Cl'], ['Tetrafluoruro di S', 'FS(F)(F)F'], ['Trifluoruro di Cl', 'FCl(F)F'],
  ['Esafluoruro di S', 'FS(F)(F)(F)(F)F'], ['Difluoruro di Xe', 'F[Xe]F'], ['Tetrafluoruro di Xe', 'F[Xe](F)(F)F'], ['Silano', '[SiH4]'],
];

let root, cv, ctx, mol, st;

export function init(container) {
  root = container;
  mol = new Molecule();
  st = {
    element: 'C', order: 1, tool: 'add', autoH: true, style: 'ball', showLP: false, showLabels: false, showDipole: false,
    rot: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], zoom: 55, selected: null, bondStart: null, spin: true, undo: [], hover: null,
  };
  render();
  loadSmiles('CCO', 'Etanolo');
  requestAnimationFrame(frame);
}
export function onShow() { resize(); }

function render() {
  root.innerHTML = '';
  const layoutEl = h('div', { class: 'layout', style: { gridTemplateColumns: '290px minmax(0,1fr) 330px' } });
  const left = h('div', { class: 'col' },
    h('div', { class: 'panel' },
      h('h3', {}, 'Elementi'),
      h('div', { class: 'el-palette', id: 'mol-pal' }, ...BUILDER_ELEMENTS.map(el => h('button', {
        class: 'el-btn' + (el === st.element ? ' active' : ''), style: { background: CPK[el] }, title: BY_SYMBOL[el].name,
        onclick: () => { st.element = el; root.querySelectorAll('.el-btn').forEach(b => b.classList.toggle('active', b.textContent === el)); },
      }, el))),
      h('div', { class: 'small muted', style: { margin: '10px 0 4px' } }, 'Tipo di legame'),
      h('div', { class: 'btn-row', id: 'mol-order' }, ...[[1, 'Singolo'], [2, 'Doppio'], [3, 'Triplo']].map(([o, n]) => h('button', { class: 'btn small' + (o === 1 ? ' active' : ''), 'data-o': o, onclick: () => setOrder(o) }, n))),
      h('div', { class: 'small muted', style: { margin: '10px 0 4px' } }, 'Strumento'),
      h('div', { class: 'btn-row', id: 'mol-tools' }, ...[['select', '🔍 Ispeziona'], ['add', '＋ Atomo'], ['bond', '⟷ Lega'], ['charge', '± Carica'], ['delete', '✕ Elimina']].map(([t, n]) => h('button', { class: 'btn small' + (t === 'add' ? ' active' : ''), 'data-t': t, onclick: () => setTool(t) }, n))),
      h('label', { class: 'field', style: { flexDirection: 'row', alignItems: 'center', gap: '8px', marginTop: '10px' } },
        h('input', { type: 'checkbox', checked: true, onchange: e => { st.autoH = e.target.checked; if (st.autoH) { pushUndo(); fixHydrogens(); relax(); } } }), 'Completa con idrogeni'),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn small', onclick: () => { pushUndo(); layout(mol); refresh(); } }, 'Ottimizza geometria'),
        h('button', { class: 'btn small', onclick: undo }, '↶ Annulla'),
        h('button', { class: 'btn small danger', onclick: () => { pushUndo(); mol = new Molecule(); st.selected = null; refresh(); } }, 'Pulisci')),
      h('div', { class: 'hint', style: { marginTop: '8px' } }, 'Con "Atomo" clicca un atomo per legarvi l\'elemento scelto (clicca un H per sostituirlo). Con "Lega" clicca due atomi per chiudere un anello o cambiare l\'ordine di legame. Per esaminare un atomo usa "Ispeziona", Maiusc+clic o il tasto destro. Trascina per ruotare, rotella per lo zoom.')),
    h('div', { class: 'panel' },
      h('h3', {}, 'SMILES'),
      h('div', { class: 'row' }, h('input', { type: 'text', id: 'mol-smiles', placeholder: 'es. CC(=O)O', onkeydown: e => { if (e.key === 'Enter') loadSmiles(e.target.value); } }),
        h('button', { class: 'btn small', style: { flex: 'none' }, onclick: () => loadSmiles($('#mol-smiles', root).value) }, 'Carica')),
      h('div', { class: 'hint', style: { marginTop: '6px' } }, 'Notazione lineare delle molecole: = doppio, # triplo, ( ) ramificazioni, numeri per gli anelli, minuscole per gli aromatici, [NH4+] per le cariche.')),
    h('div', { class: 'panel grow', style: { minHeight: '200px' } },
      h('h3', {}, 'Molecole di esempio'),
      h('div', { class: 'preset-list', style: { overflow: 'auto' } }, ...PRESETS.map(([n, s]) => h('button', { class: 'btn', onclick: () => loadSmiles(s, n) }, n)))));
  const stage = h('div', { class: 'stage' },
    h('canvas', { class: 'mol-canvas', id: 'mol-cv' }),
    h('div', { class: 'overlay-info', id: 'mol-overlay' }),
    h('div', { class: 'overlay-tools' },
      ...[['ball', 'Sfere e bastoncini'], ['space', 'Compenetrazione'], ['stick', 'Bastoncini']].map(([k, n]) => h('button', { class: 'btn small' + (k === 'ball' ? ' active' : ''), 'data-s': k, onclick: () => { st.style = k; root.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('active', b.dataset.s === k)); } }, n)),
      toggleBtn('Doppietti liberi', 'showLP'), toggleBtn('Etichette', 'showLabels'), toggleBtn('Dipolo', 'showDipole'), toggleBtn('Rotazione', 'spin', true)));
  const right = h('div', { class: 'col' },
    h('div', { class: 'panel', id: 'mol-info' }),
    h('div', { class: 'panel', id: 'mol-atom' }));
  layoutEl.append(left, stage, right);
  root.append(layoutEl);
  cv = $('#mol-cv', root);
  ctx = cv.getContext('2d');
  new ResizeObserver(resize).observe(stage);
  setupPointer();
}

function toggleBtn(label, key, on = false) {
  return h('button', { class: 'btn small' + (on ? ' active' : ''), onclick: e => { st[key] = !st[key]; e.target.classList.toggle('active', st[key]); } }, label);
}
function setOrder(o) { st.order = o; root.querySelectorAll('[data-o]').forEach(b => b.classList.toggle('active', +b.dataset.o === o)); }
function setTool(t) { st.tool = t; st.bondStart = null; root.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('active', b.dataset.t === t)); }

function resize() {
  if (!cv) return;
  const r = cv.parentElement.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  cv.width = r.width * dpr; cv.height = r.height * dpr;
  cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
}

function pushUndo() { st.undo.push(mol.clone()); if (st.undo.length > 40) st.undo.shift(); }
function undo() { if (!st.undo.length) return; mol = st.undo.pop(); st.selected = null; refresh(); }

function loadSmiles(s, name) {
  if (!s || !s.trim()) return;
  try {
    pushUndo();
    mol = parseSmiles(s);
    st.selected = null;
    st.name = name || null;
    $('#mol-smiles', root).value = s;
    autoZoom();
    refresh();
  } catch (e) { toast(e.message, 'error'); }
}

function autoZoom() {
  let r = 1;
  for (const a of mol.atoms) r = Math.max(r, Math.hypot(...a.pos) + 1);
  const box = cv.getBoundingClientRect();
  st.zoom = Math.max(18, Math.min(130, Math.min(box.width || 600, box.height || 500) * 0.36 / r));
}

// ---------- Modifica ----------
function heavyOf(i) { return mol.neighbors(i)[0]?.j; }

function fixHydrogens() {
  if (!st.autoH) return;
  // rimuove gli H in eccesso, poi aggiunge quelli mancanti
  for (let i = 0; i < mol.atoms.length; i++) {
    const a = mol.atoms[i];
    if (a.el === 'H') continue;
    const status = mol.valenceStatus(i);
    if (status.over) {
      let excess = status.used - Math.max(...status.allowed);
      const hs = mol.neighbors(i).filter(n => mol.atoms[n.j].el === 'H' && mol.neighbors(n.j).length === 1).map(n => n.j).sort((x, y) => y - x);
      for (const hIdx of hs) { if (excess <= 0) break; mol.removeAtom(hIdx); excess--; if (hIdx < i) i--; }
    }
  }
  mol.fillHydrogens();
}

function relax(steps = 500) { optimize(mol, steps); refresh(); }

function clickAtom(i) {
  const a = mol.atoms[i];
  if (st.tool === 'delete') {
    pushUndo();
    if (a.el !== 'H') {
      const hs = mol.neighbors(i).filter(n => mol.atoms[n.j].el === 'H').map(n => n.j);
      [i, ...hs].sort((x, y) => y - x).forEach(k => mol.removeAtom(k));
    } else mol.removeAtom(i);
    st.selected = null;
    fixHydrogens(); relax(); return;
  }
  if (st.tool === 'charge') {
    pushUndo();
    a.charge = a.charge === 0 ? 1 : a.charge === 1 ? -1 : 0;
    fixHydrogens(); relax(); st.selected = i; return;
  }
  if (st.tool === 'bond') {
    if (st.bondStart == null) { st.bondStart = i; st.selected = i; refreshInfo(); return; }
    const j = st.bondStart; st.bondStart = null;
    if (j === i) return;
    pushUndo();
    const ex = mol.bondBetween(i, j);
    if (ex) ex.order = st.order;
    else {
      // per chiudere un anello si sacrificano degli H
      for (const k of [i, j]) {
        const hn = mol.neighbors(k).find(n => mol.atoms[n.j].el === 'H');
        if (!mol.canAddBond(k, st.order) && hn && st.autoH) { mol.removeAtom(hn.j); if (hn.j < i) i--; if (hn.j < j) /* noop */; }
      }
      mol.addBond(i, j, st.order);
    }
    const bad = [i, j].filter(k => k < mol.atoms.length && mol.valenceStatus(k).over && !st.autoH);
    fixHydrogens(); relax();
    if (bad.length) toast('Attenzione: valenza superata', 'error');
    return;
  }
  // strumento "aggiungi"
  pushUndo();
  if (a.el === 'H' && st.element !== 'H') {
    // sostituisci l'idrogeno con il nuovo atomo
    const parent = heavyOf(i);
    a.el = st.element;
    if (parent != null) {
      const b = mol.bondBetween(parent, i);
      const maxP = Math.max(...allowedValences(mol.atoms[parent].el, mol.atoms[parent].charge || 0));
      const maxA = Math.max(...allowedValences(a.el, a.charge || 0));
      b.order = Math.max(1, Math.min(st.order, maxA, maxP - (mol.bondOrderSum(parent) - b.order)));
      // allunga il legame alla nuova lunghezza
      const dir = norm(sub(a.pos, mol.atoms[parent].pos));
      a.pos = add(mol.atoms[parent].pos, scale(dir, bondLength(mol.atoms[parent].el, a.el, b.order)));
    }
    st.selected = i;
    fixHydrogens(); relax(); return;
  }
  if (a.el === 'H') { toast('L\'idrogeno forma un solo legame: scegli un altro elemento per sostituirlo'); st.undo.pop(); return; }
  let room = mol.canAddBond(i, st.order);
  if (!room && st.autoH) {
    // libera spazio togliendo degli H
    const hs = mol.neighbors(i).filter(n => mol.atoms[n.j].el === 'H');
    let removed = 0;
    while (!mol.canAddBond(i, st.order) && removed < hs.length) {
      const k = hs[hs.length - 1 - removed].j;
      mol.removeAtom(k); if (k < i) i--; removed++;
    }
    room = mol.canAddBond(i, st.order);
  }
  if (!room) { toast(`${BY_SYMBOL[mol.atoms[i].el].name}: valenza già completa per un legame di ordine ${st.order}`, 'error'); st.undo.pop(); return; }
  const dir = freeDirection(mol, i);
  const L = bondLength(mol.atoms[i].el, st.element, st.order);
  const j = mol.addAtom(st.element, add(mol.atoms[i].pos, scale(dir, L)));
  mol.addBond(i, j, st.order);
  st.selected = j;
  fixHydrogens(); relax();
}

function clickEmpty() {
  if (st.tool !== 'add') { st.selected = null; st.bondStart = null; refreshInfo(); return; }
  // nota: con una molecola già presente il clic nel vuoto deseleziona
  if (mol.atoms.length) { st.selected = null; refreshInfo(); return; }
  pushUndo();
  mol.addAtom(st.element, [0, 0, 0]);
  st.selected = 0;
  fixHydrogens(); layout(mol, 800); autoZoom(); refresh();
}

// ---------- Informazioni ----------
function refresh() { refreshInfo(); }

function refreshInfo() {
  const info = $('#mol-info', root), atomBox = $('#mol-atom', root);
  if (!info) return;
  if (st.selected != null && st.selected >= mol.atoms.length) st.selected = null;
  if (!mol.atoms.length) {
    info.innerHTML = '<h3>Molecola</h3><div class="hint">Nessun atomo. Clicca nell\'area 3D per piazzare il primo atomo, oppure scegli un esempio.</div>';
    atomBox.innerHTML = '';
    $('#mol-overlay', root).textContent = '';
    return;
  }
  const counts = mol.formulaCounts();
  const M = molarMass(counts);
  const q = mol.totalCharge();
  const problems = mol.atoms.map((a, i) => ({ i, s: mol.valenceStatus(i) })).filter(x => !x.s.ok);
  const radicals = mol.atoms.map((a, i) => i).filter(i => mol.atoms[i].el !== 'H' && mol.analyze(i).radical);
  const dip = mol.dipole();
  const dou = mol.degreeOfUnsaturation();
  const polar = dip.mag > 0.25;
  const comp = percentComposition(counts);
  const chargeStr = q ? `<sup>${Math.abs(q) > 1 ? Math.abs(q) : ''}${q > 0 ? '+' : '−'}</sup>` : '';
  info.innerHTML = `<h3>Molecola${st.name ? ' — ' + st.name : ''}</h3>
    <div class="formula-big">${hillFormula(counts)}${chargeStr}</div>
    <div class="small muted" style="margin-bottom:6px">${mol.atoms.length} atomi · ${mol.bonds.length} legami</div>
    <dl class="kv">
      <dt>Massa molare</dt><dd>${fmt(M, 3)} g/mol</dd>
      <dt>Carica totale</dt><dd>${q > 0 ? '+' : ''}${q}</dd>
      ${dou != null ? `<dt>Grado di insaturazione</dt><dd>${fmt(dou, dou % 1 ? 1 : 0)} <span class="muted">(anelli + legami π)</span></dd>` : ''}
      <dt>Polarità (stima)</dt><dd>${polar ? 'polare' : 'apolare'} <span class="muted">(Σ dipoli di legame ≈ ${fmt(dip.mag, 2)})</span></dd>
    </dl>
    <div style="margin-top:8px">${problems.length ? problems.map(p => `<span class="badge err">${mol.atoms[p.i].el}${p.i + 1}: ${p.s.used} legami (ammessi ${p.s.allowed.join(' o ')})</span>`).join('') : '<span class="badge ok">✓ Valenze rispettate</span>'}
    ${radicals.length ? `<span class="badge warn">elettrone spaiato (radicale) su ${radicals.map(i => mol.atoms[i].el + (i + 1)).join(', ')}</span>` : ''}</div>
    <table class="data" style="margin-top:8px"><tr><th>Elemento</th><th style="text-align:right">n</th><th style="text-align:right">% in massa</th></tr>
    ${comp.map(c => `<tr><td>${BY_SYMBOL[c.el].name} (${c.el})</td><td class="num">${c.n}</td><td class="num">${fmt(c.pct, 2)}</td></tr>`).join('')}</table>`;
  $('#mol-overlay', root).innerHTML = `${hillFormula(counts)}${chargeStr} · ${fmt(M, 2)} g/mol`;

  if (st.selected == null) {
    atomBox.innerHTML = '<h3>Atomo selezionato</h3><div class="hint">Clicca su un atomo per vedere geometria VSEPR, ibridazione, doppietti liberi, carica formale e angoli di legame.</div>';
    return;
  }
  const i = st.selected, a = mol.atoms[i];
  const an = mol.analyze(i);
  const nb = mol.neighbors(i);
  const angles = an.angles.map(x => `${mol.atoms[x.j].el}${x.j + 1}–${a.el}${i + 1}–${mol.atoms[x.k].el}${x.k + 1}: <b>${fmt(x.deg, 1)}°</b>`);
  const bonds = nb.map(n => `${a.el}${i + 1}${['', '–', '=', '≡'][n.order]}${mol.atoms[n.j].el}${n.j + 1}: ${fmt(Math.hypot(...sub(mol.atoms[n.j].pos, a.pos)) * 100, 0)} pm`);
  atomBox.innerHTML = `<h3>Atomo selezionato</h3>
    <div style="font-size:1.2rem;font-weight:600">${BY_SYMBOL[a.el].name} (${a.el}${i + 1})</div>
    <dl class="kv" style="margin-top:6px">
      <dt>Elettroni di valenza</dt><dd>${BY_SYMBOL[a.el].valenceElectrons}</dd>
      <dt>Carica formale</dt><dd>${a.charge > 0 ? '+' : ''}${a.charge || 0}</dd>
      <dt>Elettronegatività</dt><dd>${BY_SYMBOL[a.el].en ?? '—'}</dd>
      ${a.el !== 'H' ? `<dt>Legami σ / doppietti</dt><dd>${an.sigma} / ${an.lonePairs}</dd>
      <dt>Numero sterico</dt><dd>${an.steric}</dd>
      <dt>Notazione VSEPR</dt><dd>${an.axe}</dd>
      <dt>Geometria</dt><dd><b>${an.geometry}</b>${an.idealAngle ? ` <span class="muted">(ideale ${an.idealAngle}°)</span>` : ''}</dd>
      <dt>Ibridazione</dt><dd>${an.hyb || '—'}</dd>` : ''}
    </dl>
    ${bonds.length ? `<div class="small" style="margin-top:8px"><b>Lunghezze di legame</b><br>${bonds.join('<br>')}</div>` : ''}
    ${angles.length ? `<div class="small" style="margin-top:8px"><b>Angoli di legame</b><br>${angles.slice(0, 10).join('<br>')}</div>` : ''}
    ${an.steric >= 5 ? '<div class="hint" style="margin-top:8px">Nota: il modello sp³d / sp³d² è quello dei libri di testo; la teoria moderna descrive questi composti "ipervalenti" con legami a 3 centri e 4 elettroni, senza orbitali d.</div>' : ''}`;
}

// ---------- Rendering ----------
function rotate(p) {
  const R = st.rot;
  return [R[0][0] * p[0] + R[0][1] * p[1] + R[0][2] * p[2], R[1][0] * p[0] + R[1][1] * p[1] + R[1][2] * p[2], R[2][0] * p[0] + R[2][1] * p[1] + R[2][2] * p[2]];
}
function matMul(A, B) { return A.map((r, i) => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j])); }
function rotY(t) { const c = Math.cos(t), s = Math.sin(t); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; }
function rotX(t) { const c = Math.cos(t), s = Math.sin(t); return [[1, 0, 0], [0, c, -s], [0, s, c]]; }

let projected = [];
function project(p, W, H) {
  const r = rotate(p);
  const f = 14; // distanza della camera (Å)
  const s = st.zoom * f / (f - r[2]);
  return { x: W / 2 + r[0] * s, y: H / 2 - r[1] * s, z: r[2], s };
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f)))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (root.classList.contains('active') && cv) {
    if (st.spin && !drag.active) st.rot = matMul(rotY(dt * 0.35), st.rot);
    draw();
  }
  requestAnimationFrame(frame);
}

function draw() {
  const dpr = window.devicePixelRatio || 1;
  const W = cv.width / dpr, H = cv.height / dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  projected = mol.atoms.map(a => project(a.pos, W, H));
  const radius = i => {
    const el = mol.atoms[i].el;
    if (st.style === 'space') return (VDW[el] || 1.6) * projected[i].s;
    if (st.style === 'stick') return 0.14 * projected[i].s;
    return (el === 'H' ? 0.25 : 0.25 + 0.12 * Math.min(2.5, (VDW[el] || 1.6) - 1)) * projected[i].s * 1.25;
  };
  const items = [];
  if (st.style !== 'space') for (const b of mol.bonds) items.push({ type: 'bond', b, z: (projected[b.a].z + projected[b.b].z) / 2 - 0.01 });
  mol.atoms.forEach((a, i) => items.push({ type: 'atom', i, z: projected[i].z }));
  if (st.showLP) mol.atoms.forEach((a, i) => {
    if (a.el === 'H' || !a._lp) return;
    const n = mol.analyze(i).lonePairs;
    a._lp.slice(0, n).forEach(p => {
      const dir = norm(sub(p, a.pos));
      const pos = add(a.pos, scale(dir, 0.75));
      items.push({ type: 'lp', p: project(pos, W, H), c: projected[i] });
    });
  });
  items.forEach(it => { if (it.type === 'lp') it.z = it.p.z; });
  items.sort((a, b) => a.z - b.z);
  for (const it of items) {
    if (it.type === 'bond') drawBond(it.b, radius);
    else if (it.type === 'atom') drawAtom(it.i, radius(it.i));
    else drawLP(it.p);
  }
  if (st.showDipole && mol.atoms.length > 1) drawDipole(W, H);
}

function drawBond(b, radius) {
  const A = projected[b.a], B = projected[b.b];
  const ca = CPK[mol.atoms[b.a].el] || '#ccc', cb = CPK[mol.atoms[b.b].el] || '#ccc';
  const dx = B.x - A.x, dy = B.y - A.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const w = Math.max(2, (st.style === 'stick' ? 0.28 : 0.16) * (A.s + B.s) / 2);
  const gap = w * 1.25;
  const offsets = b.order === 1 || st.style === 'stick' && b.order === 1 ? [0] : b.order === 2 ? [-gap / 2 - w * 0.15, gap / 2 + w * 0.15] : [-gap, 0, gap];
  const lw = b.order === 1 ? w : w * 0.72;
  const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
  ctx.lineCap = 'round';
  for (const o of offsets) {
    const ox = nx * o, oy = ny * o;
    ctx.lineWidth = lw + 1.5; ctx.strokeStyle = 'rgba(0,0,0,.45)';
    ctx.beginPath(); ctx.moveTo(A.x + ox, A.y + oy); ctx.lineTo(B.x + ox, B.y + oy); ctx.stroke();
    ctx.lineWidth = lw;
    ctx.strokeStyle = shade(ca, -0.1); ctx.beginPath(); ctx.moveTo(A.x + ox, A.y + oy); ctx.lineTo(mx + ox, my + oy); ctx.stroke();
    ctx.strokeStyle = shade(cb, -0.1); ctx.beginPath(); ctx.moveTo(mx + ox, my + oy); ctx.lineTo(B.x + ox, B.y + oy); ctx.stroke();
  }
}

function drawAtom(i, r) {
  const p = projected[i], a = mol.atoms[i];
  const col = CPK[a.el] || '#ff69b4';
  const fog = Math.max(0, Math.min(0.45, -p.z * 0.04));
  const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
  g.addColorStop(0, shade(col, 0.65));
  g.addColorStop(0.45, shade(col, 0.05 - fog));
  g.addColorStop(1, shade(col, -0.55 - fog));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  const status = mol.valenceStatus(i);
  if (!status.ok && st.style !== 'space') { ctx.strokeStyle = '#ef5350'; ctx.lineWidth = 2; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
  if (i === st.selected || i === st.bondStart) { ctx.strokeStyle = i === st.bondStart ? '#ffb74d' : '#4fc3f7'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(p.x, p.y, r + 3, 0, Math.PI * 2); ctx.stroke(); }
  else if (i === st.hover) { ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x, p.y, r + 2, 0, Math.PI * 2); ctx.stroke(); }
  if (st.showLabels || a.charge) {
    ctx.font = `600 ${Math.max(10, Math.min(16, r * 0.9))}px Segoe UI, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = ['C', 'H', 'F', 'Cl', 'S', 'B', 'Si', 'P'].includes(a.el) ? '#111' : '#fff';
    if (st.showLabels) ctx.fillText(a.el, p.x, p.y);
    if (a.charge) {
      ctx.fillStyle = a.charge > 0 ? '#ff8a80' : '#82b1ff';
      ctx.font = `700 ${Math.max(12, r * 0.8)}px Segoe UI`;
      ctx.fillText(a.charge > 0 ? '+' : '−', p.x + r * 0.9, p.y - r * 0.9);
    }
  }
}

function drawLP(p) {
  const r = 0.22 * p.s;
  ctx.fillStyle = 'rgba(255, 213, 79, .35)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 1.3, r * 1.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255, 213, 79, .95)';
  ctx.beginPath(); ctx.arc(p.x - r * 0.35, p.y, r * 0.25, 0, Math.PI * 2); ctx.arc(p.x + r * 0.35, p.y, r * 0.25, 0, Math.PI * 2); ctx.fill();
}

function drawDipole(W, H) {
  const d = mol.dipole();
  if (d.mag < 0.25) { ctx.fillStyle = '#94a6b8'; ctx.font = '13px Segoe UI'; ctx.textAlign = 'left'; ctx.fillText('Dipolo netto ≈ 0 (molecola apolare)', 12, H - 14); return; }
  let c = [0, 0, 0];
  mol.atoms.forEach(a => { c = add(c, a.pos); });
  c = scale(c, 1 / mol.atoms.length);
  const u = norm(d.vec);
  const L = 1.2 + Math.min(2, d.mag);
  const A = project(sub(c, scale(u, L)), W, H), B = project(add(c, scale(u, L)), W, H);
  ctx.strokeStyle = '#ffb74d'; ctx.fillStyle = '#ffb74d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
  const ang = Math.atan2(B.y - A.y, B.x - A.x);
  ctx.beginPath(); ctx.moveTo(B.x, B.y); ctx.lineTo(B.x - 14 * Math.cos(ang - 0.4), B.y - 14 * Math.sin(ang - 0.4)); ctx.lineTo(B.x - 14 * Math.cos(ang + 0.4), B.y - 14 * Math.sin(ang + 0.4)); ctx.fill();
  // croce della coda (estremità positiva)
  const tx = A.x + 12 * Math.cos(ang), ty = A.y + 12 * Math.sin(ang);
  ctx.beginPath(); ctx.moveTo(tx - 8 * Math.sin(ang), ty + 8 * Math.cos(ang)); ctx.lineTo(tx + 8 * Math.sin(ang), ty - 8 * Math.cos(ang)); ctx.stroke();
  ctx.font = '600 13px Segoe UI'; ctx.fillText('δ−', B.x + 8, B.y); ctx.fillText('δ+', A.x - 22, A.y);
}

// ---------- Mouse ----------
const drag = { active: false, moved: false, x: 0, y: 0 };
function pick(x, y) {
  let best = null, bz = -Infinity;
  projected.forEach((p, i) => {
    const el = mol.atoms[i].el;
    const r = Math.max(10, (st.style === 'space' ? (VDW[el] || 1.6) : el === 'H' ? 0.32 : 0.45) * p.s);
    if (Math.hypot(p.x - x, p.y - y) <= r && p.z > bz) { bz = p.z; best = i; }
  });
  return best;
}
function setupPointer() {
  cv.addEventListener('pointerdown', e => { drag.active = true; drag.moved = false; drag.x = e.clientX; drag.y = e.clientY; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    const rect = cv.getBoundingClientRect();
    if (drag.active) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
      if (drag.moved) { st.rot = matMul(rotX(dy * 0.01), matMul(rotY(dx * 0.01), st.rot)); drag.x = e.clientX; drag.y = e.clientY; }
    } else {
      const i = pick(e.clientX - rect.left, e.clientY - rect.top);
      st.hover = i;
      cv.style.cursor = i != null ? 'pointer' : 'grab';
    }
  });
  cv.addEventListener('pointerup', e => {
    const rect = cv.getBoundingClientRect();
    if (!drag.moved) {
      const i = pick(e.clientX - rect.left, e.clientY - rect.top);
      if (i != null) {
        if (st.tool === 'select' || e.shiftKey) { st.selected = i; refreshInfo(); }
        else clickAtom(i);
      } else clickEmpty();
    }
    drag.active = false;
  });
  cv.addEventListener('wheel', e => { e.preventDefault(); st.zoom = Math.max(10, Math.min(200, st.zoom * (e.deltaY < 0 ? 1.1 : 0.9))); }, { passive: false });
  cv.addEventListener('contextmenu', e => {
    e.preventDefault();
    const rect = cv.getBoundingClientRect();
    const i = pick(e.clientX - rect.left, e.clientY - rect.top);
    st.selected = i; refreshInfo();
  });
}
