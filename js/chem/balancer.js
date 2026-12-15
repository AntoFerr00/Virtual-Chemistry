// Bilanciamento di equazioni chimiche con algebra lineare esatta (frazioni BigInt).
// Ogni elemento (e la carica) dà un'equazione di conservazione; i coefficienti sono il nucleo della matrice.
import { parseFormula } from './formula.js';

const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };

class Frac {
  constructor(n, d = 1n) {
    if (d === 0n) throw new Error('divisione per zero');
    if (d < 0n) { n = -n; d = -d; }
    const g = gcd(n, d) || 1n;
    this.n = n / g; this.d = d / g;
  }
  static of(x) { return new Frac(BigInt(x)); }
  add(o) { return new Frac(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { return new Frac(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { return new Frac(this.n * o.n, this.d * o.d); }
  div(o) { return new Frac(this.n * o.d, this.d * o.n); }
  isZero() { return this.n === 0n; }
}

export function splitEquation(eq) {
  const parts = eq.split(/\s*(?:<=>|<->|⇌|→|->|=>|=)\s*/);
  if (parts.length !== 2) throw new Error('Usa una freccia "->" (o "=") tra reagenti e prodotti');
  const side = s => s.split(/\s+\+\s+|\s*\+\s*(?=[A-Z(\[0-9e])/).map(x => x.trim()).filter(Boolean)
    .map(x => x.replace(/^\d+\s*(?=[A-Z(\[e])/, '')); // ignora coefficienti già scritti
  return { reactants: side(parts[0]), products: side(parts[1]) };
}

export function balance(eq) {
  const { reactants, products } = splitEquation(eq);
  if (!reactants.length || !products.length) throw new Error('Servono reagenti e prodotti');
  const species = [...reactants, ...products];
  const parsed = species.map(s => parseFormula(s));
  const elements = [...new Set(parsed.flatMap(p => Object.keys(p.counts)))];
  const hasCharge = parsed.some(p => p.charge !== 0);
  const rows = elements.map(el => parsed.map((p, j) => Frac.of((p.counts[el] || 0) * (j < reactants.length ? 1 : -1))));
  if (hasCharge) rows.push(parsed.map((p, j) => Frac.of(p.charge * (j < reactants.length ? 1 : -1))));

  // Riduzione a scala (RREF)
  const m = rows.length, n = species.length;
  const A = rows.map(r => r.slice());
  const pivots = [];
  let r = 0;
  for (let c = 0; c < n && r < m; c++) {
    let p = r;
    while (p < m && A[p][c].isZero()) p++;
    if (p === m) continue;
    [A[r], A[p]] = [A[p], A[r]];
    const pv = A[r][c];
    for (let k = 0; k < n; k++) A[r][k] = A[r][k].div(pv);
    for (let i = 0; i < m; i++) if (i !== r && !A[i][c].isZero()) {
      const f = A[i][c];
      for (let k = 0; k < n; k++) A[i][k] = A[i][k].sub(f.mul(A[r][k]));
    }
    pivots.push(c);
    r++;
  }
  const free = [...Array(n).keys()].filter(c => !pivots.includes(c));
  if (free.length === 0) throw new Error('Equazione impossibile da bilanciare: controlla le formule');
  if (free.length > 1) throw new Error(`L'equazione ammette ${free.length} bilanciamenti indipendenti: è la somma di più reazioni. Separale.`);

  const fc = free[0];
  const sol = Array(n).fill(null);
  sol[fc] = Frac.of(1);
  pivots.forEach((pc, i) => { sol[pc] = new Frac(0n).sub(A[i][fc]); });
  // porta a interi minimi
  let lcm = 1n;
  for (const f of sol) lcm = lcm / gcd(lcm, f.d) * f.d;
  let ints = sol.map(f => f.n * (lcm / f.d));
  let g = ints.reduce((a, b) => gcd(a, b), 0n);
  ints = ints.map(x => x / g);
  if (ints.some(x => x <= 0n)) {
    if (ints.every(x => x <= 0n)) ints = ints.map(x => -x);
    if (ints.some(x => x <= 0n)) throw new Error('Nessun bilanciamento con coefficienti positivi: una specie è probabilmente dalla parte sbagliata');
  }
  const coeffs = ints.map(Number);
  return {
    reactants: reactants.map((s, i) => ({ formula: s, coeff: coeffs[i], parsed: parsed[i] })),
    products: products.map((s, i) => ({ formula: s, coeff: coeffs[reactants.length + i], parsed: parsed[reactants.length + i] })),
    elements,
  };
}
