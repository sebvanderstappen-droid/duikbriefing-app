// Dives: list, create/edit, and the dive page with its participants.
import { el, leeg, voegToe, melding, bevestig, nieuwId, datumNL, vandaag } from './ui.js';
import * as opslag from './opslag.js';
import { alleLeden } from './leden.js';
import { deelnemerKaart } from './inschrijven.js';
import { ploegenSamenvatting } from './ploegen.js';
import { alleLocaties } from './locaties.js';
import { deelDuikPdf } from './pdf.js';
import { veiligheidsOverzicht } from './briefinginhoud.js';
import { laadCfg as laadBriefingCfg } from './briefing.js';
import { backupBlok } from './backup.js';
import { ontbrekendNoodplan } from './locatieformaat.js';

const DAGEN = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];

export function duikTitel(duik) {
  const d = new Date(duik.datum + 'T00:00');
  const dag = isNaN(d) ? '' : DAGEN[d.getDay()] + ' ';
  return `${dag}${datumNL(duik.datum)}${duik.uur ? ' ' + duik.uur : ''}${duik.locatie ? ' · ' + duik.locatie : ''}`;
}

export async function deelnemersVan(duikId) {
  return (await opslag.alle('inschrijvingen'))
    .filter((i) => i.duikId === duikId)
    .sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
}

async function alleDuiken() {
  const duiken = await opslag.alle('duiken');
  const nu = vandaag();
  // Coming dives first (soonest on top), then past dives (most recent on top)
  const komend = duiken.filter((d) => d.datum >= nu).sort((a, b) => (a.datum + a.uur).localeCompare(b.datum + b.uur));
  const voorbij = duiken.filter((d) => d.datum < nu).sort((a, b) => (b.datum + b.uur).localeCompare(a.datum + a.uur));
  return { komend, voorbij };
}

export async function toonDuiken(scherm, app, { kiesVoorInschrijven = false } = {}) {
  const { komend, voorbij } = await alleDuiken();
  const inschrijvingen = await opslag.alle('inschrijvingen');
  const aantal = (id) => inschrijvingen.filter((i) => i.duikId === id).length;
  leeg(scherm);

  const kaart = (duik) => el('li', { class: 'kaart' + (duik.id === app.huidigeDuikId ? ' gekozen' : '') },
    el('button', {
      class: 'kaart-hoofd',
      onclick: () => {
        app.kiesDuik(duik.id);
        app.ga(kiesVoorInschrijven ? 'inschrijven' : 'duik');
      },
    },
    el('span', { class: 'badge', text: String(aantal(duik.id)) }),
    el('span', { class: 'kaart-tekst' },
      el('strong', { text: duikTitel(duik) }),
      el('small', { text: aantal(duik.id) === 1 ? '1 deelnemer' : aantal(duik.id) + ' deelnemers' }))));

  voegToe(scherm,
    el('h2', { text: kiesVoorInschrijven ? 'Voor welke duik?' : 'Duiken' }),
    el('div', { class: 'knoppenrij' },
      el('button', { class: 'knop', onclick: () => toonDuikFormulier(scherm, app, null), text: '+ Nieuwe duik' })),
    !komend.length && !voorbij.length ? el('p', { class: 'leeg', text: 'Nog geen duiken. Maak er een aan met "+ Nieuwe duik".' }) : null,
    komend.length ? el('ul', { class: 'lijst' }, komend.map(kaart)) : null,
    voorbij.length ? el('details', {}, el('summary', { text: `Voorbije duiken (${voorbij.length})` }),
      el('ul', { class: 'lijst' }, voorbij.map(kaart))) : null,
  );

  const los = inschrijvingen.filter((i) => !i.duikId);
  if (los.length) {
    scherm.append(el('p', { class: 'klein-tekst' },
      `${los.length} inschrijving(en) van vóór deze versie horen nog bij geen duik. Open een duik om ze te koppelen.`));
  }
  if (!kiesVoorInschrijven) scherm.append(backupBlok(app));
}

function lidKeuze(id, leden, waarde, leegTekst) {
  const s = el('select', { id },
    el('option', { value: '', text: leegTekst }),
    leden.map((l) => el('option', { value: l.id, text: l.naam + (l.brevet ? ` (${l.brevet})` : '') })));
  s.value = waarde || '';
  return s;
}

export async function toonDuikFormulier(scherm, app, duik) {
  const [leden, locaties] = await Promise.all([alleLeden(), alleLocaties()]);
  leeg(scherm);
  const datum = el('input', { id: 'd-datum', type: 'date' });
  datum.value = duik ? duik.datum : vandaag();
  const uur = el('input', { id: 'd-uur', type: 'time' });
  uur.value = duik ? duik.uur : '';
  // A location from the list (with emergency plan), or just a name
  const locatieKeuze = el('select', { id: 'd-locatie' },
    el('option', { value: '', text: locaties.length ? '(kies een locatie)' : '(nog geen locaties: zie Locaties)' }),
    locaties.map((l) => el('option', { value: l.id, text: l.naam })),
    el('option', { value: '__tekst__', text: 'Andere (enkel naam, zonder noodplan)' }));
  const locatie = el('input', { id: 'd-locatie-tekst', type: 'text', maxlength: 100, autocomplete: 'off', placeholder: 'Naam van de duikplaats' });
  locatie.value = duik && !duik.locatieId ? duik.locatie || '' : '';
  locatieKeuze.value = duik && duik.locatieId && locaties.some((l) => l.id === duik.locatieId) ? duik.locatieId
    : duik && duik.locatie ? '__tekst__' : '';
  const tekstBlok = el('div', { class: 'veld' }, locatie);
  const werkLocatieBij = () => { tekstBlok.hidden = locatieKeuze.value !== '__tekst__'; };
  locatieKeuze.addEventListener('change', werkLocatieBij);
  werkLocatieBij();

  const boot = el('input', { type: 'checkbox', id: 'd-boot' });
  boot.checked = !!(duik && duik.boot);
  const schipper = el('input', { id: 'd-schipper', type: 'text', maxlength: 100 });
  schipper.value = duik ? duik.schipper || '' : '';
  const schipperBlok = el('div', {});
  const werkBootBij = () => { schipperBlok.hidden = !boot.checked; };
  boot.addEventListener('change', werkBootBij);
  const helpers = el('input', { id: 'd-helpers', type: 'text', maxlength: 200 });
  helpers.value = duik ? duik.helpers || '' : '';
  const leider = lidKeuze('d-leider', leden, duik && duik.duikleider, '(nog niet gekozen)');
  const adv = lidKeuze('d-adv', leden, duik && duik.adv, '(nog niet gekozen)');
  const opmerking = el('textarea', { id: 'd-opm', rows: 3, maxlength: 500 });
  opmerking.value = duik ? duik.opmerking || '' : '';

  const veld = (id, label, invoer, hulp) => el('div', { class: 'veld' },
    el('label', { for: id, class: 'veld-label', text: label }), invoer, hulp ? el('div', { class: 'hulp', text: hulp }) : null);

  async function bewaar() {
    if (!datum.value) { melding('Kies een datum voor de duik.', 'fout'); return; }
    const gekozenLocatie = locaties.find((l) => l.id === locatieKeuze.value) || null;
    const nieuw = {
      ...(duik || { id: nieuwId('d') }),
      datum: datum.value,
      uur: uur.value,
      locatieId: gekozenLocatie ? gekozenLocatie.id : null,
      locatie: gekozenLocatie ? gekozenLocatie.naam : locatieKeuze.value === '__tekst__' ? locatie.value.replace(/\s+/g, ' ').trim() : '',
      boot: boot.checked,
      schipper: boot.checked ? schipper.value.trim() : '',
      helpers: helpers.value.trim(),
      duikleider: leider.value || null,
      adv: adv.value || null,
      opmerking: opmerking.value.trim(),
    };
    await opslag.bewaar('duiken', nieuw);
    console.log('[duik] bewaard', nieuw.id);
    app.kiesDuik(nieuw.id);
    melding('Duik bewaard.');
    app.ga('duik');
  }

  async function verwijder() {
    const deelnemers = await deelnemersVan(duik.id);
    const tekst = deelnemers.length
      ? `Deze duik en de ${deelnemers.length} inschrijving(en) ervan verwijderen? Dit kan je niet ongedaan maken.`
      : 'Deze duik verwijderen?';
    if (!bevestig(tekst)) return;
    for (const d of deelnemers) await opslag.verwijder('inschrijvingen', d.id);
    await opslag.verwijder('duiken', duik.id);
    app.kiesDuik(null);
    melding('Duik verwijderd.');
    app.ga('duiken');
  }

  voegToe(scherm,
    el('h2', { text: duik ? 'Duik wijzigen' : 'Nieuwe duik' }),
    el('fieldset', {}, el('legend', { text: 'Wanneer en waar' }),
      veld('d-datum', 'Datum *', datum),
      veld('d-uur', 'Uur', uur),
      veld('d-locatie', 'Locatie', locatieKeuze, 'Kies een locatie uit de lijst voor het noodplan in de briefing.'),
      tekstBlok,
      el('div', { class: 'veld vinkje' }, boot, el('label', { for: 'd-boot', text: 'Bootduik' })),
      voegToe(schipperBlok, veld('d-schipper', 'Schipper', schipper))),
    el('fieldset', {}, el('legend', { text: 'Verantwoordelijken' }),
      veld('d-leider', 'Duikleider', leider),
      veld('d-adv', 'Algemeen duikverantwoordelijke (ADV)', adv,
        'Infomap 2026 p. 14: duikt er maar één ploeg, dan is de duikleider ook ADV.'),
      veld('d-helpers', 'Oppervlakteveiligheid / helpers', helpers, 'Wie blijft aan de kant? Namen, gescheiden door komma\'s.'),
      !leden.length ? el('p', { class: 'klein-tekst', text: 'De ledenlijst is leeg: laad eerst je leden in om hier iemand te kiezen.' }) : null),
    el('fieldset', {}, el('legend', { text: 'Opmerking' }), veld('d-opm', 'Opmerking', opmerking)),
    el('div', { class: 'knoppenrij vast' },
      el('button', { class: 'knop tweede', onclick: () => app.ga(duik ? 'duik' : 'duiken'), text: 'Annuleer' }),
      el('button', { class: 'knop', onclick: bewaar, text: 'Bewaar' })),
    duik ? el('button', { class: 'knop gevaar', onclick: verwijder, text: 'Duik verwijderen' }) : null,
  );
}

export async function toonDuik(scherm, app) {
  const duik = app.huidigeDuikId ? await opslag.haal('duiken', app.huidigeDuikId) : null;
  if (!duik) return toonDuiken(scherm, app);
  const [leden, deelnemers, alleIns] = await Promise.all([alleLeden(), deelnemersVan(duik.id), opslag.alle('inschrijvingen')]);
  const locatie = duik.locatieId ? await opslag.haal('locaties', duik.locatieId) : null;
  const ontbreekt = locatie ? ontbrekendNoodplan(locatie) : null;
  const veilig = veiligheidsOverzicht(await laadBriefingCfg(), duik, locatie);
  const naamVan = (id) => (leden.find((l) => l.id === id) || {}).naam || '—';
  leeg(scherm);

  const los = alleIns.filter((i) => !i.duikId);
  async function koppelLos() {
    for (const i of los) await opslag.bewaar('inschrijvingen', { ...i, duikId: duik.id });
    melding(`${los.length} inschrijving(en) gekoppeld aan deze duik.`);
    app.ga('duik');
  }

  const aanvullen = deelnemers.filter((d) => d.onvolledig).length;
  const s = ploegenSamenvatting(duik, deelnemers, app.config.regels);
  const ploegTekst = !s.aantal ? 'Nog geen ploegen.'
    : [`${s.aantal} ploeg(en)`, s.fout ? `${s.fout} niet toegelaten` : '', s.waarschuwing ? `${s.waarschuwing} nakijken` : '',
      s.vrij ? `${s.vrij} nog niet ingedeeld` : ''].filter(Boolean).join(' · ');

  voegToe(scherm,
    el('button', { class: 'link terug', onclick: () => app.ga('duiken'), text: '‹ Alle duiken' }),
    el('h2', { text: duikTitel(duik) }),
    el('p', { class: 'klein-tekst' },
      `Duikleider: ${duik.duikleider ? naamVan(duik.duikleider) : '—'} · ADV: ${duik.adv ? naamVan(duik.adv) : '—'}`),
    duik.opmerking ? el('p', { class: 'klein-tekst', text: duik.opmerking }) : null,
    el('div', { class: 'knoppenrij' },
      el('button', { class: 'knop', onclick: () => app.ga('inschrijven'), text: '+ Inschrijven' }),
      el('button', { class: 'knop tweede', onclick: () => app.ga('whatsapp'), text: 'WhatsApp plakken' })),
    el('button', { class: 'knop breed' + (s.fout ? ' gevaar-rand' : ''), onclick: () => app.ga('ploegen'), text: 'Ploegen maken' }),
    el('p', { class: 'klein-tekst ploeg-stand' + (s.fout ? ' fout' : ''), text: ploegTekst }),
    el('div', { class: 'knoppenrij' },
      el('button', { class: 'knop', onclick: () => app.ga('briefing'), text: 'Briefing' }),
      el('button', { class: 'knop gevaar-vol', onclick: () => app.ga('noodplan'), text: 'Noodplan' })),
    el('button', { class: 'knop breed' + (veilig.aantalOk < veilig.totaal ? ' tweede' : ''), onclick: () => app.ga('veiligheid'),
      text: `✅ Veiligheid aan de kant (${veilig.aantalOk}/${veilig.totaal})` }),
    el('button', { class: 'knop tweede breed', onclick: () => deelDuikPdf(app), text: '📄 PDF delen (ploegen, briefing, noodplan)' }),
    !locatie ? el('p', { class: 'let-op', text: duik.locatieId ? 'De locatie van deze duik bestaat niet meer: kies een andere via "Duikgegevens wijzigen".'
      : 'Geen locatie met noodplan gekozen. Kies er een via "Duikgegevens wijzigen".' })
      : ontbreekt.length ? el('p', { class: 'let-op', text: 'Noodplan onvolledig: ' + ontbreekt.join(', ') }) : null,
    el('button', { class: 'link', onclick: () => toonDuikFormulier(scherm, app, duik), text: 'Duikgegevens wijzigen' }),
    los.length ? el('p', { class: 'let-op' }, `${los.length} oudere inschrijving(en) horen bij geen duik. `,
      el('button', { class: 'link', onclick: koppelLos, text: 'Koppel ze aan deze duik' })) : null,
    el('h3', { text: `Deelnemers (${deelnemers.length})` }),
    aanvullen ? el('p', { class: 'klein-tekst', text: `${aanvullen} via WhatsApp: tik op een naam om de vragen voor deze duik aan te vullen.` }) : null,
    deelnemers.length
      ? el('ul', { class: 'lijst' }, deelnemers.map((d) => deelnemerKaart(d, app)))
      : el('p', { class: 'leeg', text: 'Nog geen deelnemers. Schrijf iemand in of plak de WhatsApp-lijst.' }),
  );
}
