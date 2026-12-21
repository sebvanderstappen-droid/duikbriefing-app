// Service worker: keeps a copy of the app so it works without internet.
// Strategy: try the network first (so you always get the newest version),
// fall back to the stored copy after a short wait or when offline.
// Raise VERSIE when files are added to the list below.

const VERSIE = 'duikbriefing-v7';
const BESTANDEN = [
  './',
  './index.html',
  './manifest.json',
  './css/app.css',
  './js/app.js',
  './js/locaties.js',
  './js/locatieformaat.js',
  './js/briefing.js',
  './js/briefinginhoud.js',
  './js/pdf.js',
  './js/veiligheid.js',
  './js/pdfinhoud.js',
  './js/backup.js',
  './js/backupformaat.js',
  './lib/pdf-mini.js',
  './config/briefing.json',
  './locaties/_sjabloon.json',
  './js/ui.js',
  './js/opslag.js',
  './js/csv.js',
  './js/formulier.js',
  './js/leden.js',
  './js/inschrijven.js',
  './js/duik.js',
  './js/whatsapp.js',
  './js/whatsapp-scherm.js',
  './js/regels.js',
  './js/ploegen.js',
  './config/vragen.json',
  './config/brevetten.json',
  './config/regels.json',
  './iconen/icoon-192.png',
  './iconen/icoon-512.png',
  './iconen/icoon-512-maskable.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSIE).then((c) => c.addAll(BESTANDEN)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((namen) => Promise.all(namen.filter((n) => n !== VERSIE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

function metTijdslimiet(belofte, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('te traag')), ms);
    belofte.then((r) => { clearTimeout(t); resolve(r); }, (e) => { clearTimeout(t); reject(e); });
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(VERSIE);
    const netwerk = fetch(req).then((antwoord) => {
      if (antwoord.ok) cache.put(req, antwoord.clone());
      return antwoord;
    });
    try {
      return await metTijdslimiet(netwerk, 2500);
    } catch {
      const bewaard = await cache.match(req, { ignoreSearch: true });
      if (bewaard) return bewaard;
      if (req.mode === 'navigate') return cache.match('./index.html');
      return netwerk; // nothing stored: wait for the network after all
    }
  })());
});
