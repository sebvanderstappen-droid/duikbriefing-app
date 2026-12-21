// Teams screen: drag divers between teams (finger or mouse), or tap a diver and then a team.
// Every team is checked against config/regels.json. The app advises; the dive leader decides.
import { el, leeg, voegToe, nieuwId } from './ui.js';
import * as opslag from './opslag.js';
import { duikTitel, deelnemersVan } from './duik.js';
import { maakDuiker, controleerPloeg, kiesDuikleider, isInstructeur, rang } from './regels.js';

const STATUS_TEKST = { ok: '✔ In orde', waarschuwing: '⚠ Nakijken', fout: '✖ Niet toegelaten' };

export async function toonPloegen(scherm, app) {
  const duik = app.huidigeDuikId ? await opslag.haal('duiken', app.huidigeDuikId) : null;
  if (!duik) { app.ga('duiken'); return; }
  const deelnemers = await deelnemersVan(duik.id);
  const duikers = Object.fromEntries(deelnemers.map((i) => [i.id, maakDuiker(i)]));
  const context = { instructeurAanwezig: Object.values(duikers).some(isInstructeur) };

  // Clean up: drop registrations that no longer exist, no diver in two teams
  const gezien = new Set();
  let ploegen = (duik.ploegen || []).map((p) => {
    const leden = (p.leden || []).filter((id) => duikers[id] && !gezien.has(id) && gezien.add(id));
    return { id: p.id || nieuwId('p'), leden, duikleider: leden.includes(p.duikleider) ? p.duikleider : null,
      diepte: p.diepte ?? null, negeer: p.negeer || {} };
  });
  for (const p of ploegen) if (!p.duikleider && p.leden.length) p.duikleider = kiesDuikleider(p.leden.map((id) => duikers[id]));

  let gekozen = null; // tapped diver id
  let laatsteTik = 0; // the click that follows a tap on a name must not move it right away

  async function bewaar() {
    duik.ploegen = ploegen;
    await opslag.bewaar('duiken', duik);
  }

  function verplaats(insId, doelId) {
    const bron = ploegen.find((p) => p.leden.includes(insId));
    if (bron) {
      if (bron.id === doelId) return;
      bron.leden = bron.leden.filter((id) => id !== insId);
      if (bron.duikleider === insId) bron.duikleider = kiesDuikleider(bron.leden.map((id) => duikers[id]));
    }
    if (doelId === 'nieuw') {
      ploegen.push({ id: nieuwId('p'), leden: [insId], duikleider: insId, diepte: null, negeer: {} });
    } else if (doelId) {
      const doel = ploegen.find((p) => p.id === doelId);
      doel.leden.push(insId);
      if (!doel.duikleider) doel.duikleider = insId;
      else if (rang(duikers[insId]) !== null && rang(duikers[insId]) > (rang(duikers[doel.duikleider]) ?? -1)) {
        // A higher brevet joins: suggest them as leader (can be changed)
        doel.duikleider = insId;
      }
    }
    console.log('[ploegen]', duikers[insId].naam, '->', doelId || 'niet ingedeeld');
    gekozen = null;
    bewaar().then(teken);
  }

  function chip(insId, ploeg) {
    const d = duikers[insId];
    const leider = ploeg && ploeg.duikleider === insId;
    const extra = [d.ai && d.brevet !== 'AI' ? d.brevet : '', d.kandidaat ? 'kand. ' + d.kandidaat : '', d.nitroxMengsel ? 'nitrox' : ''].filter(Boolean).join(' · ');
    const c = el('div', {
      class: 'chip' + (leider ? ' leider' : '') + (gekozen === insId ? ' gekozen' : ''),
      dataset: { ins: insId }, role: 'button', tabindex: 0,
      'aria-label': `${d.naam}, ${d.ai ? 'AI ' : ''}${d.brevet || 'geen brevet'}${leider ? ', duikleider' : ''}`,
    },
    el('span', { class: 'badge' + (d.brevet && d.brevet !== 'geen' ? '' : ' leeg'), text: (d.ai ? 'AI' : d.brevet) || '?' }),
    el('span', { class: 'chip-tekst' },
      el('span', { text: (leider ? '★ ' : '') + d.naam }),
      extra ? el('small', { text: extra }) : null));
    maakSleepbaar(c, insId);
    c.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tik(insId); } });
    return c;
  }

  function tik(insId) {
    laatsteTik = Date.now();
    gekozen = gekozen === insId ? null : insId;
    teken();
  }

  // ---- Dragging with Pointer Events (touch and mouse) ----
  let sleep = null;
  function maakSleepbaar(c, insId) {
    c.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      sleep = { insId, c, x: e.clientX, y: e.clientY, bezig: false, spook: null, doel: null };
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (!sleep || sleep.c !== c) return;
      const dx = e.clientX - sleep.x;
      const dy = e.clientY - sleep.y;
      if (!sleep.bezig && Math.hypot(dx, dy) > 8) {
        sleep.bezig = true;
        sleep.spook = c.cloneNode(true);
        sleep.spook.classList.add('spook');
        document.body.append(sleep.spook);
        c.classList.add('bron');
        document.body.classList.add('sleept');
      }
      if (!sleep.bezig) return;
      sleep.spook.style.left = e.clientX - 40 + 'px';
      sleep.spook.style.top = e.clientY - 24 + 'px';
      const onder = document.elementFromPoint(e.clientX, e.clientY);
      const doel = onder && onder.closest('[data-doel]');
      if (sleep.doel !== doel) {
        if (sleep.doel) sleep.doel.classList.remove('doel-actief');
        if (doel) doel.classList.add('doel-actief');
        sleep.doel = doel;
      }
      // Scroll the page when dragging near the top or bottom edge
      if (e.clientY < 90) window.scrollBy(0, -12);
      else if (e.clientY > window.innerHeight - 140) window.scrollBy(0, 12);
    });
    const einde = (e, geannuleerd) => {
      if (!sleep || sleep.c !== c) return;
      const s = sleep;
      sleep = null;
      if (s.spook) s.spook.remove();
      c.classList.remove('bron');
      document.body.classList.remove('sleept');
      if (s.doel) s.doel.classList.remove('doel-actief');
      if (geannuleerd) return;
      if (!s.bezig) { tik(insId); return; }
      if (s.doel) verplaats(insId, s.doel.dataset.doel === 'pool' ? null : s.doel.dataset.doel);
    };
    c.addEventListener('pointerup', (e) => einde(e, false));
    c.addEventListener('pointercancel', (e) => einde(e, true));
  }

  // Tapping a team (or the pool) while a diver is chosen moves them there
  function tikDoel(doelId) {
    return (e) => {
      if (!gekozen || Date.now() - laatsteTik < 400 || e.target.closest('.chip, button, input, a')) return;
      verplaats(gekozen, doelId);
    };
  }

  function negeerKnop(ploeg, b) {
    if (b.genegeerd) {
      return el('button', { class: 'link', text: 'Niet meer negeren', onclick: () => {
        delete ploeg.negeer[b.regelId];
        bewaar().then(teken);
      } });
    }
    return el('button', { class: 'link', text: 'Bewust negeren…', onclick: () => {
      const notitie = window.prompt('Waarom negeer je deze regel? Deze notitie wordt bewaard bij de ploeg.\n\n' + b.tekst);
      if (!notitie || !notitie.trim()) return;
      ploeg.negeer[b.regelId] = notitie.trim().slice(0, 300);
      console.log('[ploegen] regel', b.regelId, 'bewust genegeerd');
      bewaar().then(teken);
    } });
  }

  function ploegKaart(ploeg, nummer) {
    const r = controleerPloeg(ploeg, duikers, context, app.config.regels);
    const diepte = el('input', { type: 'number', inputmode: 'numeric', min: 0, max: 100, step: 1, id: 'diepte-' + ploeg.id, class: 'diepte' });
    diepte.value = ploeg.diepte ?? '';
    diepte.addEventListener('change', () => {
      const w = diepte.value === '' ? null : Math.max(0, Math.round(Number(diepte.value)));
      ploeg.diepte = Number.isFinite(w) ? w : null;
      bewaar().then(teken);
    });

    const bevindingen = r.bevindingen.map((b) => el('li', { class: 'bevinding ' + (b.genegeerd ? 'genegeerd' : b.ernst) },
      el('strong', { text: (b.genegeerd ? '◌ ' : b.ernst === 'fout' ? '✖ ' : '⚠ ') + b.tekst }),
      b.detail ? el('div', { text: b.detail }) : null,
      el('small', { class: 'bron' }, b.bron, !b.nagekeken ? el('span', { class: 'niet-nagekeken', text: ' ⚑ regel nog niet nagekeken' }) : null),
      b.genegeerd ? el('div', { class: 'notitie', text: 'Bewust genegeerd: ' + b.genegeerd }) : null,
      negeerKnop(ploeg, b)));

    const kaart = el('section', { class: 'ploeg ' + (ploeg.leden.length ? r.status : 'leeg'), dataset: { doel: ploeg.id } },
      el('div', { class: 'ploeg-kop' },
        el('h3', { text: `Ploeg ${nummer}` }),
        ploeg.leden.length ? el('span', { class: 'status', text: STATUS_TEKST[r.status] }) : null),
      ploeg.leden.length
        ? el('div', { class: 'chips' }, ploeg.leden.map((id) => chip(id, ploeg)))
        : el('p', { class: 'leeg', text: 'Sleep of tik duikers hierheen.' }),
      ploeg.leden.length ? el('div', { class: 'diepte-rij' },
        el('label', { for: diepte.id, text: 'Geplande diepte (m)' }), diepte,
        el('span', { class: 'max', text: r.maxDiepte !== null ? `max ${r.maxDiepte} m${r.volledig ? '' : ' (onvolledig)'}` : '' })) : null,
      bevindingen.length ? el('ul', { class: 'bevindingen' }, bevindingen) : null,
      !ploeg.leden.length ? el('button', { class: 'link', text: 'Ploeg verwijderen', onclick: () => {
        ploegen = ploegen.filter((p) => p !== ploeg);
        bewaar().then(teken);
      } }) : null);
    kaart.addEventListener('click', tikDoel(ploeg.id));
    return { kaart, status: ploeg.leden.length ? r.status : null };
  }

  function teken() {
    const y = window.scrollY;
    leeg(scherm);
    const ingedeeld = new Set(ploegen.flatMap((p) => p.leden));
    const vrij = deelnemers.filter((i) => !ingedeeld.has(i.id));
    const kaarten = ploegen.map((p, i) => ploegKaart(p, i + 1));
    const tel = (s) => kaarten.filter((k) => k.status === s).length;

    const pool = el('section', { class: 'pool', dataset: { doel: 'pool' } },
      el('h3', { text: `Nog niet ingedeeld (${vrij.length})` }),
      vrij.length ? el('div', { class: 'chips' }, vrij.map((i) => chip(i.id, null)))
        : el('p', { class: 'leeg', text: deelnemers.length ? 'Iedereen zit in een ploeg.' : 'Nog geen deelnemers voor deze duik.' }));
    pool.addEventListener('click', tikDoel(null));

    const nieuw = el('section', { class: 'ploeg nieuw', dataset: { doel: 'nieuw' } },
      el('p', { text: gekozen ? 'Tik hier voor een nieuwe ploeg' : 'Sleep hierheen voor een nieuwe ploeg' }));
    nieuw.addEventListener('click', (e) => {
      if (gekozen) { tikDoel('nieuw')(e); return; }
      if (Date.now() - laatsteTik < 400) return;
      ploegen.push({ id: nieuwId('p'), leden: [], duikleider: null, diepte: null, negeer: {} });
      bewaar().then(teken);
    });

    const gekozenPloeg = gekozen && ploegen.find((p) => p.leden.includes(gekozen));
    const actiebalk = gekozen ? el('div', { class: 'actiebalk' },
      el('p', { text: `${duikers[gekozen].naam}: tik op een ploeg om te verplaatsen.` }),
      el('div', { class: 'knoppenrij' },
        gekozenPloeg && gekozenPloeg.duikleider !== gekozen ? el('button', { class: 'knop klein', text: '★ Duikleider', onclick: () => {
          gekozenPloeg.duikleider = gekozen;
          gekozen = null;
          bewaar().then(teken);
        } }) : null,
        gekozenPloeg ? el('button', { class: 'knop klein tweede', text: 'Uit ploeg', onclick: () => verplaats(gekozen, null) }) : null,
        el('button', { class: 'knop klein tweede', text: 'Annuleer', onclick: () => tik(gekozen) }))) : null;

    voegToe(scherm,
      el('button', { class: 'link terug', onclick: () => app.ga('duik'), text: '‹ Terug naar de duik' }),
      el('h2', { text: 'Ploegen' }),
      el('p', { class: 'duik-kop', text: duikTitel(duik) }),
      el('p', { class: 'samenvatting' },
        `${ploegen.length} ploeg(en): `,
        el('span', { class: 'tel ok', text: `${tel('ok')} in orde` }), ' · ',
        el('span', { class: 'tel waarschuwing', text: `${tel('waarschuwing')} nakijken` }), ' · ',
        el('span', { class: 'tel fout', text: `${tel('fout')} niet toegelaten` })),
      context.instructeurAanwezig ? null : el('p', { class: 'klein-tekst', text: 'Geen instructeur (1*I, 2*I, 3*I) ingeschreven voor deze duik.' }),
      el('p', { class: 'klein-tekst', text: 'Sleep een naam naar een ploeg, of tik op een naam en dan op een ploeg. ★ = duikleider. De app adviseert, jij beslist.' }),
      pool,
      kaarten.map((k) => k.kaart),
      nieuw,
      actiebalk);
    window.scrollTo(0, y);
  }

  // Start with one empty team when there are none yet
  if (!ploegen.length && deelnemers.length) {
    ploegen.push({ id: nieuwId('p'), leden: [], duikleider: null, diepte: null, negeer: {} });
  }
  teken();
}

// Short summary for the dive page
export function ploegenSamenvatting(duik, deelnemers, regels) {
  const duikers = Object.fromEntries(deelnemers.map((i) => [i.id, maakDuiker(i)]));
  const context = { instructeurAanwezig: Object.values(duikers).some(isInstructeur) };
  const origLog = console.log;
  const ploegen = (duik.ploegen || []).filter((p) => (p.leden || []).some((id) => duikers[id]));
  console.log = () => {}; // no rule logs for the summary
  const statussen = ploegen.map((p) => controleerPloeg(p, duikers, context, regels).status);
  console.log = origLog;
  const ingedeeld = new Set(ploegen.flatMap((p) => p.leden));
  return {
    aantal: ploegen.length,
    fout: statussen.filter((s) => s === 'fout').length,
    waarschuwing: statussen.filter((s) => s === 'waarschuwing').length,
    vrij: deelnemers.filter((i) => !ingedeeld.has(i.id)).length,
  };
}
