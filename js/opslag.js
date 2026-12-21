// IndexedDB storage. Everything stays on the device; nothing is sent anywhere.

const DB_NAAM = 'duikbriefing';
const DB_VERSIE = 3;
let dbBelofte = null;

function open() {
  if (dbBelofte) return dbBelofte;
  dbBelofte = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAAM, DB_VERSIE);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('leden')) db.createObjectStore('leden', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('inschrijvingen')) db.createObjectStore('inschrijvingen', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('duiken')) db.createObjectStore('duiken', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('locaties')) db.createObjectStore('locaties', { keyPath: 'id' });
    };
    req.onsuccess = () => {
      // A newer version of the app (other tab) needs the database: let go of it.
      req.result.onversionchange = () => req.result.close();
      resolve(req.result);
    };
    req.onblocked = () => console.warn('[opslag] sluit andere vensters van de app om de opslag bij te werken');
    req.onerror = () => {
      console.error('[opslag] database openen mislukt', req.error);
      reject(req.error);
    };
  });
  return dbBelofte;
}

async function transactie(store, modus, werk) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, modus);
    const os = tx.objectStore(store);
    let resultaat;
    Promise.resolve(werk(os)).then((r) => { resultaat = r; });
    tx.oncomplete = () => resolve(resultaat);
    tx.onerror = () => {
      console.error('[opslag] fout in', store, tx.error);
      reject(tx.error);
    };
  });
}

function verzoek(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function alle(store) {
  return transactie(store, 'readonly', (os) => verzoek(os.getAll()));
}

export function haal(store, id) {
  return transactie(store, 'readonly', (os) => verzoek(os.get(id)));
}

export function bewaar(store, obj) {
  return transactie(store, 'readwrite', (os) => verzoek(os.put(obj)));
}

export function bewaarVeel(store, lijst) {
  return transactie(store, 'readwrite', (os) => Promise.all(lijst.map((o) => verzoek(os.put(o)))));
}

export function verwijder(store, id) {
  return transactie(store, 'readwrite', (os) => verzoek(os.delete(id)));
}

// Ask the browser not to clear our data when the phone runs low on space.
export async function vraagBlijvendeOpslag() {
  if (navigator.storage && navigator.storage.persist) {
    try {
      const ok = await navigator.storage.persist();
      console.log('[opslag] blijvende opslag:', ok ? 'ja' : 'nee');
    } catch (e) { /* not important */ }
  }
}

// Replace the full content of several stores in one transaction (back-up restore).
// If anything fails, nothing is changed.
export async function vervangAlles(inhoud) {
  const db = await open();
  const stores = Object.keys(inhoud);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite');
    for (const s of stores) {
      const os = tx.objectStore(s);
      os.clear();
      for (const obj of inhoud[s]) os.put(obj);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => { console.error('[opslag] terugzetten mislukt', tx.error); reject(tx.error); };
    tx.onabort = () => reject(tx.error || new Error('afgebroken'));
  });
}
