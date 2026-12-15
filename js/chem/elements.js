// Dati degli elementi: Z | simbolo | nome | massa atomica standard (IUPAC, abbreviata) | elettronegatività di Pauling
// Le masse tra [ ] indicano il numero di massa dell'isotopo più stabile (elementi senza massa standard).
const RAW = `1|H|Idrogeno|1.008|2.20
2|He|Elio|4.0026|
3|Li|Litio|6.94|0.98
4|Be|Berillio|9.0122|1.57
5|B|Boro|10.81|2.04
6|C|Carbonio|12.011|2.55
7|N|Azoto|14.007|3.04
8|O|Ossigeno|15.999|3.44
9|F|Fluoro|18.998|3.98
10|Ne|Neon|20.180|
11|Na|Sodio|22.990|0.93
12|Mg|Magnesio|24.305|1.31
13|Al|Alluminio|26.982|1.61
14|Si|Silicio|28.085|1.90
15|P|Fosforo|30.974|2.19
16|S|Zolfo|32.06|2.58
17|Cl|Cloro|35.45|3.16
18|Ar|Argon|39.95|
19|K|Potassio|39.098|0.82
20|Ca|Calcio|40.078|1.00
21|Sc|Scandio|44.956|1.36
22|Ti|Titanio|47.867|1.54
23|V|Vanadio|50.942|1.63
24|Cr|Cromo|51.996|1.66
25|Mn|Manganese|54.938|1.55
26|Fe|Ferro|55.845|1.83
27|Co|Cobalto|58.933|1.88
28|Ni|Nichel|58.693|1.91
29|Cu|Rame|63.546|1.90
30|Zn|Zinco|65.38|1.65
31|Ga|Gallio|69.723|1.81
32|Ge|Germanio|72.630|2.01
33|As|Arsenico|74.922|2.18
34|Se|Selenio|78.971|2.55
35|Br|Bromo|79.904|2.96
36|Kr|Kripton|83.798|3.00
37|Rb|Rubidio|85.468|0.82
38|Sr|Stronzio|87.62|0.95
39|Y|Ittrio|88.906|1.22
40|Zr|Zirconio|91.224|1.33
41|Nb|Niobio|92.906|1.6
42|Mo|Molibdeno|95.95|2.16
43|Tc|Tecnezio|[98]|1.9
44|Ru|Rutenio|101.07|2.2
45|Rh|Rodio|102.91|2.28
46|Pd|Palladio|106.42|2.20
47|Ag|Argento|107.87|1.93
48|Cd|Cadmio|112.41|1.69
49|In|Indio|114.82|1.78
50|Sn|Stagno|118.71|1.96
51|Sb|Antimonio|121.76|2.05
52|Te|Tellurio|127.60|2.1
53|I|Iodio|126.90|2.66
54|Xe|Xeno|131.29|2.6
55|Cs|Cesio|132.91|0.79
56|Ba|Bario|137.33|0.89
57|La|Lantanio|138.91|1.10
58|Ce|Cerio|140.12|1.12
59|Pr|Praseodimio|140.91|1.13
60|Nd|Neodimio|144.24|1.14
61|Pm|Promezio|[145]|1.13
62|Sm|Samario|150.36|1.17
63|Eu|Europio|151.96|1.2
64|Gd|Gadolinio|157.25|1.20
65|Tb|Terbio|158.93|1.2
66|Dy|Disprosio|162.50|1.22
67|Ho|Olmio|164.93|1.23
68|Er|Erbio|167.26|1.24
69|Tm|Tulio|168.93|1.25
70|Yb|Itterbio|173.05|1.1
71|Lu|Lutezio|174.97|1.27
72|Hf|Afnio|178.49|1.3
73|Ta|Tantalio|180.95|1.5
74|W|Tungsteno|183.84|2.36
75|Re|Renio|186.21|1.9
76|Os|Osmio|190.23|2.2
77|Ir|Iridio|192.22|2.20
78|Pt|Platino|195.08|2.28
79|Au|Oro|196.97|2.54
80|Hg|Mercurio|200.59|2.00
81|Tl|Tallio|204.38|1.62
82|Pb|Piombo|207.2|2.33
83|Bi|Bismuto|208.98|2.02
84|Po|Polonio|[209]|2.0
85|At|Astato|[210]|2.2
86|Rn|Radon|[222]|2.2
87|Fr|Francio|[223]|0.7
88|Ra|Radio|[226]|0.9
89|Ac|Attinio|[227]|1.1
90|Th|Torio|232.04|1.3
91|Pa|Protoattinio|231.04|1.5
92|U|Uranio|238.03|1.38
93|Np|Nettunio|[237]|1.36
94|Pu|Plutonio|[244]|1.28
95|Am|Americio|[243]|1.13
96|Cm|Curio|[247]|1.28
97|Bk|Berkelio|[247]|1.3
98|Cf|Californio|[251]|1.3
99|Es|Einsteinio|[252]|1.3
100|Fm|Fermio|[257]|1.3
101|Md|Mendelevio|[258]|1.3
102|No|Nobelio|[259]|1.3
103|Lr|Laurenzio|[266]|
104|Rf|Rutherfordio|[267]|
105|Db|Dubnio|[268]|
106|Sg|Seaborgio|[269]|
107|Bh|Bohrio|[270]|
108|Hs|Hassio|[269]|
109|Mt|Meitnerio|[278]|
110|Ds|Darmstadtio|[281]|
111|Rg|Roentgenio|[282]|
112|Cn|Copernicio|[285]|
113|Nh|Nihonio|[286]|
114|Fl|Flerovio|[289]|
115|Mc|Moscovio|[290]|
116|Lv|Livermorio|[293]|
117|Ts|Tennesso|[294]|
118|Og|Oganesson|[294]|`;

export const CATEGORIES = {
  'alkali': { name: 'Metalli alcalini', color: '#ff8a65' },
  'alkaline-earth': { name: 'Metalli alcalino-terrosi', color: '#ffb74d' },
  'transition': { name: 'Metalli di transizione', color: '#f06292' },
  'post-transition': { name: 'Metalli del blocco p', color: '#90a4ae' },
  'metalloid': { name: 'Semimetalli', color: '#4db6ac' },
  'nonmetal': { name: 'Non metalli', color: '#81c784' },
  'halogen': { name: 'Alogeni', color: '#fff176' },
  'noble': { name: 'Gas nobili', color: '#64b5f6' },
  'lanthanide': { name: 'Lantanidi', color: '#ba68c8' },
  'actinide': { name: 'Attinidi', color: '#9575cd' },
};

const PERIOD_END = [2, 10, 18, 36, 54, 86, 118];
const HALOGENS = new Set([9, 17, 35, 53, 85, 117]);
const METALLOIDS = new Set([5, 14, 32, 33, 51, 52]);
const NONMETALS = new Set([1, 6, 7, 8, 15, 16, 34]);
const POST_TRANSITION = new Set([13, 31, 49, 50, 81, 82, 83, 84, 113, 114, 115, 116]);
const GASES = new Set([1, 2, 7, 8, 9, 10, 17, 18, 36, 54, 86]);
const LIQUIDS = new Set([35, 80]);

function periodOf(z) { return PERIOD_END.findIndex(e => z <= e) + 1; }

function groupOf(z) {
  const p = periodOf(z);
  if (p === 1) return z === 1 ? 1 : 18;
  const start = PERIOD_END[p - 2] + 1;
  const i = z - start;
  if (p <= 3) return i < 2 ? i + 1 : i + 11;
  if (p <= 5) return i + 1;
  if (i < 2) return i + 1;
  if (i <= 16) return null; // blocco f
  return i - 13;
}

function categoryOf(z, group) {
  if (z >= 57 && z <= 71) return 'lanthanide';
  if (z >= 89 && z <= 103) return 'actinide';
  if (group === 18) return 'noble';
  if (group === 1 && z !== 1) return 'alkali';
  if (group === 2) return 'alkaline-earth';
  if (HALOGENS.has(z)) return 'halogen';
  if (METALLOIDS.has(z)) return 'metalloid';
  if (NONMETALS.has(z)) return 'nonmetal';
  if (POST_TRANSITION.has(z)) return 'post-transition';
  return 'transition';
}

// Ordine di riempimento (regola di Madelung / Aufbau)
const AUFBAU = ['1s', '2s', '2p', '3s', '3p', '4s', '3d', '4p', '5s', '4d', '5p', '6s', '4f', '5d', '6p', '7s', '5f', '6d', '7p'];
const CAPACITY = { s: 2, p: 6, d: 10, f: 14 };
const L_ORDER = { s: 0, p: 1, d: 2, f: 3 };

// Eccezioni sperimentali allo schema di Aufbau (stato fondamentale)
const EXCEPTIONS = {
  24: { '4s': -1, '3d': 1 }, 29: { '4s': -1, '3d': 1 },
  41: { '5s': -1, '4d': 1 }, 42: { '5s': -1, '4d': 1 }, 44: { '5s': -1, '4d': 1 },
  45: { '5s': -1, '4d': 1 }, 46: { '5s': -2, '4d': 2 }, 47: { '5s': -1, '4d': 1 },
  57: { '4f': -1, '5d': 1 }, 58: { '4f': -1, '5d': 1 }, 64: { '4f': -1, '5d': 1 },
  78: { '6s': -1, '5d': 1 }, 79: { '6s': -1, '5d': 1 },
  89: { '5f': -1, '6d': 1 }, 90: { '5f': -2, '6d': 2 }, 91: { '5f': -1, '6d': 1 },
  92: { '5f': -1, '6d': 1 }, 93: { '5f': -1, '6d': 1 }, 96: { '5f': -1, '6d': 1 },
  103: { '6d': -1, '7p': 1 },
};

export function electronConfig(z) {
  const occ = {};
  let left = z;
  for (const orb of AUFBAU) {
    if (left <= 0) break;
    const n = Math.min(left, CAPACITY[orb[1]]);
    occ[orb] = n;
    left -= n;
  }
  const ex = EXCEPTIONS[z];
  if (ex) for (const [orb, d] of Object.entries(ex)) {
    occ[orb] = (occ[orb] || 0) + d;
    if (occ[orb] === 0) delete occ[orb];
  }
  return Object.entries(occ)
    .map(([orb, n]) => ({ orb, n, shell: +orb[0], l: orb[1] }))
    .sort((a, b) => a.shell - b.shell || L_ORDER[a.l] - L_ORDER[b.l]);
}

const NOBLE = [[2, 'He'], [10, 'Ne'], [18, 'Ar'], [36, 'Kr'], [54, 'Xe'], [86, 'Rn']];

export function configString(z, { core = true, html = true } = {}) {
  const conf = electronConfig(z);
  const sup = n => html ? `<sup>${n}</sup>` : n;
  if (!core) return conf.map(o => o.orb + sup(o.n)).join(' ');
  let coreZ = 0, coreSym = '';
  for (const [nz, s] of NOBLE) if (nz < z) { coreZ = nz; coreSym = s; }
  if (!coreZ) return conf.map(o => o.orb + sup(o.n)).join(' ');
  const coreSet = new Set(electronConfig(coreZ).map(o => o.orb));
  const rest = conf.filter(o => !coreSet.has(o.orb) || o.n !== CAPACITY[o.l]);
  return `[${coreSym}] ` + rest.map(o => o.orb + sup(o.n)).join(' ');
}

export function shells(z) {
  const out = [];
  for (const o of electronConfig(z)) out[o.shell - 1] = (out[o.shell - 1] || 0) + o.n;
  return Array.from(out, v => v || 0);
}

function blockOf(z) {
  const conf = electronConfig(z);
  if (z === 2) return 's';
  // blocco = sottolivello dell'ultimo elettrone secondo Aufbau
  let left = z, last = 's';
  for (const orb of AUFBAU) { if (left <= 0) break; last = orb[1]; left -= CAPACITY[orb[1]]; }
  return conf.length ? last : 's';
}

function valenceElectrons(z, group) {
  if (group == null) return null;
  if (z === 2) return 2;
  if (group <= 2) return group;
  if (group >= 13) return group - 10;
  return group; // per i metalli di transizione: elettroni ns + (n-1)d
}

export const ELEMENTS = RAW.split('\n').map(line => {
  const [z, symbol, name, massStr, en] = line.split('|');
  const Z = +z;
  const group = groupOf(Z);
  const radioactive = Z === 43 || Z === 61 || Z >= 84;
  return {
    Z, symbol, name,
    mass: parseFloat(massStr.replace(/[[\]]/g, '')),
    massLabel: massStr,
    massIsStable: !massStr.startsWith('['),
    en: en ? +en : null,
    period: periodOf(Z),
    group,
    category: categoryOf(Z, group),
    block: blockOf(Z),
    state: Z >= 100 ? 'sconosciuto' : GASES.has(Z) ? 'gas' : LIQUIDS.has(Z) ? 'liquido' : 'solido',
    radioactive,
    synthetic: Z === 43 || Z === 61 || Z >= 95,
    valenceElectrons: valenceElectrons(Z, group),
  };
});

export const BY_SYMBOL = Object.fromEntries(ELEMENTS.map(e => [e.symbol, e]));
export const BY_Z = Object.fromEntries(ELEMENTS.map(e => [e.Z, e]));
