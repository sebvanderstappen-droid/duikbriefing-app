// Small DOM helpers. All text goes in via textContent, never as HTML.

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function leeg(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
  return node;
}

let toastTimer = null;
export function melding(tekst, soort = 'ok') {
  const box = document.getElementById('melding');
  box.textContent = tekst;
  box.className = 'melding zichtbaar ' + soort;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.className = 'melding'; }, soort === 'fout' ? 6000 : 3500);
}

export function bevestig(tekst) {
  return window.confirm(tekst);
}

export function nieuwId(prefix) {
  return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function vandaag() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export function datumNL(iso) {
  if (!iso) return '';
  const [j, m, d] = iso.split('-');
  return d && m && j ? `${d}/${m}/${j}` : iso;
}

export function download(bestandsnaam, inhoud, type) {
  const blob = new Blob([inhoud], { type });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: bestandsnaam });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function normaliseerNaam(naam) {
  return String(naam || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

// Like node.append(), but skips null/false (append would show the word "null").
export function voegToe(node, ...kinderen) {
  node.append(...kinderen.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
  return node;
}
