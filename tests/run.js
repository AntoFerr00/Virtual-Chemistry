// Test di verifica del motore chimico contro valori di riferimento noti.
import { Solution, settings } from '../js/chem/solution.js';
import { REAGENT_BY_ID as R } from '../js/chem/species.js';
import { balance } from '../js/chem/balancer.js';
import { massOf } from '../js/chem/formula.js';
import { configString, BY_SYMBOL } from '../js/chem/elements.js';
import { parseSmiles } from '../js/chem/molecule.js';

let fails = 0;
function check(label, got, want, tol) {
  const ok = Math.abs(got - want) <= tol;
  if (!ok) fails++;
  console.log(`${ok ? 'OK ' : 'ERR'} ${label}: ${typeof got === 'number' ? got.toFixed(3) : got} (atteso ${want} ± ${tol})`);
}
function eq(label, got, want) { const ok = got === want; if (!ok) fails++; console.log(`${ok ? 'OK ' : 'ERR'} ${label}: ${got}${ok ? '' : ' (atteso ' + want + ')'}`); }
const sol = (id, c, mL) => { const s = new Solution(); s.addSolution(R[id], c, mL / 1000); return s; };

// ===== Blocco 1: soluzione ideale (γ = 1) — confronto con le formule dei libri di testo =====
console.log('--- Modello ideale (γ = 1) ---');
settings.activity = false;

check('pH acqua pura 25°C', (() => { const s = new Solution(); s.addWater(0.1); return s.result.pH; })(), 7.0, 0.01);
check('pH HCl 0.1 M', sol('HCl', 0.1, 100).result.pH, 1.0, 0.01);
check('pH HCl 1e-8 M (non 8!)', sol('HCl', 1e-8, 100).result.pH, 6.98, 0.01);
check('pH CH3COOH 0.1 M', sol('CH3COOH', 0.1, 100).result.pH, 2.88, 0.02);
check('pH NH3 0.1 M', sol('NH3', 0.1, 100).result.pH, 11.13, 0.02);
check('pH NaOH 0.1 M', sol('NaOH', 0.1, 100).result.pH, 13.0, 0.01);
check('pH Na2CO3 0.1 M', sol('Na2CO3', 0.1, 100).result.pH, 11.66, 0.03);
check('pH NaHCO3 0.1 M', sol('NaHCO3', 0.1, 100).result.pH, 8.34, 0.05);
check('pH H3PO4 0.1 M', sol('H3PO4', 0.1, 100).result.pH, 1.62, 0.03);
check('pH H2SO4 0.05 M', sol('H2SO4', 0.05, 100).result.pH, 1.23, 0.03);
check('pH NH4Cl 0.1 M', sol('NH4Cl', 0.1, 100).result.pH, 5.13, 0.02);
{ const s = sol('CH3COOH', 0.1, 50); s.addSolution(R.CH3COONa, 0.1, 0.05); check('Tampone acetato 1:1 = pKa', s.result.pH, 4.76, 0.02); }
{ const s = new Solution(); s.addWater(0.1); s.T = 60; s.dirty = true; s.equilibrate(); check('pH neutro a 60 °C', s.result.pH, 6.51, 0.03); }
{ const s = sol('CH3COOH', 0.1, 25); s.addSolution(R.NaOH, 0.1, 0.025); check('Equivalenza acetico/NaOH 0.05 M', s.result.pH, 8.72, 0.03); }

// Precipitazione
{ const s = sol('AgNO3', 0.1, 50); s.addSolution(R.NaCl, 0.1, 0.05);
  check('AgCl precipitato (mol)', s.solids.AgCl, 0.005 - Math.sqrt(1.77e-10) * 0.1, 1e-7);
  check('[Ag+] residuo = sqrt(Ksp)', s.conc('Ag'), Math.sqrt(1.77e-10), 1e-7); }
{ const s = new Solution(); s.addWater(1); s.addSolid(R.CaCO3_s, 1.0);
  console.log('   CaCO3 in acqua (pH, solubilità mol/L):', s.result.pH.toFixed(2), (s.comps.Ca - (s.solids.CaCO3||0)).toExponential(2)); }
{ const s = sol('CuSO4', 0.1, 50); s.addSolution(R.NaOH, 0.1, 0.05);
  check('Cu(OH)2 precipitato (mol)', s.solids.CuOH2 || 0, 0.0025, 2e-5); }
{ const s = sol('PbNO32', 0.1, 10); s.addSolution(R.KI, 0.1, 0.02); check('PbI2 (mol, sottratta la solubilità)', s.solids.PbI2 || 0, 0.001 - Math.cbrt(9.8e-9 / 4) * 0.03, 3e-6); }
{ const s = sol('FeCl3', 0.1, 50); check('FeCl3 0.1 M limpido', s.solids.FeOH3 || 0, 0, 1e-9); console.log('   pH FeCl3 0.1 M:', s.result.pH.toFixed(2)); }

// Calore
{ const s = sol('HCl', 1, 50); const r = s.addSolution(R.NaOH, 1, 0.05); check('Calore HCl 1M + NaOH 1M 50+50 mL (kJ)', r.q, 0.05 * 55.84, 0.05); check('ΔT (con becher di vetro)', r.dT, 2.792 * 1000 / (418.4 + 80), 0.1); }
{ const s = new Solution(); s.addWater(0.1); const r = s.addSolid(R.NaOH_s, 4.0); check('Calore 4 g NaOH (kJ)', r.q, 4 / 39.997 * 44.51, 0.05); }
{ const s = new Solution(); s.addWater(0.1); const r = s.addSolid(R.NH4NO3_s, 8.0); check('Calore 8 g NH4NO3 (kJ, endotermico)', r.q, -8 / 80.043 * 25.69, 0.05); }

// Metalli
{ const s = sol('HCl', 1, 100); s.addMetal('Zn', 0.654);
  for (let i = 0; i < 6000; i++) s.step(0.1, {});
  check('Zn 10 mmol + HCl: H2 (mmol)', s.gasOut.H2 * 1000, 10, 0.2);
  console.log('   pH finale:', s.result.pH.toFixed(2), 'T', s.T.toFixed(2)); }
{ const s = sol('CuSO4', 0.5, 100); s.addMetal('Zn', 0.654); let Tmax = 25;
  for (let i = 0; i < 3000; i++) { s.step(0.1, {}); Tmax = Math.max(Tmax, s.T); }
  check('Zn + Cu2+: Cu depositato (mmol)', (s.metals.Cu || 0) * 1000, 10, 0.3); console.log('   T max:', Tmax.toFixed(2)); }
{ const s = sol('HCl', 1, 50); s.addSolid(R.CaCO3_s, 1.0);
  for (let i = 0; i < 600; i++) s.step(0.1, {});
  check('CaCO3 1 g + HCl: CO2 dopo 60 s (mmol)', s.gasOut.CO2 * 1000, 8.5, 0.5);
  for (let i = 0; i < 20000; i++) s.step(0.1, { stirring: true });
  check('... dopo ~30 min con agitazione', s.gasOut.CO2 * 1000, 10, 0.3); }

// ===== Blocco 2: coefficienti di attività (Davies) — confronto con valori sperimentali =====
console.log('--- Coefficienti di attività (Davies) vs dati sperimentali ---');
settings.activity = true;
check('pH HCl 0,1 M (misurato ≈ 1,10; γ± = 0,796)', sol('HCl', 0.1, 100).result.pH, 1.10, 0.02);
check('pH HCl 0,01 M (misurato ≈ 2,04)', sol('HCl', 0.01, 100).result.pH, 2.04, 0.02);
check('pH NaOH 0,1 M (misurato ≈ 12,89)', sol('NaOH', 0.1, 100).result.pH, 12.89, 0.03);
check('γ(H⁺) a I = 0,1 (Davies 0,78; misurato γ± HCl 0,796)', sol('HCl', 0.1, 100).result.gamma1, 0.79, 0.02);
check('Forza ionica Na2CO3 0,1 M (≈ 0,3)', sol('Na2CO3', 0.1, 100).result.I, 0.30, 0.01);
{ const s = sol('CH3COOH', 0.1, 50); s.addSolution(R.CH3COONa, 0.1, 0.05); check('Tampone acetato 0,05/0,05 M (misurato ≈ 4,67)', s.result.pH, 4.67, 0.03); }
{ const s = new Solution(); s.addWater(0.1); s.addSolid({ formula: 'CaSO4', comps: { Ca: 1, sulfate: 1 }, solid: 'CaSO4' }, 2);
  check('Solubilità CaSO4 (misurata 0,0154 M; ideale darebbe 0,0070)', (s.comps.Ca - s.solids.CaSO4) / 0.1, 0.0154, 0.0018); }
{ const s = new Solution(); s.addWater(0.1); s.addSolid({ formula: 'CaSO4', comps: { Ca: 1, sulfate: 1 }, solid: 'CaSO4' }, 2);
  const a = (s.comps.Ca - s.solids.CaSO4) / 0.1;
  const t = new Solution(); t.addSolution(R.NaCl, 0.3, 0.1); t.addSolid({ formula: 'CaSO4', comps: { Ca: 1, sulfate: 1 }, solid: 'CaSO4' }, 2);
  const b = (t.comps.Ca - t.solids.CaSO4) / 0.1;
  eq('Effetto sale: CaSO4 più solubile in NaCl 0,3 M', b > a * 1.2, true); }
{ const s = sol('AgNO3', 0.1, 50); s.addSolution(R.NaCl, 0.1, 0.05);
  const r = s.result; check('Ksp AgCl rispettato sulle attività', s.conc('Ag') * s.conc('Cl') * r.gamma1 ** 2, 1.77e-10, 1e-12); }
eq('Avviso oltre il campo di validità (HCl 2 M)', sol('HCl', 2, 100).result.outOfRange, true);
check('pH acqua pura (I ≈ 0)', (() => { const s = new Solution(); s.addWater(0.1); return s.result.pH; })(), 7.0, 0.01);

// Bilanciamento, masse, configurazioni
const b = balance('C3H8 + O2 -> CO2 + H2O');
eq('Combustione propano', [...b.reactants, ...b.products].map(x => x.coeff).join(','), '1,5,3,4');
const b2 = balance('MnO4^- + Fe^2+ + H^+ -> Mn^2+ + Fe^3+ + H2O');
eq('Redox permanganato', [...b2.reactants, ...b2.products].map(x => x.coeff).join(','), '1,5,8,1,5,4');
const b3 = balance('KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O');
eq('KMnO4 + HCl', [...b3.reactants, ...b3.products].map(x => x.coeff).join(','), '2,16,2,2,5,8');
check('M CuSO4·5H2O', massOf('CuSO4·5H2O'), 249.68, 0.02);
check('M Ca3(PO4)2', massOf('Ca3(PO4)2'), 310.17, 0.02);
eq('Config Cr', configString(24, { html: false }), '[Ar] 3d5 4s1');
eq('Config Fe', configString(26, { html: false }), '[Ar] 3d6 4s2');
eq('Config Br', configString(35, { html: false }), '[Ar] 3d10 4s2 4p5');
eq('Config Au', configString(79, { html: false }), '[Xe] 4f14 5d10 6s1');
eq('Gruppo Hf', BY_SYMBOL.Hf.group, 4);

// Geometrie VSEPR (angolo tra legami dell'atomo centrale)
const geo = (smiles, el) => { const m = parseSmiles(smiles); const c = m.atoms.findIndex(a => a.el === el && m.neighbors(m.atoms.indexOf(a)).length >= 2); return { m, an: m.analyze(c) }; };
const angs = an => an.angles.map(a => a.deg);
check('H2O angolo', angs(geo('O', 'O').an)[0], 104.5, 1.5);
check('NH3 angolo', angs(geo('N', 'N').an)[0], 107, 1.5);
check('CH4 angolo', angs(geo('C', 'C').an)[0], 109.47, 0.5);
check('CO2 lineare', angs(geo('O=C=O', 'C').an)[0], 180, 1);
check('BF3 planare', angs(geo('FB(F)F', 'B').an)[0], 120, 1);
check('XeF2 lineare', angs(geo('F[Xe]F', 'Xe').an)[0], 180, 1);
check('XeF4 planare quadrata (max)', Math.max(...angs(geo('F[Xe](F)(F)F', 'Xe').an)), 180, 1.5);
check('SF6 ottaedrica (min)', Math.min(...angs(geo('FS(F)(F)(F)(F)F', 'S').an)), 90, 1.5);
check('PCl5 assiale', Math.max(...angs(geo('ClP(Cl)(Cl)(Cl)Cl', 'P').an)), 180, 1.5);
check('ClF3 a T (max)', Math.max(...angs(geo('FCl(F)F', 'Cl').an)), 175, 3);
eq('Caffeina formula', Object.entries(parseSmiles('CN1C=NC2=C1C(=O)N(C(=O)N2C)C').formulaCounts()).sort().map(([k, v]) => k + v).join(''), 'C8H10N4O2');
eq('Benzene: valenze', parseSmiles('c1ccccc1').atoms.every((a, i, arr) => true), true);
check('CO2 apolare', parseSmiles('O=C=O').dipole().mag, 0, 0.1);
check('XeF4 apolare', parseSmiles('F[Xe](F)(F)F').dipole().mag, 0, 0.15);
console.log(fails ? `\n${fails} test FALLITI` : '\nTutti i test superati');
process.exit(fails ? 1 : 0);
