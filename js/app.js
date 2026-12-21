// App start: load config, navigation between screens, service worker.
import { el, leeg } from './ui.js';
import { toonLeden } from './leden.js';
import { toonInschrijven } from './inschrijven.js';
import { toonDuiken, toonDuik } from './duik.js';
import { toonWhatsApp } from './whatsapp-scherm.js';
import { toonPloegen } from './ploegen.js';
import { vraagBlijvendeOpslag } from './opslag.js';
import { toonLocaties } from './locaties.js';
import { toonBriefing, toonNoodplan } from './briefing.js';
import { toonVeiligheid } from './veiligheid.js';

const schermen = {
  duiken: toonDuiken,
  duik: toonDuik,
  whatsapp: toonWhatsApp,
  ploegen: toonPloegen,
  inschrijven: toonInschrijven,
  leden: toonLeden,
  locaties: toonLocaties,
  briefing: toonBriefing,
  noodplan: toonNoodplan,
  veiligheid: toonVeiligheid,
};

// Which nav button lights up for each screen
const TAB = { duiken: 'duiken', duik: 'duiken', whatsapp: 'duiken', ploegen: 'duiken', inschrijven: 'inschrijven', leden: 'leden',
  locaties: 'locaties', briefing: 'duiken', noodplan: 'duiken', veiligheid: 'duiken' };

async function laadJSON(pad) {
  const r = await fetch(pad);
  if (!r.ok) throw new Error(`Kan ${pad} niet laden (${r.status}).`);
  try {
    return await r.json();
  } catch (e) {
    throw new Error(`${pad} bevat een fout (geen geldige JSON): ${e.message}`);
  }
}

const app = {
  config: null,
  // The dive you are working on; remembered when the app is closed
  huidigeDuikId: localStorage.getItem('huidigeDuik') || null,

  kiesDuik(id) {
    app.huidigeDuikId = id;
    if (id) localStorage.setItem('huidigeDuik', id);
    else localStorage.removeItem('huidigeDuik');
  },

  async ga(naam, params = {}) {
    const scherm = document.getElementById('scherm');
    document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('actief', b.dataset.scherm === TAB[naam]));
    try {
      await schermen[naam](scherm, app, params);
      if (!params.blijf) window.scrollTo(0, 0);
    } catch (e) {
      console.error('[app] scherm', naam, e);
      leeg(scherm).append(el('p', { class: 'let-op', text: 'Er ging iets mis: ' + e.message }));
    }
  },

  alleBrevetCodes() {
    const b = app.config.brevetten;
    return ['lucht', 'ai', 'jeugd', 'extra'].flatMap((g) => (b[g] || []).map((x) => x.code));
  },

  // Shows a list of problems after an import, in plain language
  toonRapport(titel, regels, soort) {
    const dlg = document.getElementById('rapport');
    leeg(dlg).append(el('div', {},
      el('h3', { text: titel }),
      el('ul', { class: soort }, regels.slice(0, 50).map((r) => el('li', { text: r }))),
      regels.length > 50 ? el('p', { text: `… en nog ${regels.length - 50} meldingen.` }) : null,
      el('button', { class: 'knop', onclick: () => dlg.close(), text: 'OK' }),
    ));
    dlg.showModal();
  },
};

async function start() {
  try {
    const [vragen, brevetten, regels] = await Promise.all(
      [laadJSON('config/vragen.json'), laadJSON('config/brevetten.json'), laadJSON('config/regels.json')]);
    app.config = { vragen, brevetten, regels };
  } catch (e) {
    console.error('[app] config', e);
    document.getElementById('scherm').textContent = 'De app kan haar instellingen niet laden. ' + e.message;
    return;
  }

  document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => app.ga(b.dataset.scherm)));
  vraagBlijvendeOpslag();
  app.ga(app.huidigeDuikId ? 'duik' : 'duiken');

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(
      () => console.log('[app] offline-modus actief'),
      (e) => console.warn('[app] offline-modus niet beschikbaar:', e.message),
    );
  }
}

start();
