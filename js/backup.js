// Back-up screen part: export everything to one JSON file, and restore (replace everything) after confirmation.
import { el, melding, bevestig, download, datumNL } from './ui.js';
import * as opslag from './opslag.js';
import { STORES, maakBackup, bestandsnaamBackup, controleerBackup } from './backupformaat.js';

async function maakEnDeel() {
  const data = {};
  for (const s of STORES) data[s] = await opslag.alle(s);
  const backup = maakBackup(data);
  const naam = bestandsnaamBackup(backup.gemaakt);
  const inhoud = JSON.stringify(backup);
  console.log('[backup] gemaakt', STORES.map((s) => `${s}: ${data[s].length}`).join(', '));
  const bestand = new File([inhoud], naam, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [bestand] })) {
    try {
      await navigator.share({ files: [bestand], title: naam });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  download(naam, inhoud, 'application/json');
  melding('Back-up gedownload naar je map Downloads.');
}

async function zetTerug(bestand, app) {
  if (bestand.size > 20 * 1024 * 1024) { melding('Dit bestand is groter dan 20 MB: dat is geen back-up van deze app.', 'fout'); return; }
  const r = controleerBackup(await bestand.text());
  if (!r.data) { app.toonRapport('Back-up niet teruggezet', r.fouten, 'fout'); return; }
  const t = r.telling;
  const vraag = `Back-up${r.gemaakt ? ' van ' + datumNL(r.gemaakt.slice(0, 10)) : ''} terugzetten?\n\n` +
    `Erin: ${t.leden || 0} leden, ${t.duiken || 0} duiken, ${t.inschrijvingen || 0} inschrijvingen, ${t.locaties || 0} locaties.\n\n` +
    'ALLES wat nu in de app staat wordt vervangen. Dit kan je niet ongedaan maken. Maak eventueel eerst een back-up van deze telefoon.';
  if (!bevestig(vraag)) return;
  await opslag.vervangAlles(r.data);
  app.kiesDuik(null);
  console.log('[backup] teruggezet', JSON.stringify(t));
  if (r.waarschuwingen.length) app.toonRapport('Back-up teruggezet, met opmerkingen', r.waarschuwingen, 'waarschuwing');
  else melding('Back-up teruggezet.');
  app.ga('duiken');
}

export function backupBlok(app) {
  const kies = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
  kies.addEventListener('change', () => {
    const f = kies.files[0];
    kies.value = '';
    if (f) zetTerug(f, app).catch((e) => melding('Terugzetten mislukt: ' + e.message, 'fout'));
  });
  return el('details', { class: 'kaart-blok marge' },
    el('summary', { text: '💾 Back-up' }),
    el('p', { class: 'klein-tekst', text: 'Eén bestand met al je leden, duiken, inschrijvingen en locaties. Bewaar het op een veilige plaats (het bevat telefoonnummers en noodcontacten) en deel het niet in een groep.' }),
    el('div', { class: 'knoppenrij' },
      el('button', { class: 'knop', text: 'Back-up maken', onclick: () => maakEnDeel().catch((e) => melding('Back-up mislukt: ' + e.message, 'fout')) }),
      el('button', { class: 'knop tweede', text: 'Back-up terugzetten', onclick: () => kies.click() })),
    kies);
}
