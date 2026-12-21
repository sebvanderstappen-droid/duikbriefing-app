// Screen: paste WhatsApp text, check the recognised names, add them to the dive.
import { el, leeg, voegToe, melding, nieuwId, normaliseerNaam } from './ui.js';
import * as opslag from './opslag.js';
import { alleLeden, lidNaarWaarden, bewaarVelden } from './leden.js';
import { duikTitel, deelnemersVan } from './duik.js';
import { herkenWhatsApp } from './whatsapp.js';

const NIET = '';
const NIEUW = '__nieuw__';

export async function toonWhatsApp(scherm, app) {
  const duik = app.huidigeDuikId ? await opslag.haal('duiken', app.huidigeDuikId) : null;
  if (!duik) { app.ga('duiken'); return; }
  leeg(scherm);

  const vak = el('textarea', { id: 'wa-tekst', rows: 8, class: 'plakvak', placeholder: 'Plak hier de berichten of de lijst uit de WhatsApp-groep…', maxlength: 50000 });
  const resultaat = el('div', { class: 'wa-resultaat' });

  async function plakKlembord() {
    try {
      vak.value = await navigator.clipboard.readText();
      herken();
    } catch {
      melding('Plakken lukt niet automatisch. Houd je vinger in het vak en kies "Plakken".', 'fout');
      vak.focus();
    }
  }

  async function herken() {
    if (!vak.value.trim()) { melding('Plak eerst de WhatsApp-tekst in het vak.', 'fout'); return; }
    const leden = await alleLeden();
    const deelnemers = await deelnemersVan(duik.id);
    const r = herkenWhatsApp(vak.value, leden);
    console.log('[whatsapp]', r.regels.length, 'regels,', r.meldingen.length, 'meldingen');
    toonResultaat(resultaat, app, duik, r, leden, deelnemers);
  }

  voegToe(scherm,
    el('button', { class: 'link terug', onclick: () => app.ga('duik'), text: '‹ Terug naar de duik' }),
    el('h2', { text: 'WhatsApp plakken' }),
    el('p', { class: 'duik-kop', text: duikTitel(duik) }),
    el('p', { class: 'klein-tekst', text: 'In WhatsApp: houd een bericht ingedrukt, selecteer de berichten, tik op Kopiëren. Of kopieer de lijst die in de groep rondgaat.' }),
    vak,
    el('div', { class: 'knoppenrij' },
      navigator.clipboard && navigator.clipboard.readText
        ? el('button', { class: 'knop tweede', onclick: plakKlembord, text: 'Plakken' }) : null,
      el('button', { class: 'knop', onclick: herken, text: 'Herken namen' })),
    resultaat,
  );
}

function lidOpties(leden, eerst = []) {
  const voorkeur = eerst.map((id) => leden.find((l) => l.id === id)).filter(Boolean);
  const rest = leden.filter((l) => !eerst.includes(l.id));
  const opt = (l) => el('option', { value: l.id, text: l.naam + (l.brevet ? ` (${l.brevet})` : '') });
  return [
    voorkeur.length ? el('optgroup', { label: 'Bedoel je…' }, voorkeur.map(opt)) : null,
    el('optgroup', { label: 'Alle leden' }, rest.map(opt)),
  ];
}

function toonResultaat(doel, app, duik, r, leden, deelnemers) {
  leeg(doel);
  const naamVan = (id) => (leden.find((l) => l.id === id) || {}).naam || '';
  const alIngeschreven = (id) => deelnemers.find((d) => d.lidId === id);
  const keuzes = []; // { regel, lees: () => ({ actie, lidId, bijnaam }) }

  const zichtbaar = r.regels.filter((x) => x.status !== 'genegeerd');
  const genegeerd = r.regels.filter((x) => x.status === 'genegeerd');
  const ul = el('ul', { class: 'lijst wa-lijst' });

  for (const regel of zichtbaar) {
    const bron = el('small', { class: 'bron', text: '“' + regel.bron + '”' });
    let li;

    if (regel.status === 'afmelding') {
      const ins = regel.lidId ? alIngeschreven(regel.lidId) : null;
      const vink = el('input', { type: 'checkbox', id: 'wa-' + keuzes.length });
      li = el('li', { class: 'wa-regel afmelding' },
        el('strong', { text: '✕ ' + (regel.lidId ? naamVan(regel.lidId) : regel.naam) + ' meldt zich af' }), bron,
        ins ? el('div', { class: 'vinkje' }, vink, el('label', { for: vink.id, text: 'Uitschrijven voor deze duik' })) : null);
      if (ins) keuzes.push({ regel, lees: () => ({ actie: vink.checked ? 'uitschrijven' : 'niets', ins }) });
    } else if (regel.status === 'herkend' && alIngeschreven(regel.lidId)) {
      li = el('li', { class: 'wa-regel al' }, el('strong', { text: '✔ ' + naamVan(regel.lidId) }),
        el('small', { text: 'staat al ingeschreven' }), bron);
    } else {
      const kies = el('select', { 'aria-label': 'Wie is ' + regel.naam + '?' },
        el('option', { value: NIET, text: '— niet toevoegen —' }),
        regel.status === 'onbekend' ? el('option', { value: NIEUW, text: `Nieuwe persoon: ${regel.naam}` }) : null,
        lidOpties(leden, regel.lidId ? [regel.lidId] : regel.kandidaten));
      if (regel.status === 'herkend') kies.value = regel.lidId;

      const onthoud = el('input', { type: 'checkbox', id: 'wa-o-' + keuzes.length, checked: true });
      const onthoudBlok = el('div', { class: 'vinkje klein', hidden: true }, onthoud,
        el('label', { for: onthoud.id, text: `Onthoud "${regel.naam}" als bijnaam` }));
      const werkBij = () => {
        const id = kies.value;
        // Remember the nickname when linking a name that was not recognised directly
        onthoudBlok.hidden = !(id && id !== NIEUW && regel.status !== 'herkend'
          && normaliseerNaam(naamVan(id)) !== normaliseerNaam(regel.naam));
        li.className = 'wa-regel ' + (id ? 'ok' : regel.status);
      };
      kies.addEventListener('change', werkBij);

      const kop = {
        herkend: '✔ Herkend',
        twijfel: `? "${regel.naam}": welk lid?`,
        onbekend: `! "${regel.naam}" staat niet in de ledenlijst`,
      }[regel.status];
      li = el('li', { class: 'wa-regel ' + regel.status },
        el('strong', { text: kop }), bron, kies, onthoudBlok,
        regel.plus ? el('small', { class: 'let-op', text: `+${regel.plus}: wie komt er mee?` }) : null);
      werkBij();
      keuzes.push({
        regel,
        lees: () => ({
          actie: kies.value === NIEUW ? 'nieuw' : kies.value ? 'lid' : 'niets',
          lidId: kies.value && kies.value !== NIEUW ? kies.value : null,
          bijnaam: !onthoudBlok.hidden && onthoud.checked ? regel.naam : null,
        }),
      });
    }
    ul.append(li);
  }

  async function voerUit() {
    const velden = bewaarVelden(app.config);
    const gekozen = new Set(deelnemers.map((d) => d.lidId).filter(Boolean));
    let toegevoegd = 0;
    let uit = 0;
    for (const k of keuzes) {
      const { actie, lidId, bijnaam, ins } = k.lees();
      if (actie === 'uitschrijven') {
        await opslag.verwijder('inschrijvingen', ins.id);
        uit++;
        continue;
      }
      if (actie === 'niets') continue;

      let lid;
      if (actie === 'nieuw') {
        lid = { id: nieuwId('l'), naam: k.regel.naam, brevet: '', kandidaat: '', aantalDuiken: null, nitrox: false, volwassen: null };
        await opslag.bewaar('leden', lid);
      } else {
        lid = leden.find((l) => l.id === lidId);
        if (bijnaam && !(lid.bijnamen || []).includes(bijnaam)) {
          lid = { ...lid, bijnamen: [...(lid.bijnamen || []), bijnaam] };
          await opslag.bewaar('leden', lid);
          console.log('[whatsapp] bijnaam onthouden voor', lid.id);
        }
      }
      if (gekozen.has(lid.id)) continue; // the same member chosen twice
      gekozen.add(lid.id);

      // Copy what we know of the member; the questions for this dive are filled in later.
      const w = lidNaarWaarden(lid);
      const antwoorden = Object.fromEntries(velden.map((v) => [v, w[v] ?? '']));
      await opslag.bewaar('inschrijvingen', {
        id: nieuwId('i'), lidId: lid.id, naam: lid.naam, duikId: duik.id,
        ingeschrevenOp: new Date().toISOString(), antwoorden, bron: 'whatsapp', onvolledig: true,
      });
      toegevoegd++;
    }
    const delen = [];
    if (toegevoegd) delen.push(`${toegevoegd} deelnemer(s) toegevoegd`);
    if (uit) delen.push(`${uit} uitgeschreven`);
    melding(delen.length ? delen.join(', ') + '.' : 'Er werd niets veranderd.');
    app.ga('duik');
  }

  voegToe(doel,
    r.meldingen.length ? el('div', { class: 'let-op blok' }, el('strong', { text: 'Let op' }),
      el('ul', {}, r.meldingen.map((m) => el('li', { text: m })))) : null,
    zichtbaar.length
      ? el('h3', { text: `${zichtbaar.length} naam/namen gevonden` })
      : el('p', { class: 'leeg', text: 'Ik vond geen namen in deze tekst. Staan er namen in, één per regel of na de datum en het uur?' }),
    ul,
    genegeerd.length ? el('details', {}, el('summary', { text: `${genegeerd.length} regel(s) overgeslagen` }),
      el('ul', { class: 'klein-tekst' }, genegeerd.map((g) => el('li', { text: g.bron + (g.reden ? ` (${g.reden})` : '') })))) : null,
    keuzes.length ? el('div', { class: 'knoppenrij vast' },
      el('button', { class: 'knop', onclick: voerUit, text: 'Zet bij de deelnemers' })) : null,
  );
  doel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
