// Registration per person for the chosen dive: pick a member (fields prefilled) or a new person.
import { el, leeg, voegToe, melding, bevestig, nieuwId, normaliseerNaam, datumNL, vandaag } from './ui.js';
import * as opslag from './opslag.js';
import { maakFormulier } from './formulier.js';
import { alleLeden, zoekLid, lidNaarWaarden, waardenNaarLid, bewaarVelden } from './leden.js';
import { duikTitel, deelnemersVan, toonDuiken } from './duik.js';
import { brevetKort, brevetLang } from './regels.js';

// Step 1: which dive? Step 2: who? Step 3: the form.
export async function toonInschrijven(scherm, app, { lidId, inschrijvingId } = {}) {
  const leden = await alleLeden();

  if (inschrijvingId) {
    const ins = await opslag.haal('inschrijvingen', inschrijvingId);
    if (ins) return toonFormulier(scherm, app, { naam: ins.naam, lid: leden.find((l) => l.id === ins.lidId) || null, inschrijving: ins });
  }

  const duik = app.huidigeDuikId ? await opslag.haal('duiken', app.huidigeDuikId) : null;
  if (!duik) return toonDuiken(scherm, app, { kiesVoorInschrijven: true });
  const deelnemers = await deelnemersVan(duik.id);

  // Already registered for this dive? Then open that registration instead of making a second one.
  const bestaande = (lid) => deelnemers.find((d) => d.lidId === lid.id);
  const kiesLid = (lid) => {
    const ins = bestaande(lid);
    if (ins) {
      melding(`${lid.naam} staat al ingeschreven. Je past de inschrijving aan.`);
      return toonFormulier(scherm, app, { naam: lid.naam, lid, inschrijving: ins });
    }
    return toonFormulier(scherm, app, { naam: lid.naam, lid, duik });
  };

  if (lidId) {
    const lid = leden.find((l) => l.id === lidId);
    if (lid) return kiesLid(lid);
  }

  leeg(scherm);
  const zoek = el('input', { type: 'search', class: 'zoek', placeholder: 'Typ een naam…', 'aria-label': 'Naam', autocomplete: 'off' });
  const lijst = el('ul', { class: 'lijst' });

  function teken() {
    leeg(lijst);
    const tekst = zoek.value.replace(/\s+/g, ' ').trim();
    const z = normaliseerNaam(tekst);
    const treffers = leden.filter((l) => !z || normaliseerNaam(l.naam).includes(z)).slice(0, 30);
    for (const lid of treffers) {
      const al = bestaande(lid);
      lijst.append(el('li', { class: 'kaart' + (al ? ' gekozen' : '') },
        el('button', { class: 'kaart-hoofd', onclick: () => kiesLid(lid) },
          el('span', { class: 'badge' + (lid.brevet ? '' : ' leeg'), text: brevetKort(lid) || '?' }),
          el('span', { class: 'kaart-tekst' }, el('strong', { text: lid.naam }),
            al ? el('small', { text: '✔ al ingeschreven' }) : null))));
    }
    if (tekst && !zoekLid(leden, tekst)) {
      lijst.append(el('li', {},
        el('button', { class: 'knop tweede breed', onclick: () => toonFormulier(scherm, app, { naam: tekst, lid: null, duik }),
          text: `+ "${tekst}" inschrijven als nieuwe persoon` })));
    }
    if (!leden.length && !tekst) {
      lijst.append(el('li', { class: 'leeg', text: 'De ledenlijst is nog leeg. Typ een naam om iemand als nieuwe persoon in te schrijven.' }));
    }
  }
  zoek.addEventListener('input', teken);

  voegToe(scherm,
    el('h2', { text: 'Inschrijven' }),
    el('p', { class: 'duik-kop' }, el('span', { text: duikTitel(duik) + ' · ' + deelnemers.length + ' ingeschreven' }), ' ',
      el('button', { class: 'link', onclick: () => { app.kiesDuik(null); app.ga('inschrijven'); }, text: 'andere duik' })),
    zoek, lijst);
  teken();
  zoek.focus();
}

async function toonFormulier(scherm, app, { naam, lid, inschrijving = null, duik = null }) {
  leeg(scherm);
  const velden = bewaarVelden(app.config);
  // Start with what we know of the member; a saved registration wins.
  const startwaarden = { ...(lid ? lidNaarWaarden(lid) : {}), ...(inschrijving ? inschrijving.antwoorden : {}) };
  const form = maakFormulier(app.config.vragen.groepen, startwaarden, app.config.brevetten);
  const duikId = inschrijving ? inschrijving.duikId : duik ? duik.id : null;

  const toevoegen = el('input', { type: 'checkbox', id: 'ook-lid', checked: true });
  const toevoegBlok = lid ? null : el('div', { class: 'veld vinkje' }, toevoegen,
    el('label', { for: 'ook-lid', text: `${naam} ook toevoegen aan de ledenlijst` }));

  async function bewaarInschrijving() {
    const problemen = form.controleer();
    if (problemen.length) { melding(problemen[0], 'fout'); return; }
    const antwoorden = form.lees();
    let lidId = lid ? lid.id : inschrijving ? inschrijving.lidId : null;

    // Remember the member fields for next time
    const lidVelden = waardenNaarLid(antwoorden, velden);
    if (lid) {
      await opslag.bewaar('leden', { ...lid, ...lidVelden });
    } else if (toevoegen.checked) {
      const bestaand = zoekLid(await opslag.alle('leden'), naam);
      const nieuwLid = { ...(bestaand || { id: nieuwId('l'), naam }), ...lidVelden };
      await opslag.bewaar('leden', nieuwLid);
      lidId = nieuwLid.id;
    }

    const ins = {
      ...(inschrijving || {}),
      id: inschrijving ? inschrijving.id : nieuwId('i'),
      lidId,
      naam,
      duikId,
      ingeschrevenOp: inschrijving ? inschrijving.ingeschrevenOp : new Date().toISOString(),
      antwoorden,
      onvolledig: false,
    };
    await opslag.bewaar('inschrijvingen', ins);
    console.log('[inschrijven] bewaard', ins.id, 'duik', duikId, lidId ? '(lid ' + lidId + ')' : '(geen lid)');
    melding(`${naam} is ingeschreven.`);
    app.ga(inschrijving ? 'duik' : 'inschrijven');
  }

  async function uitschrijven() {
    if (!bevestig(`${naam} uitschrijven voor deze duik?`)) return;
    await opslag.verwijder('inschrijvingen', inschrijving.id);
    melding(`${naam} is uitgeschreven.`);
    app.ga('duik');
  }

  voegToe(scherm,
    el('h2', { text: naam }),
    inschrijving && inschrijving.onvolledig
      ? el('p', { class: 'let-op', text: 'Ingeschreven via WhatsApp. Vul de vragen voor deze duik aan en tik op Bewaar.' }) : null,
    lid && !(inschrijving && inschrijving.onvolledig)
      ? el('p', { class: 'klein-tekst', text: 'Gegevens uit de ledenlijst staan al ingevuld. Vul enkel aan wat voor deze duik nodig is.' }) : null,
    inschrijving ? null : toevoegBlok,
    form.node,
    el('div', { class: 'knoppenrij vast' },
      el('button', { class: 'knop tweede', onclick: () => app.ga(inschrijving ? 'duik' : 'inschrijven'), text: 'Annuleer' }),
      el('button', { class: 'knop', onclick: bewaarInschrijving, text: inschrijving ? 'Bewaar' : 'Inschrijven' })),
    inschrijving ? el('button', { class: 'knop gevaar', onclick: uitschrijven, text: 'Uitschrijven' }) : null,
  );
  window.scrollTo(0, 0);
}

// Notices for the dive leader. Advice only: the dive leader decides.
function aandachtspunten(ins) {
  const a = ins.antwoorden || {};
  const punten = [];
  if (ins.onvolledig) punten.push('via WhatsApp: nog aanvullen');
  if (a.keuringTot && a.keuringTot < vandaag()) punten.push(`keuring verlopen (${datumNL(a.keuringTot)})`);
  if (!a.keuringTot) punten.push('keuringsdatum ontbreekt');
  if (a.lidkaartOk === 'nee') punten.push('lidkaart/verzekering niet in orde');
  return punten;
}

// One participant in the list of a dive
export function deelnemerKaart(ins, app) {
  const a = ins.antwoorden || {};
  const mengsel = a.mengsel && !/^(lucht|air)$/i.test(a.mengsel.trim()) ? a.mengsel : '';
  const info = [brevetLang(a), a.kandidaat ? 'kand. ' + a.kandidaat : '', a.soortDuik === 'Opleidingsduik' ? 'opleiding' + (a.proef ? ': ' + a.proef : '') : '',
    a.diepte ? a.diepte + ' m' : '', mengsel].filter(Boolean).join(' · ');
  const punten = aandachtspunten(ins);
  return el('li', { class: 'kaart' },
    el('button', { class: 'kaart-hoofd', onclick: () => app.ga('inschrijven', { inschrijvingId: ins.id }) },
      el('span', { class: 'badge' + (a.brevet ? '' : ' leeg'), text: brevetKort(a) || '?' }),
      el('span', { class: 'kaart-tekst' },
        el('strong', { text: ins.naam + (ins.lidId ? '' : '  (geen lid)') }),
        info ? el('small', { text: info }) : null,
        punten.length ? el('small', { class: 'let-op', text: '⚠ ' + punten.join(', ') }) : null)));
}
