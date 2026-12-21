// Briefing screen (prepare + read aloud) and emergency plan screen.
import { el, leeg, voegToe, melding } from './ui.js';
import * as opslag from './opslag.js';
import { deelnemersVan, duikTitel } from './duik.js';
import { alleLeden } from './leden.js';
import { maakBriefing, veiligheidsOverzicht } from './briefinginhoud.js';
import { ontbrekendNoodplan } from './locatieformaat.js';
import { deelDuikPdf } from './pdf.js';

let briefingCfg = null;
export async function laadCfg() {
  if (!briefingCfg) {
    const r = await fetch('config/briefing.json');
    if (!r.ok) throw new Error('Kan config/briefing.json niet laden.');
    briefingCfg = await r.json();
  }
  return briefingCfg;
}

export async function laadAlles(app) {
  const duik = app.huidigeDuikId ? await opslag.haal('duiken', app.huidigeDuikId) : null;
  if (!duik) return null;
  const [cfg, deelnemers, leden, locatie] = await Promise.all([
    laadCfg(), deelnemersVan(duik.id), alleLeden(), duik.locatieId ? opslag.haal('locaties', duik.locatieId) : null]);
  const namen = (id) => (leden.find((l) => l.id === id) || {}).naam || null;
  duik.briefing = { waarden: {}, risicos: [], taken: {}, ...(duik.briefing || {}) };
  return { duik, cfg, deelnemers, locatie, namen };
}

const ROL_KORT = { ADV: 'ADV', duikleiders: 'Duikleiders', duikers: 'Duikers', schipper: 'Schipper', helpers: 'Helpers' };

function rollen(p, cfg) {
  return el('div', { class: 'rollen' }, (p.voorWie || []).map((r) => el('span', { class: 'rol rol-' + r, title: cfg.rollen[r] || r, text: ROL_KORT[r] || r })));
}

function locatieMelding(duik, locatie) {
  if (!locatie) {
    return el('p', { class: 'let-op', text: duik.locatieId ? 'De locatie van deze duik bestaat niet meer. Kies een andere via "Duikgegevens wijzigen".'
      : 'Geen locatie gekozen: oriëntatie, in- en uitstap, gevaren en noodplan ontbreken. Kies een locatie via "Duikgegevens wijzigen".' });
  }
  return null;
}

export async function toonBriefing(scherm, app, { modus } = {}) {
  const d = await laadAlles(app);
  if (!d) return app.ga('duiken');
  const { duik, cfg, deelnemers, locatie, namen } = d;
  const voorlezen = modus === 'voorlezen';
  leeg(scherm);

  let bewaarTimer = null;
  const bewaarLater = () => {
    clearTimeout(bewaarTimer);
    bewaarTimer = setTimeout(async () => {
      await opslag.bewaar('duiken', duik);
      console.log('[briefing] bewaard');
    }, 400);
  };

  const { secties, soort } = maakBriefing(cfg, { duik, locatie, deelnemers, regels: app.config.regels, namen });
  const soortTekst = [soort.diep ? 'diepe duik' : 'recreatieve duik', soort.nitrox ? 'nitrox' : '', soort.boot ? 'bootduik' : '']
    .filter(Boolean).join(' · ');

  const kop = [
    el('button', { class: 'link terug', onclick: () => app.ga('duik'), text: '‹ ' + duikTitel(duik) }),
    el('h2', { text: voorlezen ? 'Briefing voorlezen' : 'Briefing voorbereiden' }),
    el('p', { class: 'klein-tekst', text: `Soort: ${soortTekst}. ${soort.diepste === null ? 'Diepte per ploeg nog niet ingevuld.' : `Diepste ploeg: ${soort.diepste} m.`}` }),
    locatieMelding(duik, locatie),
    el('div', { class: 'knoppenrij' },
      el('button', { class: 'knop' + (voorlezen ? ' tweede' : ''), text: 'Voorbereiden', onclick: () => app.ga('briefing', { modus: 'voorbereiden' }) }),
      el('button', { class: 'knop' + (voorlezen ? '' : ' tweede'), text: 'Voorlezen', onclick: () => app.ga('briefing', { modus: 'voorlezen' }) })),
  ];

  if (voorlezen) {
    const ontbrekend = secties.flatMap((s) => s.punten).filter((p) => p.leeg && p.verplicht);
    voegToe(scherm, kop,
      ontbrekend.length ? el('p', { class: 'let-op', text: `${ontbrekend.length} verplicht(e) punt(en) zonder inhoud: ${ontbrekend.map((p) => p.label).join('; ')}.` }) : null,
      secties.map((s) => el('section', { class: 'voorlees-sectie' },
        el('h3', { text: s.titel }),
        s.punten.map((p) => {
          const vink = el('input', { type: 'checkbox', 'aria-label': 'Besproken: ' + p.label });
          const blok = el('label', { class: 'voorlees-punt' + (p.leeg ? ' leeg-punt' : '') },
            vink,
            el('span', {},
              el('strong', { text: p.label }),
              rollen(p, cfg),
              el('span', { class: 'voorlees-tekst', text: p.tekst || (p.verplicht ? '⚠ Nog niet ingevuld (verplicht)' : '—') })));
          vink.addEventListener('change', () => blok.classList.toggle('gedaan', vink.checked));
          return blok;
        }))),
      el('p', { class: 'klein-tekst', text: 'Bronnen: NELOS Infomap Sportduiken 2026 (8.4 Briefing, p. 29) en NELOS-wiki Duikorganisatie Algemeen. Optionele items mag je zelf toevoegen.' }),
      el('button', { class: 'knop gevaar-vol breed', text: 'Noodplan', onclick: () => app.ga('noodplan') }),
      el('button', { class: 'knop tweede breed marge', text: '📄 PDF delen', onclick: () => deelDuikPdf(app) }));
    return;
  }

  // Prepare mode: today's risks, then every point with automatic text and an own field
  const risicoLijst = el('div', { class: 'risicos' });
  const tekenRisicos = () => {
    leeg(risicoLijst);
    duik.briefing.risicos.forEach((r, i) => {
      const t = el('input', { type: 'text', maxlength: 200, placeholder: 'Risico, bv. pad glad na regen', 'aria-label': 'Risico' });
      t.value = r.tekst || '';
      const m = el('input', { type: 'text', maxlength: 200, placeholder: 'Maatregel, bv. traag en met twee dragen', 'aria-label': 'Maatregel' });
      m.value = r.maatregel || '';
      t.addEventListener('input', () => { r.tekst = t.value.trim(); bewaarLater(); });
      m.addEventListener('input', () => { r.maatregel = m.value.trim(); bewaarLater(); });
      risicoLijst.append(el('div', { class: 'risico' }, t, m,
        el('button', { class: 'link', text: 'Verwijder', onclick: () => { duik.briefing.risicos.splice(i, 1); bewaarLater(); tekenRisicos(); } })));
    });
  };
  tekenRisicos();
  const voegRisicoToe = (tekst = '') => {
    duik.briefing.risicos.push({ tekst, maatregel: '' });
    bewaarLater();
    tekenRisicos();
    const velden = risicoLijst.querySelectorAll('input');
    velden[velden.length - (tekst ? 1 : 2)].focus();
  };

  const puntBlok = (p) => {
    const id = 'b-' + p.id;
    let invoer = null;
    if (p.invul) {
      invoer = el('textarea', { id, rows: 2, maxlength: 1000, placeholder: p.hulp || (p.autoTekst ? 'Aanvulling (optioneel)' : '') });
      invoer.value = p.eigen;
      invoer.addEventListener('input', () => { duik.briefing.waarden[p.id] = invoer.value.trim(); bewaarLater(); });
    }
    return el('div', { class: 'veld briefing-punt' + (p.leeg && p.verplicht ? ' ontbreekt' : '') },
      el('label', { for: id, class: 'veld-label', text: p.label + (p.verplicht ? ' *' : '') }),
      rollen(p, cfg),
      p.vast ? el('div', { class: 'auto-tekst', text: p.vast }) : null,
      p.autoTekst ? el('div', { class: 'auto-tekst', text: p.autoTekst }) : null,
      !p.autoTekst && p.auto && !p.invul ? el('div', { class: 'hulp let-op-tekst', text: 'Nog niets ingevuld (komt uit de duik, de ploegen of de locatie).' }) : null,
      invoer,
      el('div', { class: 'hulp bron', text: p.bron }));
  };

  voegToe(scherm, kop,
    el('fieldset', {}, el('legend', { text: 'Risicoanalyse ter plaatse' }),
      el('p', { class: 'hulp', text: 'Wat is er vandaag anders? Vaste gevaren van de locatie komen er automatisch bij.' }),
      locatie && locatie.gevaren && locatie.gevaren.length
        ? el('ul', { class: 'vaste-gevaren' }, locatie.gevaren.map((g) => el('li', { text: g }))) : null,
      risicoLijst,
      el('button', { class: 'knop klein tweede', text: '+ Risico', onclick: () => voegRisicoToe() }),
      el('details', {}, el('summary', { text: 'Suggesties (RI&E NELOS)' }),
        el('div', { class: 'suggesties' }, cfg.risicoSuggesties.lijst.map((s) =>
          el('button', { class: 'knop klein tweede', text: s, onclick: () => voegRisicoToe(s) }))))),
    secties.map((s) => el('fieldset', {}, el('legend', { text: s.titel }), s.punten.map(puntBlok))),
    el('p', { class: 'klein-tekst', text: '* verplicht item van de briefing (Infomap 2026, 8.4). Alles wordt meteen bewaard.' }));
}

// ---- Emergency plan: only what is in the location file ----
function belKnop(c) {
  const tel = (c.telefoon || '').replace(/[^+0-9]/g, '');
  return el('div', { class: 'nood-contact' },
    el('div', {}, el('strong', { text: c.naam || 'Zonder naam' }),
      c.adres ? el('div', { class: 'klein-tekst', text: c.adres }) : null,
      c.opmerking ? el('div', { class: 'klein-tekst', text: c.opmerking }) : null),
    tel ? el('a', { class: 'knop bel', href: 'tel:' + tel, text: '📞 ' + c.telefoon }) : el('span', { class: 'let-op-tekst', text: 'geen nummer' }));
}

export async function toonNoodplan(scherm, app) {
  const d = await laadAlles(app);
  if (!d) return app.ga('duiken');
  const { duik, cfg, locatie } = d;
  leeg(scherm);
  const loc = locatie || {};
  const ontbreekt = (tekst) => el('p', { class: 'ontbreekt-rood', text: `${tekst}: ONTBREEKT. Vul de locatie aan.` });
  const contacten = (titel, lijst) => el('section', { class: 'nood-blok' }, el('h3', { text: titel }),
    lijst && lijst.length ? lijst.map(belKnop) : ontbreekt(titel));
  const tekst = (titel, w) => el('section', { class: 'nood-blok' }, el('h3', { text: titel }), w ? el('p', { class: 'groot', text: w }) : ontbreekt(titel));

  const takenVelden = cfg.taken.lijst.map((actie) => {
    const i = el('input', { type: 'text', maxlength: 80, placeholder: 'wie?', 'aria-label': actie });
    i.value = duik.briefing.taken[actie] || '';
    i.addEventListener('change', async () => {
      if (i.value.trim()) duik.briefing.taken[actie] = i.value.trim();
      else delete duik.briefing.taken[actie];
      await opslag.bewaar('duiken', duik);
    });
    return el('div', { class: 'taak' }, el('span', { text: actie }), i);
  });

  const mist = locatie ? ontbrekendNoodplan(locatie) : [];
  const check = Object.fromEntries(veiligheidsOverzicht(cfg, duik, locatie).punten.map((p) => [p.id, p]));
  const plaats = (id) => (check[id] && check[id].waar) || loc[id] || '';
  voegToe(scherm,
    el('button', { class: 'link terug', onclick: () => app.ga('duik'), text: '‹ ' + duikTitel(duik) }),
    el('h2', { class: 'nood-titel', text: 'Noodplan' + (locatie ? ': ' + locatie.naam : '') }),
    locatieMelding(duik, locatie),
    mist.length ? el('p', { class: 'let-op', text: 'Onvolledig: ' + mist.join(', ') }) : null,
    contacten('Hulpnummers', loc.hulpnummers),
    tekst('Adres duikplaats (doorgeven aan hulpdiensten)', [loc.adres, loc.gps ? 'GPS: ' + loc.gps : ''].filter(Boolean).join('\n')),
    loc.toegangHulpdiensten ? tekst('Toegang hulpdiensten', loc.toegangHulpdiensten) : null,
    tekst('Zuurstof', plaats('zuurstof')),
    tekst('EHBO-koffer', plaats('ehbo')),
    plaats('aed') ? tekst('AED', plaats('aed')) : null,
    tekst('Telefoonbereik', loc.telefoonbereik),
    contacten('Dichtstbijzijnde ziekenhuis', loc.ziekenhuizen),
    contacten('Hyperbaar centrum (caisson)', loc.caissons),
    el('section', { class: 'nood-blok' }, el('h3', { text: 'Hulpdiensten verwittigen' }),
      el('ol', {}, cfg.hulpdienstenVerwittigen.stappen.map((s) => el('li', { text: s }))),
      el('div', { class: 'hulp bron', text: cfg.hulpdienstenVerwittigen.bron })),
    el('details', { class: 'nood-blok', open: Object.keys(duik.briefing.taken).length > 0 },
      el('summary', { text: 'Wie doet wat? (enkel invullen wat relevant is)' }),
      takenVelden,
      el('div', { class: 'hulp bron', text: cfg.taken.bron })),
    loc.nazorg && loc.nazorg.length ? contacten('Nazorg en verzekering', loc.nazorg) : null,
    loc.bron || loc.nagekekenOp ? el('p', { class: 'klein-tekst', text: `Gegevens: ${loc.bron || '?'}${loc.nagekekenOp ? ' · nagekeken op ' + loc.nagekekenOp : ''}` }) : null);
  if (!locatie) melding('Kies eerst een locatie voor deze duik.', 'fout');
}
