// Make the dive PDF and share it (WhatsApp via the share menu), or download it as fallback.
import { melding, download } from './ui.js';
import { laadAlles } from './briefing.js';
import { maakDuikPdf, bestandsnaam } from './pdfinhoud.js';

export async function deelDuikPdf(app) {
  const d = await laadAlles(app);
  if (!d) { melding('Kies eerst een duik.', 'fout'); return; }
  const { duik, cfg, deelnemers, locatie, namen } = d;
  let bytes;
  try {
    bytes = maakDuikPdf({ duik, locatie, deelnemers, namen, briefingCfg: cfg, regels: app.config.regels }).bytes();
  } catch (e) {
    console.error('[pdf] maken mislukt', e);
    melding('De PDF kon niet gemaakt worden: ' + e.message, 'fout');
    return;
  }
  const naam = bestandsnaam(duik);
  console.log('[pdf] gemaakt', naam, bytes.length, 'bytes');
  const bestand = new File([bytes], naam, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [bestand] })) {
    try {
      await navigator.share({ files: [bestand], title: naam });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return; // user closed the share menu
      console.warn('[pdf] delen mislukt, ik download het bestand', e);
    }
  }
  download(naam, bytes, 'application/pdf');
  melding('PDF gedownload. Je vindt hem in je map Downloads en kan hem van daar delen.');
}
