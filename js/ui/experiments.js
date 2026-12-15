// Esperimenti guidati per il banco di lavoro
export const EXPERIMENTS = [
  {
    id: 'neutralization',
    title: 'Neutralizzazione esotermica',
    goal: 'Misurare il calore di neutralizzazione tra un acido forte e una base forte.',
    steps: [
      'Preleva con la pipetta tarata 50 mL di HCl 1 M e versali nel becher.',
      'Annota la temperatura iniziale (25,0 °C).',
      'Aggiungi 50 mL di NaOH 1 M con la pipetta.',
      'Leggi la nuova temperatura e il pH.',
    ],
    theory: 'H⁺(aq) + OH⁻(aq) → H₂O(l), ΔH° = −55,8 kJ/mol. Con 0,050 mol si liberano ≈ 2,8 kJ: q = (m·c + C_becher)·ΔT. Il pH finale è ≈ 7 perché Na⁺ e Cl⁻ non idrolizzano.',
  },
  {
    id: 'silver',
    title: 'Alogenuri d\'argento',
    goal: 'Riconoscere Cl⁻, Br⁻ e I⁻ dal colore del precipitato con Ag⁺.',
    steps: [
      'Versa 20 mL di NaCl 0,1 M nel becher.',
      'Aggiungi 10 mL di AgNO₃ 0,1 M: osserva il precipitato bianco.',
      'Svuota il becher e ripeti con KBr 0,1 M (giallo pallido) e KI 0,1 M (giallo).',
    ],
    theory: 'Ksp: AgCl 1,8·10⁻¹⁰ > AgBr 5,4·10⁻¹³ > AgI 8,5·10⁻¹⁷. Più il Ksp è piccolo, meno argento resta in soluzione all\'equilibrio.',
  },
  {
    id: 'golden-rain',
    title: 'Pioggia d\'oro (PbI₂)',
    goal: 'Ottenere i cristalli giallo oro di ioduro di piombo(II).',
    steps: [
      'Versa 10 mL di Pb(NO₃)₂ 0,1 M nel becher e aggiungi 50 mL di acqua.',
      'Aggiungi 20 mL di KI 0,1 M: si forma un precipitato giallo brillante.',
      'Spegni l\'agitatore e osserva la sedimentazione del solido.',
    ],
    theory: 'Pb²⁺ + 2I⁻ → PbI₂(s), Ksp = 9,8·10⁻⁹. Il rapporto stechiometrico Pb:I è 1:2. (Nella realtà PbI₂ si scioglie a caldo e ricristallizza a freddo: il modello usa Ksp a 25 °C.)',
  },
  {
    id: 'zinc-acid',
    title: 'Metallo in acido',
    goal: 'Osservare lo sviluppo di idrogeno e misurarne la quantità.',
    steps: [
      'Versa 100 mL di HCl 1 M nel becher.',
      'Pesa circa 0,65 g di zinco in granuli sulla bilancia e aggiungili.',
      'Accendi l\'agitatore e accelera il tempo ×60: osserva le bolle, il pH che sale e la temperatura.',
      'Ripeti con il magnesio (molto più veloce) e con il rame (nessuna reazione).',
    ],
    theory: 'Zn(s) + 2H⁺ → Zn²⁺ + H₂(g). Reagiscono con gli acidi non ossidanti solo i metalli con E° < 0 V (Mg −2,37; Zn −0,76; Fe −0,45). Il rame (E° = +0,34 V) no. 0,654 g di Zn = 10 mmol → 10 mmol di H₂ (≈ 245 mL a 25 °C).',
  },
  {
    id: 'displacement',
    title: 'Zinco e solfato di rame',
    goal: 'Una reazione redox di spostamento visibile a occhio nudo.',
    steps: [
      'Versa 100 mL di CuSO₄ 0,5 M (azzurro intenso).',
      'Aggiungi 0,65 g di zinco e accelera il tempo.',
      'Osserva: lo zinco si ricopre di rame rosso-bruno, il colore azzurro sbiadisce e la soluzione si scalda.',
    ],
    theory: 'Zn(s) + Cu²⁺(aq) → Zn²⁺(aq) + Cu(s), E°cella = 0,34 − (−0,76) = 1,10 V (la pila Daniell). ΔH° ≈ −219 kJ/mol.',
  },
  {
    id: 'carbonate',
    title: 'Carbonato di calcio e acido',
    goal: 'Sviluppo di anidride carbonica e dissoluzione del marmo.',
    steps: [
      'Versa 50 mL di HCl 1 M.',
      'Pesa 1,00 g di carbonato di calcio (marmo) e aggiungilo.',
      'Osserva l\'effervescenza; il solido scompare e il pH sale.',
    ],
    theory: 'CaCO₃(s) + 2H⁺ → Ca²⁺ + CO₂(g) + H₂O. La CO₂ si libera quando la sua concentrazione supera la solubilità (≈ 0,034 mol/L a 25 °C, legge di Henry); una parte resta disciolta e si perde lentamente all\'aria.',
  },
  {
    id: 'hydroxides',
    title: 'Idrossidi colorati',
    goal: 'Riconoscere i cationi dei metalli di transizione dal colore dei loro idrossidi.',
    steps: [
      'Versa 20 mL di CuSO₄ 0,1 M e aggiungi NaOH 0,1 M a gocce/a millilitri: precipitato azzurro di Cu(OH)₂.',
      'In un becher pulito: FeCl₃ 0,1 M + NaOH → precipitato bruno-ruggine di Fe(OH)₃.',
      'Prova anche FeSO₄ (verde sporco) e NiSO₄ (verde chiaro).',
    ],
    theory: 'Mⁿ⁺ + nOH⁻ → M(OH)ₙ(s). Fe(OH)₃ ha Ksp = 2,8·10⁻³⁹: precipita già a pH ≈ 2–3. Mg(OH)₂ (Ksp 5,6·10⁻¹²) richiede pH > 9.',
  },
  {
    id: 'buffer',
    title: 'Soluzione tampone',
    goal: 'Verificare che un tampone resiste alle variazioni di pH.',
    steps: [
      'Versa 50 mL di CH₃COOH 0,1 M e 50 mL di CH₃COONa 0,1 M: pH ≈ 4,67, poco sotto pKa = 4,76 (con il modello ideale esce proprio 4,76: la differenza è l\'effetto della forza ionica sull\'attività di CH₃COO⁻).',
      'Aggiungi 1 mL di HCl 1 M: il pH cambia di pochi centesimi.',
      'Confronta: in 100 mL di acqua distillata, 1 mL di HCl 1 M porta il pH a 2.',
    ],
    theory: 'Equazione di Henderson–Hasselbalch: pH = pKa + log([A⁻]/[HA]). L\'acido aggiunto converte A⁻ in HA, e il rapporto cambia poco.',
  },
  {
    id: 'cold-pack',
    title: 'Ghiaccio istantaneo (dissoluzione endotermica)',
    goal: 'Confrontare dissoluzioni endotermiche ed esotermiche.',
    steps: [
      'Versa 100 mL di acqua.',
      'Pesa 8 g di nitrato di ammonio e aggiungili: la temperatura scende.',
      'In un altro becher sciogli 4 g di NaOH in pastiglie: la temperatura sale.',
    ],
    theory: 'ΔH_sol(NH₄NO₃) = +25,7 kJ/mol (endotermica); ΔH_sol(NaOH) = −44,5 kJ/mol (esotermica). La dissoluzione di NH₄NO₃ è spontanea perché l\'entropia aumenta (ΔG = ΔH − TΔS < 0).',
  },
  {
    id: 'indicators',
    title: 'Indicatori e scala di pH',
    goal: 'Vedere i colori di viraggio degli indicatori.',
    steps: [
      'Versa 100 mL di acqua e aggiungi 3 gocce di indicatore universale.',
      'Aggiungi HCl 0,1 M (rosso), poi NaOH 0,1 M a piccole dosi: osserva la sequenza di colori.',
      'Ripeti con fenolftaleina (vira tra pH 8,2 e 10) e blu di bromotimolo (6,0–7,6).',
    ],
    theory: 'Un indicatore è un acido debole HIn il cui colore è diverso da quello di In⁻. Il viraggio avviene intorno a pH = pK_In ± 1.',
  },
  {
    id: 'chromate',
    title: 'Cromato e dicromato',
    goal: 'Spostare un equilibrio cambiando il pH (principio di Le Châtelier).',
    steps: [
      'Versa 20 mL di K₂CrO₄ 0,1 M (giallo).',
      'Aggiungi HCl 1 M: la soluzione diventa arancione.',
      'Aggiungi NaOH 1 M: torna gialla.',
    ],
    theory: '2CrO₄²⁻ (giallo) + 2H⁺ ⇌ Cr₂O₇²⁻ (arancione) + H₂O. Il modello rappresenta la forma acida come HCrO₄⁻/Cr₂O₇²⁻ (pKa 6,5). ATTENZIONE: i cromati sono tossici e cancerogeni.',
  },
];
