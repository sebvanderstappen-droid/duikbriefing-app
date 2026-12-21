// Builds the briefing content from config/briefing.json + dive + location + teams. Pure, tested in tests/briefing.test.mjs.
import { maakDuiker, controleerPloeg, isInstructeur } from './regels.js';

export const LEEG = 'nog in te vullen';

// Team overview: name list, leader, planned and allowed depth
export function ploegOverzicht(duik, deelnemers, regels) {
  const perId = Object.fromEntries(deelnemers.map((i) => [i.id, i]));
  const duikers = Object.fromEntries(deelnemers.map((i) => [i.id, maakDuiker(i)]));
  const context = { instructeurAanwezig: Object.values(duikers).some(isInstructeur) };
  const stil = console.log;
  console.log = () => {};
  try {
    return (duik.ploegen || [])
      .map((p) => ({ ...p, leden: (p.leden || []).filter((id) => perId[id]) }))
      .filter((p) => p.leden.length)
      .map((p, i) => {
        const r = controleerPloeg(p, duikers, context, regels || []);
        const leider = p.duikleider && perId[p.duikleider] ? perId[p.duikleider].naam : null;
        return {
          nr: i + 1,
          leider,
          leden: p.leden.map((id) => perId[id].naam),
          diepte: p.diepte ?? null,
          maxToegelaten: r.maxDiepte,
          status: r.status,
        };
      });
  } finally {
    console.log = stil;
  }
}

export function soortDuik(duik, ploegen, deelnemers) {
  const diepste = ploegen.reduce((m, p) => (p.diepte !== null && p.diepte > m ? p.diepte : m), 0);
  return {
    diepste: ploegen.some((p) => p.diepte !== null) ? diepste : null,
    diep: diepste > 30, // Infomap p. 25: diep = 31-60 m
    nitrox: deelnemers.some((i) => maakDuiker(i).nitroxMengsel),
    boot: !!duik.boot,
  };
}

// Infomap 2026 p. 31, 8.6.1
export function reservedruk(diepste) {
  if (diepste === null) return 'Recreatief (0-30 m): ¼ van de begindruk. Diep (31-60 m): 1/3 van de begindruk. Vul de geplande diepte per ploeg in.';
  return diepste > 30 ? '1/3 van de begindruk (diepe duik, 31-60 m).' : '¼ van de begindruk (recreatieve duik, 0-30 m).';
}

function lijstTekst(a) { return a.filter(Boolean).join('\n'); }

// Safety check before departure (config: briefing.json > veiligheidscheck)
// duik.veiligheid = { punten: { id: { ok, waar, wie } }, opp: { plaats, standby, aanmelden, communicatie } }
export function veiligheidsOverzicht(briefingCfg, duik, locatie) {
  const vc = briefingCfg.veiligheidscheck || { punten: [], oppervlakte: { velden: [] } };
  const bewaard = (duik.veiligheid && duik.veiligheid.punten) || {};
  const loc = locatie || {};
  const punten = vc.punten.map((p) => {
    const b = bewaard[p.id] || {};
    const uitLocatie = p.locatieVeld ? loc[p.locatieVeld] || '' : '';
    return { ...p, vraagWaar: !!p.waar, vraagWie: !!p.wie, ok: b.ok === true, waar: b.waar || uitLocatie, waarUitLocatie: !b.waar && !!uitLocatie, wie: b.wie || '' };
  });
  const opp = { ...((duik.veiligheid && duik.veiligheid.opp) || {}), wie: duik.helpers || '' };
  return { punten, opp, oppVelden: vc.oppervlakte.velden, aantalOk: punten.filter((p) => p.ok).length, totaal: punten.length };
}

// Automatic text for a point; null = nothing automatic
function autoTekst(soort, d) {
  const { duik, locatie, ploegen, deelnemers, namen, briefingCfg, soortInfo, gegevens } = d;
  const loc = locatie || {};
  switch (soort) {
    case 'adv': return duik.adv ? namen(duik.adv) : null;
    case 'duikleiders': return ploegen.length ? lijstTekst(ploegen.map((p) => `Ploeg ${p.nr}: ${p.leider || 'geen duikleider aangeduid'}`)) : null;
    case 'helpers': return duik.helpers || null;
    case 'oppervlakte': {
      const { opp, oppVelden } = veiligheidsOverzicht(briefingCfg, duik, locatie);
      const korte = { wie: 'Wie', plaats: 'Waar', standby: 'Stand-by', aanmelden: 'Aan- en afmelden', communicatie: 'Communicatie' };
      const r = oppVelden.filter((v) => opp[v.id]).map((v) => `${korte[v.id] || v.label}: ${opp[v.id]}`);
      return r.length ? lijstTekst(r) : null;
    }
    case 'veiligheid': {
      const { punten, aantalOk, totaal } = veiligheidsOverzicht(briefingCfg, duik, locatie);
      if (!totaal) return null;
      const r = punten.map((p) => `${p.ok ? '[OK]' : '[NOG NIET]'} ${p.label}${p.waar ? ' - ' + p.waar : ''}${p.wie ? ' (' + p.wie + ')' : ''}`);
      return lijstTekst([`${aantalOk} van ${totaal} gecontroleerd`, ...r]);
    }
    case 'aanmelden': {
      const { opp } = veiligheidsOverzicht(briefingCfg, duik, locatie);
      return opp.aanmelden || null;
    }
    case 'schipper': return duik.schipper ? `Schipper: ${duik.schipper}` : null;
    case 'orientatie': return loc.orientatie || null;
    case 'waterinfo': return loc.waterinfo || null;
    case 'inUitstap': return loc.inUitstap || null;
    case 'risicos': {
      const vast = (loc.gevaren || []).map((g) => '• ' + g);
      const vandaag = (gegevens.risicos || []).filter((r) => r.tekst).map((r) => `• ${r.tekst}${r.maatregel ? ' → ' + r.maatregel : ''}`);
      return vast.length || vandaag.length ? lijstTekst([...vast, ...vandaag]) : null;
    }
    case 'ploegen':
      return ploegen.length ? lijstTekst(ploegen.map((p) =>
        `Ploeg ${p.nr}: ${p.leden.map((n) => (n === p.leider ? n + ' ★' : n)).join(', ')}` +
        (p.diepte !== null ? ` · ${p.diepte} m` : '') + (p.status === 'fout' ? ' · NIET TOEGELATEN, zie Ploegen' : ''))) : null;
    case 'maxDiepte': {
      const r = ploegen.map((p) => `Ploeg ${p.nr}: ${p.diepte !== null ? p.diepte + ' m gepland' : 'diepte niet ingevuld'}` +
        (p.maxToegelaten !== null ? ` (max ${p.maxToegelaten} m toegelaten)` : '') +
        (loc.maxDiepte && p.diepte !== null && p.diepte > loc.maxDiepte ? ` ⚠ dieper dan de duikplaats (${loc.maxDiepte} m)` : ''));
      if (loc.maxDiepte) r.push(`Duikplaats: max ${loc.maxDiepte} m`);
      return r.length ? lijstTekst(r) : null;
    }
    case 'reservedruk': return reservedruk(soortInfo.diepste);
    case 'nitrox': {
      const r = deelnemers.filter((i) => maakDuiker(i).nitroxMengsel)
        .map((i) => `${i.naam}: ${(i.antwoorden && i.antwoorden.mengsel) || '?'}`);
      return r.length ? lijstTekst(r) : null;
    }
    case 'verliesprocedure': {
      const v = briefingCfg.verliesprocedure;
      return v ? `${v.standaard}\nNultijdduik: ${v.nultijd}` : null;
    }
    case 'noodplan': {
      const taken = Object.entries(gegevens.taken || {}).filter(([, w]) => w).map(([a, w]) => `${a}: ${w}`);
      return lijstTekst([
        `Zuurstof: ${loc.zuurstof || 'ONTBREEKT in de locatie'}`,
        `EHBO-koffer: ${loc.ehbo || 'ONTBREEKT in de locatie'}`,
        ...taken,
      ]);
    }
    default: return null;
  }
}

/**
 * Returns [{ titel, punten: [{ id, label, voorWie, verplicht, bron, auto, invul, hulp, tekst, leeg }] }]
 * gegevens = duik.briefing = { waarden: {id: text}, risicos: [{tekst, maatregel}], taken: {actie: wie} }
 */
export function maakBriefing(briefingCfg, { duik, locatie, deelnemers, regels, namen }) {
  const gegevens = duik.briefing || {};
  const ploegen = ploegOverzicht(duik, deelnemers, regels);
  const soortInfo = soortDuik(duik, ploegen, deelnemers);
  const ctx = { duik, locatie, ploegen, deelnemers, namen: namen || (() => null), briefingCfg, soortInfo, gegevens };
  const toon = (w) => !w || w === 'alle' || soortInfo[w];
  const secties = briefingCfg.secties.map((s) => ({
    titel: s.titel,
    punten: s.punten.filter((p) => toon(p.wanneer)).map((p) => {
      const auto = p.auto ? autoTekst(p.auto, ctx) : null;
      const eigen = (gegevens.waarden || {})[p.id] || '';
      const tekst = lijstTekst([p.vast || '', auto || '', eigen]);
      return { ...p, autoTekst: auto, eigen, tekst, leeg: !tekst };
    }),
  })).filter((s) => s.punten.length);
  return { secties, soort: soortInfo, ploegen };
}
