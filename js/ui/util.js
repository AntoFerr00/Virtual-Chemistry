// Utilità condivise dall'interfaccia
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(c));
  return el;
}

let toastTimer;
export function toast(msg, type = '') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast show ' + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast ' + type; }, 3200);
}

// Formattazione numerica all'italiana
export function fmt(x, digits = 2) {
  if (x == null || !isFinite(x)) return '—';
  return x.toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
export function sci(x, digits = 2) {
  if (x == null || !isFinite(x)) return '—';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 0.01 && a < 1e4) return fmt(x, a < 0.1 ? 4 : a < 10 ? 3 : 2);
  const e = Math.floor(Math.log10(a));
  const m = x / 10 ** e;
  return `${m.toFixed(digits).replace('.', ',')}·10<sup>${e}</sup>`;
}
export const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;

// Rumore gaussiano per simulare le incertezze degli strumenti
export function gauss(sigma) {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function timeStr(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
