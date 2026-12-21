// Content of the dive PDF: team sheet, briefing, emergency plan. Pure (no DOM), tested in tests/pdf.test.mjs.
// Privacy: only name, brevet and depth of participants. No phone numbers, emergency contacts or medical dates.
import { PdfDoc } from '../lib/pdf-mini.js';
import { maakBriefing, veiligheidsOverzicht } from './briefinginhoud.js';
import { isAI } from './regels.js';

const ROOD = [179, 38, 30];
const GRIJS = [90, 90, 90];
const ROL = { ADV: 'ADV', duikleiders: 'duikleiders', duikers: 'duikers', schipper: 'schipper', helpers: 'helpers' };

function datumNL(iso) {
  const [j, m, d] = String(iso || '').split('-');
  return d ? `${d}/${m}/${j}` : '';
}

export function bestandsnaam(duik) {
  const plaats = String(duik.locatie || 'duik').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'duik';
  return `duik-${duik.datum || 'zonder-datum'}-${plaats}.pdf`;
}

function naamMetBrevet(ins) {
  const a = ins.antwoorden || {};
  const hoofd = a.brevet === 'AI' ? 'AI' : isAI(a) ? `AI, ${a.brevet}` : a.brevet;
  const brevet = [hoofd, a.kandidaat ? 'k' + a.kandidaat : ''].filter(Boolean).join(', ');
  return brevet ? `${ins.naam} (${brevet})` : ins.naam;
}

export function maakDuikPdf({ duik, locatie, deelnemers, namen, briefingCfg, regels }) {
  const titel = `Duik ${datumNL(duik.datum)}${duik.uur ? ' ' + duik.uur : ''}${duik.locatie ? ' - ' + duik.locatie : ''}`;
  const doc = new PdfDoc({ titel, voettekst: `${titel}  -  De app adviseert, de duikleider beslist` });
  const { secties, ploegen } = maakBriefing(briefingCfg, { duik, locatie, deelnemers, regels, namen });
  const waarden = (duik.briefing && duik.briefing.waarden) || {};
  const perId = Object.fromEntries(deelnemers.map((i) => [i.id, i]));

  // ---- 1. Team sheet ----
  doc.kop('Ploegenblad', { balk: true });
  doc.tekst(titel, { grootte: 13, vet: true, na: 2 });
  doc.tekst([
    `ADV: ${(duik.adv && namen(duik.adv)) || '-'}`,
    `Duikleider: ${(duik.duikleider && namen(duik.duikleider)) || '-'}`,
    duik.boot ? `Bootduik, schipper: ${duik.schipper || '-'}` : '',
    duik.helpers ? `Oppervlakteveiligheid: ${duik.helpers}` : '',
  ].filter(Boolean).join('   |   '), { na: 2 });
  doc.tekst(`Maximumduikduur: ${waarden.maxDuur || '..........'}    Deelnemers: ${deelnemers.length}    Ploegen: ${ploegen.length}`, { na: 8 });

  const ploegRijen = (duik.ploegen || [])
    .map((p) => ({ ...p, leden: (p.leden || []).filter((id) => perId[id]) }))
    .filter((p) => p.leden.length)
    .map((p, i) => {
      const leider = p.duikleider && perId[p.duikleider] ? perId[p.duikleider] : perId[p.leden[0]];
      const mede = p.leden.filter((id) => id !== leider.id).map((id) => naamMetBrevet(perId[id]));
      return [String(i + 1), naamMetBrevet(leider), mede.join('\n'), p.diepte !== null && p.diepte !== undefined ? `${p.diepte} m` : '', '', '', '', ''];
    });
  if (ploegRijen.length) {
    doc.tabel([
      { titel: 'Nr', breedte: 0.5 }, { titel: 'Duikleider', breedte: 2.4 }, { titel: 'Mededuiker(s)', breedte: 2.8 },
      { titel: 'Diepte', breedte: 0.9 }, { titel: 'Uur in', breedte: 0.9 }, { titel: 'Uur uit', breedte: 0.9 },
      { titel: 'Druk start/eind', breedte: 1.2 }, { titel: 'Opmerking / proef', breedte: 1.8 },
    ], ploegRijen, { minHoogte: 30 });
  } else {
    doc.tekst('Nog geen ploegen gemaakt.', { kleur: ROOD });
  }
  const ingedeeld = new Set((duik.ploegen || []).flatMap((p) => p.leden || []));
  const vrij = deelnemers.filter((i) => !ingedeeld.has(i.id));
  if (vrij.length) doc.tekst(`Nog niet ingedeeld: ${vrij.map(naamMetBrevet).join(', ')}`, { kleur: ROOD });
  doc.tekst('Uur in/uit en druk vul je aan de waterkant in.', { grootte: 8, kleur: GRIJS });

  // ---- 2. Briefing ----
  doc.nieuwePagina();
  doc.kop('Briefing', { balk: true });
  for (const s of secties) {
    doc.kop(s.titel, { grootte: 12 });
    for (const p of s.punten) {
      const voor = (p.voorWie || []).map((r) => ROL[r] || r).join(', ');
      doc.tekst(`${p.label}${p.verplicht ? ' *' : ''}`, { vet: true, na: 0 });
      if (voor) doc.tekst(`voor: ${voor}`, { grootte: 8, kleur: GRIJS, na: 0 });
      doc.tekst(p.tekst || (p.verplicht ? 'Nog niet ingevuld (verplicht)' : '-'), { inspring: 10, kleur: p.leeg && p.verplicht ? ROOD : undefined, na: 6 });
    }
  }
  doc.tekst('* verplicht item (NELOS Infomap Sportduiken 2026, 8.4 Briefing).', { grootte: 8, kleur: GRIJS });

  // ---- 3. Emergency plan: only what is in the location file ----
  doc.nieuwePagina();
  doc.kop('Noodplan' + (locatie ? ': ' + locatie.naam : ''), { balk: true, kleur: ROOD });
  const loc = locatie || {};
  if (!locatie) doc.tekst('Geen locatie gekozen: het noodplan is leeg. Kies een locatie in de app.', { vet: true, kleur: ROOD });
  const ontbreekt = (wat) => doc.tekst(`${wat}: ONTBREEKT`, { vet: true, kleur: ROOD, inspring: 10 });
  const blok = (kop, tekst) => {
    doc.tekst(kop, { vet: true, na: 0 });
    if (tekst) doc.tekst(tekst, { grootte: 12, inspring: 10, na: 6 });
    else ontbreekt(kop);
  };
  const contacten = (kop, lijst) => {
    doc.tekst(kop, { vet: true, na: 0 });
    if (!lijst || !lijst.length) { ontbreekt(kop); return; }
    for (const c of lijst) {
      doc.tekst(`${c.naam || ''}${c.telefoon ? '   tel. ' + c.telefoon : ''}`, { grootte: 12, vet: true, inspring: 10, na: 0 });
      const extra = [c.adres, c.opmerking].filter(Boolean).join(' - ');
      if (extra) doc.tekst(extra, { grootte: 9, inspring: 10, kleur: GRIJS, na: 0 });
    }
    doc.ruimte(6);
  };
  contacten('Hulpnummers', loc.hulpnummers);
  blok('Adres duikplaats (doorgeven aan hulpdiensten)', [loc.adres, loc.gps ? 'GPS: ' + loc.gps : ''].filter(Boolean).join('\n'));
  if (loc.toegangHulpdiensten) blok('Toegang hulpdiensten', loc.toegangHulpdiensten);
  const vo = veiligheidsOverzicht(briefingCfg, duik, locatie);
  const check = Object.fromEntries(vo.punten.map((p) => [p.id, p]));
  const plaats = (id) => (check[id] && check[id].waar) || loc[id] || '';
  blok('Zuurstof', plaats('zuurstof'));
  blok('EHBO-koffer', plaats('ehbo'));
  if (plaats('aed')) blok('AED', plaats('aed'));
  blok('Telefoonbereik', loc.telefoonbereik);
  contacten('Dichtstbijzijnde ziekenhuis', loc.ziekenhuizen);
  contacten('Hyperbaar centrum (caisson)', loc.caissons);

  if (vo.totaal) {
    doc.kop(`Veiligheidscheck (${vo.aantalOk} van ${vo.totaal} gecontroleerd)`, { grootte: 12 });
    doc.tabel([{ titel: 'OK', breedte: 0.5 }, { titel: 'Wat', breedte: 3.2 }, { titel: 'Waar', breedte: 2 }, { titel: 'Wie', breedte: 1.3 }],
      vo.punten.map((p) => [p.ok ? 'v' : '', p.label, p.waar, p.wie]));
  }
  const taken = Object.entries((duik.briefing && duik.briefing.taken) || {}).filter(([, w]) => w);
  if (taken.length) {
    doc.kop('Wie doet wat?', { grootte: 12 });
    doc.tabel([{ titel: 'Actie', breedte: 3 }, { titel: 'Wie', breedte: 2 }], taken);
  }
  if (briefingCfg.hulpdienstenVerwittigen) {
    doc.kop('Hulpdiensten verwittigen', { grootte: 12 });
    briefingCfg.hulpdienstenVerwittigen.stappen.forEach((s, i) => doc.tekst(`${i + 1}. ${s}`, { inspring: 10, na: 1 }));
    doc.tekst('Bron: ' + briefingCfg.hulpdienstenVerwittigen.bron, { grootte: 8, kleur: GRIJS });
  }
  if (loc.nazorg && loc.nazorg.length) contacten('Nazorg en verzekering', loc.nazorg);
  if (loc.bron || loc.nagekekenOp) {
    doc.tekst(`Gegevens locatie: ${loc.bron || '?'}${loc.nagekekenOp ? ', nagekeken op ' + loc.nagekekenOp : ''}`, { grootte: 8, kleur: GRIJS });
  }
  return doc;
}
