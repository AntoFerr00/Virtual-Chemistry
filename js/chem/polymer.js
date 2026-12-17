// Fluidi "ragnatela": un polimero sciolto in un solvente volatile che, spruzzato, diventa un filo.
// È il trucco dei video in cui il polistirolo espanso sciolto nell'acetone esce da un flacone spray
// come ragnatela: il getto si allunga in fili, il solvente evapora in volo e il polimero torna solido.
//
// Modelli usati (tutti a 1 atm):
//   - solubilità: parametri di Hansen e distanza relativa RED = Ra/R₀ (Hansen, "Hansen Solubility Parameters", 2007);
//   - viscosità: viscosità intrinseca di Mark–Houwink, interpolata tra solvente θ e buon solvente,
//     ed equazione di Martin per le soluzioni concentrate; assottigliamento al taglio con il modello di Cross;
//   - fili o gocce: numero di entanglement in soluzione nₑ = φ·Mw/Mₑ (Shenoy et al., Polymer 46, 2005, 3372):
//     sotto 1 il getto si rompe in gocce, tra 2 e 3,5 si formano fili con perline, sopra 3,5 fili continui;
//   - asciugatura in volo: legge del d² con il numero di Sherwood di Ranz–Marshall e la temperatura di bulbo umido;
//   - il filo diventa solido quando la sua Tg (equazione di Fox) supera la temperatura dell'aria;
//   - flusso nell'ugello: Hagen–Poiseuille più l'energia cinetica del getto;
//   - getto del lanciaragnatele: instabilità di Rayleigh–Plateau (Eggers e Villermaux, Rep. Prog. Phys. 71, 2008)
//     e assottigliamento elasto-capillare dei fili tra le perline (Entov e Hinch, JNNFM 72, 1997).
// Sono modelli da manuale: danno l'ordine di grandezza giusto, non il valore esatto (vedi LIMITS).

const RG = 8.314462618;   // J/(mol·K)
const P_ATM = 101.325;    // kPa
const G = 9.80665;        // m/s²
const AIR = { rho: 1.184, cp: 1006, nu: 1.56e-5, alpha: 2.2e-5 }; // aria a 25 °C

// ---------- Solventi (25 °C) ----------
// M g/mol, rho g/mL, eta mPa·s, etaEa = energia di attivazione della viscosità (kJ/mol, Andrade),
// p25 kPa = tensione di vapore, bp °C, Hvap kJ/mol, D cm²/s = diffusività del vapore in aria,
// hsp = [δD, δP, δH] in MPa^½ (Hansen), Tg K del solvente vetroso (per l'equazione di Fox),
// flash °C = punto di infiammabilità (vaso chiuso), lel % vol = limite inferiore di esplosività,
// tlv ppm = limite di esposizione professionale (ACGIH TWA), ghs = indicazioni di pericolo CLP,
// sigma mN/m = tensione superficiale.
// Fonti: CRC Handbook; Yaws; Lugg, Anal. Chem. 40 (1968) 1072 per le diffusività; schede di sicurezza.
export const SOLVENTS = {
  acetone: { name: 'Acetone', formula: 'C₃H₆O', M: 58.08, rho: 0.784, eta: 0.306, etaEa: 6.9, p25: 30.8, bp: 56.1, Hvap: 31.3, D: 0.124,
    sigma: 23.0, hsp: [15.5, 10.4, 7.0], Tg: 119, flash: -20, lel: 2.5, tlv: 250, ghs: ['H225', 'H319', 'H336'],
    where: 'ferramenta o solvente per unghie "acetone puro"' },
  ethylAcetate: { name: 'Acetato di etile', formula: 'C₄H₈O₂', M: 88.11, rho: 0.894, eta: 0.423, etaEa: 7.9, p25: 12.6, bp: 77.1, Hvap: 35.6, D: 0.087,
    sigma: 23.4, hsp: [15.8, 5.3, 7.2], Tg: 126, flash: -4, lel: 2.0, tlv: 400, ghs: ['H225', 'H319', 'H336'],
    where: 'ferramenta; è anche il solvente per unghie "senza acetone"' },
  mek: { name: 'Metiletilchetone (butanone)', formula: 'C₄H₈O', M: 72.11, rho: 0.800, eta: 0.405, etaEa: 7.6, p25: 12.1, bp: 79.6, Hvap: 34.8, D: 0.090,
    sigma: 24.0, hsp: [16.0, 9.0, 5.1], Tg: 124, flash: -9, lel: 1.4, tlv: 200, ghs: ['H225', 'H319', 'H336'],
    where: 'ferramenta (diluente per colle e vernici)' },
  toluene: { name: 'Toluene', formula: 'C₇H₈', M: 92.14, rho: 0.862, eta: 0.560, etaEa: 8.9, p25: 3.79, bp: 110.6, Hvap: 38.0, D: 0.085,
    sigma: 27.9, hsp: [18.0, 1.4, 2.0], Tg: 117, flash: 4, lel: 1.1, tlv: 20, ghs: ['H225', 'H304', 'H315', 'H336', 'H361d', 'H373'],
    where: 'sconsigliato: tossico per la riproduzione' },
  limonene: { name: 'd-Limonene (olio di agrumi)', formula: 'C₁₀H₁₆', M: 136.24, rho: 0.841, eta: 0.92, etaEa: 11, p25: 0.19, bp: 176, Hvap: 46.2, D: 0.060,
    sigma: 26.0, hsp: [17.2, 1.8, 4.3], Tg: 133, flash: 48, lel: 0.7, tlv: null, ghs: ['H226', 'H304', 'H315', 'H317', 'H410'],
    where: 'negozi di stampa 3D (scioglie l\'HIPS) o sgrassatori agli agrumi puri' },
  ethanol: { name: 'Etanolo (alcol)', formula: 'C₂H₅OH', M: 46.07, rho: 0.785, eta: 1.07, etaEa: 13.2, p25: 7.87, bp: 78.4, Hvap: 42.3, D: 0.118,
    sigma: 22.0, hsp: [15.8, 8.8, 19.4], Tg: 97, flash: 13, lel: 3.3, tlv: 1000, ghs: ['H225', 'H319'], where: 'alcol puro da supermercato' },
  isopropanol: { name: 'Alcol isopropilico', formula: 'C₃H₇OH', M: 60.10, rho: 0.781, eta: 2.04, etaEa: 20.5, p25: 5.82, bp: 82.5, Hvap: 45.4, D: 0.101,
    sigma: 20.9, hsp: [15.8, 6.1, 16.4], Tg: 115, flash: 12, lel: 2.0, tlv: 200, ghs: ['H225', 'H319', 'H336'], where: 'negozi di elettronica' },
  water: { name: 'Acqua', formula: 'H₂O', M: 18.015, rho: 0.997, eta: 0.890, etaEa: 16.3, p25: 3.17, bp: 100, Hvap: 44.0, D: 0.256,
    sigma: 72.0, hsp: [15.5, 16.0, 42.3], Tg: 136, flash: null, lel: null, tlv: null, ghs: [], where: 'rubinetto o distillata' },
};

export const GHS = {
  H225: 'Liquido e vapori facilmente infiammabili',
  H226: 'Liquido e vapori infiammabili',
  H304: 'Può essere letale se ingerito e se penetra nelle vie respiratorie',
  H315: 'Provoca irritazione cutanea',
  H317: 'Può provocare una reazione allergica cutanea',
  H319: 'Provoca grave irritazione oculare',
  H336: 'Può provocare sonnolenza o vertigini',
  H361d: 'Sospettato di nuocere al feto',
  H373: 'Può provocare danni agli organi in caso di esposizione prolungata o ripetuta',
  H410: 'Molto tossico per gli organismi acquatici con effetti di lunga durata',
};

// ---------- Polimeri ----------
// M = massa molare media ponderale (g/mol), rho = densità del polimero compatto, foamRho = densità
// apparente della schiuma (g/mL), Tg K. Per il polistirolo: Hansen [21,3; 5,8; 4,3], R₀ = 12,7 (Hansen 2007);
// Mark–Houwink in toluene a 25 °C K = 0,011 mL/g, a = 0,725, nel solvente θ (cicloesano, 34,5 °C)
// K = 0,082 mL/g, a = 0,5 (Polymer Handbook); Mₑ = 18 000 g/mol (Ferry), costante di Martin 0,35.
// Alginato di sodio: solubile solo in acqua; [η] = 2,0·10⁻³·M^0,97 mL/g in NaCl 0,1 M (Smidsrød e Haug).
// Ossido di polietilene (PEO, Polyox WSR-301, Mv ≈ 4·10⁶): solubile in acqua; [η] = 1,25·10⁻²·M^0,78 mL/g
// in acqua a 25–30 °C (Polymer Handbook), Mₑ ≈ 2000 g/mol (Fetters et al., Macromolecules 27, 1994).
// Non ha una Tg utile (−60 °C) ma cristallizza: il filo è solido sopra circa l'80% di polimero (solidWp).
export const POLYMERS = {
  eps: { name: 'Polistirolo espanso (EPS)', short: 'polistirolo', formula: '(C₈H₈)ₙ', M: 250000, rho: 1.05, foamRho: 0.02, Tg: 373,
    hsp: [21.3, 5.8, 4.3], R0: 12.7, mh: { Ktheta: 0.082, atheta: 0.5, Kgood: 0.011, agood: 0.725 }, Me: 18000, kM: 0.35,
    where: 'imballaggi bianchi di polistirolo (non le vaschette per alimenti in XPS colorato)' },
  alginate: { name: 'Alginato di sodio', short: 'alginato', formula: '(C₆H₇NaO₆)ₙ', M: 300000, rho: 1.6, foamRho: 0.7, Tg: null,
    waterOnly: true, mh: { K: 0.002, a: 0.97 }, kM: 0.6, berryEntangled: 4,
    where: 'negozi di cucina molecolare (E401)' },
  peo: { name: 'Ossido di polietilene (PEO 4 milioni)', short: 'PEO', formula: '(C₂H₄O)ₙ', M: 4000000, rho: 1.21, foamRho: 0.35, Tg: null,
    waterOnly: true, solidWp: 0.8, mh: { K: 0.0125, a: 0.78 }, Me: 2000, kM: 0.3, berryEntangled: 4,
    where: 'fornitori di prodotti chimici: "Polyox WSR-301" o "polietilenossido PEO 4.000.000" (è anche il dispersante per la carta fatta a mano)' },
};

// Materiali del lanciaragnatele e delle alternative: A = resiste, B = resistenza limitata
// (si gonfia o si opacizza col tempo), C = non adatto. Valori indicativi dalle tabelle di
// compatibilità dei produttori (O-ring: Parker ORD 5700); vanno sempre verificati.
export const MATERIALS = {
  PETG: { name: 'PETG (stampato)', acetone: 'C', ethylAcetate: 'C', mek: 'C', toluene: 'C', limonene: 'B', ethanol: 'A', isopropanol: 'A', water: 'A' },
  PLA: { name: 'PLA (stampato)', acetone: 'C', ethylAcetate: 'C', mek: 'C', toluene: 'C', limonene: 'B', ethanol: 'B', isopropanol: 'A', water: 'A' },
  PP: { name: 'Polipropilene (PP)', acetone: 'A', ethylAcetate: 'B', mek: 'A', toluene: 'C', limonene: 'C', ethanol: 'A', isopropanol: 'A', water: 'A' },
  PA12: { name: 'Nylon PA12', acetone: 'A', ethylAcetate: 'A', mek: 'A', toluene: 'A', limonene: 'A', ethanol: 'A', isopropanol: 'A', water: 'A' },
  NBR: { name: 'Gomma nitrile (NBR)', acetone: 'C', ethylAcetate: 'C', mek: 'C', toluene: 'C', limonene: 'C', ethanol: 'B', isopropanol: 'A', water: 'A' },
  EPDM: { name: 'EPDM', acetone: 'A', ethylAcetate: 'B', mek: 'A', toluene: 'C', limonene: 'C', ethanol: 'A', isopropanol: 'A', water: 'A' },
  FKM: { name: 'Viton (FKM)', acetone: 'C', ethylAcetate: 'C', mek: 'C', toluene: 'A', limonene: 'A', ethanol: 'B', isopropanol: 'A', water: 'A' },
  VMQ: { name: 'Silicone (VMQ)', acetone: 'B', ethylAcetate: 'C', mek: 'C', toluene: 'C', limonene: 'C', ethanol: 'A', isopropanol: 'A', water: 'A' },
  steel: { name: 'Acciaio inox', acetone: 'A', ethylAcetate: 'A', mek: 'A', toluene: 'A', limonene: 'A', ethanol: 'A', isopropanol: 'A', water: 'A' },
};
// Le parti del lanciaragnatele che toccano il fluido, con il materiale previsto nel progetto.
export const SHOOTER_PARTS = [
  { part: 'Cartuccia, pistone e tappo', mat: 'PETG', alt: ['PA12', 'PP'] },
  { part: 'O-ring del pistone', mat: 'NBR', alt: ['EPDM', 'FKM'] },
  { part: 'Tubo della valvola a pinza', mat: 'VMQ', alt: ['EPDM'] },
  { part: 'Cannule (uscita e ugello)', mat: 'steel', alt: [] },
];

// ---------- Dispositivi ----------
// Percorso del fluido: tratti in serie [diametro interno mm, lunghezza mm]; dP = pressione di spinta (kPa).
// Flacone spray: pompetta a grilletto, 2–4 bar per colpo, foro dell'ugello da 0,3 mm.
// Lanciaragnatele: molla nella cartuccia (circa 0,4 N/mm, compressa di 44 mm a cartuccia piena e di 12 mm
// a cartuccia quasi vuota, sul pistone da 99 mm²), cannula 18 G, tubo in silicone 1×2, ugello 21 G.
export const DEVICES = {
  spray: { name: 'Flacone spray a grilletto', dP: 300, path: [[0.3, 0.5], [2.5, 150]], nozzle: 0.3, burst: true },
  shooterFull: { name: 'Lanciaragnatele, cartuccia piena', jet: true, dP: 170, path: [[0.838, 12.7], [1.0, 90], [0.514, 10]], nozzle: 0.514, cartridgeMl: 3.2 },
  shooterEmpty: { name: 'Lanciaragnatele, cartuccia quasi vuota', jet: true, dP: 48, path: [[0.838, 12.7], [1.0, 90], [0.514, 10]], nozzle: 0.514, cartridgeMl: 3.2 },
  // Variante: ugello corto da 18 G al posto del 21 G e tubo più corto, stessa molla a cartuccia piena.
  shooterWide: { name: 'Lanciaragnatele con ugello 18 G corto', jet: true, dP: 170, path: [[0.838, 12.7], [1.0, 60], [0.838, 4]], nozzle: 0.838, cartridgeMl: 3.2 },
};

const PLUME_SPEED = 3; // m/s, velocità tipica di un pennacchio di spruzzo dopo i primi 10–20 cm

export const LIMITS = [
  'Il tempo di volo usa una velocità del pennacchio di al più 3 m/s: un getto sottile perde velocità nei primi centimetri.',
  'Il polimero ha una sola massa molare (Mw); la schiuma reale ha una distribuzione larga e additivi.',
  'La viscosità viene dall\'equazione di Martin: sopra il 40% di polimero è solo indicativa (fattore 2–3).',
  'Nella zona "al limite" (RED tra 0,92 e 1,1) la composizione del gel è interpolata, non calcolata da un diagramma di fase.',
  'Il getto è trattato come un tubo dritto con fluido che si assottiglia al taglio (Cross); l\'atomizzazione vera non è simulata.',
  'Il diametro dei fili è un dato in ingresso; nella realtà dipende da come il getto si stira.',
  'La gittata è quella ideale, senza la resistenza dell\'aria: i fili reali, leggeri, si fermano molto prima.',
  'Nel lanciaragnatele il getto è uno solo, grosso quanto l\'ugello: la rottura in gocce e l\'assottigliamento dei fili tra le perline sono stime (fattore 2), con il tempo di Rouse come tempo di rilassamento.',
  'La viscosità allungazionale del PEO nell\'imbocco dell\'ugello non è simulata: può frenare il getto più di quanto dice Hagen–Poiseuille.',
  'Per il PEO l\'equazione di Martin sopravvaluta molto la viscosità oltre l\'1%: lì i numeri sono solo indicativi.',
];

// ---------- Proprietà dei solventi in funzione della temperatura ----------
const K = c => c + 273.15;
// Tensione di vapore (kPa): Clausius–Clapeyron tra 25 °C e il punto di ebollizione.
export function vaporPressure(sv, Tc) {
  const s = typeof sv === 'string' ? SOLVENTS[sv] : sv;
  const LR = Math.log(P_ATM / s.p25) / (1 / 298.15 - 1 / K(s.bp));
  return s.p25 * Math.exp(-LR * (1 / K(Tc) - 1 / 298.15));
}
export function solventViscosity(s, Tc) { return s.eta * Math.exp(s.etaEa * 1000 / RG * (1 / K(Tc) - 1 / 298.15)); } // mPa·s
const diffusivity = (s, Tc) => s.D * 1e-4 * (K(Tc) / 298.15) ** 1.75;       // m²/s
const vaporDensity = (s, Tc, kPa) => s.M / 1000 * kPa * 1000 / (RG * K(Tc)); // kg/m³

// ---------- Solubilità ----------
export function hansenRED(poly, solv) {
  const p = POLYMERS[poly], s = SOLVENTS[solv];
  if (!p.hsp) return null;
  const [d1, p1, h1] = p.hsp, [d2, p2, h2] = s.hsp;
  const Ra = Math.sqrt(4 * (d1 - d2) ** 2 + (p1 - p2) ** 2 + (h1 - h2) ** 2);
  return { Ra, RED: Ra / p.R0 };
}

// 'solution' = si scioglie del tutto; 'gel' = solvente al limite: la schiuma collassa in una pasta
// rigonfia di solvente e il resto del solvente resta libero; 'none' = non si scioglie.
export function behavior(poly, solv) {
  const p = POLYMERS[poly];
  if (p.waterOnly) return solv === 'water' ? 'solution' : 'none';
  const { RED } = hansenRED(poly, solv);
  return RED < 0.92 ? 'solution' : RED <= 1.1 ? 'gel' : 'none';
}
// Frazione in massa di polimero nella pasta, per i solventi al limite (interpolazione, vedi LIMITS).
export function gelPolymerFraction(poly, solv) {
  const { RED } = hansenRED(poly, solv);
  const t = Math.min(1, Math.max(0, (RED - 0.92) / 0.18));
  return 0.15 + 0.7 * t;
}

// ---------- Viscosità ----------
// Viscosità intrinseca (mL/g): per il polistirolo si interpola log[η] tra solvente θ (RED ≈ 1) e buon
// solvente (RED ≤ 0,65), dove vale il Mark–Houwink in toluene.
export function intrinsicViscosity(poly, solv) {
  const p = POLYMERS[poly], m = p.mh;
  if (p.waterOnly) return m.K * p.M ** m.a;
  const { RED } = hansenRED(poly, solv);
  const w = Math.min(1, Math.max(0, (1 - RED) / 0.35));
  const lt = Math.log10(m.Ktheta * p.M ** m.atheta), lg = Math.log10(m.Kgood * p.M ** m.agood);
  return 10 ** (lt + w * (lg - lt));
}

// Fase omogenea: wp = frazione in massa di polimero. Restituisce concentrazione, frazione in volume,
// viscosità a riposo (Martin), tempo di rilassamento (Rouse) e numeri di Berry e di entanglement.
export function phaseProps(poly, solv, wp, Tc) {
  const p = POLYMERS[poly], s = SOLVENTS[solv];
  const vp = wp / p.rho, vs = (1 - wp) / s.rho;   // mL per grammo di miscela
  const rho = 1 / (vp + vs);                      // g/mL (volumi additivi)
  const phi = vp / (vp + vs);
  const c = wp * rho;                             // g/mL
  const eta_i = intrinsicViscosity(poly, solv);
  const Be = c * eta_i;                           // numero di Berry c·[η]
  const etaS = solventViscosity(s, Tc) / 1000;    // Pa·s
  const eta0 = etaS * (1 + Be * Math.exp(p.kM * Be));
  // Rouse: λ = 6/π² · (η₀ − ηs)·M / (c·R·T) (c in kg/m³, M in kg/mol)
  const lambda = c > 0 ? 6 / Math.PI ** 2 * (eta0 - etaS) * (p.M / 1000) / (c * 1000 * RG * K(Tc)) : 0;
  const ne = p.Me ? phi * p.M / p.Me : null;
  // Tg della miscela (Fox): serve a sapere se il filo è già solido
  const Tg = p.Tg ? 1 / (wp / p.Tg + (1 - wp) / s.Tg) : null;
  return { wp, rho, phi, c, eta_i, Be, cStar: 1 / eta_i, etaS, eta0, lambda, ne, Tg };
}
// Frazione di polimero oltre la quale il filo è vetroso (Tg di Fox = temperatura dell'aria).
export function solidFraction(poly, solv, Tc) {
  const p = POLYMERS[poly], s = SOLVENTS[solv];
  if (!p.Tg) return null;
  const T = K(Tc);
  return (1 / T - 1 / s.Tg) / (1 / p.Tg - 1 / s.Tg);
}
// Viscosità alla velocità di taglio γ̇ (modello di Cross, esponente 0,75 tipico delle soluzioni entangled)
export function shearViscosity(ph, rate) {
  if (!ph.lambda) return ph.eta0;
  return ph.etaS + (ph.eta0 - ph.etaS) / (1 + (ph.lambda * rate) ** 0.75);
}

// ---------- Il bicchiere: quanto polimero si scioglie e dove ----------
// grams di polimero in mL di solvente. Restituisce le fasi presenti.
export function mix(poly, grams, solv, mL, Tc = 25) {
  const p = POLYMERS[poly], s = SOLVENTS[solv];
  const ms = mL * s.rho;
  const kind = behavior(poly, solv);
  const out = { kind, poly, solv, grams, mL, T: Tc, red: hansenRED(poly, solv), foamMl: grams / p.foamRho };
  if (kind === 'none' || grams <= 0) {
    out.phases = [{ role: 'solvent', ...phaseProps(poly, solv, 0, Tc), mass: ms, volume: mL }];
    out.undissolved = grams;
    return out;
  }
  if (kind === 'solution') {
    const wp = grams / (grams + ms);
    const ph = phaseProps(poly, solv, wp, Tc);
    out.phases = [{ role: 'solution', ...ph, mass: grams + ms, volume: (grams + ms) / ph.rho }];
    out.paste = wp > 0.45;
    return out;
  }
  // solvente al limite: pasta rigonfia + solvente libero
  let wg = gelPolymerFraction(poly, solv);
  let absorbed = grams * (1 - wg) / wg;
  if (absorbed > ms) { absorbed = ms; wg = grams / (grams + ms); }
  const gel = phaseProps(poly, solv, wg, Tc);
  out.phases = [{ role: 'gel', ...gel, mass: grams + absorbed, volume: (grams + absorbed) / gel.rho }];
  if (ms - absorbed > 1e-9) {
    const free = phaseProps(poly, solv, 0, Tc);
    out.phases.push({ role: 'solvent', ...free, mass: ms - absorbed, volume: (ms - absorbed) / s.rho });
  }
  return out;
}
// La fase che fa i fili: la soluzione, oppure la pasta se il solvente è al limite.
export const sprayPhase = m => m.phases.find(x => x.role === 'solution' || x.role === 'gel') || m.phases[0];

// ---------- Flusso nel dispositivo ----------
// Hagen–Poiseuille in ogni tratto, con la viscosità alla velocità di taglio di parete, più l'energia
// cinetica del getto all'uscita. Risolve iterativamente la velocità di uscita v (m/s).
export function flow(ph, deviceId) {
  const d = DEVICES[deviceId];
  const dP = d.dP * 1000;
  const rn = d.nozzle / 2000, An = Math.PI * rn * rn;
  let v = 1, eta = ph.eta0;
  for (let it = 0; it < 60; it++) {
    const Q = v * An;
    let R = 0;
    for (const [dia, len] of d.path) {
      const r = dia / 2000, L = len / 1000;
      const rate = 4 * Q / (Math.PI * r ** 3);   // taglio di parete (newtoniano)
      R += 8 * shearViscosity(ph, rate) * L / (Math.PI * r ** 4);
    }
    // ΔP = ½ρv² + R·A·v
    const a = 0.5 * ph.rho * 1000, b = R * An;
    const vNew = (-b + Math.sqrt(b * b + 4 * a * dP)) / (2 * a);
    v = Math.exp(0.5 * Math.log(v) + 0.5 * Math.log(Math.max(vNew, 1e-9)));
    if (Math.abs(vNew - v) / v < 1e-6) break;
  }
  const Q = v * An;
  const rate = 4 * Q / (Math.PI * rn ** 3);
  eta = shearViscosity(ph, rate);
  return { v, Q, mlPerS: Q * 1e6, rangeIdeal: v * v / G, etaNozzle: eta, rate, device: d,
    emptySeconds: d.cartridgeMl ? d.cartridgeMl / (Q * 1e6) : null };
}

// ---------- Asciugatura di un filo in volo ----------
// Temperatura di bulbo umido: il solvente che evapora raffredda il filo e rallenta l'evaporazione.
export function wetBulb(solv, Tc, rh = 0) {
  const s = SOLVENTS[solv];
  const D = diffusivity(s, Tc), Le = AIR.alpha / D;
  const L = s.Hvap * 1000 / (s.M / 1000);                 // J/kg
  const amb = rh * vaporDensity(s, Tc, vaporPressure(s, Tc));
  const f = Ts => (Tc - Ts) * AIR.rho * AIR.cp * Le ** (2 / 3) - L * (vaporDensity(s, Ts, vaporPressure(s, Ts)) - amb);
  // f è decrescente: positiva se Ts è troppo bassa (entra più calore di quanto ne porti via il vapore)
  let lo = Tc - 70, hi = Tc;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// Tempo per far evaporare il solvente da un filo (o una goccia) di diametro d (µm) che vola a v (m/s).
// Legge del d²: t = d²·ρ_solvente / (4·Sh·D·Δρ_vapore), con Sh = 2 + 0,6·Re^½·Sc^⅓ (Ranz–Marshall).
export function dryingTime(ph, solv, dMicron, v, Tc = 25, { rh = 0, cooling = true } = {}) {
  const s = SOLVENTS[solv];
  const d = dMicron * 1e-6;
  const D = diffusivity(s, Tc);
  const Ts = cooling ? wetBulb(solv, Tc, rh) : Tc;
  const amb = rh * vaporDensity(s, Tc, vaporPressure(s, Tc));
  const drho = vaporDensity(s, Ts, vaporPressure(s, Ts)) - amb;
  if (drho <= 0) return { t: Infinity, Ts };
  const Re = v * d / AIR.nu, Sc = AIR.nu / D;
  const Sh = 2 + 0.6 * Math.sqrt(Re) * Math.cbrt(Sc);
  const solvMass = (1 - ph.wp) * ph.rho * 1000;            // kg di solvente per m³ di filo
  return { t: d * d * solvMass / (4 * Sh * D * drho), Ts, Sh };
}

// ---------- Sicurezza ----------
// Volume d'aria (L) che il vapore di mL di solvente porta al limite inferiore di esplosività.
export function flammableAirVolume(solv, mL, Tc = 25) {
  const s = SOLVENTS[solv];
  if (!s.lel) return 0;
  const n = mL * s.rho / s.M;
  const Vvap = n * RG * K(Tc) / (P_ATM * 1000) * 1000;   // L
  return Vvap / (s.lel / 100);
}

// ---------- Il getto del lanciaragnatele ----------
// Un getto liquido si rompe in gocce per l'instabilità di Rayleigh–Plateau: il disturbo più veloce cresce
// con un tempo τ ≈ t_cap/0,343 + 6·t_visc (t_cap = √(ρR³/σ), t_visc = η₀R/σ) e il getto si spezza dopo
// circa JET_GROWTH tempi τ. Se il fluido è elastico (De = λ/t_cap ≥ 1) le gocce restano unite da fili che
// si assottigliano come R ∝ e^(−t/3λ) finché non arrivano a circa 1 µm: il getto resta intero più a lungo.
const JET_GROWTH = 10;      // ln(R/δ₀): il disturbo iniziale è circa 1/20 000 del raggio
const FILAMENT_END = 1e-6;  // m, raggio a cui un filo elastico si spezza
export function jetBreakup(ph, solv, deviceId) {
  const s = SOLVENTS[solv], d = DEVICES[deviceId];
  const R = d.nozzle / 2000, sigma = s.sigma / 1000, rho = ph.rho * 1000;
  const tCap = Math.sqrt(rho * R ** 3 / sigma);
  const tVisc = ph.eta0 * R / sigma;
  const tNewt = JET_GROWTH * (tCap / 0.343 + 6 * tVisc);
  const De = ph.lambda / tCap;
  const tElastic = De >= 1 ? 3 * ph.lambda * Math.log(R / FILAMENT_END) : 0;
  return { R, tCap, tVisc, tNewt, De, tElastic, tBreak: tNewt + tElastic };
}
// Asciugatura del getto in volo: il filo perde solvente per evaporazione (cilindro, Sherwood di
// Churchill–Bernstein semplificato) e, se è elastico, si assottiglia tra le perline dopo tStart.
// Restituisce il tempo a cui diventa solido (o Infinity), il diametro e la frazione di polimero all'arrivo.
export function jetDrying(ph, solv, D0, v, flight, { tStart = Infinity, lambda = 0, Tc = 25, rh = 0, ws = 0.9 } = {}) {
  const s = SOLVENTS[solv];
  const Dv = diffusivity(s, Tc), Ts = wetBulb(solv, Tc, rh);
  const drho = vaporDensity(s, Ts, vaporPressure(s, Ts)) - rh * vaporDensity(s, Tc, vaporPressure(s, Tc));
  let Ap = ph.phi, As = 1 - ph.phi;           // frazioni della sezione iniziale occupate da polimero e solvente
  const rhoS = s.rho * 1000;
  const wpOf = () => { const mp = Ap * ph.polyRho, ms = As * rhoS; return mp / (mp + ms || 1); };
  const n = 3000, dt = flight / n;
  let t = 0, solid = wpOf() >= ws ? 0 : Infinity;
  for (let i = 0; i < n && solid === Infinity; i++) {
    const D = D0 * Math.sqrt(Ap + As);
    if (D < 2 * FILAMENT_END) break;
    const Re = v * D / AIR.nu, Sc = AIR.nu / Dv;
    const Sh = 0.3 + 0.62 * Math.sqrt(Re) * Math.cbrt(Sc);
    const flux = drho > 0 ? Sh * Dv * drho / D : 0;                       // kg/(m²·s)
    As = Math.max(0, As - 4 * D * flux / rhoS * dt / (D0 * D0));        // perdita di sezione / sezione iniziale
    if (t >= tStart && lambda > 0) { const k = Math.exp(-2 * dt / (3 * lambda)); Ap *= k; As *= k; }
    t += dt;
    if (wpOf() >= ws) solid = t;
  }
  return { solid, dEnd: D0 * Math.sqrt(Ap + As), wpEnd: wpOf(), Ts };
}

// ---------- Esito complessivo ----------
// Mette insieme bicchiere, getto e volo: cosa si vede quando si spruzza.
export function spray(m, deviceId, { distance = 1.5, strand = 30, rh = 0.5 } = {}) {
  const ph = sprayPhase(m);
  const solv = m.solv;
  const f = flow(ph, deviceId);
  const p = POLYMERS[m.poly];
  const dev = DEVICES[deviceId];
  const res = { phase: ph, flow: f, jet: !!dev.jet };
  const air = solv === 'water' ? rh : 0;
  // il filo è solido quando la frazione di polimero supera la soglia di Fox (o di cristallizzazione)
  const ws = p.solidWp ?? solidFraction(m.poly, solv, m.T);
  res.solidAt = ws;
  if (dev.jet) {
    // lanciaragnatele: un getto unico, grosso quanto l'ugello
    res.flight = distance / Math.max(0.5, f.v);
    res.reaches = f.rangeIdeal >= distance;
    res.strandD = dev.nozzle * 1000;
    if (m.kind === 'none') { res.form = 'nothing'; res.dry = Infinity; res.state = 'wet'; return res; }
    const b = jetBreakup(ph, solv, deviceId);
    res.breakup = b;
    res.form = b.tBreak >= res.flight ? 'strand' : b.De >= 1 && b.tBreak >= 0.25 * res.flight ? 'pieces' : 'jet-drops';
    if (f.rangeIdeal < 0.2) res.form = 'ooze';
    const vFly = Math.max(0.5, f.v);
    const dr = jetDrying({ ...ph, polyRho: p.rho * 1000 }, solv, dev.nozzle / 1000, vFly, res.flight,
      { tStart: b.De >= 1 ? b.tNewt : Infinity, lambda: ph.lambda, Tc: m.T, rh: air, ws: ws ?? 0.9 });
    res.dEnd = dr.dEnd * 1e6;
    res.wpEnd = dr.wpEnd;
    res.surfaceT = dr.Ts;
    if (isFinite(dr.solid)) res.dry = dr.solid;
    else {
      // dopo l'arrivo il filo (fermo sul bersaglio) finisce di asciugare con la legge del d²
      const rest = dryingTime({ wp: dr.wpEnd, rho: ph.rho }, solv, Math.max(res.dEnd, 1), 0.05, m.T, { rh: air });
      const w0 = dr.wpEnd, frac = ws ? Math.max(0, 1 - (w0 * (1 - ws)) / ((1 - w0) * ws)) : 1;
      res.dry = res.flight + rest.t * frac;
    }
    res.state = res.dry <= res.flight ? 'dry' : res.dry <= 3 * res.flight ? 'tacky' : 'wet';
    if (ws == null) res.state = 'wet';   // l'alginato non indurisce in aria: gelifica solo con il calcio
    return res;
  }
  if (m.kind === 'none') { res.form = 'nothing'; return res; }
  // fili o gocce
  if (p.Me) {
    const ne = ph.ne;
    res.form = ne < 1 ? 'droplets' : ne < 2 ? 'few-threads' : ne < 3.5 ? 'beaded' : 'fibers';
  } else {
    res.form = ph.Be >= p.berryEntangled ? 'wet-threads' : 'droplets';
  }
  if (f.rangeIdeal < 0.2) res.form = 'ooze';
  // Volo: dopo i primi centimetri il pennacchio dello spruzzo rallenta a pochi m/s, qualunque sia la
  // velocità di uscita; si usa una velocità di volo di al più PLUME_SPEED (vedi LIMITS).
  const vFly = Math.max(0.5, Math.min(f.v, PLUME_SPEED));
  res.flight = distance / vFly;
  res.reaches = f.rangeIdeal >= distance;
  res.strandD = strand;
  const dt = dryingTime(ph, solv, strand, vFly, m.T, { rh: air });
  // per diventare solido basta togliere il solvente fino alla frazione ws
  const fracToRemove = ws ? Math.max(0, 1 - (ph.wp * (1 - ws)) / ((1 - ph.wp) * ws)) : 1;
  res.dry = dt.t * fracToRemove;
  res.surfaceT = dt.Ts;
  res.state = res.dry < 0.5 * res.flight ? 'dry' : res.dry < 2 * res.flight ? 'tacky' : 'wet';
  if (ws == null) res.state = 'wet';   // l'alginato non indurisce in aria: gelifica solo con il calcio
  return res;
}

export const FORM_TEXT = {
  nothing: 'Non si scioglie: dal flacone esce solo il solvente, che evapora o bagna.',
  ooze: 'Troppo denso per questo dispositivo: il fluido cola dall\'ugello invece di partire.',
  droplets: 'Solo goccioline: il polimero è troppo diluito per tenere unito il getto.',
  'few-threads': 'Goccioline e qualche filamento isolato.',
  beaded: 'Fili con perline: il getto si allunga ma qua e là si rompe in gocce.',
  fibers: 'Fili continui: il getto si stira in filamenti che non si spezzano.',
  'wet-threads': 'Fili umidi e gommosi, che si afflosciano: l\'acqua non evapora in volo.',
  strand: 'Un filo unico e continuo dall\'ugello al bersaglio: le catene lunghe e elastiche tengono unito il getto, che si allunga senza spezzarsi.',
  pieces: 'Il getto diventa una collana di perline unite da fili sottili, ma si spezza in pezzi prima del bersaglio.',
  'jet-drops': 'Il getto si rompe in gocce dopo pochi centimetri (instabilità di Rayleigh–Plateau): il fluido non è abbastanza elastico per tenerlo unito.',
};
export const STATE_TEXT = {
  dry: 'arrivano già solidi: una ragnatela leggera che si appoggia e resta lì',
  tacky: 'arrivano appiccicosi: si incollano dove toccano e induriscono subito dopo',
  wet: 'arrivano ancora bagnati: colano o si spiaccicano',
};
