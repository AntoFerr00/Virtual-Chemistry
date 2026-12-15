// Analisi di formule chimiche: Ca(OH)2, CuSO4·5H2O, [Fe(CN)6]^3-, SO4^2-, e^-
import { BY_SYMBOL } from './elements.js';

export class FormulaError extends Error {}

const SUB = { '₀': 0, '₁': 1, '₂': 2, '₃': 3, '₄': 4, '₅': 5, '₆': 6, '₇': 7, '₈': 8, '₉': 9 };
const SUP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '-' };

function normalize(s) {
  let out = '';
  let inSup = false;
  for (const ch of s) {
    if (ch in SUB) { out += SUB[ch]; continue; }
    if (ch in SUP) { if (!inSup) { out += '^'; inSup = true; } out += SUP[ch]; continue; }
    inSup = false;
    out += ch;
  }
  return out.replace(/\s+/g, '').replace(/\((aq|s|l|g)\)$/i, '');
}

export function parseFormula(input) {
  let s = normalize(input);
  if (!s) throw new FormulaError('Formula vuota');
  let charge = 0;
  // carica: ^2-, ^+, {3+}, oppure "e-" per l'elettrone
  const cm = s.match(/(?:\^|\{)(\d*)([+-])\}?$/);
  if (cm) {
    charge = (cm[1] ? +cm[1] : 1) * (cm[2] === '+' ? 1 : -1);
    s = s.slice(0, cm.index);
  } else if (/^e-?$/.test(s)) {
    return { counts: {}, charge: -1 };
  }
  if (s === 'e') return { counts: {}, charge: -1 };
  const counts = {};
  // idrati e addotti: CuSO4·5H2O
  for (const part of s.split(/[·*•]/)) {
    const m = part.match(/^(\d+)(.*)$/);
    const mult = m ? +m[1] : 1;
    const body = m ? m[2] : part;
    const c = parseGroup(body);
    for (const [el, n] of Object.entries(c)) counts[el] = (counts[el] || 0) + n * mult;
  }
  return { counts, charge };
}

function parseGroup(s) {
  let i = 0;
  function readNum() {
    let j = i;
    while (j < s.length && /\d/.test(s[j])) j++;
    const n = j > i ? parseInt(s.slice(i, j), 10) : 1;
    i = j;
    return n;
  }
  function parse(closing) {
    const counts = {};
    while (i < s.length) {
      const ch = s[i];
      if (ch === '(' || ch === '[') {
        i++;
        const inner = parse(ch === '(' ? ')' : ']');
        const n = readNum();
        for (const [el, k] of Object.entries(inner)) counts[el] = (counts[el] || 0) + k * n;
      } else if (ch === ')' || ch === ']') {
        if (ch !== closing) throw new FormulaError(`Parentesi non bilanciata in "${s}"`);
        i++;
        return counts;
      } else if (/[A-Z]/.test(ch)) {
        let sym = ch;
        i++;
        while (i < s.length && /[a-z]/.test(s[i])) { sym += s[i]; i++; }
        if (!BY_SYMBOL[sym]) {
          // prova simbolo a una lettera + minuscola successiva errata
          throw new FormulaError(`Elemento sconosciuto: "${sym}"`);
        }
        const n = readNum();
        counts[sym] = (counts[sym] || 0) + n;
      } else {
        throw new FormulaError(`Carattere non valido "${ch}" in "${s}"`);
      }
    }
    if (closing) throw new FormulaError(`Parentesi non chiusa in "${s}"`);
    return counts;
  }
  return parse(null);
}

export function molarMass(counts) {
  let m = 0;
  for (const [el, n] of Object.entries(counts)) m += BY_SYMBOL[el].mass * n;
  return m;
}

export function massOf(formula) { return molarMass(parseFormula(formula).counts); }

// Notazione di Hill: C, poi H, poi gli altri in ordine alfabetico (se non c'è C: tutto alfabetico)
export function hillFormula(counts, { html = true } = {}) {
  const keys = Object.keys(counts).filter(k => counts[k] > 0);
  let order;
  if (counts.C) order = ['C', ...(counts.H ? ['H'] : []), ...keys.filter(k => k !== 'C' && k !== 'H').sort()];
  else order = keys.sort();
  return order.map(k => k + (counts[k] > 1 ? (html ? `<sub>${counts[k]}</sub>` : counts[k]) : '')).join('');
}

// Formula "bella" con pedici e apici HTML, a partire da una stringa
export function prettyFormula(s) {
  if (!s) return '';
  return s
    .replace(/\^(\d*[+-])/g, (_, c) => `<sup>${c}</sup>`)
    .replace(/([A-Za-z)\]])(\d+)/g, (_, a, n) => `${a}<sub>${n}</sub>`)
    .replace(/\*/g, '·');
}

export function percentComposition(counts) {
  const M = molarMass(counts);
  return Object.entries(counts).map(([el, n]) => ({ el, n, mass: BY_SYMBOL[el].mass * n, pct: 100 * BY_SYMBOL[el].mass * n / M }));
}
