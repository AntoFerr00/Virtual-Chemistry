import { $$ } from './ui/util.js';

const modules = {
  bench: () => import('./ui/bench.js'),
  titration: () => import('./ui/titration.js'),
  molecules: () => import('./ui/molecules.js'),
  periodic: () => import('./ui/periodic.js'),
  calc: () => import('./ui/calc.js'),
  fluids: () => import('./ui/fluids.js'),
};
const loaded = {};

async function show(tab) {
  $$('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  $$('.tab-panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + tab));
  const root = document.getElementById('tab-' + tab);
  if (!loaded[tab]) {
    try {
      const mod = await modules[tab]();
      loaded[tab] = mod;
      mod.init(root);
    } catch (err) {
      console.error(err);
      root.innerHTML = `<div class="panel" style="margin:12px"><h3>Errore</h3><pre>${String(err.stack || err)}</pre></div>`;
    }
  }
  loaded[tab]?.onShow?.();
  history.replaceState(null, '', '#' + tab);
}

$$('.tabs button').forEach(b => b.addEventListener('click', () => show(b.dataset.tab)));
const initial = location.hash.slice(1);
show(modules[initial] ? initial : 'bench');
// apertura di una scheda da altri moduli
window.addEventListener('vc:open', e => show(e.detail));
window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (modules[t]) show(t); });
