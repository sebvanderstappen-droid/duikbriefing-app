// Back-up file format: everything in one JSON file. Pure, tested in tests/backup.test.mjs.
import { valideerLocatie } from './locatieformaat.js';

export const FORMAAT = 'duikbriefing-backup';
export const VERSIE = 1;
export const STORES = ['leden', 'inschrijvingen', 'duiken', 'locaties'];
const LABEL = { leden: 'leden', inschrijvingen: 'inschrijvingen', duiken: 'duiken', locaties: 'locaties' };

export function maakBackup(data, gemaakt = new Date().toISOString()) {
  const uit = { formaat: FORMAAT, versie: VERSIE, gemaakt, data: {} };
  for (const s of STORES) uit.data[s] = data[s] || [];
  return uit;
}

export function bestandsnaamBackup(gemaakt) {
  return `duikbriefing-backup-${String(gemaakt).slice(0, 10)}.json`;
}

// Checks a back-up. Returns { data, telling, fouten, waarschuwingen }; data is null when it cannot be used.
export function controleerBackup(tekst) {
  const fouten = [];
  const waarschuwingen = [];
  let obj;
  try {
    obj = JSON.parse(String(tekst).replace(/^\uFEFF/, ''));
  } catch (e) {
    return { data: null, telling: {}, fouten: ['Dit bestand is geen geldige JSON. Is het een back-up van Duikbriefing?'], waarschuwingen };
  }
  if (!obj || obj.formaat !== FORMAAT) {
    const extra = obj && obj.formaat === 'duikbriefing-locatie' ? ' Dit is een locatiebestand: importeer het bij Locaties.' : '';
    return { data: null, telling: {}, fouten: ['Dit is geen back-up van Duikbriefing.' + extra], waarschuwingen };
  }
  if (Number(obj.versie) > VERSIE) {
    return { data: null, telling: {}, fouten: [`Deze back-up komt van een nieuwere versie van de app (versie ${obj.versie}). Werk de app eerst bij.`], waarschuwingen };
  }
  const data = {};
  const telling = {};
  for (const s of STORES) {
    const lijst = obj.data && obj.data[s];
    if (lijst === undefined) { data[s] = []; waarschuwingen.push(`Geen ${LABEL[s]} in de back-up.`); continue; }
    if (!Array.isArray(lijst)) { fouten.push(`"${s}" in de back-up is geen lijst.`); continue; }
    const goed = [];
    const ids = new Set();
    lijst.forEach((r, i) => {
      if (!r || typeof r !== 'object' || Array.isArray(r) || typeof r.id !== 'string' || !r.id || r.id.length > 100) {
        waarschuwingen.push(`${LABEL[s]}: item ${i + 1} is ongeldig en wordt overgeslagen.`);
        return;
      }
      if (ids.has(r.id)) { waarschuwingen.push(`${LABEL[s]}: "${r.id}" staat er dubbel in; de eerste wordt bewaard.`); return; }
      if (s === 'locaties') {
        const v = valideerLocatie(r);
        if (!v.locatie) { waarschuwingen.push(`Locatie ${i + 1}: ${v.fouten[0]}`); return; }
        v.locatie.id = r.id; // keep the id so dives stay linked
        ids.add(r.id);
        goed.push(v.locatie);
        return;
      }
      if ((s === 'leden' || s === 'inschrijvingen') && typeof r.naam !== 'string') {
        waarschuwingen.push(`${LABEL[s]}: item ${i + 1} heeft geen naam en wordt overgeslagen.`);
        return;
      }
      ids.add(r.id);
      goed.push(r);
    });
    data[s] = goed;
    telling[s] = goed.length;
  }
  return { data: fouten.length ? null : data, telling, fouten, waarschuwingen, gemaakt: typeof obj.gemaakt === 'string' ? obj.gemaakt : '' };
}
