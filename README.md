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
| **Banco di lavoro** | Oltre 50 reagenti (acidi, basi, sali, solidi, metalli, indicatori). Pipette tarate di classe A, cilindro graduato, contagocce e bilancia analitica, ognuno con la sua incertezza. Becher su piastra riscaldante con agitatore, pH-metro e termometro. Diario con le osservazioni e le equazioni ioniche nette. 17 esperimenti guidati. |
| **Titolazione** | Buretta da 50 mL, beuta con indicatore, curva pH/volume in tempo reale con curva teorica, derivata e punti di equivalenza. Modalità "campione incognito" per esercitarsi. |
| **Molecole 3D** | Costruttore di molecole con valenze e cariche formali, input SMILES, più di 40 esempi. Geometria 3D ottimizzata (VSEPR), ibridazione, angoli e lunghezze di legame, doppietti liberi, polarità. |
| **Tavola periodica** | 118 elementi: masse IUPAC, configurazioni elettroniche (con le eccezioni reali), modello di Bohr, orbitali secondo Hund, colorazione per proprietà. |
| **Calcoli** | Bilanciamento esatto (anche redox ioniche), stechiometria con reagente limitante, massa molare, soluzioni e diluizioni, pH esatto a qualsiasi temperatura, gas ideali. |
| **Fluido ragnatela** | Un polimero (polistirolo espanso, alginato, ossido di polietilene) sciolto in un solvente (acetone, acetato di etile, limonene, alcol, acqua…) e poi spruzzato: si scioglie o fa una pasta? Esce in gocce o in fili? I fili arrivano asciutti? Esce dal lanciaragnatele a molla, e come filo intero o in gocce? Con animazione dello spruzzo, sicurezza (GHS, infiammabilità) e compatibilità con i materiali. |

## Modello scientifico

- **pH**: risolve esattamente il bilancio di carica con tutte le costanti di equilibrio, senza l'approssimazione della "x trascurabile". Kw dipende dalla temperatura (Harned–Owen); le Ka seguono van 't Hoff con le entalpie di ionizzazione.
- **Attività**: le costanti di equilibrio valgono per le attività a = γ·c. I coefficienti γ vengono dall'equazione di Davies, log γ = −A z² (√I/(1+√I) − 0,3 I), con A che dipende dalla temperatura e la forza ionica I calcolata per iterazione. Il pH mostrato è −log a(H⁺), cioè quello che misura un pH-metro. Nel banco di lavoro si può passare al modello ideale per confrontarlo con gli esercizi dei libri.
- **Precipitazione**: i solidi si formano o si sciolgono finché Q = Ksp (valori CRC a 25 °C), anche con equilibri acido-base accoppiati (per esempio idrossidi e carbonati).
- **Calore**: bilancio entalpico tra prima e dopo (neutralizzazione −55,8 kJ/mol, entalpie di soluzione, ΔfH° degli ioni per le reazioni redox), con la capacità termica dell'acqua e del becher.
- **Complessi**: equilibri metallo-legante con le costanti di formazione a stadi (NIST SRD 46; per Cu–NH₃ le costanti di Bjerrum): ammino-complessi di Cu, Ag, Zn e Ni, cloro-complessi di Ag e Fe³⁺, tiosolfato d'argento, tiocianato di ferro(III). I bilanci di massa del metallo e del legante sono risolti insieme al bilancio di carica, quindi un legante può sciogliere un precipitato (AgCl nell'ammoniaca, AgBr nel tiosolfato, Cu(OH)₂ nell'ammoniaca in eccesso). Gli idrossocomplessi (Baes & Mesmer) rendono anfoteri Zn(OH)₂, Al(OH)₃ e Pb(OH)₂.
- **Acidi ossidanti**: l'acido nitrico ossida anche rame e argento (NO₃⁻ → NO nell'acido diluito, → NO₂ in quello concentrato), con il controllo termodinamico del potenziale di Nernst; il ferro si passiva nell'acido concentrato. L'acido solforico concentrato e caldo ossida il rame a Cu²⁺ liberando SO₂. Per gli acidi concentrati il calore di diluizione e la temperatura di ebollizione vengono da dati sperimentali (NBS, CRC).
- **Cinetica**: metalli in acido (solo se E° < 0), spostamento redox in base alla serie dei potenziali, CO₂ che si libera oltre la solubilità di Henry, ebollizione, scambio termico con l'ambiente.
- **Fluido ragnatela** (`js/chem/polymer.js`): solubilità con i parametri di Hansen (RED = Ra/R₀); viscosità intrinseca di Mark–Houwink interpolata tra solvente θ e buon solvente, equazione di Martin per le soluzioni concentrate e modello di Cross per l'assottigliamento al taglio nell'ugello; fili o gocce dal numero di entanglement nₑ = φ·Mw/Mₑ (Shenoy 2005); asciugatura in volo con la legge del d², Ranz–Marshall e la temperatura di bulbo umido; il filo è solido quando la Tg di Fox supera la temperatura dell'aria; flusso con Hagen–Poiseuille più l'energia cinetica del getto. Nel lanciaragnatele, che spara un getto unico, la rottura in gocce viene dall'instabilità di Rayleigh–Plateau e, per i fluidi elastici (De = λ/t_cap ≥ 1), dall'assottigliamento elasto-capillare dei fili tra le perline (Entov–Hinch).
- **Molecole**: lunghezze di legame dai raggi covalenti di Pyykkö; repulsione tra domini elettronici (doppietto-doppietto > doppietto-legame > legame-legame) ottimizzata con l'algoritmo FIRE.

### Limiti dichiarati
- I coefficienti di attività seguono l'equazione di Davies, affidabile fino a una forza ionica di circa 0,5 mol/L. Oltre questo valore l'app lo segnala e i risultati sono solo indicativi (servirebbe il modello di Pitzer). Le specie neutre hanno γ = 1.
- I volumi si sommano, la densità vale circa 1 g/mL e i Ksp non dipendono dalla temperatura.
- Non sono modellati il calore di precipitazione, i complessi misti (per esempio [Cu(NH₃)₃OH]⁺), l'EDTA e la decomposizione del tiosolfato in acido.
- Le velocità delle reazioni con gli acidi ossidanti sono tarate per riprodurre il comportamento osservato (rame quasi inerte in HNO₃ 1 M, reazione violenta a 15 M), non calcolate da principi primi. Il passaggio da NO a NO₂ intorno a 8 mol/L è empirico. In H₂SO₄ concentrato il CuSO₄ resterebbe come solido bianco anidro: il modello lo tratta come disciolto.
- La geometria molecolare è un modello VSEPR, non un calcolo quantomeccanico.
- Fluido ragnatela: un solo valore di massa molare per polimero; nella zona "al limite" (acetone) la composizione della pasta è interpolata, non calcolata da un diagramma di fase; il diametro dei fili è un dato in ingresso e la velocità del pennacchio è fissata a 3 m/s; nel getto del lanciaragnatele il tempo di rilassamento è quello di Rouse e la viscosità allungazionale nell'ugello non è simulata. I risultati valgono come ordine di grandezza.

## Test

```powershell
node tests/run.js
```

Sono 137 controlli contro valori di riferimento: pH di acidi, basi e tamponi (sia nel modello ideale sia con le attività, confrontati con dati sperimentali), solubilità del gesso e effetto sale, costanti dei complessi e dissoluzione dei precipitati con i leganti, anfoterismo, reazioni dei metalli con HNO₃ e H₂SO₄ concentrato (stechiometria di NO/NO₂, passivazione), calore di diluizione, effetto della temperatura, Ksp, calori, stechiometria dei gas, bilanciamenti, configurazioni elettroniche, geometrie VSEPR, e per il fluido ragnatela parametri di Hansen, Mark–Houwink, tensioni di vapore, bulbo umido, evaporazione di una goccia d'acqua (Hinds), Hagen–Poiseuille, la lunghezza di un getto d'acqua (Grant e Middleman), l'assottigliamento di un filo elastico, il caso del video (polistirolo nell'acetone) e il PEO in acqua nel lanciaragnatele.

## Struttura

```
index.html, css/style.css
js/chem/   elements · formula · balancer · species (banca dati) · solution (motore) · molecule · polymer (fluido ragnatela)
js/ui/     bench · titration · molecules · periodic · calc · fluids · experiments · util
tests/run.js
```
