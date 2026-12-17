// Fluido ragnatela: si scioglie un polimero in un solvente e si guarda cosa esce spruzzandolo.
import {
  SOLVENTS, POLYMERS, MATERIALS, SHOOTER_PARTS, DEVICES, GHS, LIMITS, FORM_TEXT, STATE_TEXT,
  mix, spray, sprayPhase, flow, flammableAirVolume, solidFraction,
} from '../chem/polymer.js';
import { h, $, fmt, sci } from './util.js';

const PRESETS = [
  { name: 'Come nel video: polistirolo + acetone', poly: 'eps', grams: 5, solv: 'acetone', mL: 60, device: 'spray' },
  { name: 'Da sparare: PEO 0,4% in acqua, nel lanciaragnatele', poly: 'peo', grams: 0.4, solv: 'water', mL: 100, device: 'shooterFull' },
  { name: 'Polistirolo + acetato di etile', poly: 'eps', grams: 10, solv: 'ethylAcetate', mL: 40, device: 'spray' },
  { name: 'Polistirolo + d-limonene (agrumi)', poly: 'eps', grams: 10, solv: 'limonene', mL: 40, device: 'spray' },
  { name: 'Polistirolo + alcol (non funziona)', poly: 'eps', grams: 5, solv: 'ethanol', mL: 60, device: 'spray' },
  { name: 'Alginato 1% in acqua, nel lanciaragnatele', poly: 'alginate', grams: 1, solv: 'water', mL: 100, device: 'shooterFull' },
];

let root, state, m, res, canvas, ctx, deposit, dctx, anim, lastT = 0;

export function init(container) {
  root = container;
  state = { ...PRESETS[0], T: 25, distance: 1.5, strand: 30, rh: 50 };
  render();
  recompute(true);
  requestAnimationFrame(loop);
}
export function onShow() { resize(); }

// ---------- interfaccia ----------
function render() {
  root.innerHTML = '';
  const layout = h('div', { class: 'layout' });

  const left = h('div', { class: 'col' },
    h('div', { class: 'panel' }, h('h3', {}, 'Ricette'),
      h('div', { class: 'preset-col' }, ...PRESETS.map((p, i) => h('button', { class: 'btn small', 'data-preset': i, onclick: () => applyPreset(i) }, p.name)))),
    h('div', { class: 'panel' }, h('h3', {}, 'Nel bicchiere'),
      field('Polimero', h('select', { id: 'fl-poly', onchange: e => set('poly', e.target.value) },
        ...Object.entries(POLYMERS).map(([k, p]) => h('option', { value: k }, p.name)))),
      h('div', { class: 'row' },
        field('Quantità (g)', h('input', { type: 'number', id: 'fl-g', min: 0, step: 0.5, oninput: e => set('grams', +e.target.value) })),
        field('Solvente (mL)', h('input', { type: 'number', id: 'fl-ml', min: 1, step: 5, oninput: e => set('mL', +e.target.value) }))),
      field('Solvente', h('select', { id: 'fl-solv', onchange: e => set('solv', e.target.value) },
        ...Object.entries(SOLVENTS).map(([k, s]) => h('option', { value: k }, `${s.name} (${s.formula})`)))),
      field(h('span', {}, 'Temperatura: ', h('b', { id: 'fl-t-lbl' })), h('input', { type: 'range', id: 'fl-t', min: 0, max: 40, step: 1, oninput: e => set('T', +e.target.value) })),
      h('div', { id: 'fl-foam', class: 'hint' })),
    h('div', { class: 'panel' }, h('h3', {}, 'Spruzzo'),
      field('Con che cosa', h('select', { id: 'fl-dev', onchange: e => set('device', e.target.value) },
        ...Object.entries(DEVICES).map(([k, d]) => h('option', { value: k }, d.name)))),
      h('div', { class: 'row' },
        field('Bersaglio (m)', h('input', { type: 'number', id: 'fl-dist', min: 0.2, max: 5, step: 0.1, oninput: e => set('distance', +e.target.value) })),
        h('div', { id: 'fl-strand-wrap' }, field('Diametro dei fili (µm)', h('input', { type: 'number', id: 'fl-strand', min: 5, max: 300, step: 5, oninput: e => set('strand', +e.target.value) })))),
      h('div', { id: 'fl-jet-hint', class: 'hint' }, 'Il lanciaragnatele non nebulizza: spara un getto unico, grosso quanto l\'ugello.'),
      h('div', { id: 'fl-rh-wrap' }, field(h('span', {}, 'Umidità dell\'aria: ', h('b', { id: 'fl-rh-lbl' })), h('input', { type: 'range', id: 'fl-rh', min: 0, max: 95, step: 5, oninput: e => set('rh', +e.target.value) })))));

  const center = h('div', { class: 'col' },
    h('div', { class: 'panel' }, h('div', { class: 'btn-row' },
      h('button', { class: 'btn', onclick: () => startMix() }, '↻ Rimescola'),
      h('button', { class: 'btn primary', onclick: () => startSpray() }, '▶ Spruzza'),
      h('span', { class: 'small muted', style: { alignSelf: 'center', marginLeft: '6px' } }, 'Lo spruzzo è al rallentatore: i colori dei fili seguono i tempi veri di asciugatura.'))),
    h('div', { class: 'stage', id: 'fl-stage', style: { flex: 1, minHeight: '400px' } }, h('canvas', { id: 'fl-canvas', class: 'mol-canvas', style: { cursor: 'default' } })),
    h('div', { class: 'readouts' },
      readout('Distanza di Hansen', 'fr-red', 'RED'), readout('Polimero nel filo', 'fr-wp', '%'), readout('Viscosità a riposo', 'fr-eta', 'mPa·s')),
    h('div', { class: 'readouts' },
      readout(h('span', { id: 'fr-ne-lbl' }, 'Entanglement'), 'fr-ne', h('span', { id: 'fr-ne-unit' }, 'nₑ')), readout('Filo solido dopo', 'fr-dry', 'in volo'), readout('Uscita dall\'ugello', 'fr-v', 'm/s')));

  const right = h('div', { class: 'col' },
    h('div', { class: 'panel', id: 'fl-verdict' }),
    h('div', { class: 'panel', id: 'fl-phases' }),
    h('div', { class: 'panel', id: 'fl-shooter' }),
    h('div', { class: 'panel', id: 'fl-safety' }),
    h('div', { class: 'panel', id: 'fl-recipe' }),
    h('details', { class: 'panel' }, h('summary', { class: 'small muted', style: { cursor: 'pointer' } }, 'Modello e limiti'),
      h('div', { class: 'hint', html: modelHTML() })));

  layout.append(left, center, right);
  root.append(layout);
  canvas = $('#fl-canvas', root);
  ctx = canvas.getContext('2d');
  deposit = document.createElement('canvas');
  dctx = deposit.getContext('2d');
  new ResizeObserver(resize).observe($('#fl-stage', root));
  syncInputs();
}

const field = (label, input) => h('label', { class: 'field' }, label, input);
const readout = (lbl, id, unit) => h('div', { class: 'readout' }, h('div', { class: 'lbl' }, lbl), h('div', { class: 'val', id }), h('div', { class: 'unit' }, unit));

function syncInputs() {
  $('#fl-poly', root).value = state.poly;
  $('#fl-g', root).value = state.grams;
  $('#fl-ml', root).value = state.mL;
  $('#fl-solv', root).value = state.solv;
  $('#fl-t', root).value = state.T;
  $('#fl-dev', root).value = state.device;
  $('#fl-dist', root).value = state.distance;
  $('#fl-strand', root).value = state.strand;
  $('#fl-rh', root).value = state.rh;
}

function applyPreset(i) {
  Object.assign(state, PRESETS[i]);
  syncInputs();
  recompute(true);
}
function set(k, v) {
  if (k !== 'poly' && k !== 'solv' && k !== 'device' && !(v >= 0)) return;
  state[k] = v;
  recompute(['poly', 'grams', 'solv', 'mL', 'T'].includes(k));
}

function recompute(remix) {
  const s = state;
  m = mix(s.poly, s.grams, s.solv, s.mL, s.T);
  res = spray(m, s.device, { distance: s.distance, strand: s.strand, rh: s.rh / 100 });
  $('#fl-t-lbl', root).textContent = `${s.T} °C`;
  $('#fl-rh-lbl', root).textContent = `${s.rh}%`;
  $('#fl-rh-wrap', root).style.display = s.solv === 'water' ? '' : 'none';
  $('#fl-strand-wrap', root).style.display = DEVICES[s.device].jet ? 'none' : '';
  $('#fl-jet-hint', root).style.display = DEVICES[s.device].jet ? '' : 'none';
  const p = POLYMERS[s.poly];
  $('#fl-foam', root).innerHTML = p.foamRho < 0.1
    ? `${fmt(s.grams, 1)} g di schiuma occupano circa <b>${fmt(m.foamMl, 0)} mL</b> (densità ${fmt(p.foamRho * 1000, 0)} kg/m³): un pezzo di ${cubeSide(m.foamMl)} cm di lato.`
    : `${fmt(s.grams, 1)} g di polvere: circa ${fmt(s.grams / s.mL * 100, 1)} g ogni 100 mL.`;
  renderReadouts();
  renderVerdict();
  renderPhases();
  renderShooter();
  renderSafety();
  renderRecipe();
  if (remix) startMix(); else startSpray();
}
const cubeSide = v => fmt(Math.cbrt(v), 0);

function renderReadouts() {
  const ph = res.phase;
  $('#fr-red', root).textContent = m.red ? fmt(m.red.RED, 2) : '—';
  $('#fr-wp', root).textContent = m.kind === 'none' ? '0' : fmt(ph.wp * 100, 1);
  $('#fr-eta', root).textContent = etaText(ph.eta0);
  const jetEl = res.jet && res.breakup;
  $('#fr-ne-lbl', root).textContent = jetEl ? 'Elasticità del getto' : 'Entanglement';
  $('#fr-ne-unit', root).textContent = jetEl ? 'De = λ/t_cap' : 'nₑ';
  $('#fr-ne', root).textContent = m.kind === 'none' ? '—' : jetEl ? fmt(res.breakup.De, res.breakup.De < 10 ? 1 : 0) : ph.ne != null ? fmt(ph.ne, 1) : `Be ${fmt(ph.Be, 1)}`;
  $('#fr-dry', root).textContent = m.kind === 'none' || res.solidAt == null ? 'mai' : timeText(res.dry);
  $('#fr-v', root).textContent = fmt(res.flow.v, res.flow.v < 1 ? 2 : 1);
}
const timeText = t => !isFinite(t) ? '∞' : t < 0.1 ? fmt(t * 1000, 0) + ' ms' : t < 120 ? fmt(t, t < 10 ? 2 : 0) + ' s' : fmt(t / 60, 0) + ' min';
const etaText = eta => { const mp = eta * 1000; return mp < 10 ? fmt(mp, 2) : mp < 1e4 ? fmt(mp, 0) : sci(mp, 1); };

const KIND_TEXT = {
  solution: (s, r) => `Il ${POLYMERS[m.poly].short} si scioglie del tutto${r ? ` (RED = ${fmt(r.RED, 2)}: i parametri di Hansen del solvente cadono dentro la sfera di solubilità del polimero)` : ''}.`,
  gel: (s, r) => `${s.name} è un solvente al limite (RED = ${fmt(r.RED, 2)}): il ${POLYMERS[m.poly].short} perde l'aria, collassa e diventa una pasta collosa rigonfia di solvente. Il resto del solvente resta libero sopra. È quello che si vede nel bicchiere del video.`,
  none: (s, r) => `${s.name} non scioglie il ${POLYMERS[m.poly].short}${r ? ` (RED = ${fmt(r.RED, 2)}, fuori dalla sfera di solubilità)` : ''}: i pezzi restano come sono.`,
};

function renderVerdict() {
  const s = SOLVENTS[m.solv], el = $('#fl-verdict', root);
  const good = res.form === 'fibers' || res.form === 'beaded';
  const web = good && res.state === 'dry';
  const strand = res.form === 'strand';
  const badge = m.kind === 'none' || res.form === 'ooze' ? 'err' : web || (strand && res.reaches) ? 'ok' : 'warn';
  const head = m.kind === 'none' ? 'Niente ragnatela'
    : res.form === 'ooze' ? 'Il fluido cola, non parte'
    : strand ? (res.state === 'dry' ? 'Filo di ragnatela, già asciutto' : res.state === 'tacky' ? 'Filo continuo e appiccicoso' : 'Filo continuo, arriva bagnato')
    : res.form === 'pieces' ? 'Pezzi di filo con perline'
    : res.form === 'jet-drops' ? 'Il getto si rompe in gocce'
    : web ? 'Ragnatela' : good ? 'Fili, ma non asciutti'
    : res.form === 'wet-threads' ? 'Getto gommoso, niente ragnatela in aria' : 'Niente fili';
  const ph = res.phase, p = POLYMERS[m.poly];
  const parts = [`<p>${KIND_TEXT[m.kind](s, m.red)}</p>`];
  if (m.kind !== 'none' && res.jet && res.form !== 'ooze') {
    const b = res.breakup;
    parts.push(`<p>${FORM_TEXT[res.form]}</p>`);
    parts.push(`<p>Il getto esce a ${fmt(res.flow.v, 1)} m/s e arriva al bersaglio in ${timeText(res.flight)}. Senza elasticità si spezzerebbe in gocce dopo circa ${timeText(b.tNewt)} (${fmt(b.tNewt * res.flow.v * 100, 0)} cm, instabilità di Rayleigh–Plateau).
      ${b.De >= 1 ? `Le catene di ${p.short} hanno un tempo di rilassamento λ = ${timeText(ph.lambda)}, ${fmt(b.De, 0)} volte il tempo capillare: le gocce restano unite da fili che si assottigliano e il getto regge per circa <b>${timeText(b.tBreak)}</b>.`
        : `Il tempo di rilassamento delle catene (${timeText(ph.lambda)}) è più corto del tempo capillare (${timeText(b.tCap)}): l'elasticità non basta a tenere unito il getto.`}</p>`);
    if (res.solidAt == null) parts.push(`<p>In volo non indurisce: l'alginato gelifica solo a contatto con ioni Ca²⁺.</p>`);
    else parts.push(`<p>Il filo parte grosso quanto l'ugello (${fmt(res.strandD, 0)} µm); tra le perline si assottiglia fino a circa <b>${fmt(res.dEnd, 0)} µm</b> all'arrivo.
      ${res.state === 'dry' ? 'Così sottile asciuga già in volo.' : `I tratti sottili diventano solidi circa <b>${timeText(res.dry)}</b> dopo lo sparo; le perline, più grosse, restano bagnate più a lungo.`}
      ${res.state !== 'dry' && m.solv === 'water' ? 'Bagnato, il filo è appiccicoso e si attacca dove tocca, come una bava che si stira.' : ''}</p>`);
  } else if (m.kind !== 'none') {
    parts.push(`<p>${FORM_TEXT[res.form]} ${p.Me
      ? `Nella parte che fila il ${p.short} è il ${fmt(ph.phi * 100, ph.phi < 0.01 ? 2 : 0)}% in volume: n<sub>e</sub> = φ·M<sub>w</sub>/M<sub>e</sub> = ${fmt(ph.ne, 1)} intrecci per catena (servono almeno 2 per i fili, 3,5 per i fili continui).`
      : `Il numero di Berry c·[η] = ${fmt(ph.Be, 1)} dice quanto le catene si sovrappongono.`}</p>`);
    if (res.form !== 'ooze' && res.form !== 'nothing') {
      parts.push(`<p>In volo un filo da ${state.strand} µm ${res.solidAt == null ? `non indurisce: l'alginato gelifica solo a contatto con ioni Ca²⁺, e l'acqua impiega ${fmt(res.dry, 1)} s a evaporare` : `diventa solido in <b>${timeText(res.dry)}</b>, contro circa ${fmt(res.flight, 2)} s di volo: ${STATE_TEXT[res.state]}`}.
        ${res.surfaceT < m.T - 1 ? `Evaporando, il solvente raffredda il filo a circa ${fmt(res.surfaceT, 0)} °C.` : ''}
        ${res.solidAt && p.Tg ? `Il filo è rigido quando il ${p.short} supera il ${fmt(res.solidAt * 100, 0)}%: lì la sua T<sub>g</sub> (equazione di Fox) supera la temperatura dell'aria.` : ''}</p>`);
    }
  }
  if (m.kind !== 'none' && res.form === 'ooze') parts.push(`<p>Con ${DEVICES[state.device].name.toLowerCase()} esce a ${fmt(res.flow.v, 2)} m/s: la viscosità (${etaText(res.flow.etaNozzle)} mPa·s nell'ugello) assorbe quasi tutta la pressione di spinta.</p>`);
  el.innerHTML = `<h3>Cosa succede</h3><div class="eq-result" style="font-size:1.05rem"><span class="badge ${badge}">${head}</span></div><div class="small">${parts.join('')}</div>`;
}

function renderPhases() {
  const s = SOLVENTS[m.solv], p = POLYMERS[m.poly];
  const name = { solution: `soluzione di ${p.short}`, gel: `pasta di ${p.short} rigonfia`, solvent: `${s.name.toLowerCase()} libero` };
  const rows = m.phases.map(ph => `<tr><td>${name[ph.role] || ph.role}</td><td class="num">${fmt(ph.volume, 1)}</td><td class="num">${fmt(ph.wp * 100, 1)}</td><td class="num">${etaText(ph.eta0)}</td></tr>`).join('');
  const und = m.undissolved ? `<div class="small" style="margin-top:6px">${fmt(m.undissolved, 1)} g di ${p.short} restano indisciolti.</div>` : '';
  const gelShare = m.kind === 'gel' && m.phases.length > 1
    ? `<div class="hint" style="margin-top:6px">Agitando, nello spruzzo c'è un ${fmt(m.phases[0].volume / (m.phases[0].volume + m.phases[1].volume) * 100, 0)}% di pasta, che fa i fili, e il resto è ${s.name.toLowerCase()}, che evapora come nebbiolina.</div>` : '';
  $('#fl-phases', root).innerHTML = `<h3>Nel bicchiere</h3>
    <table class="data"><tr><th>Fase</th><th style="text-align:right">mL</th><th style="text-align:right">% polimero</th><th style="text-align:right">mPa·s</th></tr>${rows}</table>${und}${gelShare}`;
}

function renderShooter() {
  const ph = sprayPhase(m);
  const JET = { strand: ['filo intero', 'ok'], pieces: ['pezzi', 'warn'], 'jet-drops': ['gocce', 'warn'], ooze: ['cola', 'err'], nothing: ['solo liquido', 'warn'] };
  const rows = ['shooterFull', 'shooterEmpty', 'shooterWide'].map(id => {
    const f = flow(ph, id);
    const ok = f.rangeIdeal >= state.distance;
    const j = JET[spray(m, id, { distance: state.distance, rh: state.rh / 100 }).form] || ['—', 'warn'];
    return `<tr><td>${DEVICES[id].name.replace('Lanciaragnatele, ', '').replace('Lanciaragnatele ', '')}</td><td class="num">${fmt(f.v, f.v < 1 ? 2 : 1)}</td><td class="num">${fmt(f.mlPerS, f.mlPerS < 0.1 ? 3 : 2)}</td><td class="num">${f.rangeIdeal < 0.1 ? '0' : fmt(f.rangeIdeal, 1)}</td><td><span class="badge ${ok ? 'ok' : 'err'}">${ok ? 'sì' : 'no'}</span></td><td><span class="badge ${j[1]}">${j[0]}</span></td></tr>`;
  }).join('');
  const comp = SHOOTER_PARTS.map(x => {
    const r = MATERIALS[x.mat][m.solv];
    const better = r === 'A' ? '' : x.alt.find(a => MATERIALS[a][m.solv] === 'A');
    return `<tr><td>${x.part}</td><td>${MATERIALS[x.mat].name}</td><td>${rating(r)}</td><td class="small">${r === 'A' ? '' : better ? 'usa ' + MATERIALS[better].name : 'nessuna alternativa semplice'}</td></tr>`;
  }).join('');
  const full = flow(ph, 'shooterFull');
  const verdict = m.kind === 'none' ? 'Il polimero non si scioglie: nella cartuccia ci sarebbe solo solvente.'
    : full.rangeIdeal >= state.distance ? `Il lanciaragnatele riesce a spararlo: ${fmt(full.mlPerS, 2)} mL/s, una cartuccia da 3,2 mL dura ${fmt(full.emptySeconds, 1)} s di getto continuo.`
    : `La molla della cartuccia spinge a ${DEVICES.shooterFull.dP} kPa, il flacone a ${DEVICES.spray.dP} kPa con un foro cortissimo. Per questo fluido servirebbe una pressione molto più alta, che le parti stampate non reggono.`;
  $('#fl-shooter', root).innerHTML = `<h3>Nel lanciaragnatele</h3>
    <div class="small" style="margin-bottom:6px">${verdict}</div>
    <table class="data"><tr><th></th><th style="text-align:right">m/s</th><th style="text-align:right">mL/s</th><th style="text-align:right">gittata m</th><th>arriva?</th><th>getto</th></tr>${rows}</table>
    <div class="hint" style="margin:4px 0 8px">Gittata ideale a 45°, senza resistenza dell'aria; "getto" dice se a ${fmt(state.distance, 1)} m arriva un filo intero. Molla ≈ 0,4 N/mm sul pistone da 99 mm²; percorso: cannula 18 G, tubo 1×2 da 90 mm, ugello 21 G.</div>
    <table class="data"><tr><th>Parte</th><th>Materiale</th><th>${SOLVENTS[m.solv].name}</th><th></th></tr>${comp}</table>`;
}
const rating = r => `<span class="badge ${r === 'A' ? 'ok' : r === 'B' ? 'warn' : 'err'}">${r === 'A' ? 'resiste' : r === 'B' ? 'limitato' : 'non adatto'}</span>`;

function renderSafety() {
  const s = SOLVENTS[m.solv];
  const ghs = s.ghs.map(c => `<li><b>${c}</b> ${GHS[c]}</li>`).join('');
  const air = flammableAirVolume(m.solv, 3.2, m.T);
  const items = [];
  if (s.flash != null) {
    items.push(`Punto di infiammabilità <b>${s.flash} °C</b>${s.flash < m.T ? ': a temperatura ambiente i vapori sono già infiammabili' : ''}. Limite inferiore di esplosività ${fmt(s.lel, 1)}% in volume.`);
    items.push(`Il vapore di una sola cartuccia (3,2 mL) basta a rendere infiammabili <b>${fmt(air, 0)} L</b> d'aria. Nel lanciaragnatele il motorino del servo fa scintille e la LiPo sta a pochi centimetri: con un solvente infiammabile la cartuccia deve essere a tenuta e il corpo ventilato.`);
  }
  if (s.tlv) items.push(`Limite di esposizione ${s.tlv} ppm: usalo all'aperto o con la finestra aperta.`);
  if (m.solv !== 'water') items.push('Non spruzzarlo verso il viso o verso le persone: negli occhi brucia (nel video lo fanno, ma non è una buona idea).');
  if (m.poly === 'peo') items.push('Il PEO non è tossico (si usa nei dentifrici e nelle compresse), ma il liquido versato rende il pavimento scivolosissimo: asciuga subito con un panno. Non respirare la polvere mentre la versi.');
  if (m.poly === 'eps') items.push('La ragnatela di polistirolo non si degrada: raccoglila e buttala nell\'indifferenziato, non lasciarla all\'aperto.');
  $('#fl-safety', root).innerHTML = `<h3>Sicurezza</h3>${ghs ? `<ul class="small" style="margin:0 0 6px 16px;padding:0">${ghs}</ul>` : '<div class="small">Nessuna indicazione di pericolo.</div>'}
    <div class="small">${items.map(x => `<p style="margin:4px 0">${x}</p>`).join('')}</div>`;
}

function renderRecipe() {
  const s = SOLVENTS[m.solv], p = POLYMERS[m.poly];
  let steps;
  if (m.kind === 'none') steps = [`${s.name} non scioglie il ${p.short}: scegli un altro solvente (la tabella dice quale, guardando la distanza di Hansen).`];
  else if (m.poly === 'peo') steps = [
    `Pesa ${fmt(state.grams, 2)} g di PEO in polvere (${p.where}).`,
    'Bagna la polvere con un cucchiaino di alcol o di glicerina: così non fa grumi quando tocca l\'acqua.',
    `Versala in ${fmt(state.mL, 0)} mL d'acqua mescolando piano con un cucchiaio. Niente frullatore: il taglio forte spezza le catene lunghe e il fluido perde l'elasticità.`,
    'Lascia riposare una notte, girando ogni tanto: il PEO si scioglie lentamente e il liquido diventa limpido e filante.',
    'Prova con le dita: aprendole, il liquido deve fare un filo lungo almeno 10 cm. Se non fila aggiungi PEO, se è troppo denso per il lanciaragnatele aggiungi acqua.',
    'Riempi la cartuccia con una siringa senz\'ago, senza aria. Resiste per qualche settimana in frigo; quando non fila più, rifallo.',
  ];
  else if (p.waterOnly) steps = [
    `Versa ${fmt(state.mL, 0)} mL di acqua tiepida e spolvera ${fmt(state.grams, 1)} g di alginato mescolando forte (frullatore a immersione): si formano grumi che si sciolgono in qualche ora.`,
    'Lascia riposare una notte: le bolle salgono e il liquido diventa limpido e denso.',
    'In aria non diventa una ragnatela. Per farlo gelificare serve una soluzione di calcio: spruzza il bersaglio con lattato di calcio al 2%, oppure tieni un bagno di calcio dove far cadere il getto.',
  ];
  else steps = [
    `Lavora all'aperto, in un barattolo di vetro (non di plastica). Versa ${fmt(state.mL, 0)} mL di ${s.name.toLowerCase()}.`,
    `Aggiungi a pezzetti ${fmt(state.grams, 1)} g di ${p.short} (circa ${fmt(m.foamMl, 0)} mL di schiuma, ${p.where}).`,
    m.kind === 'gel' ? 'La schiuma sfrigola, si affloscia e diventa una pasta trasparente sul fondo: è normale, l\'acetone non la scioglie del tutto.' : 'Mescola finché il liquido è limpido e omogeneo: con la schiuma ci vuole qualche minuto.',
    `Versa in un flacone spray resistente ai solventi (vetro o polipropilene) e agita prima di ogni spruzzo. ${res.flow.device.burst ? '' : 'Con il lanciaragnatele vedi la tabella sopra.'}`,
    `Dove comprarlo: ${s.where}.`,
  ];
  $('#fl-recipe', root).innerHTML = `<h3>Come prepararlo</h3><ol class="small" style="margin:0 0 0 18px;padding:0">${steps.map(x => `<li style="margin:3px 0">${x}</li>`).join('')}</ol>`;
}

function modelHTML() {
  return `<p><b>Si scioglie?</b> Distanza di Hansen Ra² = 4(δD₁−δD₂)² + (δP₁−δP₂)² + (δH₁−δH₂)² rispetto al raggio R₀ della sfera di solubilità del polimero: RED = Ra/R₀ &lt; 0,92 buon solvente, 0,92–1,1 al limite (gel), oltre 1,1 non solvente.</p>
    <p><b>Quanto è denso?</b> Viscosità intrinseca di Mark–Houwink [η] = K·M<sup>a</sup>, interpolata tra il solvente θ e il buon solvente; equazione di Martin η = η<sub>s</sub>(1 + c[η]·e<sup>k·c[η]</sup>); nell'ugello il fluido si assottiglia al taglio (Cross, tempo di Rouse).</p>
    <p><b>Fili o gocce?</b> Numero di entanglement n<sub>e</sub> = φ·M<sub>w</sub>/M<sub>e</sub> (Shenoy 2005, nato per l'elettrofilatura): &lt; 1 gocce, 2–3,5 fili con perline, &gt; 3,5 fili continui.</p>
    <p><b>Asciuga in volo?</b> Legge del d² con Ranz–Marshall, alla temperatura di bulbo umido; il filo è solido quando la T<sub>g</sub> di Fox supera quella dell'aria.</p>
    <p><b>Esce dal lanciaragnatele?</b> Hagen–Poiseuille nei tratti in serie più l'energia cinetica del getto.</p>
    <p><b>Il getto resta intero?</b> Il lanciaragnatele non nebulizza: spara un getto unico. Senza polimero si spezza in gocce per l'instabilità di Rayleigh–Plateau dopo circa 10·(t<sub>cap</sub>/0,343 + 6·t<sub>visc</sub>), con t<sub>cap</sub> = √(ρR³/σ). Se le catene sono elastiche (De = λ/t<sub>cap</sub> ≥ 1) le gocce restano unite da fili che si assottigliano come e<sup>−t/3λ</sup> (Entov–Hinch) e il getto regge altri 3λ·ln(R/1 µm). Mentre vola il filo perde solvente (cilindro in corrente d'aria).</p>
    <p><b>Limiti</b></p><ul style="margin:0 0 0 16px;padding:0">${LIMITS.map(x => `<li>${x}</li>`).join('')}</ul>`;
}

// ---------- animazione ----------
function resize() {
  if (!canvas) return;
  const r = canvas.parentElement.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(r.width * dpr)), hgt = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width === w && canvas.height === hgt) return;
  // cambiare le dimensioni svuota il canvas: la ragnatela già depositata si copia e si ridisegna
  const keep = document.createElement('canvas');
  keep.width = deposit.width; keep.height = deposit.height;
  keep.getContext('2d').drawImage(deposit, 0, 0);
  const oldCss = [deposit.width / (deposit.dpr || dpr), deposit.height / (deposit.dpr || dpr)];
  for (const c of [canvas, deposit]) { c.width = w; c.height = hgt; }
  deposit.dpr = dpr;
  canvas.style.width = r.width + 'px'; canvas.style.height = r.height + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  dctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // il bersaglio è ancorato al bordo destro: si sposta la ragnatela di quanto si sposta lui
  if (keep.width > 1) dctx.drawImage(keep, 0, 0, keep.width, keep.height, r.width - oldCss[0], 0, oldCss[0], oldCss[1]);
}

function startMix() {
  anim = { mixT: 0, sprayT: -1, parts: [], threads: 0, chunks: makeChunks(), deposited: false };
  clearDeposit();
}
function startSpray() {
  if (!anim) startMix();
  anim.sprayT = 0; anim.parts = []; anim.threads = 0; anim.hitY = undefined; anim.hung = 0;
  clearDeposit();
}
function clearDeposit() { const r = canvas.getBoundingClientRect(); dctx.clearRect(0, 0, r.width, r.height); }
function makeChunks() { return Array.from({ length: 6 }, (_, i) => ({ x: 0.2 + 0.12 * i + Math.random() * 0.05, y: Math.random() * 0.2, s: 0.9 + Math.random() * 0.3, r: Math.random() * 0.6 - 0.3 })); }

function loop(t) {
  const dt = Math.min(0.25, (t - lastT) / 1000 || 0);
  lastT = t;
  if (root.offsetParent !== null) advance(dt);
  requestAnimationFrame(loop);
}
// Fa avanzare l'animazione di dt secondi a passi brevi (anche se il browser disegna pochi fotogrammi).
export function advance(dt) {
  if (!anim || !canvas) return;
  for (let left = dt; left > 1e-6; left -= 0.02) {
    const s = Math.min(0.02, left);
    anim.mixT += s;
    if (anim.sprayT < 0 && anim.mixT > 2.6) anim.sprayT = 0;
    if (anim.sprayT >= 0) { anim.sprayT += s; stepSpray(s); }
  }
  draw();
}

function geom() {
  const r = canvas.getBoundingClientRect();
  const W = r.width, H = r.height;
  const bw = Math.min(W * 0.26, 190), bx = 24, by = H * 0.18, bh = H * 0.62;
  const nx = bx + bw + 46, ny = H * 0.45;
  const wallX = W - 28;
  return { W, H, bx, by, bw, bh, nx, ny, wallX };
}

function draw() {
  const g = geom();
  ctx.clearRect(0, 0, g.W, g.H);
  drawBeaker(g);
  drawSprayScene(g);
}

function drawBeaker(g) {
  const { bx, by, bw, bh } = g;
  const p = Math.min(1, anim.mixT / 2.4);
  const total = m.phases.reduce((a, x) => a + x.volume, 0);
  const cap = Math.max(total * 1.35, 80);
  const level = by + bh - bh * Math.min(0.95, total / cap);
  // liquido
  const sol = m.phases.find(x => x.role === 'solution');
  const tint = sol ? Math.min(0.55, 0.12 + sol.wp * 1.4) : 0.1;
  ctx.fillStyle = m.solv === 'water' && m.poly === 'alginate' ? `rgba(235,225,190,${0.15 + 0.4 * p * Math.min(1, sol ? sol.wp * 60 : 0)})` : `rgba(190,215,240,${0.12 + (tint - 0.1) * p})`;
  ctx.fillRect(bx + 2, level, bw - 4, by + bh - level - 2);
  // pasta (gel) sul fondo
  const gel = m.phases.find(x => x.role === 'gel');
  if (gel) {
    const gh = bh * gel.volume / cap * p;
    const gy = by + bh - 2 - gh;
    const grd = ctx.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, 'rgba(245,245,240,0.85)'); grd.addColorStop(1, 'rgba(220,225,230,0.65)');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.moveTo(bx + 2, by + bh - 2);
    ctx.lineTo(bx + 2, gy + gh * 0.25);
    ctx.quadraticCurveTo(bx + bw / 2, gy - gh * 0.25, bx + bw - 2, gy + gh * 0.25);
    ctx.lineTo(bx + bw - 2, by + bh - 2); ctx.closePath(); ctx.fill();
    if (gh > 14) label('pasta rigonfia', bx + bw / 2, gy + gh * 0.6, '#3a4a5a');
  }
  // pezzi di schiuma o polvere
  const pol = POLYMERS[m.poly];
  for (const c of anim.chunks) {
    let size, y, alpha;
    if (m.kind === 'none') { size = 18 * c.s; y = level - 10 + Math.sin(anim.mixT * 2 + c.x * 9) * 2; alpha = 0.95; }
    else if (m.kind === 'gel') { size = 18 * c.s * (1 - 0.85 * p); y = level - 10 + (by + bh - level) * p * 0.9; alpha = 0.95 * (1 - p * 0.9); }
    else { size = 18 * c.s * (1 - p); y = level - 10 + 20 * p; alpha = 1 - p; }
    if (alpha <= 0.02 || size < 1) continue;
    ctx.save(); ctx.translate(bx + bw * c.x, y); ctx.rotate(c.r);
    ctx.fillStyle = `rgba(250,250,250,${alpha})`;
    if (pol.foamRho < 0.1) { ctx.fillRect(-size / 2, -size / 2, size, size * 0.8); }
    else { for (let i = 0; i < 6; i++) ctx.fillRect(-size / 2 + (i * 7 % size), -size / 3 + (i * 5 % size) * 0.5, 2, 2); }
    ctx.restore();
  }
  // vetro
  ctx.strokeStyle = 'rgba(200,220,240,0.65)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(bx, by - 6); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw, by - 6); ctx.stroke();
  label(`${fmt(state.grams, 1)} g di ${pol.short} in ${fmt(state.mL, 0)} mL di ${SOLVENTS[m.solv].name.toLowerCase()}`, bx + bw / 2, by + bh + 20, '#94a6b8');
  label(m.kind === 'gel' ? 'si affloscia in una pasta' : m.kind === 'solution' ? 'si scioglie' : 'non si scioglie', bx + bw / 2, by - 14, '#e6edf3');
}

function label(text, x, y, color, maxWidth = 2 * Math.min(x, 400) - 8) {
  ctx.font = '12px "Segoe UI", system-ui, sans-serif'; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.fillText(text, x, y, Math.max(40, maxWidth));
}

function drawSprayScene(g) {
  const { nx, ny, wallX, H } = g;
  // bersaglio
  ctx.fillStyle = '#0d151d'; ctx.fillRect(wallX, H * 0.08, 10, H * 0.8);
  ctx.strokeStyle = '#2a3b4e'; ctx.strokeRect(wallX, H * 0.08, 10, H * 0.8);
  ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(148,166,184,0.35)';
  ctx.beginPath(); ctx.moveTo(nx, H * 0.92); ctx.lineTo(wallX, H * 0.92); ctx.stroke(); ctx.setLineDash([]);
  label(`${fmt(state.distance, 1)} m`, (nx + wallX) / 2, H * 0.92 - 6, '#94a6b8');
  // ugello
  const dev = DEVICES[state.device];
  ctx.fillStyle = dev.burst ? '#c0392b' : '#4f7cac';
  ctx.fillRect(nx - 34, ny - 9, 30, 18);
  ctx.fillStyle = '#bfc7cf'; ctx.fillRect(nx - 4, ny - 3, 8, 6);
  label(dev.burst ? 'flacone spray' : 'lanciaragnatele', nx - 19, ny + 26, '#94a6b8');
  ctx.drawImage(deposit, 0, 0, deposit.width, deposit.height, 0, 0, g.W, g.H);
  // particelle e fili in volo
  for (const q of anim.parts) {
    if (q.prev && !q.prev.dead && q.prev.thread === q.thread) {
      ctx.strokeStyle = colorOf(q); ctx.lineWidth = q.w;
      ctx.beginPath(); ctx.moveTo(q.prev.x, q.prev.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
    if (q.dot) { ctx.fillStyle = colorOf(q); ctx.beginPath(); ctx.arc(q.x, q.y, q.dot, 0, 7); ctx.fill(); }
  }
  if (anim.sprayT < 0) label('…si mescola', (nx + wallX) / 2, ny, '#94a6b8');
}

// colore: azzurrino trasparente da bagnato, bianco quando è asciutto
function colorOf(q) {
  if (res.form === 'nothing') return `rgba(200,220,240,${Math.max(0, 0.5 - q.age)})`;
  const f = Math.min(1, q.realAge / Math.max(1e-6, res.dry));
  const cream = m.poly === 'alginate';
  const a = cream ? 0.55 : (res.form === 'strand' || res.form === 'pieces' ? 0.7 : 0.45) + (res.form === 'strand' ? 0.3 : 0.5) * f;
  const c = cream ? [215, 205, 170] : [Math.round(150 + 105 * f), Math.round(190 + 65 * f), 250];
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

// Lo spruzzo è al rallentatore: un volo vero di res.flight secondi dura circa 1,6 s sullo schermo.
function stepSpray(dt) {
  const g = geom();
  const dev = DEVICES[state.device];
  const realPerScreen = (res.flight || 0.5) / 1.6;
  const burst = 1.4;
  const form = res.form;
  const pxPerM = (g.wallX - g.nx) / state.distance;
  const vScreen = Math.min(1.6, Math.max(0.15, res.flow.v / 6)) * (g.wallX - g.nx) / 1.6 * (form === 'ooze' ? 0.05 : 1);
  if (anim.sprayT < burst && form !== 'nothing' || (form === 'nothing' && anim.sprayT < burst)) {
    const spread = dev.burst ? 0.22 : form === 'strand' ? 0.004 : 0.06;
    const perFrame = form === 'ooze' ? 1 : 6;
    for (let k = 0; k < perFrame; k++) {
      if (form === 'strand' ? anim.threads === 0 : form === 'pieces' ? Math.random() < 0.04 : Math.random() < 0.25 || form === 'droplets' || form === 'nothing' || form === 'few-threads' || form === 'jet-drops') anim.threads++;
      const ang = (Math.random() - 0.5) * spread * 2;
      const prev = [...anim.parts].reverse().find(x => x.thread === anim.threads && !x.stuck);
      const linked = form === 'fibers' || form === 'beaded' || form === 'wet-threads' || form === 'strand' || form === 'pieces' || (form === 'few-threads' && Math.random() < 0.3);
      const q = { x: g.nx + 4, y: g.ny, vx: vScreen * Math.cos(ang), vy: vScreen * Math.sin(ang), age: 0, realAge: 0, thread: anim.threads,
        prev: linked ? prev : null, w: form === 'wet-threads' || form === 'strand' ? 1.8 : form === 'pieces' ? 1.4 : 0.9,
        dot: form === 'droplets' || form === 'nothing' || form === 'ooze' || form === 'jet-drops' ? 1.6 : (form === 'beaded' || form === 'pieces' || form === 'strand') && Math.random() < 0.08 ? 2.2 : 0,
        wob: Math.random() * 6.28 };
      anim.parts.push(q);
    }
  }
  const grav = (form === 'ooze' ? 120 : form === 'wet-threads' ? 70 : form === 'droplets' || form === 'jet-drops' ? 50 : form === 'pieces' ? 30 : 12);
  for (const q of anim.parts) {
    if (q.stuck || q.dead) continue;
    q.age += dt; q.realAge += dt * realPerScreen;
    const drag = form === 'nothing' ? 2.5 : 0.35;
    q.vx *= Math.exp(-drag * dt); q.vy = q.vy * Math.exp(-drag * dt) + grav * dt;
    if (form === 'fibers' || form === 'beaded') q.vy += Math.sin(q.age * 5 + q.wob) * 18 * dt;
    q.x += q.vx * dt; q.y += q.vy * dt;
    if (form === 'nothing' && q.age > 0.6) q.dead = true;
    // i fili asciutti si ammucchiano in un batuffolo davanti al bersaglio, le gocce si spiaccicano sulla parete
    const pile = (form === 'fibers' || form === 'beaded') && res.state !== 'wet' ? 46 : form === 'wet-threads' ? 10 : 0;
    if (q.x >= g.wallX - 1 - (q.pile ??= pile * Math.random() ** 2)) {
      // il filo bagnato si incolla nel punto d'impatto e il resto, arrivando, pende lungo il bersaglio
      if (form === 'strand' || form === 'pieces') {
        anim.hitY ??= q.y;
        anim.hung = Math.min(g.H * 0.3, (anim.hung || 0) + (res.state === 'dry' ? 0.12 : 0.45));
        q.x = g.wallX - 2 - Math.sin(anim.hung * 0.15) * 3; q.y = Math.min(g.H - 8, anim.hitY + anim.hung);
      }
      stick(q);
    }
    else if (q.y > g.H - 8) { q.y = g.H - 8; stick(q); }
  }
  anim.parts = anim.parts.filter(q => !q.dead && (!q.stuck || q.age < 0.05));
  void pxPerM;
}
function stick(q) {
  q.stuck = true;
  dctx.strokeStyle = colorOf(q); dctx.fillStyle = colorOf(q); dctx.lineWidth = q.w;
  if (q.prev && q.prev.stuck) { dctx.beginPath(); dctx.moveTo(q.prev.x, q.prev.y); dctx.lineTo(q.x, q.y); dctx.stroke(); }
  else if (q.prev) { dctx.beginPath(); dctx.moveTo(q.prev.x, q.prev.y); dctx.lineTo(q.x, q.y); dctx.stroke(); }
  if (q.dot || !q.prev) { dctx.beginPath(); dctx.arc(q.x, q.y, Math.max(1, q.dot || 1), 0, 7); dctx.fill(); }
}
