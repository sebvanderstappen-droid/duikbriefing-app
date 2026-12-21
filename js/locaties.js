// Locations: list, import JSON files, edit, edit the general template, export/share.
import { el, leeg, voegToe, melding, bevestig, download } from './ui.js';
import * as opslag from './opslag.js';
import { VELDEN, leesLocatieBestand, valideerLocatie, ontbrekendNoodplan, naarBestand, maakId, leegLocatie } from './locatieformaat.js';

const SJABLOON_ID = '_sjabloon';

export async function alleLocaties() {
  return (await opslag.alle('locaties'))
    .filter((l) => l.id !== SJABLOON_ID)
    .sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
}

// The template stored in the app, or the one shipped with the app
export async function haalSjabloon() {
  const bewaard = await opslag.haal('locaties', SJABLOON_ID);
  if (bewaard) return bewaard;
  try {
    const r = await fetch('locaties/_sjabloon.json');
    const { locaties } = leesLocatieBestand(await r.text());
    if (locaties[0]) return { ...locaties[0], id: SJABLOON_ID };
  } catch (e) {
    console.warn('[locaties] sjabloon niet gevonden', e);
  }
  return { ...leegLocatie(), id: SJABLOON_ID, naam: 'Nieuwe locatie (sjabloon)' };
}

export async function toonLocaties(scherm, app) {
  const locaties = await alleLocaties();
  leeg(scherm);
  const bestand = el('input', { type: 'file', accept: '.json,application/json,text/plain', multiple: true, hidden: true });
  bestand.addEventListener('change', async () => {
    const files = [...bestand.files];
    bestand.value = '';
    if (files.length) await importeer(files, app);
  });

  const kaart = (loc) => {
    const ontbreekt = ontbrekendNoodplan(loc);
    return el('li', { class: 'kaart' },
      el('button', { class: 'kaart-hoofd', onclick: () => toonLocatieFormulier(scherm, app, loc) },
        el('span', { class: 'badge' + (ontbreekt.length ? ' fout-badge' : ''), text: ontbreekt.length ? '!' : '✔' }),
        el('span', { class: 'kaart-tekst' },
          el('strong', { text: loc.naam }),
          el('small', { text: [loc.land, loc.maxDiepte ? `max ${loc.maxDiepte} m` : ''].filter(Boolean).join(' · ') }),
          ontbreekt.length ? el('small', { class: 'let-op', text: 'Noodplan onvolledig: ' + ontbreekt.join(', ') }) : null)));
  };

  voegToe(scherm,
    el('h2', { text: `Locaties (${locaties.length})` }),
    el('div', { class: 'knoppenrij' },
      el('button', { class: 'knop', text: 'Bestand importeren', onclick: () => bestand.click() }),
      el('button', { class: 'knop tweede', text: '+ Nieuwe locatie', onclick: async () => {
        const s = await haalSjabloon();
        toonLocatieFormulier(scherm, app, { ...s, id: null, naam: '' });
      } })),
    locaties.length ? el('ul', { class: 'lijst' }, locaties.map(kaart))
      : el('p', { class: 'leeg', text: 'Nog geen locaties. Importeer een locatiebestand (.json) of maak er een vanuit het sjabloon.' }),
    el('button', { class: 'knop tweede breed', text: 'Algemeen sjabloon aanpassen', onclick: async () => toonLocatieFormulier(scherm, app, await haalSjabloon()) }),
    el('p', { class: 'klein-tekst', text: 'Nieuwe locaties maak je samen met Claude in de chat (zie locaties/LEESMIJ.md) en importeer je hier. Het noodplan toont enkel wat in het locatiebestand staat.' }),
    bestand);
}

async function importeer(files, app) {
  const meldingen = [];
  let aantal = 0;
  for (const f of files) {
    if (f.size > 1024 * 1024) { meldingen.push(`${f.name}: groter dan 1 MB, is dit wel een locatiebestand?`); continue; }
    const r = leesLocatieBestand(await f.text());
    meldingen.push(...r.fouten.map((x) => `${f.name}: ${x}`), ...r.waarschuwingen);
    for (const loc of r.locaties) {
      if (loc.id === 'sjabloon' || loc.id === SJABLOON_ID) loc.id = maakId(loc.naam + '-locatie');
      const bestaand = await opslag.haal('locaties', loc.id);
      if (bestaand && !bevestig(`"${bestaand.naam}" bestaat al. Vervangen door de versie uit ${f.name}?`)) continue;
      await opslag.bewaar('locaties', loc);
      aantal++;
    }
  }
  console.log('[locaties] import:', aantal, 'locaties,', meldingen.length, 'meldingen');
  const titel = aantal ? `${aantal} locatie(s) ingeladen.` : 'Geen locatie ingeladen.';
  if (meldingen.length) app.toonRapport(titel, meldingen, aantal ? 'waarschuwing' : 'fout');
  else melding(titel);
  app.ga('locaties');
}

async function deel(loc) {
  const naam = (loc.id === SJABLOON_ID ? 'sjabloon' : loc.id) + '.json';
  const inhoud = naarBestand(loc.id === SJABLOON_ID ? { ...loc } : loc);
  const file = new File([inhoud], naam, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: loc.naam });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  download(naam, inhoud, 'application/json');
}

// ---- Edit form ----
function contactRij(c, onVerwijder) {
  const veld = (k, label, type = 'text') => {
    const i = el('input', { type, 'aria-label': label, placeholder: label, maxlength: 300, dataset: { k } });
    i.value = c[k] || '';
    return i;
  };
  return el('div', { class: 'contact' },
    veld('naam', 'Naam'), veld('telefoon', 'Telefoon', 'tel'), veld('adres', 'Adres'), veld('opmerking', 'Opmerking / bron'),
    el('button', { class: 'link', text: 'Verwijder', onclick: onVerwijder }));
}

export async function toonLocatieFormulier(scherm, app, loc) {
  const isSjabloon = loc.id === SJABLOON_ID;
  leeg(scherm);
  const lezers = {};
  const blokken = VELDEN.map((v) => {
    const id = 'loc-' + v.id;
    let invoer;
    if (v.type === 'tekstvak' || v.type === 'lijst') {
      invoer = el('textarea', { id, rows: v.type === 'lijst' ? 4 : 3, maxlength: 4000 });
      invoer.value = v.type === 'lijst' ? (loc[v.id] || []).join('\n') : loc[v.id] || '';
      lezers[v.id] = () => (v.type === 'lijst' ? invoer.value.split('\n') : invoer.value);
    } else if (v.type === 'contacten') {
      const doos = el('div', { class: 'contacten' });
      const voegRijToe = (c) => {
        const rij = contactRij(c, () => rij.remove());
        doos.append(rij);
      };
      (loc[v.id] || []).forEach(voegRijToe);
      invoer = el('div', {}, doos, el('button', { class: 'knop klein tweede', text: '+ Toevoegen', onclick: () => voegRijToe({}) }));
      lezers[v.id] = () => [...doos.querySelectorAll('.contact')].map((rij) =>
        Object.fromEntries([...rij.querySelectorAll('input')].map((i) => [i.dataset.k, i.value])));
    } else {
      invoer = el('input', { id, type: v.type === 'getal' ? 'number' : v.type === 'datum' ? 'date' : 'text', maxlength: 200 });
      if (v.type === 'getal') invoer.setAttribute('inputmode', 'numeric');
      invoer.value = loc[v.id] ?? '';
      lezers[v.id] = () => (v.type === 'getal' && invoer.value === '' ? null : invoer.value);
    }
    return el('div', { class: 'veld' + (v.noodplan ? ' noodplan-veld' : '') },
      el('label', { for: id, class: 'veld-label', text: v.label + (v.verplicht ? ' *' : '') + (v.noodplan ? ' (noodplan)' : '') }),
      invoer, v.hulp ? el('div', { class: 'hulp', text: v.hulp }) : null);
  });

  function lees() {
    const ruw = { formaat: 'duikbriefing-locatie', versie: 1 };
    for (const [k, f] of Object.entries(lezers)) ruw[k] = f();
    return ruw;
  }

  async function bewaar() {
    const ruw = lees();
    if (isSjabloon && !ruw.naam) ruw.naam = 'Nieuwe locatie (sjabloon)';
    const { locatie, fouten, waarschuwingen } = valideerLocatie(ruw);
    if (!locatie) { melding(fouten[0], 'fout'); return; }
    if (isSjabloon) locatie.id = SJABLOON_ID;
    else if (loc.id) locatie.id = loc.id; // keep the id so dives stay linked
    else if (await opslag.haal('locaties', locatie.id)) {
      melding(`Er bestaat al een locatie met de naam "${locatie.naam}". Kies een andere naam.`, 'fout');
      return;
    }
    await opslag.bewaar('locaties', locatie);
    console.log('[locaties] bewaard', locatie.id);
    const andere = waarschuwingen.filter((w) => !/noodplan onvolledig/.test(w));
    if (andere.length) app.toonRapport('Bewaard, maar kijk dit na', andere, 'waarschuwing');
    else melding(isSjabloon ? 'Sjabloon bewaard.' : `${locatie.naam} is bewaard.`);
    app.ga('locaties');
  }

  async function verwijder() {
    const duiken = (await opslag.alle('duiken')).filter((d) => d.locatieId === loc.id);
    const extra = duiken.length ? ` ${duiken.length} duik(en) gebruiken deze locatie; daar valt het noodplan dan weg.` : '';
    if (!bevestig(`${loc.naam} verwijderen?${extra}`)) return;
    await opslag.verwijder('locaties', loc.id);
    melding(`${loc.naam} is verwijderd.`);
    app.ga('locaties');
  }

  voegToe(scherm,
    el('button', { class: 'link terug', onclick: () => app.ga('locaties'), text: '‹ Alle locaties' }),
    el('h2', { text: isSjabloon ? 'Algemeen sjabloon' : loc.id ? loc.naam : 'Nieuwe locatie' }),
    isSjabloon ? el('p', { class: 'klein-tekst', text: 'Een nieuwe locatie in de app start met deze gegevens. Geïmporteerde bestanden gebruiken het sjabloon niet.' }) : null,
    el('div', { class: 'formulier' }, blokken),
    el('div', { class: 'knoppenrij vast' },
      el('button', { class: 'knop tweede', onclick: () => app.ga('locaties'), text: 'Annuleer' }),
      el('button', { class: 'knop', onclick: bewaar, text: 'Bewaar' })),
    loc.id ? el('button', { class: 'knop tweede breed marge', text: 'Delen / exporteren als bestand', onclick: () => deel(loc) }) : null,
    loc.id && !isSjabloon ? el('button', { class: 'knop gevaar', onclick: verwijder, text: 'Locatie verwijderen' }) : null,
    isSjabloon ? el('button', { class: 'knop gevaar', text: 'Sjabloon terugzetten naar origineel', onclick: async () => {
      if (!bevestig('Je aanpassingen aan het sjabloon wissen?')) return;
      await opslag.verwijder('locaties', SJABLOON_ID);
      melding('Sjabloon teruggezet.');
      app.ga('locaties');
    } }) : null);
  window.scrollTo(0, 0);
}
