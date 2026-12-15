# Laboratorio di Chimica Virtuale

Laboratorio di chimica nel browser, in italiano, pensato per studiare la chimica facendo esperimenti.
I risultati sono calcolati con modelli fisico-chimici reali, non con animazioni preimpostate.

## Avvio

Serve un piccolo server locale, perché i browser non caricano i moduli JavaScript da `file://`:

```powershell
python -m http.server 8123
```

Poi apri <http://localhost:8123>. Non serve installare nulla e l'app funziona anche offline.

## Cosa contiene

| Scheda | Cosa si fa |
|---|---|
| **Banco di lavoro** | Oltre 50 reagenti (acidi, basi, sali, solidi, metalli, indicatori). Pipette tarate di classe A, cilindro graduato, contagocce e bilancia analitica, ognuno con la sua incertezza. Becher su piastra riscaldante con agitatore, pH-metro e termometro. Diario con le osservazioni e le equazioni ioniche nette. 11 esperimenti guidati. |
| **Titolazione** | Buretta da 50 mL, beuta con indicatore, curva pH/volume in tempo reale con curva teorica, derivata e punti di equivalenza. Modalità "campione incognito" per esercitarsi. |
| **Molecole 3D** | Costruttore di molecole con valenze e cariche formali, input SMILES, più di 40 esempi. Geometria 3D ottimizzata (VSEPR), ibridazione, angoli e lunghezze di legame, doppietti liberi, polarità. |
| **Tavola periodica** | 118 elementi: masse IUPAC, configurazioni elettroniche (con le eccezioni reali), modello di Bohr, orbitali secondo Hund, colorazione per proprietà. |
| **Calcoli** | Bilanciamento esatto (anche redox ioniche), stechiometria con reagente limitante, massa molare, soluzioni e diluizioni, pH esatto a qualsiasi temperatura, gas ideali. |

## Modello scientifico

- **pH**: risolve esattamente il bilancio di carica con tutte le costanti di equilibrio, senza l'approssimazione della "x trascurabile". Kw dipende dalla temperatura (Harned–Owen); le Ka seguono van 't Hoff con le entalpie di ionizzazione.
- **Attività**: le costanti di equilibrio valgono per le attività a = γ·c. I coefficienti γ vengono dall'equazione di Davies, log γ = −A z² (√I/(1+√I) − 0,3 I), con A che dipende dalla temperatura e la forza ionica I calcolata per iterazione. Il pH mostrato è −log a(H⁺), cioè quello che misura un pH-metro. Nel banco di lavoro si può passare al modello ideale per confrontarlo con gli esercizi dei libri.
- **Precipitazione**: i solidi si formano o si sciolgono finché Q = Ksp (valori CRC a 25 °C), anche con equilibri acido-base accoppiati (per esempio idrossidi e carbonati).
- **Calore**: bilancio entalpico tra prima e dopo (neutralizzazione −55,8 kJ/mol, entalpie di soluzione, ΔfH° degli ioni per le reazioni redox), con la capacità termica dell'acqua e del becher.
- **Cinetica**: metalli in acido (solo se E° < 0), spostamento redox in base alla serie dei potenziali, CO₂ che si libera oltre la solubilità di Henry, ebollizione, scambio termico con l'ambiente.
- **Molecole**: lunghezze di legame dai raggi covalenti di Pyykkö; repulsione tra domini elettronici (doppietto-doppietto > doppietto-legame > legame-legame) ottimizzata con l'algoritmo FIRE.

### Limiti dichiarati
- I coefficienti di attività seguono l'equazione di Davies, affidabile fino a una forza ionica di circa 0,5 mol/L. Oltre questo valore l'app lo segnala e i risultati sono solo indicativi (servirebbe il modello di Pitzer). Le specie neutre hanno γ = 1.
- I volumi si sommano, la densità vale circa 1 g/mL e i Ksp non dipendono dalla temperatura.
- Non sono modellati gli acidi ossidanti (HNO₃ con Cu), i complessi (per esempio [Cu(NH₃)₄]²⁺), il calore di precipitazione e l'anfoterismo di Al(OH)₃ e Zn(OH)₂.
- La geometria molecolare è un modello VSEPR, non un calcolo quantomeccanico.

## Test

```powershell
node tests/run.js
```

Sono 62 controlli contro valori di riferimento: pH di acidi, basi e tamponi (sia nel modello ideale sia con le attività, confrontati con dati sperimentali), solubilità del gesso e effetto sale, effetto della temperatura, Ksp, calori, stechiometria dei gas, bilanciamenti, configurazioni elettroniche, geometrie VSEPR.

## Struttura

```
index.html, css/style.css
js/chem/   elements · formula · balancer · species (banca dati) · solution (motore) · molecule
js/ui/     bench · titration · molecules · periodic · calc · experiments · util
tests/run.js
```
