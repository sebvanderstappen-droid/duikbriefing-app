// Team checks against the NELOS rules in config/regels.json.
// Pure functions (no DOM), tested in tests/regels.test.mjs.
// The app advises; the dive leader decides and can ignore a finding with a note.

// Rank of an air-diving brevet. Kandidaat 1*D (no brevet yet) = 0.5.
// AI is an extra on top of 3*D or 4*D (Infomap p. 150, p. 25): rank 5 when d.ai is set.
// Brevet "AI" on its own is the old way of storing it (before the AI checkbox) and still works.
const RANG = { '1*D': 1, '2*D': 2, '3*D': 3, '4*D': 4, AI: 5, '1*I': 6, '2*I': 6, '3*I': 6 };
const JEUGD = ['BD', 'ZD', 'GD'];
const NITROX_BREVETTEN = ['BND', 'GND', 'NI', 'nitrox'];
const AI_BASIS = ['3*D', '4*D'];

export function isAI(a) {
  return a.brevet === 'AI' || ((a.ai === 'ja' || a.ai === true) && AI_BASIS.includes(a.brevet));
}

// Nitrox brevet from the extra brevets; old data ("nitrox: ja", never edited since) still counts
export function heeftNitroxBrevet(a) {
  if (Array.isArray(a.extraBrevetten)) return a.extraBrevetten.some((c) => NITROX_BREVETTEN.includes(c));
  return a.nitrox === 'ja' || a.nitrox === true;
}

// Short label for badges: "AI" for an AI, else the brevet code
export function brevetKort(a) {
  return isAI(a) ? 'AI' : a.brevet || '';
}

// Longer text: "AI (3*D)", "3*D", plus extra brevets
export function brevetLang(a) {
  const hoofd = a.brevet === 'AI' ? 'AI' : isAI(a) ? `AI (${a.brevet})` : a.brevet || '';
  const extra = Array.isArray(a.extraBrevetten) ? a.extraBrevetten.filter((c) => c !== 'nitrox') : [];
  if (heeftNitroxBrevet(a) && !extra.some((c) => NITROX_BREVETTEN.includes(c))) extra.unshift('nitrox');
  return [hoofd, ...extra].filter(Boolean).join(', ');
}

export function rang(d) {
  if (d.ai && RANG[d.brevet] >= 3 && RANG[d.brevet] <= 4) return 5;
  if (RANG[d.brevet] !== undefined) return RANG[d.brevet];
  if ((d.brevet === '' || d.brevet === 'geen') && d.kandidaat === '1*D') return 0.5;
  return null; // youth, other organisation, or unknown: not checked automatically
}

export function isInstructeur(d) { return rang(d) === 6; }

export function gebruiktNitrox(mengsel) {
  const m = String(mengsel || '').trim().toLowerCase();
  if (!m || m === 'lucht' || m === 'air') return false;
  return /ean|nitrox|nx/.test(m) || /^(2[2-9]|[3-9]\d)\s*%?$/.test(m);
}

// A registration -> the facts the rules need
export function maakDuiker(ins) {
  const a = ins.antwoorden || {};
  const getal = a.aantalDuiken === '' || a.aantalDuiken === null || a.aantalDuiken === undefined ? null : Number(a.aantalDuiken);
  return {
    id: ins.id,
    naam: ins.naam,
    brevet: a.brevet || '',
    kandidaat: a.kandidaat || '',
    aantalDuiken: Number.isFinite(getal) ? getal : null,
    volwassen: a.volwassen === 'ja' ? true : a.volwassen === 'nee' ? false : null,
    ai: isAI(a),
    nitroxBrevet: heeftNitroxBrevet(a),
    nitroxMengsel: gebruiktNitrox(a.mengsel),
    mag60: a.mag60 === 'ja',
    opleiding: a.soortDuik === 'Opleidingsduik',
  };
}

// Highest brevet leads; with equal brevet the one with most dives.
export function kiesDuikleider(duikers) {
  const kandidaten = duikers.filter((d) => rang(d) !== null);
  if (!kandidaten.length) return duikers[0] ? duikers[0].id : null;
  kandidaten.sort((a, b) => rang(b) - rang(a) || (b.aantalDuiken || 0) - (a.aantalDuiken || 0));
  return kandidaten[0].id;
}

function maxDiepteVan(d, tweeTweesterren) {
  switch (rang(d)) {
    case 0.5: return 15;
    case 1: return 20;
    case 2: return tweeTweesterren ? 20 : 30;
    case 3: return d.mag60 ? 60 : 40;
    case 4: return 60;
    case 5: // AI: the depth of their 3*D or 4*D (Infomap p. 25)
      if (d.brevet === '4*D') return 60;
      return d.mag60 ? 60 : 40;
    case 6: return 60;
    default: return null;
  }
}

const namen = (lijst) => lijst.map((d) => d.naam).join(', ');
const brevetTekst = (d) => (rang(d) === 0.5 ? 'kandidaat 1*D'
  : d.ai && d.brevet !== 'AI' ? `AI met ${d.brevet}` : d.brevet || 'geen brevet');

// ploeg: { leden: [ids], duikleider: id, diepte: number|null, negeer: { regelId: note } }
// duikers: { id: duiker }  context: { instructeurAanwezig }  regels: config/regels.json
export function controleerPloeg(ploeg, duikers, context, regels) {
  const regelVan = Object.fromEntries(regels.regels.map((r) => [r.id, r]));
  const bevindingen = [];
  const voegToe = (id, detail) => {
    const r = regelVan[id];
    if (!r) { console.error('[regels] regel ontbreekt in regels.json:', id); return; }
    const notitie = ploeg.negeer && ploeg.negeer[id];
    bevindingen.push({ regelId: id, tekst: r.tekst, bron: r.bron, ernst: r.ernst, nagekeken: r.nagekeken === true, detail, genegeerd: notitie || null });
    console.log(`[ploegen] regel ${id}: ${r.ernst}${notitie ? ' (bewust genegeerd)' : ''}`);
  };

  const leden = (ploeg.leden || []).map((id) => duikers[id]).filter(Boolean);
  const leider = leden.find((d) => d.id === ploeg.duikleider) || null;
  const overigen = leden.filter((d) => d !== leider);

  // An empty team is just a place to drop divers: nothing to check yet
  if (!leden.length) return { status: 'ok', bevindingen: [], maxDiepte: null, laagste: null, volledig: true };

  if (leden.length < 2) voegToe('ploeg-min-2', `Deze ploeg heeft ${leden.length} duiker(s).`);
  if (!leider) voegToe('duikleider-aangeduid', 'Tik op een naam en kies "Maak duikleider".');

  // Divers the app cannot check automatically
  const jeugd = leden.filter((d) => JEUGD.includes(d.brevet) || JEUGD.includes(d.kandidaat));
  const onbekend = leden.filter((d) => rang(d) === null && !jeugd.includes(d));
  if (jeugd.length) voegToe('zelf-nakijken-jeugd', namen(jeugd));
  if (onbekend.length) voegToe('zelf-nakijken-ander-brevet', onbekend.map((d) => `${d.naam} (${d.brevet || 'geen brevet ingevuld'})`).join(', '));
  const opleiding = leden.filter((d) => d.opleiding);
  if (opleiding.length) voegToe('zelf-nakijken-opleiding', namen(opleiding));

  const allesGekend = leden.every((d) => rang(d) !== null);
  let tweeTweesterren = false;

  // Table p. 16: who may lead whom
  if (leider && leden.length >= 2 && allesGekend) {
    const r = rang(leider);
    if (r === 6) {
      // Every known diver is at least kandidaat 1*D, so always ok
    } else if (r === 5) {
      const fout = overigen.filter((o) => rang(o) === 0.5 && !(o.aantalDuiken >= 2));
      if (fout.length) voegToe('leider-ai', `Kandidaat 1*D met minder dan 2 duiken (of aantal niet ingevuld): ${namen(fout)}.`);
    } else if (r === 4) {
      const fout = overigen.filter((o) => rang(o) < 1);
      if (fout.length) voegToe('leider-4d', `Lager dan 1*D: ${namen(fout)}.`);
    } else if (r === 3) {
      const lager = overigen.filter((o) => rang(o) < 2);
      const toegelaten = lager.length === 0
        || (lager.length === 1 && rang(lager[0]) === 1 && lager[0].aantalDuiken >= 15);
      if (!toegelaten) {
        const delen = [];
        const kand = lager.filter((o) => rang(o) < 1);
        const een = lager.filter((o) => rang(o) === 1);
        if (kand.length) delen.push(`kandidaat 1*D: ${namen(kand)}`);
        if (een.length > 1) delen.push(`meer dan één 1*D: ${namen(een)}`);
        const weinig = een.filter((o) => !(o.aantalDuiken >= 15));
        if (weinig.length) delen.push(`1*D met minder dan 15 duiken (of aantal niet ingevuld): ${weinig.map((o) => `${o.naam} (${o.aantalDuiken ?? '?'})`).join(', ')}`);
        voegToe('leider-3d', delen.join('; ') + '.');
      }
    } else if (r === 2) {
      const lager = overigen.filter((o) => rang(o) < 3);
      if (lager.length) {
        tweeTweesterren = overigen.length === 1 && rang(overigen[0]) === 2;
        const problemen = [];
        if (!tweeTweesterren) {
          problemen.push(overigen.length > 1 && overigen.every((o) => rang(o) >= 2)
            ? 'met een 2*D mogen slechts 2 duikers in de ploeg'
            : `lager dan 2*D of meerdere lager gebrevetteerden: ${namen(lager)}`);
        } else {
          const minderjarig = leden.filter((d) => d.volwassen !== true);
          if (minderjarig.length) problemen.push(`niet aangeduid als 18+: ${namen(minderjarig)}`);
        }
        if (problemen.length) voegToe('leider-2d', problemen.join('; ') + '.');
        if (tweeTweesterren) {
          voegToe('2d-2d-voorwaarden', 'Bevestig dit zelf of negeer bewust met een notitie.');
          if (context.instructeurAanwezig) voegToe('2d-2d-instructeur-beslist');
          else {
            const weinig = leden.filter((d) => !(d.aantalDuiken >= 50));
            if (weinig.length) voegToe('2d-2d-50-duiken', weinig.map((d) => `${d.naam} (${d.aantalDuiken ?? '?'} duiken)`).join(', '));
          }
        }
      }
    } else if (r === 1) {
      const lager = overigen.filter((o) => rang(o) < 5);
      const delen = [];
      if (lager.length) delen.push(`lager dan AI: ${namen(lager)}`);
      if (leider.kandidaat !== '2*D') delen.push(`${leider.naam} is geen kandidaat 2*D`);
      if (delen.length) voegToe('leider-1d', delen.join('; ') + '.');
    } else {
      voegToe('andere-verboden', `${leider.naam} (${brevetTekst(leider)}) kan geen duikleider zijn. Kies een andere duikleider.`);
    }
  }

  // Depth p. 25 + p. 27: the lowest maximum of the team
  let maxDiepte = null;
  let laagste = null;
  for (const d of leden) {
    const m = maxDiepteVan(d, tweeTweesterren);
    if (m !== null && (maxDiepte === null || m < maxDiepte)) { maxDiepte = m; laagste = d; }
  }
  const diepte = ploeg.diepte === '' || ploeg.diepte === null || ploeg.diepte === undefined ? null : Number(ploeg.diepte);
  if (diepte !== null && maxDiepte !== null && diepte > maxDiepte) {
    voegToe('diepte-max', `Gepland ${diepte} m, maximum ${maxDiepte} m door ${laagste.naam} (${brevetTekst(laagste)}${tweeTweesterren ? ', twee 2*D samen' : ''}).`);
  }

  // Nitrox p. 16
  const nitroxers = leden.filter((d) => d.nitroxMengsel);
  const zonderBrevet = nitroxers.filter((d) => !d.nitroxBrevet);
  if (zonderBrevet.length) voegToe('nitrox-brevet', namen(zonderBrevet));
  if (leider && nitroxers.length && nitroxers.length < leden.length && !leider.nitroxBrevet) {
    voegToe('nitrox-gemengd-leider', `${leider.naam} heeft geen nitroxbrevet; nitrox: ${namen(nitroxers)}.`);
  }

  const actief = bevindingen.filter((b) => !b.genegeerd);
  const status = actief.some((b) => b.ernst === 'fout') ? 'fout'
    : actief.some((b) => b.ernst === 'waarschuwing') ? 'waarschuwing' : 'ok';
  return { status, bevindingen, maxDiepte, laagste: laagste ? laagste.naam : null, volledig: allesGekend };
}
