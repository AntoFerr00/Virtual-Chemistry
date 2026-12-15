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
import { COMPONENTS, SOLIDS, METALS, INDICATORS, ION_TO_METAL, universalAbsorbance } from './species.js';
import { massOf } from './formula.js';

const R = 8.314462618e-3; // kJ/(mol·K)
const LN10 = Math.LN10;
const DH_WATER = 55.84; // kJ/mol, H₂O → H⁺ + OH⁻
const CP_WATER = 4.184; // J/(g·K)
const GLASS_HEAT_CAPACITY = 80; // J/K, becher in vetro
const EPS = 1e-15;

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
  return { Tc, logKw: -pKw(Tc), cum, cumH, lgH: 0, lgOH: 0, I: 0, lg: z => 0 };
}

// Costante A dell'equazione di Debye–Hückel/Davies in funzione della temperatura (°C)
export function daviesA(Tc) { return 0.4883 + 8.074e-4 * Tc; }

export function logGamma(z, I, Tc) {
  if (!z || !(I > 0)) return 0;
  const Ic = Math.min(I, 1); // oltre I = 1 l'equazione non ha più senso fisico
  const sq = Math.sqrt(Ic);
  return -daviesA(Tc) * z * z * (sq / (1 + sq) - 0.3 * Ic);
}

// Contesto "condizionale": costanti cumulative espresse in concentrazioni per una data forza ionica,
// in modo che le frazioni α restino frazioni di concentrazione con log a(H⁺) come variabile.
function activityContext(base, I) {
  if (!(I > 0)) return base;
  const Tc = base.Tc;
  const lgt = new Float64Array(9);
  for (let z = -4; z <= 4; z++) lgt[z + 4] = logGamma(z, I, Tc);
  const lg = z => lgt[z + 4];
  const cum = {};
  for (const [id, c] of Object.entries(COMPONENTS)) {
    const lk = base.cum[id];
    if (lk.length === 1) { cum[id] = lk; continue; }
    const g0 = lg(c.z0);
    cum[id] = lk.map((v, i) => v + g0 - lg(c.z0 - i));
  }
  return { ...base, cum, lg, lgH: lg(1), lgOH: lg(-1), I };
}

function ionicStrength(diss, V, logh, ctx) {
  let I = Math.pow(10, logh - ctx.lgH) + Math.pow(10, ctx.logKw - logh - ctx.lgOH);
  for (const [id, n] of Object.entries(diss)) {
    if (!(n > EPS)) continue;
    const c = COMPONENTS[id];
    const a = alphas(id, logh, ctx);
    for (let i = 0; i < a.length; i++) { const z = c.z0 - i; I += n / V * a[i] * z * z; }
  }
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

function avgCharge(id, logh, ctx) {
  const a = alphas(id, logh, ctx);
  const z0 = COMPONENTS[id].z0;
  let q = 0;
  for (let i = 0; i < a.length; i++) q += a[i] * (z0 - i);
  return q;
}

// Risolve il bilancio di carica (in concentrazioni): restituisce log10 a(H⁺)
const BUF = new Float64Array(16);
export function solveLogH(diss, V, ctx) {
  const list = [];
  let strong = 0;
  for (const k in diss) {
    const n = diss[k];
    if (!(n > EPS)) continue;
    const lk = ctx.cum[k];
    if (lk.length === 1) strong += n / V * COMPONENTS[k].z0;
    else list.push(n / V, lk, COMPONENTS[k].z0);
  }
  const logKw = ctx.logKw, lgH = ctx.lgH, lgOH = ctx.lgOH;
  const f = pH => {
    const logh = -pH;
    let s = Math.pow(10, logh - lgH) - Math.pow(10, logKw - logh - lgOH) + strong;
    for (let j = 0; j < list.length; j += 3) {
      const c = list[j], lk = list[j + 1], z0 = list[j + 2];
      const n = lk.length;
      let max = -Infinity;
      for (let i = 0; i < n; i++) { const L = lk[i] - i * logh; BUF[i] = L; if (L > max) max = L; }
      let sum = 0, q = 0;
      for (let i = 0; i < n; i++) { const w = Math.pow(10, BUF[i] - max); sum += w; q += w * (z0 - i); }
      s += c * q / sum;
    }
    return s;
  };
  let lo = -2, hi = 16;
  if (f(lo) <= 0) return -lo;
  if (f(hi) >= 0) return -hi;
  for (let it = 0; it < 46; it++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) lo = mid; else hi = mid;
  }
  return -(lo + hi) / 2;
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
    this.gasOut = { CO2: 0, H2: 0 };
    this.gasRate = { CO2: 0, H2: 0 };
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
    return { q, dT: this.T - T0 };
  }

  addWater(VL) {
    const w = new Solution();
    w.V = VL;
    return this._mixIn(w);
  }

  addSolution(reagent, conc, VL) {
    const s = new Solution();
    s.V = VL;
    const n = conc * VL;
    for (const [k, v] of Object.entries(reagent.comps)) s.comps[k] = v * n;
    s.equilibrate();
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

    const logQ = (sid, d, logh) => {
      let s = 0;
      for (const [c, nu, lvl = 0] of SOLIDS[sid].ions) {
        let lc;
        if (c === 'OH') lc = ctx.logKw - logh;
        else {
          const conc = d[c] / V;
          if (conc <= 0) return -Infinity;
          // attività dello ione = concentrazione · γ(z)
          lc = Math.log10(conc) + Math.log10(alphas(c, logh, ctx)[lvl]) + ctx.lg(COMPONENTS[c].z0 - lvl);
        }
        s += nu * lc;
      }
      return s;
    };
    const g = (sid) => { const d = this.dissolved(p); const lh = solveLogH(d, V, ctx); return logQ(sid, d, lh) - Math.log10(SOLIDS[sid].ksp); };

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
    const species = [];
    for (const [id, n] of Object.entries(d)) {
      if (n <= EPS) continue;
      const a = alphas(id, logh, ctx);
      COMPONENTS[id].sp.forEach((name, i) => { const z = COMPONENTS[id].z0 - i; species.push({ comp: id, level: i, name, z, c: n / V * a[i], gamma: Math.pow(10, ctx.lg(z)) }); });
    }
    // h, oh = concentrazioni; il pH è definito sull'attività: pH = −log a(H⁺)
    const h = Math.pow(10, logh - ctx.lgH), oh = Math.pow(10, ctx.logKw - logh - ctx.lgOH);
    this.lastI = I;
    this.result = {
      pH: -logh, logh, h, oh, pKw: -ctx.logKw, species, diss: d, ctx, T: this.T,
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
    for (const [id, n] of Object.entries(r.diss)) {
      const hk = r.ctx.cumH[id];
      if (hk.length === 1 || n <= EPS) continue;
      const a = alphas(id, r.logh, r.ctx);
      for (let i = 1; i < a.length; i++) H += n * a[i] * hk[i];
    }
    return H;
  }

  conc(id, level = 0) {
    const r = this._ensureEq();
    if (!r) return 0;
    const n = r.diss[id] || 0;
    if (!n) return 0;
    return n / this.V * alphas(id, r.logh, r.ctx)[level];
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
        this.events.push({ type: 'dissolve', sid, text: `Il solido ${SOLIDS[sid].formula} si scioglie completamente` });
      }
    }
  }

  // ---------- Evoluzione nel tempo ----------
  // env: { heaterW, stirring, ambient }
  step(dt, env = {}) {
    const ambient = env.ambient ?? AMBIENT_T;
    this.gasRate = { CO2: 0, H2: 0 };
    if (this.V < 1e-7) { this.T = ambient; return; }
    const r = this._ensureEq();
    let changed = false;
    const prevSolids = { ...this.solids };
    const H0 = this.enthalpyState();
    let qRxn = 0; // kJ rilasciati dalle reazioni redox

    // Metalli
    for (const [mid, n] of Object.entries(this.metals)) {
      if (n <= 1e-12) { delete this.metals[mid]; continue; }
      const m = METALS[mid];
      const S = Math.pow(n, 2 / 3) * (env.stirring ? 1.3 : 1);
      const kT = Math.exp(50 / R * (1 / 298.15 - 1 / (this.T + 273.15))); // Ea ≈ 50 kJ/mol
      // 1) con gli ioni H⁺ (solo metalli con E° < 0)
      if (m.E0 < 0 && r.h > 1e-6) {
        let dn = m.k * r.h * S * kT * dt;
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
    // Ebollizione: oltre 100 °C l'energia vaporizza l'acqua (2257 J/g)
    const Tb = 100;
    if (T > Tb) {
      const excessJ = (T - Tb) * C;
      const dm = excessJ / 2257;
      this.V = Math.max(0, this.V - dm / 1000);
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
  }

  totalAcidity() {
    // protoni scambiabili presenti in forme acide (stima per limitare il passo cinetico)
    const r = this._ensureEq();
    if (!r) return 0;
    let s = r.h * this.V;
    for (const sp of r.species) if (sp.level < COMPONENTS[sp.comp].pKa.length && COMPONENTS[sp.comp].pKa[sp.level] < 7) s += sp.c * this.V;
    return s;
  }

  // ---------- Aspetto ----------
  appearance() {
    const r = this._ensureEq();
    const A = [0, 0, 0];
    if (r) {
      for (const sp of r.species) {
        const e = COMPONENTS[sp.comp].eps;
        if (!e) continue;
        for (let k = 0; k < 3; k++) A[k] += e[sp.level][k] * sp.c;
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
