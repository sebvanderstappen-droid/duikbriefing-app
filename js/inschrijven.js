// Registration per person: pick a member (fields prefilled) or a new person.
import { el, leeg, voegToe, melding, bevestig, nieuwId, normaliseerNaam, datumNL, vandaag } from './ui.js';
import * as opslag from './opslag.js';
import { maakFormulier } from './formulier.js';
import { alleLeden, zoekLid, lidNaarWaarden, waardenNaarLid, bewaarVelden } from './leden.js';

// Step 1: who? Step 2: the form.
export async function toonInschrijven(scherm, app, { lidId, inschrijvingId } = {}) {
  const leden = await alleLeden();

  if (inschrijvingId) {
    const ins = await opslag.haal('inschrijvingen', inschrijvingId);
    if (ins) return toonFormulier(scherm, app, { naam: ins.naam, lid: leden.find((l) => l.id === ins.lidId) || null, inschrijving: ins });
  }
  if (lidId) {
    const lid = leden.find((l) => l.id === lidId);
    if (lid) return toonFormulier(scherm, app, { naam: lid.naam, lid });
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
      lijst.append(el('li', { class: 'kaart' },
        el('button', { class: 'kaart-hoofd', onclick: () => toonFormulier(scherm, app, { naam: lid.naam, lid }) },
          el('span', { class: 'badge' + (lid.brevet ? '' : ' leeg'), text: lid.brevet || '?' }),
          el('span', { class: 'kaart-tekst' }, el('strong', { text: lid.naam })))));
    }
    if (tekst && !zoekLid(leden, tekst)) {
      lijst.append(el('li', {},
        el('button', { class: 'knop tweede breed', onclick: () => toonFormulier(scherm, app, { naam: tekst, lid: null }),
          text: `+ "${tekst}" inschrijven als nieuwe persoon` })));
    }
    if (!leden.length && !tekst) {
      lijst.append(el('li', { class: 'leeg', text: 'De ledenlijst is nog leeg. Typ een naam om iemand als nieuwe persoon in te schrijven.' }));
    }
  }
  zoek.addEventListener('input', teken);

  scherm.append(el('h2', { text: 'Inschrijven' }), el('p', { text: 'Wie schrijft in? Kies een lid of typ een nieuwe naam.' }), zoek, lijst);
  teken();
  zoek.focus();
}

async function toonFormulier(scherm, app, { naam, lid, inschrijving = null }) {
  leeg(scherm);
  const velden = bewaarVelden(app.config);
  // Start with what we know of the member; a saved registration wins.
  const startwaarden = { ...(lid ? lidNaarWaarden(lid) : {}), ...(inschrijving ? inschrijving.antwoorden : {}) };
  const form = maakFormulier(app.config.vragen.groepen, startwaarden, app.config.brevetten);

  const toevoegen = el('input', { type: 'checkbox', id: 'ook-lid', checked: true });
  const toevoegBlok = lid ? null : el('div', { class: 'veld vinkje' }, toevoegen,
    el('label', { for: 'ook-lid', text: `${naam} ook toevoegen aan de ledenlijst` }));

  async function bewaarInschrijving() {
    const problemen = form.controleer();
    if (problemen.length) { melding(problemen[0], 'fout'); return; }
    const antwoorden = form.lees();
    let lidId = lid ? lid.id : null;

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
      id: inschrijving ? inschrijving.id : nieuwId('i'),
      lidId,
      naam,
      duikId: inschrijving ? inschrijving.duikId : null, // linked to a dive from milestone 2
      ingeschrevenOp: inschrijving ? inschrijving.ingeschrevenOp : new Date().toISOString(),
      antwoorden,
    };
    await opslag.bewaar('inschrijvingen', ins);
    console.log('[inschrijven] bewaard', ins.id, lidId ? '(lid ' + lidId + ')' : '(geen lid)');
    melding(`${naam} is ingeschreven.`);
    app.ga(inschrijving ? 'ingeschreven' : 'inschrijven');
  }

  voegToe(scherm,
    el('h2', { text: naam }),
    lid ? el('p', { class: 'klein-tekst', text: 'Gegevens uit de ledenlijst staan al ingevuld. Vul enkel aan wat voor deze duik nodig is.' }) : null,
    toevoegBlok,
    form.node,
    el('div', { class: 'knoppenrij vast' },
      el('button', { class: 'knop tweede', onclick: () => app.ga(inschrijving ? 'ingeschreven' : 'inschrijven'), text: 'Annuleer' }),
      el('button', { class: 'knop', onclick: bewaarInschrijving, text: inschrijving ? 'Bewaar' : 'Inschrijven' })),
  );
  window.scrollTo(0, 0);
}

// Notices for the dive leader. Advice only: the dive leader decides.
function aandachtspunten(a) {
  const punten = [];
  if (a.keuringTot && a.keuringTot < vandaag()) punten.push(`keuring verlopen (${datumNL(a.keuringTot)})`);
  if (!a.keuringTot) punten.push('keuringsdatum ontbreekt');
  if (a.lidkaartOk === 'nee') punten.push('lidkaart/verzekering niet in orde');
  return punten;
}

export async function toonIngeschreven(scherm, app) {
  const lijst = (await opslag.alle('inschrijvingen')).sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
  leeg(scherm);
  scherm.append(el('h2', { text: `Ingeschreven (${lijst.length})` }));

  if (!lijst.length) {
    scherm.append(el('p', { class: 'leeg', text: 'Nog niemand ingeschreven. Ga naar "Inschrijven".' }));
    return;
  }

  const ul = el('ul', { class: 'lijst' });
  for (const ins of lijst) {
    const a = ins.antwoorden || {};
    const info = [a.brevet, a.kandidaat ? 'kand. ' + a.kandidaat : '', a.soortDuik === 'Opleidingsduik' ? 'opleiding' + (a.proef ? ': ' + a.proef : '') : '',
      a.diepte ? a.diepte + ' m' : '', a.nitrox === 'ja' ? (a.mengsel || 'nitrox') : ''].filter(Boolean).join(' · ');
    const punten = aandachtspunten(a);
    ul.append(el('li', { class: 'kaart' },
      el('button', { class: 'kaart-hoofd', onclick: () => app.ga('inschrijven', { inschrijvingId: ins.id }) },
        el('span', { class: 'badge' + (a.brevet ? '' : ' leeg'), text: a.brevet || '?' }),
        el('span', { class: 'kaart-tekst' },
          el('strong', { text: ins.naam + (ins.lidId ? '' : '  (geen lid)') }),
          el('small', { text: info }),
          punten.length ? el('small', { class: 'let-op', text: '⚠ ' + punten.join(', ') }) : null)),
      el('button', {
        class: 'knop klein gevaar', 'aria-label': 'Verwijder ' + ins.naam, text: '✕',
        onclick: async () => {
          if (!bevestig(`Inschrijving van ${ins.naam} verwijderen?`)) return;
          await opslag.verwijder('inschrijvingen', ins.id);
          melding(`Inschrijving van ${ins.naam} verwijderd.`);
          app.ga('ingeschreven');
        },
      })));
  }
  scherm.append(ul);
}
