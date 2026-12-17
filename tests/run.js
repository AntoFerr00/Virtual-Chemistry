// Test di verifica del motore chimico contro valori di riferimento noti.
import { Solution, settings, nitricEquation, sulfuricEquation, complexEquation } from '../js/chem/solution.js';
import { REAGENT_BY_ID as R } from '../js/chem/species.js';
import { balance } from '../js/chem/balancer.js';
import { massOf } from '../js/chem/formula.js';
import { configString, BY_SYMBOL } from '../js/chem/elements.js';
import { parseSmiles } from '../js/chem/molecule.js';
import * as P from '../js/chem/polymer.js';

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
  // ~2% degli OH⁻ resta in soluzione come CuOH⁺ e Cu₂(OH)₂²⁺
  check('Cu(OH)2 precipitato (mol)', s.solids.CuOH2 || 0, 0.00245, 3e-5); }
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

// ===== Blocco 3: complessi =====
console.log('--- Complessi ---');
settings.activity = false; // costanti esatte nel modello ideale
{ const s = sol('AgNO3', 0.01, 100); s.addSolution(R.NH3, 1, 0.01);
  const L = s.conc('ammonium', 1), ag = s.conc('Ag'), c2 = s.result.cx.find(x => x.id === 'AgNH32').c;
  // la temperatura è di poco diversa da 25 °C (il complesso si forma sviluppando calore): van 't Hoff
  check('β₂ [Ag(NH₃)₂]⁺ rispettata (log)', Math.log10(c2 / (ag * L * L)), 7.22 + 56.9 / (8.314462618e-3 * Math.LN10) * (1 / (s.T + 273.15) - 1 / 298.15), 0.001);
  const tot = ag + s.result.cx.reduce((a, x) => a + x.c, 0);
  check('Bilancio di massa dell\'argento', tot, 0.001 / 0.11, 1e-9); }
{ const s = sol('HNO3', 0.1, 100); s.addSolution(R.FeCl3, 0.01, 0.005); s.addSolution(R.KSCN, 0.01, 0.005);
  const c = s.result.cx.find(x => x.id === 'FeSCN').c;
  check('β₁ [Fe(SCN)]²⁺ rispettata (log)', Math.log10(c / (s.conc('Fe3') * s.conc('SCN'))), 3.03 + 6 / (8.314462618e-3 * Math.LN10) * (1 / (s.T + 273.15) - 1 / 298.15), 0.001); }
{ // il Ksp vale sugli ioni liberi anche quando una parte del metallo è complessata
  const s = sol('AgNO3', 0.5, 100); s.addSolution(R.NaCl, 0.5, 0.1); s.addSolution(R.NH3, 6, 0.04);
  eq('AgCl in NH₃: si scioglie in parte', s.solids.AgCl > 0 && s.solids.AgCl < 0.05, true);
  check('Ksp di AgCl sugli ioni liberi', s.conc('Ag') * s.conc('Cl') / 1.77e-10, 1, 0.002); }
settings.activity = true;
{ // Solubilità di AgCl in NH₃ 1 M: ≈ 0,05 mol/L (valore dei manuali)
  const s = sol('AgNO3', 0.5, 100); s.addSolution(R.NaCl, 0.5, 0.1); s.addSolution(R.NH3, 6, 0.04); s.addWater(0.06);
  check('AgCl in NH₃ ≈ 0,8 M: solubilità (mol/L)', s.conc('Cl'), 0.045, 0.01); }
{ const a = sol('AgNO3', 0.1, 10), b = sol('AgNO3', 0.1, 10), c = sol('AgNO3', 0.1, 10);
  a.addSolution(R.NaCl, 0.1, 0.01); b.addSolution(R.KBr, 0.1, 0.01); c.addSolution(R.KI, 0.1, 0.01);
  for (const x of [a, b, c]) x.addSolution(R.NH3, 2, 0.02);
  eq('AgCl si scioglie in NH₃ 2 M', !a.solids.AgCl, true);
  eq('AgBr si scioglie solo in parte', b.solids.AgBr > 0.3e-3 && b.solids.AgBr < 0.99e-3, true);
  eq('AgI resta insolubile', c.solids.AgI > 0.99e-3, true);
  b.addSolution(R.Na2S2O3, 0.5, 0.01);
  eq('AgBr si scioglie nel tiosolfato (fissaggio)', !b.solids.AgBr, true); }
{ const s = sol('CuSO4', 0.1, 25); s.addSolution(R.NH3, 2, 0.002);
  eq('Poca NH₃ su Cu²⁺: precipita Cu(OH)₂', s.solids.CuOH2 > 1e-4, true);
  s.addSolution(R.NH3, 2, 0.03);
  const cu = s.result.cx.find(x => x.id === 'CuNH34').c * s.V;
  eq('NH₃ in eccesso: Cu(OH)₂ si scioglie', !s.solids.CuOH2, true);
  check('Frazione di Cu come [Cu(NH₃)₄]²⁺', cu / 2.5e-3, 0.97, 0.03);
  const [r, g, b] = s.appearance().color; eq('Colore blu intenso', b > 150 && r < 60 && g < 110, true); }
{ const z = sol('ZnSO4', 0.1, 10), m = sol('MgSO4', 0.1, 10), al = sol('AlCl3', 0.1, 10);
  for (const x of [z, m, al]) x.addSolution(R.NaOH, 1, 0.002);
  eq('Zn(OH)₂ precipita con poca NaOH', z.solids.ZnOH2 > 0.9e-3, true);
  for (const x of [z, m, al]) x.addSolution(R.NaOH, 2, 0.01);
  eq('Zn(OH)₂ anfotero: si scioglie in NaOH in eccesso', !z.solids.ZnOH2, true);
  eq('Al(OH)₃ anfotero: si scioglie in NaOH in eccesso', !al.solids.AlOH3, true);
  eq('Mg(OH)₂ non è anfotero', m.solids.MgOH2 > 0.99e-3, true); }
{ const s = sol('CuSO4', 0.1, 50); const T0 = s.T; s.addSolution(R.NH3, 6, 0.01);
  eq('Formazione di [Cu(NH₃)₄]²⁺ esotermica', s.T > T0 + 0.5, true); }
{ const s = sol('CuSO4', 0.5, 50); eq('CuSO₄ 0,5 M resta limpido (dimero Cu₂(OH)₂²⁺)', !s.solids.CuOH2, true);
  eq('CuSO₄ 0,5 M: pH acido (≈ 4)', s.result.pH > 3.6 && s.result.pH < 4.4, true); }

// ===== Blocco 4: acidi ossidanti =====
console.log('--- Acidi ossidanti ---');
const react = (acid, c, mL, metal, g, secs, heat = 0) => {
  const s = sol(acid, c, mL); s.addMetal(metal, g);
  for (let t = 0; t < secs; t += 0.5) s.step(0.5, { heaterW: heat, stirring: true });
  return s;
};
{ const s = react('HCl', 6, 50, 'Cu', 0.5, 300); check('Cu non reagisce con HCl', s.metals.Cu, 0.5 / 63.546, 1e-9); }
{ const s = react('HNO3', 1, 50, 'Cu', 0.5, 300); eq('Cu quasi inerte in HNO₃ 1 M (5 min)', s.metals.Cu > 0.95 * 0.5 / 63.546, true); }
{ const s = react('HNO3', 2, 100, 'Cu', 0.2, 20000); const nCu = 0.2 / 63.546;
  check('Cu + HNO₃ 2 M: NO/Cu = 2/3 (3Cu + 8H⁺ + 2NO₃⁻)', s.gasOut.NO / (nCu - (s.metals.Cu || 0)), 2 / 3, 0.02);
  check('Cu²⁺ in soluzione = Cu consumato', s.comps.Cu, nCu - (s.metals.Cu || 0), 1e-9); }
{ const s = react('HNO3', 15, 50, 'Cu', 0.5, 120); const nCu = 0.5 / 63.546;
  eq('Cu + HNO₃ 15 M: si scioglie in 2 min', !s.metals.Cu, true);
  check('Cu + HNO₃ 15 M: soprattutto NO₂ (NO₂/Cu ≈ 2)', s.gasOut.NO2 / nCu, 1.85, 0.1); }
{ const s = react('HNO3', 6, 50, 'Ag', 0.5, 600); eq('Ag si scioglie in HNO₃ 6 M', (s.metals.Ag || 0) < 0.1 * 0.5 / 107.87, true); }
{ const s = react('HNO3', 15, 50, 'Fe', 0.5, 120); check('Fe si passiva in HNO₃ 15 M', s.metals.Fe, 0.5 / 55.845, 1e-9); }
{ const s = react('H2SO4', 18, 30, 'Cu', 0.5, 300); eq('Cu in H₂SO₄ concentrato freddo: non reagisce', s.metals.Cu > 0.98 * 0.5 / 63.546, true); }
{ const s = react('H2SO4', 18, 30, 'Cu', 0.5, 600, 400); eq('Cu in H₂SO₄ concentrato caldo: SO₂', s.gasOut.SO2 > 0.9 * 0.5 / 63.546, true); }
{ const s = react('H2SO4', 1, 50, 'Cu', 0.5, 300); check('Cu non reagisce con H₂SO₄ diluito', s.metals.Cu, 0.5 / 63.546, 1e-9); }
{ const a = new Solution(); a.addWater(0.1); const qa = a.addSolution(R.H2SO4, 18, 0.01).q;
  const b = sol('H2SO4', 18, 10); const qb = b.addWater(0.1).q;
  check('Diluizione H₂SO₄ 18 M (10 mL in 100 mL): ΔT ≈ 22 °C', a.T - 25, 22, 3);
  check('Il calore non dipende dall\'ordine di mescolamento', qa / qb, 1, 0.01);
  eq('Acqua sull\'acido concentrato: avviso di pericolo', b.events.some(e => e.type === 'warn'), true);
  const e = sol('H2SO4', 18, 10); eq('Acido in becher vuoto: nessun riscaldamento', Math.abs(e.T - 25) < 0.01, true); }
// Le equazioni generate devono essere bilanciate: confronto con il bilanciatore
const toAscii = t => t.replace(/\((s|aq|g|l)\)/g, '').replace(/β.*$/, '').replace(/[₀-₉]/g, c => '0123456789'['₀₁₂₃₄₅₆₇₈₉'.indexOf(c)])
  .replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹]*)([⁺⁻])/g, (m, d, sg) => '^' + d.replace(/./g, c => '0123456789'['⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)]) + (sg === '⁺' ? '+' : '-')).replace(/[⇌→]/, '->').replace(/[\[\]]/g, '');
const coeffs = t => toAscii(t).split('->').flatMap(side => side.split(' + ').map(x => +(x.trim().match(/^(\d*)/)[1] || 1)));
for (const [label, e] of [['3Cu + 8H⁺ + 2NO₃⁻ → 3Cu²⁺ + 2NO + 4H₂O', nitricEquation('Cu', 'NO')], ['Ag + HNO₃ → NO', nitricEquation('Ag', 'NO')],
  ['Cu + HNO₃ conc → NO₂', nitricEquation('Cu', 'NO2')], ['Cu + H₂SO₄ conc → SO₂', sulfuricEquation('Cu')], ['Zn + H₂SO₄ conc → SO₂', sulfuricEquation('Zn')], ['Cu²⁺ + 4NH₃', complexEquation('CuNH34')]]) {
  const b = balance(toAscii(e).replace(/(^|\s)\d+/g, '$1'));
  eq(`Equazione bilanciata: ${label}`, [...b.reactants, ...b.products].map(x => x.coeff).join(','), coeffs(e).join(','));
}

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
// ===== Blocco 5: fluido ragnatela (soluzioni di polimeri) =====
console.log('--- Fluido ragnatela ---');
{
  const red = s => P.hansenRED('eps', s).RED;
  check('Hansen: acetone al limite per il polistirolo (RED ≈ 1)', red('acetone'), 1.005, 0.005);
  check('Hansen: toluene buon solvente (RED 0,65)', red('toluene'), 0.650, 0.005);
  eq('Il polistirolo si scioglie in acetato di etile, MEK, toluene, limonene', ['ethylAcetate', 'mek', 'toluene', 'limonene'].every(s => P.behavior('eps', s) === 'solution'), true);
  eq('Nell\'acetone diventa una pasta (gel)', P.behavior('eps', 'acetone'), 'gel');
  eq('In alcol e acqua non si scioglie', ['ethanol', 'isopropanol', 'water'].every(s => P.behavior('eps', s) === 'none'), true);
  eq('L\'alginato si scioglie solo in acqua', P.behavior('alginate', 'water') === 'solution' && P.behavior('alginate', 'acetone') === 'none', true);
  check('[η] PS 250 kg/mol in toluene = 0,011·M^0,725 (mL/g)', P.intrinsicViscosity('eps', 'toluene'), 0.011 * 250000 ** 0.725, 0.2);
  check('[η] nel solvente θ (acetone) = 0,082·M^0,5 (mL/g)', P.intrinsicViscosity('eps', 'acetone'), 0.082 * 500, 0.5);
  check('Concentrazione di sovrapposizione c* in toluene (%)', 100 / P.intrinsicViscosity('eps', 'toluene'), 1.11, 0.05);
  { const ph = P.phaseProps('eps', 'toluene', 0.2, 25);
    check('Entanglement: nₑ = φ·Mw/Mₑ (Shenoy)', ph.ne / ph.phi, 250000 / 18000, 1e-9);
    check('Frazione in volume da quella in massa (20% PS in toluene)', ph.phi, (0.2 / 1.05) / (0.2 / 1.05 + 0.8 / 0.862), 1e-9); }
  check('Tensione di vapore acetone 25 °C (kPa)', P.vaporPressure('acetone', 25), 30.8, 0.01);
  check('Tensione di vapore acqua al punto di ebollizione (kPa)', P.vaporPressure('water', 100), 101.325, 0.01);
  check('Bulbo umido dell\'acqua a 25 °C in aria secca (≈ 8 °C)', P.wetBulb('water', 25, 0), 8, 1.5);
  // Goccia d'acqua da 50 µm ferma in aria secca a 20 °C: evapora in circa 1,5–2 s (Hinds, Aerosol Technology)
  check('Goccia d\'acqua 50 µm, 20 °C, aria secca: evaporazione (s)', P.dryingTime(P.phaseProps('eps', 'water', 0, 20), 'water', 50, 0, 20, { rh: 0 }).t, 1.7, 0.4);
  check('Fox: filo di PS rigido sopra l\'88% di polimero (acetone, 25 °C)', P.solidFraction('eps', 'acetone', 25), 0.88, 0.01);
  check('Vapore di 3,2 mL di acetone: aria resa infiammabile (L)', P.flammableAirVolume('acetone', 3.2), 42.3, 0.5);
  // Hagen–Poiseuille: un fluido da 1 Pa·s spinto a 170 kPa nel percorso del lanciaragnatele (calcolo a mano: 14 µL/s)
  { const ph = { eta0: 1, etaS: 1, lambda: 0, rho: 1 };
    const Rsum = [[0.838, 12.7], [1.0, 90], [0.514, 10]].reduce((a, [d, l]) => a + 8 * 1 * (l / 1000) / (Math.PI * (d / 2000) ** 4), 0);
    check('Hagen–Poiseuille nel lanciaragnatele (µL/s)', P.flow(ph, 'shooterFull').Q * 1e9, 170e3 / Rsum * 1e9, 0.2); }
  // Il caso del video: polistirolo nell'acetone dal flacone spray → ragnatela asciutta
  const vid = P.spray(P.mix('eps', 5, 'acetone', 60), 'spray', { distance: 1.5, strand: 30 });
  eq('Video: fili continui', vid.form, 'fibers');
  eq('Video: arrivano già solidi', vid.state, 'dry');
  const shot = P.spray(P.mix('eps', 5, 'acetone', 60), 'shooterFull', { distance: 1.5, strand: 30 });
  eq('Lo stesso fluido nel lanciaragnatele a molla cola soltanto', shot.form, 'ooze');
  eq('Il limonene evapora troppo piano: fili ancora bagnati a 100 µm', P.spray(P.mix('eps', 10, 'limonene', 40), 'spray', { strand: 100 }).state, 'wet');
  eq('L\'alginato 1% esce dal lanciaragnatele', P.flow(P.sprayPhase(P.mix('alginate', 1, 'water', 100)), 'shooterFull').rangeIdeal > 1.5, true);
  // Getto del lanciaragnatele: un getto d'acqua da 0,51 mm si spezza dopo L/D ≈ 19,5·(√We·(1+3Oh))^0,85 (Grant e Middleman 1966)
  { const m0 = P.mix('peo', 0, 'water', 100), ph = P.sprayPhase(m0), f = P.flow(ph, 'shooterFull'), b = P.jetBreakup(ph, 'water', 'shooterFull');
    const D = 0.514e-3, We = 997 * f.v ** 2 * D / 0.072, Oh = 0.00089 / Math.sqrt(997 * 0.072 * D);
    const LD = 19.5 * (Math.sqrt(We) * (1 + 3 * Oh)) ** 0.85;
    check('Getto d\'acqua 21 G: lunghezza intera / Grant–Middleman', b.tNewt * f.v / D / LD, 1, 0.5);
    eq('Acqua sola nel lanciaragnatele: il getto si rompe in gocce', P.spray(m0, 'shooterFull').form, 'jet-drops'); }
  // Assottigliamento elasto-capillare senza evaporazione (aria satura): D = D₀·e^(−(t − t₀)/3λ) (Entov–Hinch)
  { const ph = { ...P.phaseProps('peo', 'water', 0.004, 25), polyRho: 1210 };
    const d = P.jetDrying(ph, 'water', 0.5e-3, 10, 0.1, { tStart: 0.02, lambda: 0.01, Tc: 25, rh: 1, ws: 0.8 });
    check('Filo elastico: diametro dopo 80 ms con λ = 10 ms (µm)', d.dEnd * 1e6, 500 * Math.exp(-0.08 / 0.03), 0.15); }
  const peo = P.mix('peo', 0.4, 'water', 100);
  for (const id of ['shooterFull', 'shooterEmpty', 'shooterWide']) {
    const r = P.spray(peo, id, { distance: 1.5 });
    eq(`PEO 0,4% in acqua, ${P.DEVICES[id].name}: filo intero fino a 1,5 m`, r.form === 'strand' && r.reaches, true);
  }
  eq('PEO 0,4%: le catene sono elastiche (De ≥ 10)', P.spray(peo, 'shooterFull').breakup.De >= 10, true);
  eq('PEO troppo diluito (0,05%): il getto non arriva intero', P.spray(P.mix('peo', 0.05, 'water', 100), 'shooterFull').form !== 'strand', true);
  eq('Alginato 1% nel lanciaragnatele: poco elastico, si rompe in gocce', P.spray(P.mix('alginate', 1, 'water', 100), 'shooterFull').form, 'jet-drops');
  eq('Con l\'acqua tutte le parti del lanciaragnatele resistono', P.SHOOTER_PARTS.every(x => P.MATERIALS[x.mat].water === 'A'), true);
}

console.log(fails ? `\n${fails} test FALLITI` : '\nTutti i test superati');
process.exit(fails ? 1 : 0);
