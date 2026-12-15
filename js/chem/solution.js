// Motore chimico delle soluzioni acquose.
//
// Modello:
//  • Ogni soluto è un "componente" (vedi species.js) di cui si conserva la quantità totale.
//  • Il pH si ottiene risolvendo esattamente il bilancio di carica
//        [H⁺] − [OH⁻] + Σ C·(carica media del componente) = 0
//    con frazioni di distribuzione (α) calcolate da Ka; Kw e Ka dipendono dalla temperatura (van 't Hoff).
//  • I solidi poco solubili precipitano/si sciolgono finché il prodotto ionico Q = Ksp.
//  • Il calore si calcola come differenza di entalpia tra lo stato prima e dopo il mescolamento.
//  • Metalli (redox) e svolgimento di gas sono processi cinetici, simulati nel tempo.
//  • Le costanti di equilibrio valgono per le ATTIVITÀ: a = γ·c, con γ dall'equazione di Davies
//        log γ = −A z² (√I/(1+√I) − 0,3 I)      (I = forza ionica, A ≈ 0,509 a 25 °C)
//    e il pH è −log a(H⁺), cioè ciò che misura un pH-metro. La forza ionica si trova per iterazione.
// Approssimazioni dichiarate: Davies è affidabile fino a I ≈ 0,5 mol/L (oltre è solo indicativa),
// γ = 1 per le specie neutre, volumi additivi, densità ≈ 1 g/mL, capacità termica dell'acqua,
// Ksp indipendenti dalla temperatura.
import { COMPONENTS, COMPLEXES, DIMERS, SOLIDS, METALS, INDICATORS, ION_TO_METAL, universalAbsorbance } from './species.js';
import { massOf } from './formula.js';

const R = 8.314462618e-3; // kJ/(mol·K)
const LN10 = Math.LN10;
const DH_WATER = 55.84; // kJ/mol, H₂O → H⁺ + OH⁻
const CP_WATER = 4.184; // J/(g·K)
const GLASS_HEAT_CAPACITY = 80; // J/K, becher in vetro
const EPS = 1e-15;
// Entalpie standard di formazione (kJ/mol, NBS/NIST) dei prodotti delle reazioni con acidi ossidanti
const DHF = { NO: 90.29, NO2: 33.18, SO2: -296.83, H2O: -285.83 };
// Acido solforico "concentrato": sopra ~11 mol/L diventa ossidante (zolfo +6 → +4)
const SULF_CONC = 11;
// Acido nitrico: sopra ~8 mol/L il prodotto principale è NO₂ invece di NO (transizione empirica)
const NITRIC_NO2 = 8;

// Acidi concentrati: il modello delle soluzioni diluite non ne descrive l'entalpia né il punto di ebollizione.
// φ(c) = entalpia in eccesso (kJ per mol di acido) rispetto alla soluzione diluita, dalle entalpie integrali di soluzione
// (NBS Tables of Chemical Thermodynamic Properties, 1982); è una funzione di stato della concentrazione, quindi il calore
// è lo stesso versando l'acido nell'acqua o l'acqua nell'acido (cambia solo dove si libera: da qui il pericolo).
const PHI_SULF = [[0.1, 0], [0.54, 0.7], [1.05, 1.7], [2.02, 2.9], [4.46, 7.0], [7.36, 16.2], [9.83, 25.2], [11.76, 32.1], [14.52, 45.7], [18.76, 73.5]];
const PHI_NITRIC = [[1.07, 0], [2.07, 0.3], [4.66, 1.7], [7.9, 5.7], [10.89, 10.3], [13.37, 14.3], [17.24, 19.9], [23.96, 33.3]];
// Temperatura di ebollizione (°C) delle soluzioni acquose degli acidi (CRC Handbook); HNO₃ forma un azeotropo a 120,5 °C (68%).
const TB_SULF = [[0, 100], [1.1, 101], [2.3, 102.5], [4.6, 111], [7.1, 123], [9.17, 141], [11.5, 166], [14.1, 203], [16.65, 262], [17.97, 310], [18.4, 338]];
const TB_NITRIC = [[0, 100], [5, 104], [10, 111], [15.2, 120.5]];
const NITRIC_AZEO = 15.2;
function interp(tab, x) {
  if (x <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) {
    const [x0, y0] = tab[i - 1], [x1, y1] = tab[i];
    return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return tab[tab.length - 1][1];
}

export const AMBIENT_T = 25;
// activity: true = coefficienti di attività di Davies; false = soluzione ideale (γ = 1)
export const settings = { activity: true };
export const DAVIES_MAX_I = 0.5;

export function pKw(Tc) {
  const T = Tc + 273.15;
  return 4470.99 / T - 6.0875 + 0.01706 * T; // Harned & Owen
}

function makeContext(Tc) {
  const T = Tc + 273.15;
  const cum = {}, cumH = {};
  for (const [id, c] of Object.entries(COMPONENTS)) {
    const lk = [0], hk = [0];
    c.pKa.forEach((pKa, j) => {
      const dH = c.dH ? c.dH[j] || 0 : 0;
      const logKa = -pKa - dH / (R * LN10) * (1 / T - 1 / 298.15);
      lk.push(lk[j] + logKa);
      hk.push(hk[j] + dH);
    });
    cum[id] = lk; cumH[id] = hk;
  }
  // costanti di formazione dei complessi alla temperatura T (van 't Hoff)
  const cxLogB = {};
  for (const [id, c] of Object.entries(COMPLEXES)) cxLogB[id] = c.logB - c.dH / (R * LN10) * (1 / T - 1 / 298.15);
  const dimLogB = {};
  for (const [m, d] of Object.entries(DIMERS)) dimLogB[m] = d.logB;
  return { Tc, logKw: -pKw(Tc), cum, cumH, cxLogB, dimLogB, lgH: 0, lgOH: 0, I: 0, lg: z => 0 };
}

// Costante A dell'equazione di Debye–Hückel/Davies in funzione della temperatura (°C)
export function daviesA(Tc) { return 0.4883 + 8.074e-4 * Tc; }

export function logGamma(z, I, Tc) {
  if (!z || !(I > 0)) return 0;
  const Ic = Math.min(I, 1); // oltre I = 1 l'equazione non ha più senso fisico
  const sq = Math.sqrt(Ic);
  return -daviesA(Tc) * z * z * (sq / (1 + sq) - 0.3 * Ic);
}

// Contesto "condizionale": costanti espresse in concentrazioni per una data forza ionica,
// in modo che le frazioni α restino frazioni di concentrazione con log a(H⁺) come variabile.
function activityContext(base, I) {
  if (!(I > 0)) return base;
  const Tc = base.Tc;
  const lgt = new Float64Array(9);
  for (let z = -4; z <= 4; z++) lgt[z + 4] = logGamma(z, I, Tc);
  const lg = z => (z >= -4 && z <= 4 ? lgt[z + 4] : logGamma(z, I, Tc));
  const cum = {};
  for (const [id, c] of Object.entries(COMPONENTS)) {
    const lk = base.cum[id];
    if (lk.length === 1) { cum[id] = lk; continue; }
    const g0 = lg(c.z0);
    cum[id] = lk.map((v, i) => v + g0 - lg(c.z0 - i));
  }
  // β' = β · γ(M) · γ(L)ⁿ / γ(MLₙ)
  const cxLogB = {};
  for (const [id, c] of Object.entries(COMPLEXES))
    cxLogB[id] = base.cxLogB[id] + lg(COMPONENTS[c.metal].z0) + c.n * lg(COMPONENTS[c.lig].z0 - c.lvl) - lg(c.z);
  // [M₂(OH)₂] = *β₂₂·(γ_M[M])² / (γ_D·a(H⁺)²)
  const dimLogB = {};
  for (const [m, d] of Object.entries(DIMERS)) dimLogB[m] = base.dimLogB[m] + 2 * lg(COMPONENTS[m].z0) - lg(d.z);
  return { ...base, cum, cxLogB, dimLogB, lg, lgH: lg(1), lgOH: lg(-1), I };
}

const ctxCache = new Map();
function ctxFor(Tc) {
  const key = Math.round(Tc * 100) / 100;
  let c = ctxCache.get(key);
  if (!c) { c = makeContext(key); if (ctxCache.size > 500) ctxCache.clear(); ctxCache.set(key, c); }
  return c;
}

export function alphas(id, logh, ctx) {
  const lk = ctx.cum[id];
  const n = lk.length;
  if (n === 1) return [1];
  const L = new Array(n);
  let max = -Infinity;
  for (let i = 0; i < n; i++) { L[i] = lk[i] - i * logh; if (L[i] > max) max = L[i]; }
  let s = 0;
  for (let i = 0; i < n; i++) { L[i] = Math.pow(10, L[i] - max); s += L[i]; }
  for (let i = 0; i < n; i++) L[i] /= s;
  return L;
}

// log10 della frazione α del livello "lvl" e carica media di un sistema acido-base
function logAlpha(lk, lvl, logh) {
  const n = lk.length;
  if (n === 1) return 0;
  let max = -Infinity;
  for (let i = 0; i < n; i++) { const L = lk[i] - i * logh; BUF[i] = L; if (L > max) max = L; }
  let s = 0;
  for (let i = 0; i < n; i++) s += Math.pow(10, BUF[i] - max);
  return BUF[lvl] - max - Math.log10(s);
}
function avgChargeLk(lk, z0, logh) {
  const n = lk.length;
  if (n === 1) return z0;
  let max = -Infinity;
  for (let i = 0; i < n; i++) { const L = lk[i] - i * logh; BUF[i] = L; if (L > max) max = L; }
  let sum = 0, q = 0;
  for (let i = 0; i < n; i++) { const w = Math.pow(10, BUF[i] - max); sum += w; q += w * (z0 - i); }
  return q / sum;
}

// ---------- Complessi metallo–legante ----------
// Incognite: concentrazione libera del legante nella forma attiva (per esempio [NH₃]) per ogni legante.
// Dato [L], il bilancio di massa del metallo dà subito il metallo libero:
//     [M] = C_M / (1/α₀(M) + Σ βⱼ [L]ⁿʲ)
// e il bilancio di massa del legante  C_L = [L]/α(L) + Σ nⱼ [MLⱼ]  si risolve con Newton (con intervallo di sicurezza),
// alternando i leganti (Gauss–Seidel) se sono più di uno.
const WARM = {}; // ultima soluzione per legante: punto di partenza per il calcolo successivo
function cxPlan(diss, V, ctx) {
  let found = null;
  for (const id in COMPLEXES) {
    const c = COMPLEXES[id];
    if (diss[c.metal] > EPS && diss[c.lig] > EPS) (found ||= []).push(c);
  }
  let dims = null;
  for (const m in DIMERS) if (diss[m] / V > 1e-5) (dims ||= []).push(m);
  if (!found && !dims) return null;
  found ||= [];
  const metals = [], ligs = [], mIdx = {}, lIdx = {};
  for (const m of dims || []) { mIdx[m] = metals.length; metals.push({ id: m, T: diss[m] / V, lk: ctx.cum[m], z0: COMPONENTS[m].z0, cx: [], dim: ctx.dimLogB[m], dz: DIMERS[m].z }); }
  for (const c of found) {
    if (!(c.metal in mIdx)) { mIdx[c.metal] = metals.length; metals.push({ id: c.metal, T: diss[c.metal] / V, lk: ctx.cum[c.metal], z0: COMPONENTS[c.metal].z0, cx: [] }); }
    if (!(c.lig in lIdx)) { lIdx[c.lig] = ligs.length; ligs.push({ id: c.lig, T: diss[c.lig] / V, lk: ctx.cum[c.lig], z0: COMPONENTS[c.lig].z0, lvl: c.lvl, x: WARM[c.lig], metals: [] }); }
  }
  const list = found.map(c => ({ c, m: mIdx[c.metal], l: lIdx[c.lig], n: c.n, logB: ctx.cxLogB[c.id], z: c.z, conc: 0 }));
  for (const j of list) {
    metals[j.m].cx.push(j);
    if (!ligs[j.l].metals.includes(j.m)) ligs[j.l].metals.push(j.m);
  }
  return { metals, ligs, list, involved: new Set([...Object.keys(mIdx), ...Object.keys(lIdx)]) };
}

function cxSolve(plan, logh) {
  const { metals, ligs } = plan;
  for (const m of metals) { m.la0 = logAlpha(m.lk, 0, logh); m.a = m.dim != null ? 2 * Math.pow(10, m.dim - 2 * logh) : 0; }
  // metallo libero dal bilancio  C_M = b·[M] + a·[M]²  (a = 2·*β₂₂/a(H⁺)², dimero)
  const solveM = (m, b) => {
    if (!m.a) return [m.T / b, b];
    const sq = Math.sqrt(b * b + 4 * m.a * m.T);
    return [2 * m.T / (b + sq), sq]; // forma numericamente stabile di (−b + √Δ)/(2a)
  };
  for (const l of ligs) {
    l.la = logAlpha(l.lk, l.lvl, logh);
    l.hi = Math.log10(l.T) + l.la; // tutto il legante libero
    if (!(l.x <= l.hi && l.x > l.hi - 40)) l.x = l.hi - 1;
  }
  // residuo del bilancio del legante e sua derivata esatta rispetto a log[L]
  const evalLig = (l, li, x) => {
    const free = Math.pow(10, x - l.la);
    let Rv = free - l.T, dR = LN10 * free;
    for (const mi of l.metals) {
      const m = metals[mi];
      let b = Math.pow(10, -m.la0);
      for (const j of m.cx) { j.w = Math.pow(10, j.logB + j.n * (j.l === li ? x : ligs[j.l].x)); b += j.w; }
      const [M, sq] = solveM(m, b);
      let S1 = 0, S2 = 0;
      for (const j of m.cx) if (j.l === li) { S1 += j.n * j.w; S2 += j.n * j.n * j.w; }
      // legante legato B = [M]·S1;  dB/dx = ln10·[M]·(S2 − S1²/√Δ)
      Rv += M * S1;
      dR += LN10 * M * (S2 - S1 * S1 / sq);
    }
    return [Rv, dR];
  };
  const sweeps = ligs.length > 1 ? 60 : 1;
  for (let sw = 0; sw < sweeps; sw++) {
    let maxd = 0;
    for (let li = 0; li < ligs.length; li++) {
      const l = ligs[li];
      let lo = l.hi - 40, hi = l.hi, x = l.x;
      const x0 = x;
      for (let it = 0; it < 80; it++) {
        const [Rv, dR] = evalLig(l, li, x);
        if (Math.abs(Rv) <= 1e-13 * l.T) break;
        if (Rv > 0) hi = x; else lo = x;
        let xn = x - Rv / dR; // dR = dR/d(log₁₀ L)
        if (!(xn > lo && xn < hi)) xn = (lo + hi) / 2;
        if (Math.abs(xn - x) < 1e-14) { x = xn; break; }
        x = xn;
      }
      l.x = x;
      maxd = Math.max(maxd, Math.abs(x - x0));
    }
    if (maxd < 1e-11) break;
  }
  // concentrazioni finali
  for (const m of metals) {
    let b = Math.pow(10, -m.la0);
    for (const j of m.cx) { j.w = Math.pow(10, j.logB + j.n * ligs[j.l].x); b += j.w; }
    const [M] = solveM(m, b);          // metallo libero nella forma Mⁿ⁺(aq)
    m.free = M * Math.pow(10, -m.la0); // metallo non complessato (aquo + idrosso mononucleari)
    m.dimer = m.a * M * M / 2;
    for (const j of m.cx) j.conc = M * j.w;
  }
  for (const l of ligs) { l.free = Math.pow(10, l.x - l.la); WARM[l.id] = l.x; }
}

// Concentrazioni (mol/L) dei componenti non complessati e dei complessi, a pH dato
export function speciesAt(diss, V, logh, ctx) {
  const free = {};
  for (const k in diss) if (diss[k] > EPS) free[k] = diss[k] / V;
  const cx = [], dim = [];
  const plan = cxPlan(diss, V, ctx);
  if (plan) {
    cxSolve(plan, logh);
    for (const m of plan.metals) free[m.id] = m.free;
    for (const l of plan.ligs) free[l.id] = l.free;
    for (const j of plan.list) cx.push({ id: j.c.id, c: j.conc });
    for (const m of plan.metals) if (m.a) dim.push({ metal: m.id, c: m.dimer });
  }
  return { free, cx, dim };
}

function ionicStrength(diss, V, logh, ctx) {
  const st = speciesAt(diss, V, logh, ctx);
  let I = Math.pow(10, logh - ctx.lgH) + Math.pow(10, ctx.logKw - logh - ctx.lgOH);
  for (const [id, c] of Object.entries(st.free)) {
    const z0 = COMPONENTS[id].z0;
    const a = alphas(id, logh, ctx);
    for (let i = 0; i < a.length; i++) { const z = z0 - i; I += c * a[i] * z * z; }
  }
  for (const x of st.cx) { const z = COMPLEXES[x.id].z; I += x.c * z * z; }
  for (const x of st.dim) { const z = DIMERS[x.metal].z; I += x.c * z * z; }
  return I / 2;
}

// Speciazione senza solidi, con iterazione sulla forza ionica
export function speciate(diss, V, Tc) {
  const base = ctxFor(Tc);
  let ctx = base, logh = solveLogH(diss, V, base), I = 0;
  if (!settings.activity) return { logh, ctx, I };
  for (let it = 0; it < 30; it++) {
    const In = ionicStrength(diss, V, logh, ctx);
    if (Math.abs(In - I) < 1e-7 + 1e-5 * In) { I = In; break; }
    I = In;
    ctx = activityContext(base, I);
    logh = solveLogH(diss, V, ctx);
  }
  return { logh, ctx, I };
}

// Risolve il bilancio di carica (in concentrazioni): restituisce log10 a(H⁺)
const BUF = new Float64Array(16);
export function solveLogH(diss, V, ctx) {
  const plan = cxPlan(diss, V, ctx);
  const list = [];
  let strong = 0;
  for (const k in diss) {
    const n = diss[k];
    if (!(n > EPS)) continue;
    if (plan && plan.involved.has(k)) continue;
    const lk = ctx.cum[k];
    if (lk.length === 1) strong += n / V * COMPONENTS[k].z0;
    else list.push(n / V, lk, COMPONENTS[k].z0);
  }
  const logKw = ctx.logKw, lgH = ctx.lgH, lgOH = ctx.lgOH;
  const f = pH => {
    const logh = -pH;
    let s = Math.pow(10, logh - lgH) - Math.pow(10, logKw - logh - lgOH) + strong;
    for (let j = 0; j < list.length; j += 3) s += list[j] * avgChargeLk(list[j + 1], list[j + 2], logh);
    if (plan) {
      cxSolve(plan, logh);
      for (const m of plan.metals) s += m.free * avgChargeLk(m.lk, m.z0, logh);
      for (const l of plan.ligs) s += l.free * avgChargeLk(l.lk, l.z0, logh);
      for (const j of plan.list) s += j.conc * j.z;
      for (const m of plan.metals) if (m.a) s += m.dimer * m.dz;
    }
    return s;
  };
  return -brent(f, -2, 16);
}

// Radice di una funzione decrescente nell'intervallo [a, b] (metodo di Brent: bisezione + secante + interpolazione inversa)
function brent(f, a, b, tol = 1e-12) {
  let fa = f(a), fb = f(b);
  if (fa <= 0) return a;
  if (fb >= 0) return b;
  let c = a, fc = fa, d = b - a, e = d;
  for (let it = 0; it < 100; it++) {
    if ((fb > 0) === (fc > 0)) { c = a; fc = fa; d = e = b - a; }
    if (Math.abs(fc) < Math.abs(fb)) { a = b; b = c; c = a; fa = fb; fb = fc; fc = fa; }
    const tol1 = 2e-16 * Math.abs(b) + tol / 2, xm = (c - b) / 2;
    if (Math.abs(xm) <= tol1 || fb === 0) return b;
    if (Math.abs(e) >= tol1 && Math.abs(fa) > Math.abs(fb)) {
      const s = fb / fa;
      let p, q;
      if (a === c) { p = 2 * xm * s; q = 1 - s; }
      else { const qq = fa / fc, r = fb / fc; p = s * (2 * xm * qq * (qq - r) - (b - a) * (r - 1)); q = (qq - 1) * (r - 1) * (s - 1); }
      if (p > 0) q = -q; else p = -p;
      if (2 * p < Math.min(3 * xm * q - Math.abs(tol1 * q), Math.abs(e * q))) { e = d; d = p / q; }
      else { d = xm; e = d; }
    } else { d = xm; e = d; }
    a = b; fa = fb;
    b += Math.abs(d) > tol1 ? d : (xm > 0 ? tol1 : -tol1);
    fb = f(b);
  }
  return b;
}

function round(x, d = 3) { const p = 10 ** d; return Math.round(x * p) / p; }

export class Solution {
  constructor() {
    this.V = 0;            // volume (L)
    this.T = AMBIENT_T;    // temperatura (°C)
    this.comps = {};       // moli totali di ogni componente (disciolto + nei precipitati)
    this.solids = {};      // moli di precipitato
    this.settled = {};     // moli di precipitato depositate sul fondo
    this.metals = {};      // { Mg: moli }
    this.indicators = {};  // gocce
    this.gasOut = { CO2: 0, H2: 0, NO: 0, NO2: 0, SO2: 0 };
    this.gasRate = { CO2: 0, H2: 0, NO: 0, NO2: 0, SO2: 0 };
    this.result = null;
    this.events = [];
    this.lastEqT = null;
    this.dirty = true;
  }

  clone() {
    const s = new Solution();
    s.V = this.V; s.T = this.T;
    s.comps = { ...this.comps }; s.solids = { ...this.solids }; s.settled = { ...this.settled };
    s.metals = { ...this.metals }; s.indicators = { ...this.indicators };
    s.gasOut = { ...this.gasOut };
    s.result = this.result; s.dirty = this.dirty; s.lastI = this.lastI;
    return s;
  }

  get massG() { return this.V * 1000; }
  get heatCapacity() { return CP_WATER * this.massG + GLASS_HEAT_CAPACITY; }
  isEmpty() { return this.V < 1e-7 && !Object.values(this.metals).some(n => n > 0) && !Object.values(this.solids).some(n => n > 0); }

  // ---------- Aggiunte ----------
  _mixIn(other, extraHeat_kJ = 0, otherT = AMBIENT_T) {
    // Entalpia prima del mescolamento
    this._ensureEq();
    const T0 = this.T;
    const Hbefore = this.enthalpyState() + other.enthalpyState();
    const prevSolids = { ...this.solids };
    const C1 = this.V > 0 ? this.heatCapacity : GLASS_HEAT_CAPACITY;
    const C2 = CP_WATER * other.massG;
    const Tmix = (C1 * this.T + C2 * otherT) / (C1 + C2);
    this.V += other.V;
    for (const [k, v] of Object.entries(other.comps)) this.comps[k] = (this.comps[k] || 0) + v;
    for (const [k, v] of Object.entries(other.solids)) this.solids[k] = (this.solids[k] || 0) + v;
    for (const [k, v] of Object.entries(other.indicators)) this.indicators[k] = (this.indicators[k] || 0) + v;
    this.T = Tmix;
    this.dirty = true;
    this.equilibrate();
    const Hafter = this.enthalpyState();
    let q = Hbefore - Hafter + extraHeat_kJ; // kJ rilasciati
    if (this.pendingHeat) { q += this.pendingHeat; this.pendingHeat = 0; }
    if (this.V > 0) this.T += q * 1000 / this.heatCapacity;
    this.equilibrate(true);
    this._solidEvents(prevSolids);
    this._complexEvents();
    return { q, dT: this.T - T0 };
  }

  addWater(VL) {
    const w = new Solution();
    w.V = VL;
    const cS = this.V > 0 ? Math.max((this.comps.sulfate || 0), (this.comps.NO3 || 0) * 0.5) / this.V : 0;
    if (cS >= 10 && VL > 0.05 * this.V)
      this.events.push({ type: 'warn', text: '⚠ Hai versato acqua su un acido concentrato! Nella realtà il calore si libera tutto nel primo strato d\'acqua, che può bollire e far schizzare l\'acido. Si versa sempre l\'acido nell\'acqua, lentamente.' });
    return this._mixIn(w);
  }

  addSolution(reagent, conc, VL) {
    const s = new Solution();
    s.V = VL;
    const n = conc * VL;
    for (const [k, v] of Object.entries(reagent.comps)) s.comps[k] = v * n;
    s.equilibrate();
    // (l'entalpia di diluizione degli acidi concentrati è nella funzione di stato enthalpyState)
    const concentrated = conc >= 10 && (reagent.comps.sulfate || reagent.comps.NO3) && !reagent.comps.Na && !reagent.comps.K;
    if (concentrated && this.V > 0)
      this.events.push({ type: 'info', text: 'Acido concentrato versato nell\'acqua: è il modo corretto ("prima l\'acqua, poi l\'acido"). Il calore di diluizione scalda la soluzione.' });
    // acqua (o soluzione diluita) versata su un acido concentrato: pericolo di schizzi
    const cS = this.V > 0 ? Math.max((this.comps.sulfate || 0), (this.comps.NO3 || 0) * 0.5) / this.V : 0;
    if (cS >= 10 && VL > 0.05 * this.V && !concentrated)
      this.events.push({ type: 'warn', text: '⚠ Hai versato acqua su un acido concentrato! Nella realtà il calore si libera tutto nel primo strato d\'acqua, che può bollire e far schizzare l\'acido. Si versa sempre l\'acido nell\'acqua, lentamente.' });
    return this._mixIn(s);
  }

  addSolid(reagent, massG) {
    const M = massOf(reagent.formula);
    const n = massG / M;
    const prevSolids = { ...this.solids };
    this._ensureEq();
    const Hbefore = this.enthalpyState();
    const T0 = this.T;
    let extra = 0;
    for (const [k, v] of Object.entries(reagent.comps)) this.comps[k] = (this.comps[k] || 0) + v * n;
    if (reagent.solid) {
      // solido poco solubile: entra come precipitato già depositato; l'equilibrio deciderà quanto se ne scioglie
      this.solids[reagent.solid] = (this.solids[reagent.solid] || 0) + n;
      this.settled[reagent.solid] = (this.settled[reagent.solid] || 0) + n;
    } else {
      // calore di soluzione: H(solido) = H(ioni nello stato di riferimento diluito) − ΔH_sol
      const ref = new Solution();
      ref.V = Math.max(0.1, n * 10);
      for (const [k, v] of Object.entries(reagent.comps)) ref.comps[k] = v * n;
      ref.equilibrate();
      extra = ref.enthalpyState() - (reagent.dHsol || 0) * n;
    }
    this.dirty = true;
    if (this.V <= 0) {
      // becher senza liquido: il calore si libererà quando si aggiungerà acqua
      this.pendingHeat = (this.pendingHeat || 0) + extra;
      this.result = null;
      return { n, M, q: 0, dT: 0 };
    }
    this.equilibrate();
    const q = Hbefore + extra - this.enthalpyState();
    this.T += q * 1000 / this.heatCapacity;
    this.equilibrate(true);
    this._solidEvents(prevSolids);
    this._complexEvents();
    return { n, M, q, dT: this.T - T0 };
  }

  addMetal(metalId, massG) {
    const M = massOf(METALS[metalId].symbol);
    const n = massG / M;
    this.metals[metalId] = (this.metals[metalId] || 0) + n;
    this.events.push({ type: 'metal', text: `Aggiunto ${METALS[metalId].name.toLowerCase()}: ${massG.toFixed(3)} g (${(n * 1000).toFixed(2)} mmol)` });
    return { n, M };
  }

  addIndicator(id, drops) {
    this.indicators[id] = (this.indicators[id] || 0) + drops;
    // 1 goccia ≈ 0,05 mL
    if (this.V > 0 || drops > 0) this.V += drops * 0.05e-3;
    this.dirty = true;
    this.equilibrate();
  }

  // ---------- Equilibrio ----------
  _ensureEq() { if (this.dirty || !this.result) this.equilibrate(); return this.result; }

  dissolved(p = this.solids) {
    const d = { ...this.comps };
    for (const [sid, n] of Object.entries(p)) {
      if (!n) continue;
      for (const [c, nu] of SOLIDS[sid].ions) if (c !== 'OH') d[c] = (d[c] || 0) - nu * n;
    }
    for (const k in d) if (d[k] < 0) d[k] = 0;
    return d;
  }

  equilibrate(force = false) {
    if (!force && !this.dirty && this.result && Math.abs(this.T - this.lastEqT) < 0.05) return this.result;
    if (this.V < 1e-7) { this.result = null; this.dirty = false; return null; }
    const base = ctxFor(this.T);
    // forza ionica: si parte dal valore precedente (convergenza rapida) e si itera
    let I = settings.activity ? (this.lastI || 0) : 0;
    let ctx = I > 0 ? activityContext(base, I) : base;
    const V = this.V;
    const cand = Object.keys(SOLIDS).filter(sid => SOLIDS[sid].ions.every(([c]) => c === 'OH' || (this.comps[c] || 0) > EPS));
    for (const sid of Object.keys(this.solids)) if (!cand.includes(sid)) { delete this.solids[sid]; delete this.settled[sid]; }
    const p = {};
    for (const sid of cand) p[sid] = this.solids[sid] || 0;

    const logQ = (sid, st, logh) => {
      let s = 0;
      for (const [c, nu, lvl = 0] of SOLIDS[sid].ions) {
        let lc;
        if (c === 'OH') lc = ctx.logKw - logh;
        else {
          const conc = st.free[c]; // non complessato
          if (!(conc > 0)) return -Infinity;
          // attività dello ione = concentrazione · γ(z)
          lc = Math.log10(conc) + Math.log10(alphas(c, logh, ctx)[lvl]) + ctx.lg(COMPONENTS[c].z0 - lvl);
        }
        s += nu * lc;
      }
      return s;
    };
    const g = (sid) => { const d = this.dissolved(p); const lh = solveLogH(d, V, ctx); return logQ(sid, speciesAt(d, V, lh, ctx), lh) - Math.log10(SOLIDS[sid].ksp); };

    for (let iterI = 0; iterI < 25; iterI++) {
    if (cand.length) {
      for (let outer = 0; outer < 30; outer++) {
        let change = 0;
        for (const sid of cand) {
          const old = p[sid];
          // massima quantità precipitabile
          p[sid] = 0;
          const dAll = this.dissolved(p);
          let pmax = Infinity;
          for (const [c, nu] of SOLIDS[sid].ions) if (c !== 'OH') pmax = Math.min(pmax, dAll[c] / nu);
          if (!(pmax > EPS)) { p[sid] = 0; change = Math.max(change, Math.abs(old)); continue; }
          if (g(sid) <= 0) { p[sid] = 0; }
          else {
            // si lavora sulla quantità che resta disciolta (x = pmax − p), in scala logaritmica:
            // è la grandezza che serve precisa (può essere 10⁻¹⁰ volte pmax)
            const G = x => { p[sid] = pmax - x; return g(sid); }; // crescente in x
            let lo, hi;
            const x0 = old > 0 && old < pmax ? pmax - old : pmax * 1e-3;
            lo = x0; hi = x0;
            let k = 0;
            if (G(x0) > 0) { while (G(lo) > 0 && k++ < 60) { hi = lo; lo /= 4; if (lo < pmax * 1e-30) { lo = 0; break; } } }
            else { while (hi < pmax && G(hi) <= 0 && k++ < 60) { lo = hi; hi = Math.min(pmax, hi * 4); } }
            for (let it = 0; it < 40 && hi - lo > 1e-12 * hi; it++) {
              const mid = lo > 0 ? Math.sqrt(lo * hi) : hi / 2;
              if (G(mid) > 0) hi = mid; else lo = mid;
            }
            p[sid] = pmax - (lo + hi) / 2;
          }
          change = Math.max(change, Math.abs(p[sid] - old) / Math.max(pmax, 1e-12));
        }
        if (change < 1e-8) break;
      }
    }
    if (!settings.activity) break;
    const dI = this.dissolved(p);
    const In = ionicStrength(dI, V, solveLogH(dI, V, ctx), ctx);
    if (Math.abs(In - I) < 1e-7 + 1e-5 * In) { I = In; break; }
    I = In;
    ctx = activityContext(base, I);
    }
    for (const sid of cand) {
      if (p[sid] > 1e-14) {
        const prev = this.solids[sid] || 0;
        this.solids[sid] = p[sid];
        // la parte appena formata è in sospensione; se si scioglie, cala anche il depositato
        if (this.settled[sid]) this.settled[sid] = Math.min(this.settled[sid], p[sid]);
        if (prev > p[sid] && this.settled[sid] > p[sid]) this.settled[sid] = p[sid];
      } else { delete this.solids[sid]; delete this.settled[sid]; }
    }

    const d = this.dissolved();
    const logh = solveLogH(d, V, ctx);
    const st = speciesAt(d, V, logh, ctx);
    const species = [];
    for (const [id, c] of Object.entries(st.free)) {
      const a = alphas(id, logh, ctx);
      COMPONENTS[id].sp.forEach((name, i) => { const z = COMPONENTS[id].z0 - i; species.push({ comp: id, level: i, name, z, c: c * a[i], gamma: Math.pow(10, ctx.lg(z)) }); });
    }
    for (const x of st.cx) {
      const C = COMPLEXES[x.id];
      species.push({ cx: x.id, comp: null, name: C.name, z: C.z, c: x.c, gamma: Math.pow(10, ctx.lg(C.z)) });
    }
    for (const x of st.dim) {
      const D = DIMERS[x.metal];
      species.push({ dim: x.metal, comp: null, name: D.name, z: D.z, c: x.c, gamma: Math.pow(10, ctx.lg(D.z)) });
    }
    // h, oh = concentrazioni; il pH è definito sull'attività: pH = −log a(H⁺)
    const h = Math.pow(10, logh - ctx.lgH), oh = Math.pow(10, ctx.logKw - logh - ctx.lgOH);
    this.lastI = I;
    this.result = {
      pH: -logh, logh, h, oh, pKw: -ctx.logKw, species, diss: d, free: st.free, cx: st.cx, dim: st.dim, ctx, T: this.T,
      I, gamma1: Math.pow(10, ctx.lgH), gamma2: Math.pow(10, ctx.lg(2)), gamma3: Math.pow(10, ctx.lg(3)),
      activity: settings.activity, outOfRange: settings.activity && I > DAVIES_MAX_I,
    };
    this.lastEqT = this.T;
    this.dirty = false;
    return this.result;
  }

  // Entalpia (kJ) dello stato di speciazione rispetto al riferimento: forme completamente protonate + H⁺ libero + H₂O
  enthalpyState() {
    if (this.V < 1e-7) return 0;
    const r = this._ensureEq();
    if (!r) return 0;
    let H = DH_WATER * r.oh * this.V;
    for (const [id, c] of Object.entries(r.free)) {
      const hk = r.ctx.cumH[id];
      if (hk.length === 1 || !(c > 0)) continue;
      const a = alphas(id, r.logh, r.ctx);
      for (let i = 1; i < a.length; i++) H += c * this.V * a[i] * hk[i];
    }
    // complessi: entalpia del legante nella forma attiva + entalpia di formazione del complesso
    for (const x of r.cx) {
      const C = COMPLEXES[x.id];
      H += x.c * this.V * (C.n * r.ctx.cumH[C.lig][C.lvl] + C.dH);
    }
    // acidi concentrati: entalpia in eccesso
    const a = this.acidConc();
    if (a.S > 0.1) H += a.S * this.V * interp(PHI_SULF, a.S);
    if (a.N > 1) H += a.N * this.V * interp(PHI_NITRIC, a.N);
    return H;
  }

  // Concentrazioni (mol/L) di acido solforico e acido nitrico "come acidi" (non come sali: serve H⁺ libero)
  acidConc() {
    const r = this.result;
    if (!r || this.V <= 0) return { S: 0, N: 0 };
    const cS = (this.comps.sulfate || 0) / this.V, cN = (this.comps.NO3 || 0) / this.V;
    return { S: cS * Math.min(1, r.h / Math.max(cS, 1e-12)), N: cN * Math.min(1, r.h / Math.max(cN, 1e-12)) };
  }

  conc(id, level = 0) {
    const r = this._ensureEq();
    if (!r) return 0;
    const c = r.free[id] || 0;
    if (!c) return 0;
    return c * alphas(id, r.logh, r.ctx)[level];
  }

  _solidEvents(prev) {
    for (const [sid, n] of Object.entries(this.solids)) {
      const before = prev[sid] || 0;
      if (before < 1e-7 && n >= 1e-7) {
        const s = SOLIDS[sid];
        this.events.push({ type: 'precipitate', sid, text: `Si forma un precipitato ${s.desc}: ${s.name} (${s.formula})`, eq: solidEquation(sid) });
      }
    }
    for (const [sid, before] of Object.entries(prev)) {
      if (before >= 1e-7 && !(this.solids[sid] >= 1e-9)) {
        const why = this._dissolveReason(sid);
        this.events.push({ type: 'dissolve', sid, text: `Il solido ${SOLIDS[sid].formula} si scioglie completamente${why ? ' ' + why.text : ''}`, eq: why?.eq });
      }
    }
  }

  // Perché si è sciolto un precipitato: complesso con un legante, idrossocomplesso (anfoterismo) o acido
  _dissolveReason(sid) {
    const r = this.result, S = SOLIDS[sid];
    if (!r) return null;
    const [metal, nuM] = S.ions[0];
    const best = this._dominantComplex(metal);
    if (best && nuM === 1) {
      const C = COMPLEXES[best.id], lig = COMPONENTS[C.lig].sp[C.lvl];
      const others = S.ions.slice(1).map(([c, nu, lvl = 0]) => `${cf(nu)}${c === 'OH' ? 'OH⁻' : COMPONENTS[c].sp[lvl]}(aq)`);
      return { text: `formando lo ione complesso ${C.name.split(' (')[0]}`, eq: `${S.formula.replace(/(\d+)/g, d => d.replace(/\d/g, x => '₀₁₂₃₄₅₆₇₈₉'[x]))}(s) + ${cf(C.n)}${lig}(aq) → ${C.name.split(' (')[0]}(aq) + ${others.join(' + ')}` };
    }
    if (S.amphoteric && r.pH > 10) return { text: 'nella base in eccesso: l\'idrossido è anfotero', eq: S.amphoteric };
    if (r.pH < 4) return { text: 'nell\'acido', eq: null };
    return null;
  }

  _dominantComplex(metal) {
    const r = this.result;
    if (!r) return null;
    const tot = (this.comps[metal] || 0) / this.V; // metallo totale, compreso quello nei precipitati
    let best = null;
    for (const x of r.cx) if (COMPLEXES[x.id].metal === metal && (!best || x.c > best.c)) best = x;
    // un complesso colorato si nota anche quando è una frazione minore del metallo
    const frac = best && COMPLEXES[best.id].eps ? 0.15 : 0.5;
    return best && best.c > frac * tot && best.c > 1e-4 ? best : null;
  }

  _complexEvents() {
    const r = this.result;
    if (!r) return;
    this._cxNoted ||= {};
    for (const metal of new Set(r.cx.map(x => COMPLEXES[x.id].metal))) {
      const best = this._dominantComplex(metal);
      const prev = this._cxNoted[metal];
      if (best && prev !== best.id) {
        this._cxNoted[metal] = best.id;
        const C = COMPLEXES[best.id];
        const [name, d] = C.name.split(' ('), desc = d ? d.slice(0, -1) : '';
        this.events.push({ type: 'complex', text: `Si forma lo ione complesso ${name}${desc ? ' — ' + desc : ''}`, eq: complexEquation(best.id) });
      } else if (!best && prev) {
        const tot = (this.comps[metal] || 0) / this.V;
        const c = r.cx.find(x => x.id === prev)?.c || 0;
        if (c < 0.1 * tot) delete this._cxNoted[metal];
      }
    }
  }

  // ---------- Evoluzione nel tempo ----------
  // env: { heaterW, stirring, ambient }
  step(dt, env = {}) {
    const ambient = env.ambient ?? AMBIENT_T;
    this.gasRate = { CO2: 0, H2: 0, NO: 0, NO2: 0, SO2: 0 };
    if (this.V < 1e-7) { this.T = ambient; return; }
    const r = this._ensureEq();
    let changed = false;
    const prevSolids = { ...this.solids };
    const H0 = this.enthalpyState();
    let qRxn = 0; // kJ rilasciati dalle reazioni redox

    // Acidi ossidanti: concentrazioni analitiche
    const cSulf = (this.comps.sulfate || 0) / this.V;
    const fConcS = cSulf ** 6 / (cSulf ** 6 + SULF_CONC ** 6); // quota "solforico concentrato"
    const cNO3 = this.conc('NO3');
    const cHNO3 = Math.min(r.h, cNO3); // acido nitrico (H⁺ e NO₃⁻ insieme)
    const fNO2 = cHNO3 ** 4 / (cHNO3 ** 4 + NITRIC_NO2 ** 4);
    const aH = r.h * r.gamma1, aNO3 = cNO3 * r.gamma1;
    // Metalli
    for (const [mid, n] of Object.entries(this.metals)) {
      if (n <= 1e-12) { delete this.metals[mid]; continue; }
      const m = METALS[mid];
      const S = Math.pow(n, 2 / 3) * (env.stirring ? 1.3 : 1);
      const kT = Math.exp(50 / R * (1 / 298.15 - 1 / (this.T + 273.15))); // Ea ≈ 50 kJ/mol
      // 1) con gli ioni H⁺ (solo metalli con E° < 0)
      // potenziale di Nernst della coppia Mⁿ⁺/M (con [Mⁿ⁺] ≥ 10⁻⁶ M: una superficie metallica "pulita")
      const EM = m.E0 + 0.05916 / m.n * Math.log10(Math.max(this.conc(m.ion), 1e-6) * Math.pow(10, r.ctx.lg(m.n)));
      const passiveN = m.passivates && cHNO3 > NITRIC_NO2;
      if (m.E0 < 0 && r.h > 1e-6 && fConcS < 0.99 && !passiveN) {
        let dn = m.k * r.h * S * kT * (1 - fConcS) * dt;
        dn = Math.min(dn, this.metals[mid], 0.25 * r.h * this.V / m.n + 0.02 * this.totalAcidity() / m.n);
        if (dn > 1e-15) {
          this.metals[mid] -= dn;
          this.comps[m.ion] = (this.comps[m.ion] || 0) + dn;
          const h2 = dn * m.n / 2;
          this.gasOut.H2 += h2; this.gasRate.H2 += h2 / dt;
          qRxn += -COMPONENTS[m.ion].dHf * dn;
          changed = true;
        }
      }
      // 1b) acido nitrico: NO₃⁻ + 4H⁺ + 3e⁻ → NO + 2H₂O (E° = 0,957 V) oppure NO₃⁻ + 2H⁺ + e⁻ → NO₂ + H₂O (E° = 0,803 V).
      //     Attacca anche rame e argento, che non reagiscono con HCl. Il ferro si passiva nell'acido concentrato.
      if (this.metals[mid] > 1e-12 && cNO3 > 1e-4 && r.h > 1e-4) {
        const EN = 0.957 + 0.05916 / 3 * Math.log10(aNO3 * aH ** 4 / 1e-3);
        if (passiveN) {
          if (!this._passNoted?.[mid + 'N']) { (this._passNoted ||= {})[mid + 'N'] = true; this.events.push({ type: 'redox', text: `${m.name.split(' ')[0]} non si scioglie nell'acido nitrico concentrato: si passiva (un sottile strato di ossido protegge il metallo)` }); }
        } else if (EN > EM + 0.05) {
          // velocità ∝ [HNO₃]³: il rame è quasi inerte in HNO₃ 1 M, reagisce in pochi minuti a 6 M, violentemente a 15 M
          const kN = m.kN * cHNO3 ** 3 * S * kT;
          // per mole di metallo: elettroni n; NO₃⁻ e H⁺ consumati secondo la miscela NO/NO₂
          const perNO3 = m.n * (fNO2 + (1 - fNO2) / 3), perH = m.n * (2 * fNO2 + 4 / 3 * (1 - fNO2));
          let dn = Math.min(kN * dt, this.metals[mid], 0.25 * r.h * this.V / perH, 0.25 * (this.comps.NO3 || 0) / perNO3);
          if (dn > 1e-15) {
            this.metals[mid] -= dn;
            this.comps[m.ion] = (this.comps[m.ion] || 0) + dn;
            this.comps.NO3 -= dn * perNO3;
            const nNO2 = dn * m.n * fNO2, nNO = dn * m.n * (1 - fNO2) / 3;
            this.gasOut.NO2 += nNO2; this.gasRate.NO2 += nNO2 / dt;
            this.gasOut.NO += nNO; this.gasRate.NO += nNO / dt;
            // ΔH = ΔfH(Mⁿ⁺) + Σ ΔfH(prodotti) − ΔfH(NO₃⁻ consumato)   (ΔfH di H⁺ = 0)
            const dH = COMPONENTS[m.ion].dHf * dn + nNO2 * (DHF.NO2 + DHF.H2O) + nNO * (DHF.NO + 2 * DHF.H2O) - COMPONENTS.NO3.dHf * dn * perNO3;
            qRxn += -dH;
            changed = true;
            const key = mid + (fNO2 > 0.5 ? 'NO2' : 'NO');
            if (!(this._oxNoted ||= {})[key] && dn / dt > 3e-7) { // solo se la reazione è visibile
              this._oxNoted[key] = true;
              this.events.push(fNO2 > 0.5
                ? { type: 'gas', text: `${m.name.split(' ')[0]} reagisce vivacemente con l'acido nitrico concentrato: fumi bruno-rossastri di NO₂ (tossico!)`, eq: nitricEquation(mid, 'NO2') }
                : { type: 'gas', text: `${m.name.split(' ')[0]} si scioglie nell'acido nitrico: si sviluppa NO, incolore, che all'aria diventa NO₂ bruno (2NO + O₂ → 2NO₂)`, eq: nitricEquation(mid, 'NO') });
            }
          }
        }
      }
      // 1c) acido solforico concentrato e caldo: SO₄²⁻ + 4H⁺ + 2e⁻ → SO₂ + 2H₂O. Serve acido concentrato (poca acqua)
      //     e calore (Ea elevata); il ferro a freddo si passiva.
      if (this.metals[mid] > 1e-12 && fConcS > 0.01) {
        const kTS = Math.min(200, Math.exp(90 / R * (1 / 373.15 - 1 / (this.T + 273.15)))); // Ea ≈ 90 kJ/mol, riferita a 100 °C
        if (m.passivates && this.T < 60) {
          if (!this._passNoted?.[mid + 'S']) { (this._passNoted ||= {})[mid + 'S'] = true; this.events.push({ type: 'redox', text: `${m.name.split(' ')[0]} a freddo si passiva nell'acido solforico concentrato` }); }
        } else {
          let dn = Math.min(m.kS * fConcS * S * kTS * dt, this.metals[mid], 0.25 * (this.comps.sulfate || 0) / (m.n / 2));
          if (dn > 1e-15) {
            this.metals[mid] -= dn;
            this.comps[m.ion] = (this.comps[m.ion] || 0) + dn;
            const nS = dn * m.n / 2;
            this.comps.sulfate -= nS;
            this.gasOut.SO2 += nS; this.gasRate.SO2 += nS / dt;
            qRxn += -(COMPONENTS[m.ion].dHf * dn + nS * (DHF.SO2 + 2 * DHF.H2O - COMPONENTS.sulfate.dHf));
            changed = true;
            if (!(this._oxNoted ||= {})[mid + 'SO2'] && dn / dt > 3e-7) {
              this._oxNoted[mid + 'SO2'] = true;
              this.events.push({ type: 'gas', text: `${m.name.split(' ')[0]} viene ossidato dall'acido solforico concentrato e caldo: si sviluppa SO₂, gas dall'odore pungente`, eq: sulfuricEquation(mid) });
            }
          }
        }
      }
      // 2) spostamento di un catione meno attivo: M + Xᵐ⁺ → Mⁿ⁺ + X
      for (const [ion, nIon] of Object.entries(r.diss)) {
        const other = ION_TO_METAL[ion];
        if (!other || other === mid || nIon <= EPS) continue;
        const mo = METALS[other];
        if (mo.E0 <= m.E0 + 0.05) continue;
        const cX = this.conc(ion, 0);
        let dn = 0.05 * cX * S * kT * dt; // moli di metallo M ossidato
        dn = Math.min(dn, this.metals[mid], 0.5 * nIon * mo.n / m.n);
        if (dn > 1e-15) {
          const dx = dn * m.n / mo.n;
          this.metals[mid] -= dn;
          this.comps[m.ion] = (this.comps[m.ion] || 0) + dn;
          this.comps[ion] -= dx;
          this.metals[other] = (this.metals[other] || 0) + dx;
          qRxn += -(COMPONENTS[m.ion].dHf * dn - COMPONENTS[ion].dHf * dx);
          changed = true;
          if (!this._dispNoted) this._dispNoted = {};
          const key = mid + '>' + other;
          if (!this._dispNoted[key]) {
            this._dispNoted[key] = true;
            this.events.push({ type: 'redox', text: `${m.name.split(' ')[0]} si ricopre di ${mo.name.split(' ')[0].toLowerCase()} metallico`, eq: redoxEquation(mid, other) });
          }
        }
      }
      if (this.metals[mid] <= 1e-10) {
        delete this.metals[mid];
        this.events.push({ type: 'metal', text: `${m.name.split(' ')[0]} si è consumato completamente` });
      }
    }
    if (this.gasRate.H2 > 0 && !this._h2Noted) {
      this._h2Noted = true;
      const mid = Object.keys(this.metals).find(k => METALS[k].E0 < 0) || 'Zn';
      this.events.push({ type: 'gas', text: 'Effervescenza: si sviluppa idrogeno gassoso (H₂)', eq: acidMetalEquation(mid) });
    }
    if (this.gasRate.H2 === 0) this._h2Noted = false;

    if (changed) { this.dirty = true; this.equilibrate(); }

    // Svolgimento di CO₂ quando la soluzione è sovrasatura (legge di Henry)
    const rr = this._ensureEq();
    if (rr && (rr.diss.carbonate || 0) > EPS) {
      const co2 = this.conc('carbonate', 0);
      const sat = 0.0334 * Math.exp(2400 * (1 / (this.T + 273.15) - 1 / 298.15));
      if (co2 > sat * 1.0001) {
        const dn = Math.min((co2 - sat) * this.V * Math.min(1, 0.6 * dt), rr.diss.carbonate);
        this.comps.carbonate -= dn;
        this.gasOut.CO2 += dn; this.gasRate.CO2 = dn / dt;
        if (dn > 0) { this.dirty = true; changed = true; }
        if (!this._co2Noted) {
          this._co2Noted = true;
          this.events.push({ type: 'gas', text: 'Effervescenza: si sviluppa anidride carbonica (CO₂)', eq: 'HCO₃⁻(aq) + H⁺(aq) → CO₂(g) + H₂O(l)' });
        }
      } else this._co2Noted = false;
      // scambio lento con l'aria (CO₂ atmosferica ≈ 420 ppm → ~1,4·10⁻⁵ mol/L)
      const atm = 1.4e-5;
      const co2b = Math.min(co2, sat);
      if (co2b > atm) {
        const tau = env.stirring ? 150 : 900;
        const dn = Math.min((co2b - atm) * this.V * dt / tau, this.comps.carbonate);
        this.comps.carbonate -= dn;
        this.gasOut.CO2 += dn;
        if (dn > 1e-12) { this.dirty = true; changed = true; }
      }
    }
    if (changed) this.equilibrate();

    // Calore: reazioni + variazione di entalpia di speciazione
    let q = qRxn;
    if (changed) q += H0 - this.enthalpyState();
    let C = this.heatCapacity;
    let dT = q * 1000 / C;
    // Piastra riscaldante (efficienza ~70%) e scambio termico con l'ambiente (legge di Newton)
    const heater = (env.heaterW || 0) * 0.7;
    const hLoss = 0.9 + 0.006 * this.massG; // W/K
    dT += (heater - hLoss * (this.T - ambient)) * dt / C;
    let T = this.T + dT;
    // Ebollizione: l'energia in eccesso vaporizza l'acqua (2257 J/g). Gli acidi concentrati innalzano
    // la temperatura di ebollizione; evaporando l'acqua l'acido si concentra.
    const ac = this.acidConc();
    const Tb = Math.max(interp(TB_SULF, ac.S), interp(TB_NITRIC, Math.min(ac.N, NITRIC_AZEO)));
    this.Tb = Tb;
    if (T > Tb) {
      const excessJ = (T - Tb) * C;
      let dV = excessJ / 2257 / 1000;
      // non si può evaporare oltre l'acido solforico puro (≈ 0,053 L/mol)
      const Vmin = (ac.S > 0 ? (this.comps.sulfate || 0) * 0.0534 : 0);
      dV = Math.max(0, Math.min(dV, this.V - Vmin * 1.02));
      // l'acido nitrico all'azeotropo distilla insieme all'acqua
      if (ac.N >= NITRIC_AZEO * 0.98) this.comps.NO3 = Math.max(0, (this.comps.NO3 || 0) - dV * NITRIC_AZEO);
      this.V = Math.max(0, this.V - dV);
      this.boiling = true;
      T = Tb;
      this.dirty = true;
    } else this.boiling = false;
    this.T = T;

    // sedimentazione dei precipitati
    for (const [sid, n] of Object.entries(this.solids)) {
      const st = this.settled[sid] || 0;
      if (env.stirring) this.settled[sid] = st * Math.max(0, 1 - 2 * dt);
      else this.settled[sid] = st + (n - st) * Math.min(1, dt / 25);
    }
    if (this.dirty || Math.abs(this.T - this.lastEqT) > 0.25) this.equilibrate(true);
    if (Object.keys(prevSolids).length || Object.keys(this.solids).length) this._solidEvents(prevSolids);
    if (changed) this._complexEvents();
  }

  totalAcidity() {
    // protoni scambiabili presenti in forme acide (stima per limitare il passo cinetico)
    const r = this._ensureEq();
    if (!r) return 0;
    let s = r.h * this.V;
    for (const sp of r.species) if (sp.comp && sp.level < COMPONENTS[sp.comp].pKa.length && COMPONENTS[sp.comp].pKa[sp.level] < 7) s += sp.c * this.V;
    return s;
  }

  // ---------- Aspetto ----------
  appearance() {
    const r = this._ensureEq();
    const A = [0, 0, 0];
    if (r) {
      for (const sp of r.species) {
        const e = sp.cx ? COMPLEXES[sp.cx].eps : sp.dim ? DIMERS[sp.dim].eps : COMPONENTS[sp.comp].eps?.[sp.level];
        if (!e) continue;
        for (let k = 0; k < 3; k++) A[k] += e[k] * sp.c;
      }
      const mL = this.V * 1000;
      for (const [id, drops] of Object.entries(this.indicators)) {
        const ind = INDICATORS[id];
        const dose = drops / Math.max(mL, 1);
        let a;
        if (id === 'universal') a = universalAbsorbance(r.pH);
        else {
          const f = 1 / (1 + Math.pow(10, ind.pK - r.pH));
          a = [0, 1, 2].map(k => ind.acid[k] * (1 - f) + ind.base[k] * f);
        }
        for (let k = 0; k < 3; k++) A[k] += a[k] * dose;
      }
    }
    const base = [232, 242, 250];
    const color = base.map((b, k) => Math.round(b * Math.pow(10, -Math.min(A[k], 4))));
    // torbidità dovuta al precipitato in sospensione
    let susp = 0, sc = [0, 0, 0];
    for (const [sid, n] of Object.entries(this.solids)) {
      const s = n - (this.settled[sid] || 0);
      if (s <= 0) continue;
      const w = s / Math.max(this.V, 1e-6);
      susp += w;
      for (let k = 0; k < 3; k++) sc[k] += SOLIDS[sid].color[k] * w;
    }
    if (susp > 0) sc = sc.map(v => v / susp);
    const turbidity = 1 - Math.exp(-susp * 300);
    return { color, turbidity, solidColor: sc };
  }

  solidMass(sid) {
    const s = SOLIDS[sid];
    return (this.solids[sid] || 0) * massOf(s.formula) * (s.massFactor || 1);
  }

  summary() {
    const r = this._ensureEq();
    return {
      V: this.V, T: this.T,
      pH: r ? r.pH : null,
      species: r ? r.species.filter(s => s.c > 1e-9).sort((a, b) => b.c - a.c) : [],
      h: r ? r.h : 0, oh: r ? r.oh : 0,
      complexes: r ? r.species.filter(x => x.cx && x.c > 1e-6).sort((a, b) => b.c - a.c) : [],
      I: r ? r.I : 0, gamma1: r ? r.gamma1 : 1, activity: r ? r.activity : settings.activity, outOfRange: r ? r.outOfRange : false,
      solids: Object.entries(this.solids).map(([sid, n]) => ({ sid, n, mass: this.solidMass(sid), ...SOLIDS[sid] })),
      metals: Object.entries(this.metals).map(([mid, n]) => ({ mid, n, mass: n * massOf(METALS[mid].symbol), ...METALS[mid] })),
    };
  }
}

// ---------- Equazioni ioniche nette per il diario ----------
const SUPN = n => String(n).replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
function ionLabel(c, lvl = 0) { return COMPONENTS[c].sp[lvl]; }
export function solidEquation(sid) {
  const s = SOLIDS[sid];
  const left = s.ions.map(([c, nu, lvl]) => (nu > 1 ? nu : '') + (c === 'OH' ? 'OH⁻' : ionLabel(c, lvl || 0)) + '(aq)').join(' + ');
  const prettyF = s.formula.replace(/(\d+)/g, d => d.replace(/\d/g, x => '₀₁₂₃₄₅₆₇₈₉'[x]));
  if (sid === 'AgOH') return '2Ag⁺(aq) + 2OH⁻(aq) → Ag₂O(s) + H₂O(l)';
  return `${left} → ${prettyF}(s)`;
}
function gcd(a, b) { while (b) [a, b] = [b, a % b]; return a; }
export function redoxEquation(mid, other) {
  const m = METALS[mid], o = METALS[other];
  const g = gcd(m.n, o.n);
  const a = o.n / g, b = m.n / g; // a M + b Xᵒ⁺ → a Mᵐ⁺ + b X
  const c = k => k > 1 ? k : '';
  const ion = (sym, n) => `${sym}${n > 1 ? SUPN(n) : ''}⁺`;
  return `${c(a)}${m.symbol}(s) + ${c(b)}${ion(o.symbol, o.n)}(aq) → ${c(a)}${ion(m.symbol, m.n)}(aq) + ${c(b)}${o.symbol}(s)`;
}
const cf = k => (k > 1 ? k : '');
function ionOf(m) { return `${m.symbol}${m.n > 1 ? SUPN(m.n) : ''}⁺`; }
export function nitricEquation(mid, product) {
  const m = METALS[mid];
  if (product === 'NO2') // M + 2n H⁺ + n NO₃⁻ → Mⁿ⁺ + n NO₂ + n H₂O
    return `${m.symbol}(s) + ${cf(2 * m.n)}H⁺(aq) + ${cf(m.n)}NO₃⁻(aq) → ${ionOf(m)}(aq) + ${cf(m.n)}NO₂(g) + ${cf(m.n)}H₂O(l)`;
  // 3 M + 4n H⁺ + n NO₃⁻ → 3 Mⁿ⁺ + n NO + 2n H₂O  (semplificata per il MCD)
  const g = gcd(3, m.n), a = 3 / g, b = m.n / g;
  return `${cf(a)}${m.symbol}(s) + ${cf(4 * b)}H⁺(aq) + ${cf(b)}NO₃⁻(aq) → ${cf(a)}${ionOf(m)}(aq) + ${cf(b)}NO(g) + ${cf(2 * b)}H₂O(l)`;
}
export function sulfuricEquation(mid) {
  const m = METALS[mid];
  const g = gcd(2, m.n), a = 2 / g, b = m.n / g; // 2 M + 4n H⁺ + n SO₄²⁻ → 2 Mⁿ⁺ + n SO₂ + 2n H₂O
  return `${cf(a)}${m.symbol}(s) + ${cf(4 * b)}H⁺(aq) + ${cf(b)}SO₄²⁻(aq) → ${cf(a)}${ionOf(m)}(aq) + ${cf(b)}SO₂(g) + ${cf(2 * b)}H₂O(l)`;
}
export function complexEquation(id) {
  const C = COMPLEXES[id];
  return `${COMPONENTS[C.metal].sp[0]}(aq) + ${cf(C.n)}${COMPONENTS[C.lig].sp[C.lvl]}(aq) ⇌ ${C.name.split(' (')[0]}(aq)   β${String(C.n).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d])} = 10^${C.logB}`;
}
export function acidMetalEquation(mid) {
  const m = METALS[mid];
  return `${m.symbol}(s) + ${m.n}H⁺(aq) → ${m.symbol}${m.n > 1 ? SUPN(m.n) : ''}⁺(aq) + ${m.n === 2 ? '' : m.n / 2}H₂(g)`;
}

export { round };

// pH di una miscela data dalle quantità totali dei componenti (senza precipitati): usato per le curve teoriche
export function pHof(comps, VL, Tc = AMBIENT_T) {
  if (!(VL > 0)) return null;
  return -speciate(comps, VL, Tc).logh;
}
