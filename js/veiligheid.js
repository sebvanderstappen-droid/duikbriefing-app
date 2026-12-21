// Safety check before departure: oxygen, first aid, water, AED, ... and how surface safety is organised.
import { el, leeg, voegToe, melding } from './ui.js';
import * as opslag from './opslag.js';
import { duikTitel } from './duik.js';
import { laadAlles } from './briefing.js';
import { veiligheidsOverzicht } from './briefinginhoud.js';

export async function toonVeiligheid(scherm, app) {
  const d = await laadAlles(app);
  if (!d) return app.ga('duiken');
  const { duik, cfg, locatie } = d;
  duik.veiligheid = { punten: {}, opp: {}, ...(duik.veiligheid || {}) };
  leeg(scherm);

  let timer = null;
  const bewaarLater = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      await opslag.bewaar('duiken', duik);
      console.log('[veiligheid] bewaard');
    }, 400);
  };

  const teller = el('p', { class: 'veilig-teller' });
  const werkTellerBij = () => {
    const { aantalOk, totaal } = veiligheidsOverzicht(cfg, duik, locatie);
    teller.textContent = `${aantalOk} van ${totaal} gecontroleerd`;
    teller.classList.toggle('klaar', aantalOk === totaal);
  };

  const { punten, opp, oppVelden } = veiligheidsOverzicht(cfg, duik, locatie);

  const puntBlok = (p) => {
    const opgeslagen = () => (duik.veiligheid.punten[p.id] = duik.veiligheid.punten[p.id] || {});
    const vink = el('input', { type: 'checkbox', id: 'vc-' + p.id });
    vink.checked = p.ok;
    const blok = el('div', { class: 'veilig-punt' + (p.ok ? ' ok' : '') });
    vink.addEventListener('change', () => {
      opgeslagen().ok = vink.checked;
      blok.classList.toggle('ok', vink.checked);
      werkTellerBij();
      bewaarLater();
    });
    const veld = (soort, placeholder, waarde) => {
      const i = el('input', { type: 'text', maxlength: 150, placeholder, 'aria-label': `${p.label}: ${placeholder}` });
      i.value = waarde;
      i.addEventListener('input', () => { opgeslagen()[soort] = i.value.trim(); bewaarLater(); });
      return i;
    };
    return voegToe(blok,
      el('div', { class: 'vinkje' }, vink, el('label', { for: vink.id, text: p.label })),
      p.vraagWaar ? el('div', { class: 'veilig-velden' },
        veld('waar', 'Waar?', p.waar),
        p.waarUitLocatie ? el('div', { class: 'hulp', text: 'Uit de locatie. Pas aan als het vandaag anders is.' }) : null) : null,
      p.vraagWie ? el('div', { class: 'veilig-velden' }, veld('wie', 'Wie is verantwoordelijk?', p.wie)) : null,
      el('div', { class: 'hulp bron', text: p.bron }));
  };

  const oppBlok = oppVelden.map((v) => {
    const id = 'opp-' + v.id;
    const i = el('input', { type: 'text', id, maxlength: 200 });
    i.value = opp[v.id] || '';
    i.addEventListener('input', () => {
      if (v.id === 'wie') duik.helpers = i.value.trim(); // same field as on the dive form
      else duik.veiligheid.opp[v.id] = i.value.trim();
      bewaarLater();
    });
    return el('div', { class: 'veld' }, el('label', { for: id, class: 'veld-label', text: v.label }), i,
      v.hulp ? el('div', { class: 'hulp', text: v.hulp }) : null);
  });

  werkTellerBij();
  voegToe(scherm,
    el('button', { class: 'link terug', onclick: () => app.ga('duik'), text: '‹ ' + duikTitel(duik) }),
    el('h2', { text: 'Veiligheid aan de kant' }),
    el('p', { class: 'klein-tekst', text: 'Controleer voor vertrek of voor het te water gaan. De ADV zorgt hiervoor of duidt iemand aan (Infomap p. 14).' }),
    teller,
    el('fieldset', {}, el('legend', { text: 'Materiaal en voorzieningen' }), punten.map(puntBlok)),
    el('fieldset', {}, el('legend', { text: 'Oppervlakteveiligheid' }), oppBlok,
      el('div', { class: 'hulp bron', text: cfg.veiligheidscheck.oppervlakte.bron })),
    el('div', { class: 'knoppenrij' },
      el('button', { class: 'knop tweede', text: 'Alles terug op "niet gecontroleerd"', onclick: async () => {
        for (const p of Object.values(duik.veiligheid.punten)) p.ok = false;
        await opslag.bewaar('duiken', duik);
        melding('Alle vinkjes staan terug uit.');
        app.ga('veiligheid', { blijf: true });
      } })),
    el('p', { class: 'klein-tekst', text: 'Alles wordt meteen bewaard. De check komt ook in de briefing (Organisatie) en in de PDF.' }));
}
