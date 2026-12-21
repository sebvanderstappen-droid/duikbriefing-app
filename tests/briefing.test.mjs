// Tests for the briefing content. Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { maakBriefing, reservedruk, veiligheidsOverzicht } from '../js/briefinginhoud.js';

const cfg = JSON.parse(readFileSync(new URL('../config/briefing.json', import.meta.url), 'utf8'));
const regels = JSON.parse(readFileSync(new URL('../config/regels.json', import.meta.url), 'utf8'));

const ins = (id, naam, brevet, extra = {}) => ({ id, naam, antwoorden: { brevet, aantalDuiken: 100, volwassen: 'ja', ...extra } });
const deelnemers = [ins('a', 'An', '3*D'), ins('b', 'Bart', '2*D'), ins('c', 'Cis', '3*D', { nitrox: 'ja', mengsel: 'Nitrox 32' })];
const locatie = { naam: 'Put', gevaren: ['Steil pad naar het water'], inUitstap: 'Trap', zuurstof: 'Koffer aan de steiger', ehbo: 'Idem' };

function punt(briefing, id) {
  return briefing.secties.flatMap((s) => s.punten).find((p) => p.id === id);
}

test('elk punt in briefing.json heeft id, label en bron', () => {
  const ids = new Set();
  for (const s of cfg.secties) for (const p of s.punten) {
    assert.ok(p.id && p.label && p.bron, JSON.stringify(p));
    assert.ok(!ids.has(p.id), 'dubbele id ' + p.id);
    ids.add(p.id);
  }
});

test('reservedruk volgt Infomap p. 31: ¼ tot 30 m, 1/3 vanaf 31 m', () => {
  assert.match(reservedruk(30), /¼/);
  assert.match(reservedruk(31), /1\/3/);
  assert.match(reservedruk(null), /Vul de geplande diepte/);
});

test('recreatieve duik zonder boot en nitrox: geen diep-, boot- of nitroxpunten', () => {
  const duik = { ploegen: [{ id: 'p1', leden: ['a', 'b'], duikleider: 'a', diepte: 18 }] };
  const b = maakBriefing(cfg, { duik, locatie, deelnemers: deelnemers.slice(0, 2), regels });
  assert.equal(punt(b, 'nultijd'), undefined);
  assert.equal(punt(b, 'schipper'), undefined);
  assert.equal(punt(b, 'nitroxmengsels'), undefined);
  assert.match(punt(b, 'reservedruk').tekst, /¼/);
  assert.match(punt(b, 'ploegen').tekst, /An ★, Bart · 18 m/);
});

test('diepe bootduik met nitrox toont de extra punten en de mengsels', () => {
  const duik = { boot: true, schipper: 'Kapitein Jan', ploegen: [{ id: 'p1', leden: ['a', 'c'], duikleider: 'a', diepte: 35 }] };
  const b = maakBriefing(cfg, { duik, locatie, deelnemers, regels });
  assert.ok(punt(b, 'nultijd'));
  assert.ok(punt(b, 'decoplan'));
  assert.match(punt(b, 'schipper').tekst, /Kapitein Jan/);
  assert.match(punt(b, 'nitroxmengsels').tekst, /Cis: Nitrox 32/);
  assert.match(punt(b, 'reservedruk').tekst, /1\/3/);
});

test('geplande diepte dieper dan de duikplaats geeft een waarschuwing', () => {
  const duik = { ploegen: [{ id: 'p1', leden: ['a', 'b'], duikleider: 'a', diepte: 28 }] };
  const t = punt(maakBriefing(cfg, { duik, locatie: { ...locatie, maxDiepte: 25 }, deelnemers, regels }), 'maxDiepte').tekst;
  assert.match(t, /dieper dan de duikplaats \(25 m\)/);
});

test('risico\'s: vaste gevaren van de locatie plus risico\'s van vandaag', () => {
  const duik = { ploegen: [], briefing: { risicos: [{ tekst: 'Boeien: er wordt gevist', maatregel: 'Wegblijven van de lijnen' }] } };
  const b = maakBriefing(cfg, { duik, locatie, deelnemers: [], regels });
  const t = punt(b, 'risicos').tekst;
  assert.match(t, /Steil pad/);
  assert.match(t, /Boeien: er wordt gevist → Wegblijven/);
});

test('zonder locatie meldt het noodplanpunt dat zuurstof ontbreekt', () => {
  const b = maakBriefing(cfg, { duik: { ploegen: [] }, locatie: null, deelnemers: [], regels });
  assert.match(punt(b, 'noodplan').tekst, /Zuurstof: ONTBREEKT/);
  assert.equal(punt(b, 'inUitstap').leeg, true);
});

test('enkel ingevulde taken komen in de briefing', () => {
  const duik = { ploegen: [], briefing: { taken: { 'Zuurstof toedienen': 'Kristel', 'Diagnose stellen': '' } } };
  const t = punt(maakBriefing(cfg, { duik, locatie, deelnemers: [], regels }), 'noodplan').tekst;
  assert.match(t, /Zuurstof toedienen: Kristel/);
  assert.doesNotMatch(t, /Diagnose/);
});

test('veiligheidscheck: elk punt heeft een bron; AED staat als eigen aanvulling', () => {
  for (const p of cfg.veiligheidscheck.punten) assert.ok(p.id && p.label && p.bron, p.id);
  assert.match(cfg.veiligheidscheck.punten.find((p) => p.id === 'aed').bron, /Eigen aanvulling/);
});

test('veiligheidscheck: plaats uit de locatie, tenzij vandaag anders ingevuld', () => {
  const duik = { helpers: 'Kristel', veiligheid: { punten: { zuurstof: { ok: true, waar: 'In de auto van Jan', wie: 'Jan' }, ehbo: { ok: false } }, opp: { standby: 'Ploeg 3' } } };
  const v = veiligheidsOverzicht(cfg, duik, { ...locatie, aed: 'Ingang duikcentrum' });
  const p = Object.fromEntries(v.punten.map((x) => [x.id, x]));
  assert.equal(p.zuurstof.waar, 'In de auto van Jan');
  assert.equal(p.ehbo.waar, 'Idem');
  assert.equal(p.ehbo.waarUitLocatie, true);
  assert.equal(p.aed.waar, 'Ingang duikcentrum');
  assert.equal(v.aantalOk, 1);
  assert.equal(v.opp.wie, 'Kristel');
  assert.equal(v.opp.standby, 'Ploeg 3');
});

test('briefing toont de veiligheidscheck en de oppervlakteveiligheid', () => {
  const duik = { ploegen: [], helpers: 'Kristel', veiligheid: { punten: { water: { ok: true, waar: 'Koelbox' } }, opp: { plaats: 'Aan de steiger', aanmelden: 'Lijst bij Kristel' } } };
  const b = maakBriefing(cfg, { duik, locatie, deelnemers: [], regels });
  const veilig = punt(b, 'veiligheid').tekst;
  assert.match(veilig, /1 van \d+ gecontroleerd/);
  assert.match(veilig, /\[OK\] Drinkwater aanwezig - Koelbox/);
  assert.match(veilig, /\[NOG NIET\] Zuurstof/);
  assert.match(punt(b, 'helpers').tekst, /Wie: Kristel\nWaar: Aan de steiger/);
  assert.match(punt(b, 'aanmelden').tekst, /Lijst bij Kristel/);
});
