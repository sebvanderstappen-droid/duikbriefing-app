// Member list: view, search, add/edit, CSV import.
import { el, leeg, voegToe, melding, bevestig, nieuwId, download, normaliseerNaam, datumNL, vandaag } from './ui.js';
import * as opslag from './opslag.js';
import { importeerLeden, sjabloonCSV } from './csv.js';
import { maakFormulier } from './formulier.js';
import { brevetKort, heeftNitroxBrevet } from './regels.js';

const JA_NEE_VELDEN = ['nitrox', 'volwassen', 'mag60', 'ai'];

// Member object -> form values
export function lidNaarWaarden(lid) {
  const w = { ...lid };
  for (const v of JA_NEE_VELDEN) {
    w[v] = lid[v] === true ? 'ja' : lid[v] === false ? 'nee' : '';
  }
  // Old data: brevet "AI" -> choose 3*D or 4*D with the AI checkbox already on
  if (lid.brevet === 'AI') { w.brevet = ''; w.ai = 'ja'; }
  // Old data: "nitrox: ja" -> extra brevet "nitrox (niveau niet gekend)"
  if (!Array.isArray(lid.extraBrevetten)) w.extraBrevetten = lid.nitrox === true ? ['nitrox'] : [];
  return w;
}

// Form values -> member fields (only the fields that are remembered with the member)
export function waardenNaarLid(waarden, velden) {
  const lid = {};
  for (const v of velden) {
    if (!(v in waarden)) continue;
    if (JA_NEE_VELDEN.includes(v)) lid[v] = waarden[v] === 'ja' ? true : waarden[v] === 'nee' ? false : null;
    else lid[v] = waarden[v];
  }
  return lid;
}

export function bewaarVelden(config) {
  return config.vragen.groepen.flatMap((g) => g.vragen).filter((v) => v.bewaarBijLid).map((v) => v.id);
}

export async function alleLeden() {
  const leden = await opslag.alle('leden');
  return leden.sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
}

export function zoekLid(leden, naam) {
  const n = normaliseerNaam(naam);
  return leden.find((l) => normaliseerNaam(l.naam) === n);
}

function lidRegelTekst(lid, brevetNaam) {
  const delen = [];
  if (lid.kandidaat) delen.push('kandidaat ' + lid.kandidaat);
  if (lid.aantalDuiken !== null && lid.aantalDuiken !== undefined) delen.push(lid.aantalDuiken + ' duiken');
  const extra = Array.isArray(lid.extraBrevetten) ? lid.extraBrevetten.filter((c) => c !== 'nitrox') : [];
  if (heeftNitroxBrevet(lid) && !extra.some((c) => ['BND', 'GND', 'NI'].includes(c))) delen.push('nitrox');
  if (lid.ai && lid.brevet !== 'AI') delen.push(lid.brevet);
  if (lid.brevet === 'AI') delen.push('kies 3*D of 4*D');
  delen.push(...extra);
  if (lid.extraAnder) delen.push(lid.extraAnder);
  if (lid.volwassen === false) delen.push('-18');
  return delen.join(' · ');
}

export async function toonLeden(scherm, app) {
  const leden = await alleLeden();
  leeg(scherm);

  const zoek = el('input', { type: 'search', placeholder: 'Zoek een lid…', class: 'zoek', 'aria-label': 'Zoek een lid' });
  const lijst = el('ul', { class: 'lijst' });
  const bestand = el('input', { type: 'file', accept: '.csv,text/csv,text/plain', hidden: true });

  function teken() {
    leeg(lijst);
    const z = normaliseerNaam(zoek.value);
    const gefilterd = leden.filter((l) => !z || normaliseerNaam(l.naam).includes(z));
    if (!leden.length) {
      lijst.append(el('li', { class: 'leeg' },
        'Nog geen leden. Laad je ledenlijst in met "CSV inladen", of voeg iemand toe met "+ Nieuw lid".'));
      return;
    }
    if (!gefilterd.length) {
      lijst.append(el('li', { class: 'leeg', text: 'Niemand gevonden met "' + zoek.value + '".' }));
      return;
    }
    for (const lid of gefilterd) {
      lijst.append(el('li', { class: 'kaart' },
        el('button', { class: 'kaart-hoofd', onclick: () => toonLidFormulier(scherm, app, lid) },
          el('span', { class: 'badge' + (lid.brevet ? '' : ' leeg'), text: brevetKort(lid) || '?' }),
          el('span', { class: 'kaart-tekst' },
            el('strong', { text: lid.naam }),
            el('small', { text: lidRegelTekst(lid) })),
        ),
        el('button', { class: 'knop klein', onclick: () => app.ga('inschrijven', { lidId: lid.id }), text: 'Inschrijven' }),
      ));
    }
  }

  zoek.addEventListener('input', teken);
  bestand.addEventListener('change', async () => {
    const f = bestand.files[0];
    bestand.value = '';
    if (f) await importeerBestand(f, app);
  });

  scherm.append(
    el('h2', { text: `Ledenlijst (${leden.length})` }),
    el('div', { class: 'knoppenrij' },
      el('button', { class: 'knop', onclick: () => toonLidFormulier(scherm, app, null), text: '+ Nieuw lid' }),
      el('button', { class: 'knop tweede', onclick: () => bestand.click(), text: 'CSV inladen' }),
    ),
    zoek, lijst, bestand,
    el('p', { class: 'klein-tekst' },
      'Excel: Bestand › Opslaan als › CSV. ',
      el('button', { class: 'link', onclick: () => download('ledenlijst-sjabloon.csv', sjabloonCSV(), 'text/csv;charset=utf-8'), text: 'Download een leeg sjabloon' })),
  );
  teken();
}

async function leesBestandTekst(file) {
  if (file.size > 2 * 1024 * 1024) throw new Error('Dit bestand is groter dan 2 MB. Is het wel een ledenlijst (CSV)?');
  const buffer = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    // Excel on Windows often saves CSV in Windows-1252
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

async function importeerBestand(file, app) {
  let tekst;
  try {
    tekst = await leesBestandTekst(file);
  } catch (e) {
    melding(e.message, 'fout');
    return;
  }
  const codes = app.alleBrevetCodes();
  const { leden: nieuw, fouten, waarschuwingen } = importeerLeden(tekst, codes);
  console.log('[leden] import:', nieuw.length, 'leden,', fouten.length, 'fouten,', waarschuwingen.length, 'waarschuwingen');

  if (!nieuw.length) {
    app.toonRapport('Inladen mislukt', fouten.concat(waarschuwingen), 'fout');
    return;
  }

  const bestaand = await opslag.alle('leden');
  let aantalNieuw = 0;
  let aantalBij = 0;
  const teBewaren = nieuw.map((n) => {
    const oud = zoekLid(bestaand, n.naam);
    if (oud) { aantalBij++; return { ...oud, ...n, id: oud.id }; }
    aantalNieuw++;
    return { id: nieuwId('l'), brevet: '', kandidaat: '', aantalDuiken: null, nitrox: false, volwassen: null, ...n };
  });
  await opslag.bewaarVeel('leden', teBewaren);

  const samenvatting = `${nieuw.length} leden ingeladen: ${aantalNieuw} nieuw, ${aantalBij} bijgewerkt.`;
  if (fouten.length || waarschuwingen.length) {
    app.toonRapport(samenvatting, fouten.concat(waarschuwingen), 'waarschuwing');
  } else {
    melding(samenvatting);
  }
  app.ga('leden');
}

export async function toonLidFormulier(scherm, app, lid) {
  leeg(scherm);
  const velden = bewaarVelden(app.config);
  const groepen = app.config.vragen.groepen
    .map((g) => ({ titel: g.titel, vragen: g.vragen.filter((v) => v.bewaarBijLid)
      // keep "show if" only when the other question is also on the member form
      .map((v) => ({ ...v, toonAls: v.toonAls && velden.includes(v.toonAls.veld) ? v.toonAls : null })) }));
  groepen.unshift({ titel: 'Lid', vragen: [{ id: 'naam', label: 'Naam', type: 'tekst', verplicht: true }] });

  const form = maakFormulier(groepen, lid ? lidNaarWaarden(lid) : {}, app.config.brevetten);

  async function bewaarLid() {
    const problemen = form.controleer();
    if (problemen.length) { melding(problemen[0], 'fout'); return; }
    const w = form.lees();
    const naam = w.naam.replace(/\s+/g, ' ').trim();
    const leden = await opslag.alle('leden');
    const dubbel = zoekLid(leden, naam);
    if (dubbel && (!lid || dubbel.id !== lid.id)) {
      melding(`Er staat al een lid "${dubbel.naam}" in de lijst. Kies een andere naam (bv. met initiaal).`, 'fout');
      return;
    }
    const nieuw = { ...(lid || { id: nieuwId('l') }), ...waardenNaarLid(w, velden), naam };
    await opslag.bewaar('leden', nieuw);
    console.log('[leden] bewaard', nieuw.id);
    melding(`${naam} is bewaard.`);
    app.ga('leden');
  }

  async function verwijderLid() {
    if (!bevestig(`${lid.naam} uit de ledenlijst verwijderen? Inschrijvingen blijven bestaan.`)) return;
    await opslag.verwijder('leden', lid.id);
    melding(`${lid.naam} is verwijderd.`);
    app.ga('leden');
  }

  const keuringWaarschuwing = lid && lid.keuringTot && lid.keuringTot < vandaag()
    ? el('p', { class: 'let-op', text: `Medische keuring verlopen op ${datumNL(lid.keuringTot)}.` }) : null;

  voegToe(scherm,
    el('h2', { text: lid ? lid.naam : 'Nieuw lid' }),
    keuringWaarschuwing,
    form.node,
    el('div', { class: 'knoppenrij vast' },
      el('button', { class: 'knop tweede', onclick: () => app.ga('leden'), text: 'Annuleer' }),
      el('button', { class: 'knop', onclick: bewaarLid, text: 'Bewaar' })),
    lid ? el('button', { class: 'knop gevaar', onclick: verwijderLid, text: 'Lid verwijderen' }) : null,
  );
}
