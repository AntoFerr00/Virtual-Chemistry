// Modello di molecola: atomi, legami, valenza, analisi VSEPR, lettura SMILES e ottimizzazione della geometria 3D.
import { BY_SYMBOL } from './elements.js';

// Raggi covalenti di Pyykkö (pm) per legame singolo, doppio, triplo
const RADII = {
  H: [32, null, null], B: [85, 78, 73], C: [75, 67, 60], N: [71, 60, 54], O: [63, 57, 53], F: [64, 59, 53],
  Si: [116, 107, 102], P: [111, 102, 94], S: [103, 94, 95], Cl: [99, 95, 93], Br: [114, 109, 110],
  I: [133, 129, 125], Xe: [131, 135, 122], Se: [116, 107, 107], As: [121, 114, 106],
};
// Raggi di van der Waals (Å) per il modello a sfere compenetrate
export const VDW = { H: 1.10, B: 1.92, C: 1.70, N: 1.55, O: 1.52, F: 1.47, Si: 2.10, P: 1.80, S: 1.80, Cl: 1.75, Br: 1.85, I: 1.98, Xe: 2.16, Se: 1.90, As: 1.85 };
// Colori CPK/Jmol
export const CPK = { H: '#ffffff', B: '#ffb5b5', C: '#909090', N: '#3050f8', O: '#ff0d0d', F: '#90e050', Si: '#f0c8a0', P: '#ff8000', S: '#ffff30', Cl: '#1ff01f', Br: '#a62929', I: '#940094', Xe: '#429eb0', Se: '#ffa100', As: '#bd80e3' };

export const BUILDER_ELEMENTS = ['H', 'C', 'N', 'O', 'F', 'Cl', 'Br', 'I', 'S', 'P', 'B', 'Si', 'Xe'];

export function bondLength(a, b, order) {
  const ra = RADII[a] || [100], rb = RADII[b] || [100];
  const o = Math.min(order, 3) - 1;
  const x = ra[o] ?? ra[0], y = rb[o] ?? rb[0];
  return (x + y) / 100; // Å
}

function valenceElectrons(sym) { return BY_SYMBOL[sym].valenceElectrons; }

// Numero di legami ammessi per un atomo con carica formale q
export function allowedValences(sym, q = 0) {
  if (sym === 'H') return q === 0 ? [1] : q === 1 ? [0] : [0];
  const e = valenceElectrons(sym) - q;
  if (e <= 0) return [0];
  if (e <= 4) return [e];
  const base = 8 - e;
  const out = [base];
  if (BY_SYMBOL[sym].period >= 3) for (let v = base + 2; v <= e; v += 2) out.push(v);
  return out;
}

export class Molecule {
  constructor() { this.atoms = []; this.bonds = []; }
  clone() {
    const m = new Molecule();
    m.atoms = this.atoms.map(a => ({ ...a, pos: [...a.pos] }));
    m.bonds = this.bonds.map(b => ({ ...b }));
    return m;
  }
  addAtom(el, pos = [0, 0, 0], charge = 0) { this.atoms.push({ el, pos: [...pos], charge }); return this.atoms.length - 1; }
  bondBetween(i, j) { return this.bonds.find(b => (b.a === i && b.b === j) || (b.a === j && b.b === i)); }
  addBond(i, j, order = 1) {
    if (i === j) return null;
    const ex = this.bondBetween(i, j);
    if (ex) { ex.order = order; return ex; }
    const b = { a: i, b: j, order };
    this.bonds.push(b);
    return b;
  }
  removeAtom(i) {
    this.bonds = this.bonds.filter(b => b.a !== i && b.b !== i).map(b => ({ ...b, a: b.a > i ? b.a - 1 : b.a, b: b.b > i ? b.b - 1 : b.b }));
    this.atoms.splice(i, 1);
  }
  removeBond(bond) { this.bonds = this.bonds.filter(b => b !== bond); }
  neighbors(i) { return this.bonds.filter(b => b.a === i || b.b === i).map(b => ({ j: b.a === i ? b.b : b.a, order: b.order, bond: b })); }
  bondOrderSum(i) { return this.neighbors(i).reduce((s, n) => s + n.order, 0); }

  formulaCounts() {
    const c = {};
    for (const a of this.atoms) c[a.el] = (c[a.el] || 0) + 1;
    return c;
  }
  totalCharge() { return this.atoms.reduce((s, a) => s + (a.charge || 0), 0); }

  // Numero di idrogeni mancanti per arrivare alla valenza minima consentita
  missingH(i) {
    const a = this.atoms[i];
    const used = this.bondOrderSum(i);
    const allowed = allowedValences(a.el, a.charge || 0);
    const target = allowed.find(v => v >= used);
    return target == null ? 0 : target - used;
  }

  valenceStatus(i) {
    const a = this.atoms[i];
    const used = this.bondOrderSum(i);
    const allowed = allowedValences(a.el, a.charge || 0);
    if (allowed.includes(used)) return { ok: true, used, allowed };
    if (used > Math.max(...allowed)) return { ok: false, over: true, used, allowed };
    return { ok: false, under: true, used, allowed };
  }

  canAddBond(i, order) {
    const a = this.atoms[i];
    const max = Math.max(...allowedValences(a.el, a.charge || 0));
    return this.bondOrderSum(i) + order <= max;
  }

  // Analisi VSEPR di un atomo
  analyze(i) {
    const a = this.atoms[i];
    const nb = this.neighbors(i);
    const used = this.bondOrderSum(i);
    const e = a.el === 'H' ? 1 - (a.charge || 0) : valenceElectrons(a.el) - (a.charge || 0);
    const nonbonding = Math.max(0, e - used);
    const lonePairs = Math.floor(nonbonding / 2);
    const radical = nonbonding % 2 === 1;
    const sigma = nb.length;
    const steric = sigma + lonePairs + (radical ? 1 : 0) * 0; // l'elettrone spaiato non conta come coppia
    const geo = vseprGeometry(sigma, lonePairs);
    let hyb = null;
    if (sigma > 1 || lonePairs > 0) hyb = { 2: 'sp', 3: 'sp²', 4: 'sp³', 5: 'sp³d', 6: 'sp³d²' }[sigma + lonePairs] || null;
    if (a.el === 'H') hyb = null;
    const angles = [];
    for (let x = 0; x < nb.length; x++) for (let y = x + 1; y < nb.length; y++) {
      angles.push({ j: nb[x].j, k: nb[y].j, deg: angleDeg(this.atoms[nb[x].j].pos, a.pos, this.atoms[nb[y].j].pos) });
    }
    return { sigma, lonePairs, radical, steric: sigma + lonePairs, ...geo, hyb, angles, used, e };
  }

  // Momento dipolare stimato: somma vettoriale dei dipoli di legame (Δχ) e dei doppietti liberi
  dipole() {
    const v = [0, 0, 0];
    for (const b of this.bonds) {
      const A = this.atoms[b.a], B = this.atoms[b.b];
      const d = BY_SYMBOL[B.el].en - BY_SYMBOL[A.el].en; // verso l'atomo più elettronegativo
      const u = norm(sub(B.pos, A.pos));
      for (let k = 0; k < 3; k++) v[k] += u[k] * d;
    }
    const lp = this.lonePairVectors();
    for (const { i, dir } of lp) {
      const w = 0.25 * (this.atoms[i].el === 'N' ? 1.6 : 1);
      for (let k = 0; k < 3; k++) v[k] += dir[k] * w;
    }
    return { vec: v, mag: Math.hypot(...v) };
  }

  lonePairVectors() {
    const out = [];
    this.atoms.forEach((a, i) => {
      if (a.el === 'H') return;
      const an = this.analyze(i);
      if (!an.lonePairs) return;
      (a._lp || []).slice(0, an.lonePairs).forEach(p => out.push({ i, dir: norm(sub(p, a.pos)) }));
    });
    return out;
  }

  degreeOfUnsaturation() {
    const c = this.formulaCounts();
    const C = c.C || 0, H = c.H || 0, N = c.N || 0;
    const X = (c.F || 0) + (c.Cl || 0) + (c.Br || 0) + (c.I || 0);
    if (!C) return null;
    return (2 * C + 2 + N - H - X) / 2;
  }

  // Aggiunge gli idrogeni mancanti
  fillHydrogens() {
    const n0 = this.atoms.length;
    for (let i = 0; i < n0; i++) {
      if (this.atoms[i].el === 'H') continue;
      const k = this.missingH(i);
      for (let t = 0; t < k; t++) {
        const dir = freeDirection(this, i);
        const L = bondLength(this.atoms[i].el, 'H', 1);
        const h = this.addAtom('H', add(this.atoms[i].pos, scale(dir, L)));
        this.addBond(i, h, 1);
      }
    }
  }

  ringBonds() {
    // un legame è in un anello se, rimuovendolo, i due atomi restano connessi
    const set = new Set();
    for (const bd of this.bonds) {
      const seen = new Set([bd.a]);
      const stack = [bd.a];
      let found = false;
      while (stack.length && !found) {
        const x = stack.pop();
        for (const { j, bond } of this.neighbors(x)) {
          if (bond === bd || seen.has(j)) continue;
          if (j === bd.b) { found = true; break; }
          seen.add(j); stack.push(j);
        }
      }
      if (found) set.add(bd);
    }
    return set;
  }
}

export function vseprGeometry(bonded, lp) {
  const key = `${bonded}-${lp}`;
  const T = {
    '0-0': ['atomo isolato', null], '1-0': ['lineare', 180], '1-1': ['lineare', 180], '1-2': ['lineare', 180], '1-3': ['lineare', 180],
    '2-0': ['lineare', 180], '3-0': ['trigonale planare', 120], '2-1': ['angolare', '<120'],
    '4-0': ['tetraedrica', 109.5], '3-1': ['piramidale trigonale', '<109.5'], '2-2': ['angolare', '<109.5'],
    '5-0': ['bipiramidale trigonale', '90 / 120'], '4-1': ['a cavalletto (seesaw)', '<90 / <120'], '3-2': ['a T', '<90'], '2-3': ['lineare', 180],
    '6-0': ['ottaedrica', 90], '5-1': ['piramidale quadrata', '<90'], '4-2': ['planare quadrata', 90],
  };
  const t = T[key] || [`AX${bonded}E${lp}`, null];
  return { geometry: t[0], idealAngle: t[1], axe: `AX${bonded > 1 ? bonded : bonded === 1 ? '' : '0'}${lp ? 'E' + (lp > 1 ? lp : '') : ''}`.replace('AX0', 'A').replace(/^AX$/, 'AX') };
}

// ---------- Vettori ----------
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export function angleDeg(a, o, b) {
  const u = norm(sub(a, o)), v = norm(sub(b, o));
  return Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) * 180 / Math.PI;
}
function randomUnit() {
  const z = Math.random() * 2 - 1, t = Math.random() * 2 * Math.PI, r = Math.sqrt(1 - z * z);
  return [r * Math.cos(t), r * Math.sin(t), z];
}

// Direzione libera attorno all'atomo i: opposta alla media dei vicini (con piccola perturbazione)
export function freeDirection(mol, i) {
  const a = mol.atoms[i];
  const nb = mol.neighbors(i);
  if (!nb.length) return randomUnit();
  let s = [0, 0, 0];
  for (const { j } of nb) s = add(s, norm(sub(mol.atoms[j].pos, a.pos)));
  if (Math.hypot(...s) < 0.3) {
    // vicini simmetrici: scegli una direzione perpendicolare
    const u = norm(sub(mol.atoms[nb[0].j].pos, a.pos));
    let p = cross(u, randomUnit());
    return norm(add(scale(norm(p), 1), scale(u, -0.33)));
  }
  return norm(add(scale(norm(s), -1), scale(randomUnit(), 0.25)));
}

// ---------- Campo di forze semplificato ----------
// Termini: allungamento dei legami (lunghezze di Pyykkö), repulsione tra domini elettronici
// attorno a ogni atomo (coppie di legame e doppietti liberi, come nel modello VSEPR),
// torsione dei doppi legami (planarità) e dei legami singoli sp³ (conformazione sfalsata),
// repulsione tra atomi non legati.
const LP_DIST = 1.0;
const W_LB = 1.3, W_LL = 2.2;
// Posiziona i doppietti uno alla volta nella direzione più lontana dai domini già presenti
function placeLonePairs(mol, i, count) {
  const a = mol.atoms[i];
  const dirs = mol.neighbors(i).map(n => ({ u: norm(sub(mol.atoms[n.j].pos, a.pos)), w: 1 }));
  const out = [];
  for (let k = 0; k < count; k++) {
    let best = null, bestE = Infinity;
    for (let t = 0; t < 120; t++) {
      const u = randomUnit();
      let e = 0;
      for (const d of dirs) e += d.w / Math.pow(Math.hypot(...sub(u, d.u)) + 1e-3, 3);
      if (e < bestE) { bestE = e; best = u; }
    }
    dirs.push({ u: best, w: 1.3 });
    out.push(add(a.pos, scale(best, LP_DIST)));
  }
  return out;
}
export function optimize(mol, steps = 600, { onStep, anneal = false } = {}) {
  const N = mol.atoms.length;
  if (N < 2) return 0;
  const info = mol.atoms.map((a, i) => mol.analyze(i));
  // inizializza i doppietti liberi come pseudo-particelle vicine all'atomo
  mol.atoms.forEach((a, i) => {
    const lp = info[i].lonePairs;
    if (a.el === 'H' || !lp || !info[i].sigma && lp < 2) { a._lp = []; return; }
    a._lp = a._lp && a._lp.length === lp ? a._lp : placeLonePairs(mol, i, lp);
  });
  const P = []; // posizioni: atomi, poi doppietti
  const owner = [];
  mol.atoms.forEach(a => P.push([...a.pos]));
  mol.atoms.forEach((a, i) => (a._lp || []).forEach(p => { P.push([...p]); owner.push(i); }));
  const lpIndex = [];
  {
    let k = N;
    mol.atoms.forEach((a, i) => { lpIndex[i] = []; (a._lp || []).forEach(() => lpIndex[i].push(k++)); });
  }
  const M = P.length;
  const bonds = mol.bonds.map(b => ({ a: b.a, b: b.b, r0: bondLength(mol.atoms[b.a].el, mol.atoms[b.b].el, b.order), order: b.order }));
  // domini attorno a ogni atomo centrale
  const domains = [];
  mol.atoms.forEach((a, i) => {
    const d = mol.neighbors(i).map(n => ({ p: n.j, w: n.order >= 2 ? 1.15 : 1 }));
    lpIndex[i].forEach(k => d.push({ p: k, w: 1, lp: true }));
    if (d.length >= 2) domains.push({ c: i, d });
  });
  // coppie 1-2 e 1-3 escluse dalla repulsione non legante
  const excl = new Set();
  const key = (i, j) => i < j ? i * 100000 + j : j * 100000 + i;
  for (const b of mol.bonds) excl.add(key(b.a, b.b));
  for (let i = 0; i < N; i++) { const nb = mol.neighbors(i).map(n => n.j); for (const x of nb) for (const y of nb) if (x !== y) excl.add(key(x, y)); }
  // torsioni
  const torsions = [];
  for (const b of mol.bonds) {
    const nA = mol.neighbors(b.a).filter(n => n.j !== b.b).map(n => n.j);
    const nB = mol.neighbors(b.b).filter(n => n.j !== b.a).map(n => n.j);
    if (!nA.length || !nB.length) continue;
    const type = b.order === 2 ? 'planar' : (b.order === 1 && info[b.a].steric === 4 && info[b.b].steric === 4 ? 'staggered' : null);
    if (!type) continue;
    for (const x of nA) for (const y of nB) torsions.push({ i: x, j: b.a, k: b.b, l: y, type });
  }

  const G = Array.from({ length: M }, () => [0, 0, 0]);
  const KB = 60, KD = 15, KT = 2, KNB = 2.0, NREP = 3;
  let E = 0;
  const V = Array.from({ length: M }, () => [0, 0, 0]);
  const DT_MAX = 0.06;
  let dt = 0.01, alpha = 0.1, positive = 0;
  for (let step = 0; step < steps; step++) {
    E = 0;
    for (const g of G) { g[0] = 0; g[1] = 0; g[2] = 0; }
    // legami
    for (const b of bonds) {
      const d = sub(P[b.b], P[b.a]);
      const r = Math.hypot(...d) || 1e-6;
      const f = 2 * KB * (r - b.r0) / r;
      E += KB * (r - b.r0) ** 2;
      for (let k = 0; k < 3; k++) { G[b.a][k] -= f * d[k]; G[b.b][k] += f * d[k]; }
    }
    // doppietti: distanza fissa dall'atomo
    mol.atoms.forEach((a, i) => lpIndex[i].forEach(k => {
      const d = sub(P[k], P[i]);
      const r = Math.hypot(...d) || 1e-6;
      const f = 2 * KB * (r - LP_DIST) / r;
      for (let q = 0; q < 3; q++) { G[i][q] -= f * d[q]; G[k][q] += f * d[q]; }
    }));
    // repulsione tra domini (su versori): E = w / |u_a − u_b|
    for (const { c, d } of domains) {
      const U = d.map(x => { const v = sub(P[x.p], P[c]); const r = Math.hypot(...v) || 1e-6; return { u: scale(v, 1 / r), r }; });
      for (let x = 0; x < d.length; x++) for (let y = x + 1; y < d.length; y++) {
        // pesi VSEPR: doppietto–doppietto > doppietto–legame > legame–legame
        const w = d[x].lp && d[y].lp ? W_LL : (d[x].lp || d[y].lp ? W_LB : 1) * d[x].w * d[y].w;
        const diff = sub(U[x].u, U[y].u);
        const dd = Math.hypot(...diff) || 1e-6;
        E += KD * w / Math.pow(dd, NREP);
        // dE/du_x = −n·w·diff/dd^(n+2) ; proietta sul piano tangente e dividi per r
        const coef = -KD * NREP * w / Math.pow(dd, NREP + 2);
        const gx = scale(diff, coef), gy = scale(diff, -coef);
        const px = sub(gx, scale(U[x].u, dot(gx, U[x].u)));
        const py = sub(gy, scale(U[y].u, dot(gy, U[y].u)));
        for (let k = 0; k < 3; k++) {
          G[d[x].p][k] += px[k] / U[x].r; G[c][k] -= px[k] / U[x].r;
          G[d[y].p][k] += py[k] / U[y].r; G[c][k] -= py[k] / U[y].r;
        }
      }
    }
    // torsioni (gradiente numerico sui 4 atomi)
    for (const t of torsions) {
      const Et = () => torsionEnergy(P, t);
      E += KT * Et();
      for (const idx of [t.i, t.j, t.k, t.l]) for (let k = 0; k < 3; k++) {
        const h = 1e-4, o = P[idx][k];
        P[idx][k] = o + h; const e1 = Et();
        P[idx][k] = o - h; const e2 = Et();
        P[idx][k] = o;
        G[idx][k] += KT * (e1 - e2) / (2 * h);
      }
    }
    // repulsione non legante
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      if (excl.has(key(i, j))) continue;
      const d = sub(P[j], P[i]);
      const r = Math.hypot(...d) || 1e-6;
      const r0 = (mol.atoms[i].el === 'H' ? 1.1 : 1.6) + (mol.atoms[j].el === 'H' ? 1.1 : 1.6);
      if (r >= r0) continue;
      E += KNB * (r0 - r) ** 2;
      const f = -2 * KNB * (r0 - r) / r;
      for (let k = 0; k < 3; k++) { G[i][k] -= f * d[k]; G[j][k] += f * d[k]; }
    }
    // passo di discesa con spostamento massimo limitato
    // FIRE (Fast Inertial Relaxation Engine, Bitzek et al. 2006)
    let power = 0, fnorm = 0, vnorm = 0;
    for (let i = 0; i < M; i++) for (let k = 0; k < 3; k++) {
      power += -G[i][k] * V[i][k]; fnorm += G[i][k] ** 2; vnorm += V[i][k] ** 2;
    }
    fnorm = Math.sqrt(fnorm) || 1e-12; vnorm = Math.sqrt(vnorm);
    if (power > 0) {
      for (let i = 0; i < M; i++) for (let k = 0; k < 3; k++) V[i][k] = (1 - alpha) * V[i][k] + alpha * vnorm * (-G[i][k] / fnorm);
      if (++positive > 5) { dt = Math.min(dt * 1.1, DT_MAX); alpha *= 0.99; }
    } else {
      for (const v of V) { v[0] = 0; v[1] = 0; v[2] = 0; }
      dt *= 0.5; alpha = 0.1; positive = 0;
    }
    for (let i = 0; i < M; i++) {
      for (let k = 0; k < 3; k++) V[i][k] -= G[i][k] * dt;
      let dx = scale(V[i], dt);
      const l = Math.hypot(...dx);
      if (l > 0.1) dx = scale(dx, 0.1 / l);
      P[i] = add(P[i], dx);
    }
    // ricottura: piccole perturbazioni casuali decrescenti per uscire dai minimi locali
    if (anneal && step < steps * 0.4) {
      const amp = 0.04 * (1 - step / (steps * 0.4));
      for (let i = 0; i < M; i++) P[i] = add(P[i], scale(randomUnit(), amp * Math.random()));
    }
    if (onStep && step % 10 === 0) onStep(step);
  }
  // centra e salva
  let c = [0, 0, 0];
  for (let i = 0; i < N; i++) c = add(c, P[i]);
  c = scale(c, 1 / N);
  mol.atoms.forEach((a, i) => { a.pos = sub(P[i], c); a._lp = lpIndex[i].map(k => sub(P[k], c)); });
  return E;
}

function dihedral(p0, p1, p2, p3) {
  const b0 = sub(p0, p1), b1 = norm(sub(p2, p1)), b2 = sub(p3, p2);
  const v = sub(b0, scale(b1, dot(b0, b1)));
  const w = sub(b2, scale(b1, dot(b2, b1)));
  const x = dot(v, w);
  const y = dot(cross(b1, v), w);
  return Math.atan2(y, x);
}
function torsionEnergy(P, t) {
  const phi = dihedral(P[t.i], P[t.j], P[t.k], P[t.l]);
  if (t.type === 'planar') return Math.sin(phi) ** 2 * 3;
  return 0.5 * (1 + Math.cos(3 * phi));
}

// ---------- SMILES ----------
const ORGANIC = ['Cl', 'Br', 'B', 'C', 'N', 'O', 'P', 'S', 'F', 'I'];
const AROMATIC = ['c', 'n', 'o', 's', 'p', 'b'];

export function parseSmiles(smiles) {
  const mol = new Molecule();
  const s = smiles.trim();
  let i = 0;
  let prev = null;
  let bondOrder = null;
  const stack = [];
  const rings = {};
  const aromaticAtoms = new Set();
  const aromaticBonds = new Set();
  const explicitH = {};
  const bracket = new Set();

  const connect = (a) => {
    if (prev !== null) {
      const arom = bondOrder === null && aromaticAtoms.has(prev) && aromaticAtoms.has(a);
      const b = mol.addBond(prev, a, bondOrder || 1);
      if (arom) aromaticBonds.add(b);
    }
    bondOrder = null;
    prev = a;
  };

  while (i < s.length) {
    const ch = s[i];
    if (ch === '(') { stack.push(prev); i++; continue; }
    if (ch === ')') { prev = stack.pop(); i++; continue; }
    if (ch === '-') { bondOrder = 1; i++; continue; }
    if (ch === '=') { bondOrder = 2; i++; continue; }
    if (ch === '#') { bondOrder = 3; i++; continue; }
    if (ch === ':' ) { bondOrder = null; i++; continue; }
    if (ch === '/' || ch === '\\') { i++; continue; } // stereochimica ignorata
    if (ch === '.') { prev = null; i++; continue; }
    if (/\d|%/.test(ch)) {
      let num;
      if (ch === '%') { num = s.slice(i + 1, i + 3); i += 3; } else { num = ch; i++; }
      if (rings[num] != null) {
        const r = rings[num];
        const arom = (r.order === null && bondOrder === null) && aromaticAtoms.has(r.atom) && aromaticAtoms.has(prev);
        const b = mol.addBond(r.atom, prev, bondOrder || r.order || 1);
        if (arom) aromaticBonds.add(b);
        delete rings[num];
        bondOrder = null;
      } else { rings[num] = { atom: prev, order: bondOrder }; bondOrder = null; }
      continue;
    }
    if (ch === '[') {
      const j = s.indexOf(']', i);
      if (j < 0) throw new Error('Parentesi quadra non chiusa');
      const body = s.slice(i + 1, j);
      const m = body.match(/^(\d*)([A-Z][a-z]?|[cnospb])(@*)(H\d*)?([+-]+\d*|[+-]\d+)?$/);
      if (!m) throw new Error(`Atomo non riconosciuto: [${body}]`);
      let el = m[2];
      const arom = AROMATIC.includes(el);
      if (arom) el = el.toUpperCase();
      if (!BY_SYMBOL[el]) throw new Error(`Elemento sconosciuto: ${el}`);
      let charge = 0;
      if (m[5]) {
        const sign = m[5][0] === '+' ? 1 : -1;
        const digits = m[5].replace(/[+-]/g, '');
        charge = sign * (digits ? +digits : m[5].length);
      }
      const a = mol.addAtom(el, randomUnit(), charge);
      bracket.add(a);
      explicitH[a] = m[4] ? (m[4].length > 1 ? +m[4].slice(1) : 1) : 0;
      if (arom) aromaticAtoms.add(a);
      connect(a);
      i = j + 1;
      continue;
    }
    let el = null;
    for (const o of ORGANIC) if (s.startsWith(o, i)) { el = o; break; }
    if (el) { const a = mol.addAtom(el, randomUnit()); connect(a); i += el.length; continue; }
    if (AROMATIC.includes(ch)) {
      const a = mol.addAtom(ch.toUpperCase(), randomUnit());
      aromaticAtoms.add(a);
      connect(a);
      i++;
      continue;
    }
    throw new Error(`Carattere non riconosciuto nello SMILES: "${ch}" (posizione ${i + 1})`);
  }
  if (Object.keys(rings).length) throw new Error('Chiusura di anello non completata');

  // Kekulizzazione: assegna doppi legami alternati agli atomi aromatici che ne hanno bisogno
  if (aromaticBonds.size) kekulize(mol, aromaticAtoms, aromaticBonds, explicitH, bracket);

  // idrogeni: impliciti per gli atomi "organici", espliciti per quelli tra parentesi
  const n0 = mol.atoms.length;
  for (let a = 0; a < n0; a++) {
    const k = bracket.has(a) ? explicitH[a] : mol.missingH(a);
    for (let t = 0; t < k; t++) { const h = mol.addAtom('H', add(mol.atoms[a].pos, randomUnit())); mol.addBond(a, h, 1); }
  }
  layout(mol);
  return mol;
}

function kekulize(mol, aromAtoms, aromBonds, explicitH, bracket) {
  // un atomo aromatico ha bisogno di un doppio legame se la sua valenza non è già soddisfatta
  const need = new Set();
  for (const a of aromAtoms) {
    const at = mol.atoms[a];
    const used = mol.bondOrderSum(a) + (bracket.has(a) ? explicitH[a] : 0);
    const allowed = allowedValences(at.el, at.charge || 0);
    const v = allowed[0];
    const hasExternalDouble = mol.neighbors(a).some(n => n.order >= 2);
    if (hasExternalDouble) continue;
    if (bracket.has(a)) { if (used < v) need.add(a); continue; }
    // C aromatico: 3 legami σ + doppio; N piridinico (2 vicini): doppio; O, S, N pirrolico: no
    const deg = mol.neighbors(a).length;
    if (at.el === 'C' || at.el === 'B') need.add(a);
    else if (at.el === 'N' || at.el === 'P') { if (deg === 2) need.add(a); }
  }
  const edges = [...aromBonds].filter(b => need.has(b.a) && need.has(b.b));
  const match = new Map();
  const adj = new Map();
  for (const a of need) adj.set(a, []);
  for (const e of edges) { adj.get(e.a).push({ to: e.b, e }); adj.get(e.b).push({ to: e.a, e }); }
  // abbinamento massimo per cammini aumentanti (grafo piccolo)
  const tryAugment = (u, seen) => {
    for (const { to, e } of adj.get(u)) {
      if (seen.has(to)) continue;
      seen.add(to);
      if (!match.has(to) || tryAugment(match.get(to), seen)) { match.set(to, u); match.set(u, to); return true; }
    }
    return false;
  };
  for (const u of need) if (!match.has(u)) tryAugment(u, new Set([u]));
  for (const e of edges) if (match.get(e.a) === e.b) e.order = 2;
}

// Coordinate iniziali: immersione 3D delle distanze topologiche (MDS classico), poi ottimizzazione.
// Per le molecole piccole si provano più partenze e si tiene la geometria a energia minima.
export function layout(mol, steps = 2000) {
  const N = mol.atoms.length;
  if (N === 0) return;
  const base = mdsCoordinates(mol);
  const tries = N <= 8 ? 8 : N <= 20 ? 3 : 1;
  let best = null, bestE = Infinity;
  for (let t = 0; t < tries + 1; t++) {
    const m = mol.clone();
    if (t === tries) {
      // ultimo tentativo: geometria ideale VSEPR per gli atomi ipervalenti (numero sterico 5 o 6)
      if (!applyVseprTemplates(m, base)) continue;
      const E = optimize(m, steps, { anneal: false });
      if (E < bestE) { bestE = E; best = m; }
      continue;
    }
    // metà dei tentativi parte dall'immersione MDS, l'altra metà da posizioni casuali
    const randomStart = t % 2 === 1 && N <= 8;
    m.atoms.forEach((a, i) => { a.pos = randomStart ? scale(randomUnit(), 2 * Math.random()) : add(base[i], scale(randomUnit(), 0.3)); a._lp = null; });
    const E = optimize(m, steps, { anneal: true });
    if (E < bestE) { bestE = E; best = m; }
  }
  mol.atoms.forEach((a, i) => { a.pos = best.atoms[i].pos; a._lp = best.atoms[i]._lp; });
}

// Direzioni ideali dei domini; i doppietti occupano per primi le posizioni preferite
// (equatoriali nella bipiramide trigonale, opposte nell'ottaedro)
const TEMPLATES = {
  5: { lpOrder: [2, 3, 4, 0, 1], dirs: [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-0.5, 0.866, 0], [-0.5, -0.866, 0]] },
  6: { lpOrder: [0, 1, 2, 3, 4, 5], dirs: [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]] },
};
function applyVseprTemplates(mol, base) {
  let applied = false;
  mol.atoms.forEach((a, i) => { a.pos = [...base[i]]; a._lp = null; });
  mol.atoms.forEach((a, i) => {
    if (a.el === 'H') return;
    const an = mol.analyze(i);
    const T = TEMPLATES[an.sigma + an.lonePairs];
    if (!T) return;
    applied = true;
    const lpSlots = T.lpOrder.slice(0, an.lonePairs);
    const bondSlots = T.lpOrder.slice(an.lonePairs);
    a._lp = lpSlots.map(k => add(a.pos, scale(T.dirs[k], LP_DIST)));
    mol.neighbors(i).forEach((n, idx) => {
      const target = add(a.pos, scale(T.dirs[bondSlots[idx]], bondLength(a.el, mol.atoms[n.j].el, n.order)));
      const shift = sub(target, mol.atoms[n.j].pos);
      // sposta rigidamente tutto il ramo che parte da j (senza ripassare per i)
      const seen = new Set([i, n.j]);
      const stack = [n.j];
      while (stack.length) {
        const x = stack.pop();
        mol.atoms[x].pos = add(mol.atoms[x].pos, shift);
        for (const m of mol.neighbors(x)) if (!seen.has(m.j)) { seen.add(m.j); stack.push(m.j); }
      }
    });
  });
  return applied;
}

function mdsCoordinates(mol) {
  const N = mol.atoms.length;
  const INF = 1e9;
  const D = Array.from({ length: N }, () => new Array(N).fill(INF));
  for (let i = 0; i < N; i++) {
    D[i][i] = 0;
    const q = [i];
    while (q.length) {
      const x = q.shift();
      for (const { j } of mol.neighbors(x)) if (D[i][j] === INF) { D[i][j] = D[i][x] + 1; q.push(j); }
    }
  }
  // distanza "attesa" in funzione del numero di legami; componenti separate a 8 Å
  const T = D.map(r => r.map(k => k === INF ? 8 : k === 0 ? 0 : 1.45 * Math.pow(k, 0.85)));
  // doppia centratura: B = −½ J D² J
  const B = T.map(r => r.map(v => v * v));
  const rowMean = B.map(r => r.reduce((a, b) => a + b, 0) / N);
  const all = rowMean.reduce((a, b) => a + b, 0) / N;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) B[i][j] = -0.5 * (B[i][j] - rowMean[i] - rowMean[j] + all);
  // tre autovettori dominanti per iterazione delle potenze con deflazione
  const coords = Array.from({ length: N }, () => [0, 0, 0]);
  for (let d = 0; d < 3; d++) {
    let v = Array.from({ length: N }, () => Math.random() - 0.5);
    let lambda = 0;
    for (let it = 0; it < 200; it++) {
      const w = B.map(r => r.reduce((s, x, j) => s + x * v[j], 0));
      const l = Math.hypot(...w) || 1e-12;
      lambda = l;
      v = w.map(x => x / l);
    }
    const sc = Math.sqrt(Math.max(lambda, 1e-6));
    for (let i = 0; i < N; i++) coords[i][d] = v[i] * sc;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) B[i][j] -= lambda * v[i] * v[j];
  }
  return coords;
}

function freeDirectionPlaced(mol, i, placed) {
  const a = mol.atoms[i];
  const nb = mol.neighbors(i).filter(n => placed.has(n.j));
  if (!nb.length) return randomUnit();
  let s = [0, 0, 0];
  for (const { j } of nb) s = add(s, norm(sub(mol.atoms[j].pos, a.pos)));
  const r = randomUnit();
  if (Math.hypot(...s) < 0.3) return norm(cross(norm(sub(mol.atoms[nb[0].j].pos, a.pos)), r));
  return norm(add(scale(norm(s), -1), scale(r, 0.7)));
}
