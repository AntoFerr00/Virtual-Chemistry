// Banca dati chimica del laboratorio (valori a 25 °C).
// Fonti principali: CRC Handbook of Chemistry and Physics; NIST; Goldberg et al., J. Phys. Chem. Ref. Data 31 (2002) per le entalpie di ionizzazione.
//
// "Componenti": ogni sostanza disciolta è descritta come un sistema acido-base.
//   z0   = carica della forma completamente protonata
//   pKa  = costanti di dissociazione successive (vuoto = ione che non scambia protoni)
//   dH   = entalpie di ionizzazione (kJ/mol) per ogni passaggio, usate per il calore e per la dipendenza dalla temperatura (van 't Hoff)
//   sp   = nome di ogni specie, dalla più protonata alla meno protonata
//   eps  = assorbanza "visiva" [R,G,B] per mol/L di ogni specie: serve a calcolare il colore della soluzione
//   dHf  = entalpia standard di formazione dello ione (kJ/mol), usata per le reazioni redox dei metalli
// Per i cationi metallici le "dissociazioni acide" sono le idrolisi successive Mⁿ⁺ + H₂O ⇌ M(OH)⁽ⁿ⁻¹⁾⁺ + H⁺:
// le costanti *β di Baes & Mesmer ("The Hydrolysis of Cations", 1976) danno anche gli idrossocomplessi anionici
// (zincato, alluminato, piombito) che rendono anfoteri Zn(OH)₂, Al(OH)₃ e Pb(OH)₂.
export const COMPONENTS = {
  Na: { z0: 1, pKa: [], sp: ['Na⁺'] },
  K: { z0: 1, pKa: [], sp: ['K⁺'] },
  Ag: { z0: 1, pKa: [], sp: ['Ag⁺'], dHf: 105.58 },
  Ba: { z0: 2, pKa: [], sp: ['Ba²⁺'] },
  Ca: { z0: 2, pKa: [], sp: ['Ca²⁺'] },
  Mg: { z0: 2, pKa: [], sp: ['Mg²⁺'], dHf: -466.85 },
  Cu: { z0: 2, pKa: [7.5, 9.8, 10.5, 11.8], dH: [0, 0, 0, 0], sp: ['Cu²⁺', 'CuOH⁺', 'Cu(OH)₂(aq)', 'Cu(OH)₃⁻', '[Cu(OH)₄]²⁻'], eps: [[2.2, 0.6, 0.1], [2.2, 0.6, 0.1], [3, 1, 0.2], [4, 1.2, 0.2], [5, 1.4, 0.2]], dHf: 64.77 },
  Fe2: { z0: 2, pKa: [9.5], dH: [0], sp: ['Fe²⁺', 'FeOH⁺'], eps: [[0.8, 0.08, 0.6], [0.8, 0.08, 0.6]], dHf: -89.1 },
  Fe3: { z0: 3, pKa: [2.19, 3.48, 6.33, 9.6], dH: [43, 0, 0, 0], sp: ['Fe³⁺', 'FeOH²⁺', 'Fe(OH)₂⁺', 'Fe(OH)₃(aq)', '[Fe(OH)₄]⁻'], eps: [[0.3, 2.5, 10], [0.6, 5, 28], [0.6, 5, 28], [0.6, 5, 28], [0.3, 2, 10]], dHf: -48.5 },
  Zn: { z0: 2, pKa: [8.96, 7.94, 11.5, 11.8], dH: [0, 0, 0, 0], sp: ['Zn²⁺', 'ZnOH⁺', 'Zn(OH)₂(aq)', 'Zn(OH)₃⁻', '[Zn(OH)₄]²⁻ (zincato)'], dHf: -153.89 },
  Pb: { z0: 2, pKa: [7.71, 9.41, 10.94], dH: [0, 0, 0], sp: ['Pb²⁺', 'PbOH⁺', 'Pb(OH)₂(aq)', '[Pb(OH)₃]⁻ (piombito)'], dHf: -1.7 },
  Ni: { z0: 2, pKa: [9.86], dH: [0], sp: ['Ni²⁺', 'NiOH⁺'], eps: [[1.5, 0.15, 1.2], [1.5, 0.15, 1.2]], dHf: -54.0 },
  Al: { z0: 3, pKa: [4.97, 4.33, 5.7, 8.0], dH: [47, 0, 0, 0], sp: ['Al³⁺', 'AlOH²⁺', 'Al(OH)₂⁺', 'Al(OH)₃(aq)', '[Al(OH)₄]⁻ (alluminato)'] },
  Cl: { z0: -1, pKa: [], sp: ['Cl⁻'] },
  Br: { z0: -1, pKa: [], sp: ['Br⁻'] },
  I: { z0: -1, pKa: [], sp: ['I⁻'] },
  NO3: { z0: -1, pKa: [], sp: ['NO₃⁻'], dHf: -207.36 },
  SCN: { z0: -1, pKa: [], sp: ['SCN⁻'] },
  // Il tiosolfato in ambiente acido si decompone lentamente (S + SO₂): la decomposizione non è simulata.
  thiosulfate: { z0: 0, pKa: [0.6, 1.74], dH: [0, 0], sp: ['H₂S₂O₃', 'HS₂O₃⁻', 'S₂O₃²⁻'] },
  acetate: { z0: 0, pKa: [4.756], dH: [-0.41], sp: ['CH₃COOH', 'CH₃COO⁻'] },
  ammonium: { z0: 1, pKa: [9.245], dH: [52.21], sp: ['NH₄⁺', 'NH₃'] },
  carbonate: { z0: 0, pKa: [6.352, 10.329], dH: [9.15, 14.70], sp: ['CO₂(aq)', 'HCO₃⁻', 'CO₃²⁻'] },
  phosphate: { z0: 0, pKa: [2.148, 7.198, 12.35], dH: [-8.0, 3.6, 16.0], sp: ['H₃PO₄', 'H₂PO₄⁻', 'HPO₄²⁻', 'PO₄³⁻'] },
  sulfate: { z0: 0, pKa: [-3, 1.99], dH: [0, -22.4], sp: ['H₂SO₄', 'HSO₄⁻', 'SO₄²⁻'], dHf: -887.34 }, // dHf della forma di riferimento del componente (H⁺ + HSO₄⁻)
  citrate: { z0: 0, pKa: [3.128, 4.761, 6.396], dH: [4.07, 2.23, -3.38], sp: ['H₃Cit', 'H₂Cit⁻', 'HCit²⁻', 'Cit³⁻'] },
  // Cromato: la forma protonata HCrO₄⁻ in soluzione concentrata dimerizza a dicromato (arancione); qui il colore della specie protonata lo rappresenta.
  chromate: { z0: 0, pKa: [-0.8, 6.51], dH: [0, 0], sp: ['H₂CrO₄', 'HCrO₄⁻ / Cr₂O₇²⁻', 'CrO₄²⁻'], eps: [[0.3, 15, 60], [0.3, 15, 60], [0.2, 4, 60]] },
};

// Ioni complessi metallo–legante: M + n L ⇌ MLₙ, βₙ = costante di formazione globale a I = 0 e 25 °C
// (Smith & Martell, NIST Critically Selected Stability Constants, SRD 46). Il legante è la specie
// "lvl" del suo componente (per esempio NH₃ = livello 1 di ammonio). dH = entalpia di formazione (kJ/mol),
// usata per il calore e per la dipendenza dalla temperatura; eps = assorbanza visiva come per i componenti.
const L = (metal, lig, lvl, n, logB, name, dH = 0, eps = null) => ({ metal, lig, lvl, n, logB, name, dH, eps });
export const COMPLEXES = {
  AgNH3: L('Ag', 'ammonium', 1, 1, 3.31, '[Ag(NH₃)]⁺', -21.4),
  AgNH32: L('Ag', 'ammonium', 1, 2, 7.22, '[Ag(NH₃)₂]⁺ (diamminoargento)', -56.9),
  // Rame–ammoniaca: costanti di J. Bjerrum (1941, NH₄NO₃ 2 M), le misure classiche dei complessi a stadi.
  // I valori estrapolati a I = 0 (β₄ = 10¹¹·⁷⁵) non spiegherebbero la dissoluzione di Cu(OH)₂ nell'ammoniaca
  // in eccesso, che si osserva sempre (reattivo di Schweizer).
  CuNH3: L('Cu', 'ammonium', 1, 1, 4.31, '[Cu(NH₃)]²⁺', -22, [5, 2.5, 0.4]),
  CuNH32: L('Cu', 'ammonium', 1, 2, 7.98, '[Cu(NH₃)₂]²⁺', -44.6, [9, 5, 0.8]),
  CuNH33: L('Cu', 'ammonium', 1, 3, 11.02, '[Cu(NH₃)₃]²⁺', -68.6, [15, 8, 1.3]),
  CuNH34: L('Cu', 'ammonium', 1, 4, 13.32, '[Cu(NH₃)₄]²⁺ (tetramminorame, blu intenso)', -92.2, [22, 12, 2]),
  ZnNH3: L('Zn', 'ammonium', 1, 1, 2.21, '[Zn(NH₃)]²⁺', -10),
  ZnNH32: L('Zn', 'ammonium', 1, 2, 4.50, '[Zn(NH₃)₂]²⁺', -21),
  ZnNH33: L('Zn', 'ammonium', 1, 3, 6.86, '[Zn(NH₃)₃]²⁺', -33),
  ZnNH34: L('Zn', 'ammonium', 1, 4, 8.89, '[Zn(NH₃)₄]²⁺ (tetramminozinco)', -47),
  NiNH3: L('Ni', 'ammonium', 1, 1, 2.73, '[Ni(NH₃)]²⁺', -16.8, [1.4, 0.4, 1.1]),
  NiNH32: L('Ni', 'ammonium', 1, 2, 4.89, '[Ni(NH₃)₂]²⁺', -33.5, [1.3, 0.7, 0.9]),
  NiNH33: L('Ni', 'ammonium', 1, 3, 6.55, '[Ni(NH₃)₃]²⁺', -50, [1.2, 1.0, 0.7]),
  NiNH34: L('Ni', 'ammonium', 1, 4, 7.67, '[Ni(NH₃)₄]²⁺', -67, [1.1, 1.3, 0.6]),
  NiNH35: L('Ni', 'ammonium', 1, 5, 8.34, '[Ni(NH₃)₅]²⁺', -84, [1.0, 1.6, 0.5]),
  NiNH36: L('Ni', 'ammonium', 1, 6, 8.31, '[Ni(NH₃)₆]²⁺ (esamminonichel, blu-viola)', -100, [1.0, 1.8, 0.4]),
  AgCl: L('Ag', 'Cl', 0, 1, 3.31, 'AgCl(aq)', -12),
  AgCl2: L('Ag', 'Cl', 0, 2, 5.25, '[AgCl₂]⁻', -21),
  AgS2O3: L('Ag', 'thiosulfate', 2, 1, 8.82, '[Ag(S₂O₃)]⁻', -50),
  AgS2O32: L('Ag', 'thiosulfate', 2, 2, 13.46, '[Ag(S₂O₃)₂]³⁻ (ditiosolfatoargentato)', -80),
  FeSCN: L('Fe3', 'SCN', 0, 1, 3.03, '[Fe(SCN)]²⁺ (rosso sangue)', -6, [10, 500, 950]),
  FeSCN2: L('Fe3', 'SCN', 0, 2, 4.6, '[Fe(SCN)₂]⁺', -10, [10, 600, 1100]),
  FeCl: L('Fe3', 'Cl', 0, 1, 1.48, '[FeCl]²⁺', 23, [0.5, 4, 25]),
  FeCl2: L('Fe3', 'Cl', 0, 2, 2.13, '[FeCl₂]⁺', 30, [0.5, 5, 30]),
};
// Idrossocomplessi dinucleari: 2Mⁿ⁺ + 2H₂O ⇌ M₂(OH)₂⁽²ⁿ⁻²⁾⁺ + 2H⁺, log *β₂₂ (Baes & Mesmer, I = 0).
// Contano nelle soluzioni concentrate: rendono più acido CuSO₄ 0,5 M e FeCl₃.
export const DIMERS = {
  Cu: { logB: -10.36, name: 'Cu₂(OH)₂²⁺' },
  Fe3: { logB: -2.95, name: 'Fe₂(OH)₂⁴⁺', eps: [1, 8, 45] },
};
for (const [m, d] of Object.entries(DIMERS)) { d.metal = m; d.z = 2 * COMPONENTS[m].z0 - 2; }

for (const [id, c] of Object.entries(COMPLEXES)) {
  c.id = id;
  c.z = COMPONENTS[c.metal].z0 + c.n * (COMPONENTS[c.lig].z0 - c.lvl);
}

// Solidi poco solubili: Ksp a 25 °C (CRC Handbook). 'OH' indica lo ione idrossido (calcolato dal pH).
export const SOLIDS = {
  AgCl: { formula: 'AgCl', name: 'cloruro d\'argento', ksp: 1.77e-10, ions: [['Ag', 1], ['Cl', 1]], color: [245, 245, 240], desc: 'bianco caseoso, annerisce alla luce' },
  AgBr: { formula: 'AgBr', name: 'bromuro d\'argento', ksp: 5.35e-13, ions: [['Ag', 1], ['Br', 1]], color: [240, 232, 190], desc: 'giallo pallido' },
  AgI: { formula: 'AgI', name: 'ioduro d\'argento', ksp: 8.52e-17, ions: [['Ag', 1], ['I', 1]], color: [240, 220, 120], desc: 'giallo' },
  AgOH: { formula: 'Ag2O', name: 'ossido d\'argento', ksp: 2.0e-8, ions: [['Ag', 1], ['OH', 1]], color: [100, 75, 55], desc: 'bruno (AgOH si disidrata ad Ag₂O)', massFactor: 0.5 },
  Ag2CrO4: { formula: 'Ag2CrO4', name: 'cromato d\'argento', ksp: 1.12e-12, ions: [['Ag', 2], ['chromate', 1, 2]], color: [170, 50, 35], desc: 'rosso mattone' },
  Ag2CO3: { formula: 'Ag2CO3', name: 'carbonato d\'argento', ksp: 8.46e-12, ions: [['Ag', 2], ['carbonate', 1, 2]], color: [235, 225, 190], desc: 'giallo chiaro' },
  BaSO4: { formula: 'BaSO4', name: 'solfato di bario', ksp: 1.08e-10, ions: [['Ba', 1], ['sulfate', 1, 2]], color: [250, 250, 250], desc: 'bianco finissimo' },
  BaCO3: { formula: 'BaCO3', name: 'carbonato di bario', ksp: 2.58e-9, ions: [['Ba', 1], ['carbonate', 1, 2]], color: [248, 248, 248], desc: 'bianco' },
  BaCrO4: { formula: 'BaCrO4', name: 'cromato di bario', ksp: 1.17e-10, ions: [['Ba', 1], ['chromate', 1, 2]], color: [240, 210, 60], desc: 'giallo' },
  CaCO3: { formula: 'CaCO3', name: 'carbonato di calcio', ksp: 3.36e-9, ions: [['Ca', 1], ['carbonate', 1, 2]], color: [250, 250, 248], desc: 'bianco' },
  CaSO4: { formula: 'CaSO4', name: 'solfato di calcio', ksp: 4.93e-5, ions: [['Ca', 1], ['sulfate', 1, 2]], color: [250, 250, 250], desc: 'bianco' },
  CaOH2: { formula: 'Ca(OH)2', name: 'idrossido di calcio', ksp: 5.02e-6, ions: [['Ca', 1], ['OH', 2]], color: [250, 250, 250], desc: 'bianco' },
  Ca3PO42: { formula: 'Ca3(PO4)2', name: 'fosfato di calcio', ksp: 2.07e-33, ions: [['Ca', 3], ['phosphate', 2, 3]], color: [250, 250, 245], desc: 'bianco' },
  PbCl2: { formula: 'PbCl2', name: 'cloruro di piombo(II)', ksp: 1.70e-5, ions: [['Pb', 1], ['Cl', 2]], color: [250, 250, 250], desc: 'bianco, aghiforme' },
  PbI2: { formula: 'PbI2', name: 'ioduro di piombo(II)', ksp: 9.8e-9, ions: [['Pb', 1], ['I', 2]], color: [250, 200, 20], desc: 'giallo oro brillante ("pioggia d\'oro")' },
  PbSO4: { formula: 'PbSO4', name: 'solfato di piombo(II)', ksp: 2.53e-8, ions: [['Pb', 1], ['sulfate', 1, 2]], color: [250, 250, 250], desc: 'bianco' },
  PbCrO4: { formula: 'PbCrO4', name: 'cromato di piombo(II)', ksp: 2.8e-13, ions: [['Pb', 1], ['chromate', 1, 2]], color: [245, 190, 0], desc: 'giallo cromo' },
  // Ksp da Baes & Mesmer (PbO + 2H⁺ ⇌ Pb²⁺ + H₂O, log *K = 12,7), coerente con le costanti di idrolisi sopra;
  // il valore CRC 1,4·10⁻²⁰ non spiegherebbe la nota solubilità di Pb(OH)₂ in NaOH in eccesso.
  PbOH2: { formula: 'Pb(OH)2', name: 'idrossido di piombo(II)', ksp: 5.0e-16, ions: [['Pb', 1], ['OH', 2]], color: [245, 245, 245], desc: 'bianco', amphoteric: 'Pb(OH)₂(s) + OH⁻(aq) → [Pb(OH)₃]⁻(aq)' },
  // Cu(OH)₂ appena precipitato: Ksp di Baes & Mesmer (log *K = 8,68), coerente con le costanti di idrolisi del rame
  CuOH2: { formula: 'Cu(OH)2', name: 'idrossido di rame(II)', ksp: 4.8e-20, ions: [['Cu', 1], ['OH', 2]], color: [90, 160, 220], desc: 'azzurro gelatinoso' },
  CuCO3: { formula: 'CuCO3', name: 'carbonato di rame(II)', ksp: 1.4e-10, ions: [['Cu', 1], ['carbonate', 1, 2]], color: [80, 170, 150], desc: 'verde-azzurro' },
  FeOH3: { formula: 'Fe(OH)3', name: 'idrossido di ferro(III)', ksp: 2.79e-39, ions: [['Fe3', 1], ['OH', 3]], color: [150, 70, 25], desc: 'bruno ruggine, gelatinoso' },
  FeOH2: { formula: 'Fe(OH)2', name: 'idrossido di ferro(II)', ksp: 4.87e-17, ions: [['Fe2', 1], ['OH', 2]], color: [110, 140, 100], desc: 'verde sporco (all\'aria si ossida a bruno)' },
  MgOH2: { formula: 'Mg(OH)2', name: 'idrossido di magnesio', ksp: 5.61e-12, ions: [['Mg', 1], ['OH', 2]], color: [250, 250, 250], desc: 'bianco' },
  MgCO3: { formula: 'MgCO3', name: 'carbonato di magnesio', ksp: 6.82e-6, ions: [['Mg', 1], ['carbonate', 1, 2]], color: [250, 250, 250], desc: 'bianco' },
  // Zn(OH)₂ appena precipitato è amorfo: Ksp di Baes & Mesmer (log *K = 12,45); la forma cristallina ε (CRC 3·10⁻¹⁷) si forma lentamente.
  ZnOH2: { formula: 'Zn(OH)2', name: 'idrossido di zinco', ksp: 2.8e-16, ions: [['Zn', 1], ['OH', 2]], color: [250, 250, 250], desc: 'bianco gelatinoso', amphoteric: 'Zn(OH)₂(s) + 2OH⁻(aq) → [Zn(OH)₄]²⁻(aq)' },
  NiOH2: { formula: 'Ni(OH)2', name: 'idrossido di nichel(II)', ksp: 5.48e-16, ions: [['Ni', 1], ['OH', 2]], color: [120, 190, 110], desc: 'verde chiaro' },
  AlOH3: { formula: 'Al(OH)3', name: 'idrossido di alluminio', ksp: 3e-34, ions: [['Al', 1], ['OH', 3]], color: [248, 248, 248], desc: 'bianco gelatinoso', amphoteric: 'Al(OH)₃(s) + OH⁻(aq) → [Al(OH)₄]⁻(aq)' },
};
// Ogni ione: [componente, coefficiente, livello di deprotonazione della specie (default 0)]

// Metalli solidi: potenziale standard di riduzione E° (V) della coppia Mⁿ⁺/M e costante cinetica (simulazione)
// kN, kS: costanti cinetiche (simulazione) per l'attacco da parte dell'acido nitrico e dell'acido solforico concentrato.
export const METALS = {
  Mg: { name: 'Magnesio (nastro)', symbol: 'Mg', ion: 'Mg', n: 2, E0: -2.372, k: 0.03, kN: 0.3, kS: 0.05, color: '#c9ccd1' },
  Zn: { name: 'Zinco (granuli)', symbol: 'Zn', ion: 'Zn', n: 2, E0: -0.762, k: 0.004, kN: 0.04, kS: 0.02, color: '#a9b0b8' },
  Fe: { name: 'Ferro (limatura)', symbol: 'Fe', ion: 'Fe2', n: 2, E0: -0.447, k: 0.0012, kN: 0.02, kS: 0.004, passivates: true, color: '#6b6e73' },
  Ni: { name: 'Nichel', symbol: 'Ni', ion: 'Ni', n: 2, E0: -0.257, k: 0.0004, kN: 1e-5, kS: 0.001, color: '#b6b1a1' },
  Pb: { name: 'Piombo', symbol: 'Pb', ion: 'Pb', n: 2, E0: -0.126, k: 0.0002, kN: 1e-5, kS: 0.0002, color: '#7b8088' },
  Cu: { name: 'Rame (filo)', symbol: 'Cu', ion: 'Cu', n: 2, E0: 0.342, k: 0.002, kN: 3.6e-6, kS: 0.003, color: '#c46a35' },
  Ag: { name: 'Argento', symbol: 'Ag', ion: 'Ag', n: 1, E0: 0.7996, k: 0.002, kN: 4e-6, kS: 0.002, color: '#d9dadc' },
};
export const ION_TO_METAL = Object.fromEntries(Object.entries(METALS).map(([k, m]) => [m.ion, k]));

// Indicatori acido-base: pKIn, intervallo di viraggio e assorbanza visiva delle due forme (per goccia/mL)
export const INDICATORS = {
  phenolphthalein: { name: 'Fenolftaleina', pK: 9.4, range: [8.2, 10.0], acid: [0, 0, 0], base: [0.7, 15, 5], colors: 'incolore → rosa/fucsia' },
  methylorange: { name: 'Metilarancio', pK: 3.7, range: [3.1, 4.4], acid: [1.5, 15, 15], base: [0.3, 4, 20], colors: 'rosso → giallo-arancio' },
  methylred: { name: 'Rosso metile', pK: 5.1, range: [4.4, 6.2], acid: [0.7, 17, 13], base: [0.3, 2.3, 17], colors: 'rosso → giallo' },
  bromothymol: { name: 'Blu di bromotimolo', pK: 7.1, range: [6.0, 7.6], acid: [0.3, 1.5, 17], base: [17, 8.7, 0.7], colors: 'giallo → verde → blu' },
  universal: { name: 'Indicatore universale', pK: null, range: [1, 12], colors: 'rosso → arancio → giallo → verde → blu → viola' },
};

// Indicatore universale: trasmittanza (0-1) a pH interi da 0 a 14
const UNIVERSAL_T = [
  [0.85, 0.15, 0.2], [0.9, 0.2, 0.2], [0.95, 0.3, 0.2], [0.97, 0.45, 0.15], [0.98, 0.6, 0.15], [0.98, 0.75, 0.15],
  [0.95, 0.9, 0.2], [0.45, 0.8, 0.3], [0.25, 0.65, 0.45], [0.2, 0.45, 0.75], [0.25, 0.3, 0.8], [0.4, 0.25, 0.75],
  [0.5, 0.2, 0.7], [0.55, 0.2, 0.65], [0.55, 0.2, 0.6],
];
export function universalAbsorbance(pH) {
  const p = Math.max(0, Math.min(14, pH));
  const i = Math.min(13, Math.floor(p)), f = p - i;
  return [0, 1, 2].map(c => {
    const t = UNIVERSAL_T[i][c] * (1 - f) + UNIVERSAL_T[i + 1][c] * f;
    return -Math.log10(t) / 0.03; // calibrato per 3 gocce in 100 mL
  });
}

// Reagenti sugli scaffali.
// kind: 'solution' (concentrazione in mol/L), 'solid' (si pesa sulla bilancia), 'metal', 'indicator', 'water'
// comps: componenti rilasciati per mole di soluto; solid: id del solido poco solubile; dHsol: entalpia di soluzione (kJ/mol)
export const REAGENTS = [
  { id: 'H2O', name: 'Acqua distillata', formula: 'H2O', kind: 'water', cat: 'Solventi' },

  { id: 'HCl', name: 'Acido cloridrico', formula: 'HCl', kind: 'solution', conc: [0.01, 0.1, 1, 2, 6], comps: { Cl: 1 }, cat: 'Acidi', hazard: 'corrosivo' },
  { id: 'HNO3', name: 'Acido nitrico', formula: 'HNO3', kind: 'solution', conc: [0.1, 1, 2, 6, 15], comps: { NO3: 1 }, cat: 'Acidi', hazard: 'corrosivo, ossidante', concLabel: { 15: '15 mol/L (65%, concentrato)' } },
  { id: 'H2SO4', name: 'Acido solforico', formula: 'H2SO4', kind: 'solution', conc: [0.05, 0.5, 1, 18], comps: { sulfate: 1 }, cat: 'Acidi', hazard: 'corrosivo; concentrato: ossidante e disidratante', concLabel: { 18: '18 mol/L (96%, concentrato)' } },
  { id: 'CH3COOH', name: 'Acido acetico', formula: 'CH3COOH', kind: 'solution', conc: [0.1, 1, 2], comps: { acetate: 1 }, cat: 'Acidi', hazard: 'irritante' },
  { id: 'H3PO4', name: 'Acido fosforico', formula: 'H3PO4', kind: 'solution', conc: [0.1, 1], comps: { phosphate: 1 }, cat: 'Acidi', hazard: 'corrosivo' },
  { id: 'citric', name: 'Acido citrico', formula: 'C6H8O7', kind: 'solution', conc: [0.1, 0.5], comps: { citrate: 1 }, cat: 'Acidi' },

  { id: 'NaOH', name: 'Idrossido di sodio', formula: 'NaOH', kind: 'solution', conc: [0.01, 0.1, 1, 2], comps: { Na: 1 }, cat: 'Basi', hazard: 'corrosivo' },
  { id: 'KOH', name: 'Idrossido di potassio', formula: 'KOH', kind: 'solution', conc: [0.1, 1], comps: { K: 1 }, cat: 'Basi', hazard: 'corrosivo' },
  { id: 'NH3', name: 'Ammoniaca', formula: 'NH3', kind: 'solution', conc: [0.1, 1, 2, 6], comps: { ammonium: 1 }, cat: 'Basi', hazard: 'irritante, odore pungente' },
  { id: 'Na2CO3', name: 'Carbonato di sodio', formula: 'Na2CO3', kind: 'solution', conc: [0.1, 0.5, 1], comps: { Na: 2, carbonate: 1 }, cat: 'Basi' },
  { id: 'NaHCO3', name: 'Idrogenocarbonato di sodio', formula: 'NaHCO3', kind: 'solution', conc: [0.1, 0.5, 1], comps: { Na: 1, carbonate: 1 }, cat: 'Basi' },
  { id: 'Na3PO4', name: 'Fosfato di sodio', formula: 'Na3PO4', kind: 'solution', conc: [0.1, 0.5], comps: { Na: 3, phosphate: 1 }, cat: 'Basi' },
  { id: 'CH3COONa', name: 'Acetato di sodio', formula: 'CH3COONa', kind: 'solution', conc: [0.1, 1], comps: { Na: 1, acetate: 1 }, cat: 'Sali' },

  { id: 'NaCl', name: 'Cloruro di sodio', formula: 'NaCl', kind: 'solution', conc: [0.1, 1], comps: { Na: 1, Cl: 1 }, cat: 'Sali' },
  { id: 'KI', name: 'Ioduro di potassio', formula: 'KI', kind: 'solution', conc: [0.1, 0.5], comps: { K: 1, I: 1 }, cat: 'Sali' },
  { id: 'KBr', name: 'Bromuro di potassio', formula: 'KBr', kind: 'solution', conc: [0.1, 0.5], comps: { K: 1, Br: 1 }, cat: 'Sali' },
  { id: 'AgNO3', name: 'Nitrato d\'argento', formula: 'AgNO3', kind: 'solution', conc: [0.01, 0.1], comps: { Ag: 1, NO3: 1 }, cat: 'Sali', hazard: 'macchia la pelle' },
  { id: 'BaCl2', name: 'Cloruro di bario', formula: 'BaCl2', kind: 'solution', conc: [0.1, 0.5], comps: { Ba: 1, Cl: 2 }, cat: 'Sali', hazard: 'tossico' },
  { id: 'CaCl2', name: 'Cloruro di calcio', formula: 'CaCl2', kind: 'solution', conc: [0.1, 1], comps: { Ca: 1, Cl: 2 }, cat: 'Sali' },
  { id: 'MgSO4', name: 'Solfato di magnesio', formula: 'MgSO4', kind: 'solution', conc: [0.1, 1], comps: { Mg: 1, sulfate: 1 }, cat: 'Sali' },
  { id: 'Na2SO4', name: 'Solfato di sodio', formula: 'Na2SO4', kind: 'solution', conc: [0.1, 0.5], comps: { Na: 2, sulfate: 1 }, cat: 'Sali' },
  { id: 'CuSO4', name: 'Solfato di rame(II)', formula: 'CuSO4', kind: 'solution', conc: [0.1, 0.5, 1], comps: { Cu: 1, sulfate: 1 }, cat: 'Sali', hazard: 'nocivo' },
  // Come nei laboratori reali, la soluzione di FeCl₃ è stabilizzata con HCl (0,5 mol per mol di Fe): senza acido Fe³⁺ idrolizza e precipita Fe(OH)₃.
  { id: 'FeCl3', name: 'Cloruro di ferro(III) (stabilizzato con HCl)', formula: 'FeCl3', kind: 'solution', conc: [0.1, 0.5], comps: { Fe3: 1, Cl: 3.5 }, cat: 'Sali', hazard: 'corrosivo' },
  { id: 'FeSO4', name: 'Solfato di ferro(II)', formula: 'FeSO4', kind: 'solution', conc: [0.1, 0.5], comps: { Fe2: 1, sulfate: 1 }, cat: 'Sali' },
  { id: 'ZnSO4', name: 'Solfato di zinco', formula: 'ZnSO4', kind: 'solution', conc: [0.1, 0.5], comps: { Zn: 1, sulfate: 1 }, cat: 'Sali' },
  { id: 'NiSO4', name: 'Solfato di nichel(II)', formula: 'NiSO4', kind: 'solution', conc: [0.1, 0.5], comps: { Ni: 1, sulfate: 1 }, cat: 'Sali', hazard: 'sensibilizzante' },
  { id: 'PbNO32', name: 'Nitrato di piombo(II)', formula: 'Pb(NO3)2', kind: 'solution', conc: [0.1, 0.5], comps: { Pb: 1, NO3: 2 }, cat: 'Sali', hazard: 'tossico' },
  { id: 'AlCl3', name: 'Cloruro di alluminio', formula: 'AlCl3', kind: 'solution', conc: [0.1, 0.5], comps: { Al: 1, Cl: 3 }, cat: 'Sali' },
  { id: 'K2CrO4', name: 'Cromato di potassio', formula: 'K2CrO4', kind: 'solution', conc: [0.01, 0.1], comps: { K: 2, chromate: 1 }, cat: 'Sali', hazard: 'tossico, cancerogeno' },
  { id: 'KSCN', name: 'Tiocianato di potassio', formula: 'KSCN', kind: 'solution', conc: [0.01, 0.1, 1], comps: { K: 1, SCN: 1 }, cat: 'Sali', hazard: 'nocivo' },
  { id: 'Na2S2O3', name: 'Tiosolfato di sodio', formula: 'Na2S2O3', kind: 'solution', conc: [0.1, 0.5, 1], comps: { Na: 2, thiosulfate: 1 }, cat: 'Sali' },
  { id: 'NH4Cl', name: 'Cloruro di ammonio', formula: 'NH4Cl', kind: 'solution', conc: [0.1, 1], comps: { ammonium: 1, Cl: 1 }, cat: 'Sali' },

  { id: 'NaCl_s', name: 'Cloruro di sodio (sale)', formula: 'NaCl', kind: 'solid', comps: { Na: 1, Cl: 1 }, dHsol: 3.88, cat: 'Solidi' },
  { id: 'NaOH_s', name: 'Idrossido di sodio (pastiglie)', formula: 'NaOH', kind: 'solid', comps: { Na: 1 }, dHsol: -44.51, cat: 'Solidi', hazard: 'corrosivo' },
  { id: 'NH4NO3_s', name: 'Nitrato di ammonio', formula: 'NH4NO3', kind: 'solid', comps: { ammonium: 1, NO3: 1 }, dHsol: 25.69, cat: 'Solidi' },
  { id: 'KNO3_s', name: 'Nitrato di potassio', formula: 'KNO3', kind: 'solid', comps: { K: 1, NO3: 1 }, dHsol: 34.89, cat: 'Solidi' },
  { id: 'CaCl2_s', name: 'Cloruro di calcio anidro', formula: 'CaCl2', kind: 'solid', comps: { Ca: 1, Cl: 2 }, dHsol: -81.3, cat: 'Solidi' },
  { id: 'CuSO4_5H2O', name: 'Solfato di rame pentaidrato', formula: 'CuSO4·5H2O', kind: 'solid', comps: { Cu: 1, sulfate: 1 }, dHsol: 11.5, cat: 'Solidi', color: '#2f6fd6' },
  { id: 'CuSO4_s', name: 'Solfato di rame anidro', formula: 'CuSO4', kind: 'solid', comps: { Cu: 1, sulfate: 1 }, dHsol: -73.3, cat: 'Solidi', color: '#e8e8e0' },
  { id: 'NaHCO3_s', name: 'Bicarbonato di sodio', formula: 'NaHCO3', kind: 'solid', comps: { Na: 1, carbonate: 1 }, dHsol: 16.7, cat: 'Solidi' },
  { id: 'Na2CO3_s', name: 'Carbonato di sodio anidro', formula: 'Na2CO3', kind: 'solid', comps: { Na: 2, carbonate: 1 }, dHsol: -26.7, cat: 'Solidi' },
  { id: 'citric_s', name: 'Acido citrico (cristalli)', formula: 'C6H8O7', kind: 'solid', comps: { citrate: 1 }, dHsol: 22.6, cat: 'Solidi' },
  { id: 'CaCO3_s', name: 'Carbonato di calcio (marmo)', formula: 'CaCO3', kind: 'solid', comps: { Ca: 1, carbonate: 1 }, solid: 'CaCO3', cat: 'Solidi' },
  { id: 'CaOH2_s', name: 'Idrossido di calcio (calce spenta)', formula: 'Ca(OH)2', kind: 'solid', comps: { Ca: 1 }, solid: 'CaOH2', cat: 'Solidi' },

  { id: 'Mg_m', name: 'Magnesio (nastro)', formula: 'Mg', kind: 'metal', metal: 'Mg', cat: 'Metalli' },
  { id: 'Zn_m', name: 'Zinco (granuli)', formula: 'Zn', kind: 'metal', metal: 'Zn', cat: 'Metalli' },
  { id: 'Fe_m', name: 'Ferro (limatura)', formula: 'Fe', kind: 'metal', metal: 'Fe', cat: 'Metalli' },
  { id: 'Cu_m', name: 'Rame (filo)', formula: 'Cu', kind: 'metal', metal: 'Cu', cat: 'Metalli' },
  { id: 'Ni_m', name: 'Nichel (lamina)', formula: 'Ni', kind: 'metal', metal: 'Ni', cat: 'Metalli' },
  { id: 'Pb_m', name: 'Piombo (lamina)', formula: 'Pb', kind: 'metal', metal: 'Pb', cat: 'Metalli', hazard: 'tossico' },
  { id: 'Ag_m', name: 'Argento (filo)', formula: 'Ag', kind: 'metal', metal: 'Ag', cat: 'Metalli' },

  { id: 'phenolphthalein', name: 'Fenolftaleina', kind: 'indicator', ind: 'phenolphthalein', cat: 'Indicatori' },
  { id: 'methylorange', name: 'Metilarancio', kind: 'indicator', ind: 'methylorange', cat: 'Indicatori' },
  { id: 'methylred', name: 'Rosso metile', kind: 'indicator', ind: 'methylred', cat: 'Indicatori' },
  { id: 'bromothymol', name: 'Blu di bromotimolo', kind: 'indicator', ind: 'bromothymol', cat: 'Indicatori' },
  { id: 'universal', name: 'Indicatore universale', kind: 'indicator', ind: 'universal', cat: 'Indicatori' },
];
export const REAGENT_BY_ID = Object.fromEntries(REAGENTS.map(r => [r.id, r]));
