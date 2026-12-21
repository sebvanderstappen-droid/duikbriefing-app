// Test cases for every rule in config/regels.json: at least one good and one wrong team.
// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { controleerPloeg, kiesDuikleider, gebruiktNitrox, maakDuiker, rang, isAI, heeftNitroxBrevet, brevetKort, brevetLang } from '../js/regels.js';

const REGELS = JSON.parse(readFileSync(new URL('../config/regels.json', import.meta.url), 'utf8'));
console.log = () => {}; // keep test output readable

let teller = 0;
// d('3*D', { duiken: 120 })
function d(brevet, extra = {}) {
  const id = 'x' + (++teller);
  return {
    id, naam: extra.naam || `${brevet}-${id}`,
    brevet: brevet === 'k1D' ? 'geen' : brevet,
    kandidaat: brevet === 'k1D' ? '1*D' : extra.kandidaat || '',
    aantalDuiken: extra.duiken ?? 100,
    volwassen: extra.volwassen ?? true,
    nitroxBrevet: extra.nitroxBrevet ?? false,
    nitroxMengsel: extra.nitrox ?? false,
    mag60: extra.mag60 ?? false,
    ai: extra.ai ?? false,
    opleiding: extra.opleiding ?? false,
  };
}

// Check a team: first diver leads unless leider is given
function check(leden, { diepte = null, instructeur = false, leider, negeer } = {}) {
  const duikers = Object.fromEntries(leden.map((x) => [x.id, x]));
  const ploeg = { leden: leden.map((x) => x.id), duikleider: leider === null || !leden.length ? null : (leider || leden[0]).id, diepte, negeer };
  return controleerPloeg(ploeg, duikers, { instructeurAanwezig: instructeur }, REGELS);
}
const ids = (r) => r.bevindingen.filter((b) => !b.genegeerd).map((b) => b.regelId).sort();

test('elke regel in regels.json heeft tekst, bron met pagina, ernst en nagekeken', () => {
  for (const r of REGELS.regels) {
    assert.ok(r.id && r.tekst && r.voorwaarde, r.id);
    assert.match(r.bron, /p\. \d/, `${r.id}: bron zonder paginanummer`);
    assert.ok(['fout', 'waarschuwing'].includes(r.ernst), r.id);
    assert.equal(typeof r.nagekeken, 'boolean', r.id);
  }
});

test('ploeg-min-2', () => {
  assert.deepEqual(ids(check([d('3*D')])), ['ploeg-min-2']);
  assert.deepEqual(ids(check([])), [], 'een lege ploeg meldt niets');
  assert.deepEqual(ids(check([d('3*D'), d('2*D')])), []);
});

test('duikleider-aangeduid', () => {
  assert.ok(ids(check([d('3*D'), d('2*D')], { leider: null })).includes('duikleider-aangeduid'));
  assert.equal(check([d('3*D'), d('2*D')]).status, 'ok');
});

test('leider-instructeur: met kandidaat 1*D mag', () => {
  assert.equal(check([d('1*I'), d('k1D', { duiken: 0 })], { diepte: 10 }).status, 'ok');
  // a diver without brevet and not a candidate cannot be checked
  assert.deepEqual(ids(check([d('1*I'), d('geen')])), ['zelf-nakijken-ander-brevet']);
});

test('leider-ai: kandidaat 1*D heeft minstens 2 duiken', () => {
  assert.deepEqual(ids(check([d('AI'), d('k1D', { duiken: 2 })])), []);
  assert.deepEqual(ids(check([d('AI'), d('k1D', { duiken: 1 })])), ['leider-ai']);
});

test('leider-4d: overigen minstens 1*D', () => {
  assert.deepEqual(ids(check([d('4*D'), d('1*D', { duiken: 3 }), d('1*D', { duiken: 3 })])), []);
  assert.deepEqual(ids(check([d('4*D'), d('k1D')])), ['leider-4d']);
});

test('leider-3d: PLAN test 5 - 1*D met minder dan 15 duiken bij 3*D is rood', () => {
  const r = check([d('3*D'), d('1*D', { duiken: 12 })]);
  assert.equal(r.status, 'fout');
  assert.deepEqual(ids(r), ['leider-3d']);
  assert.match(r.bevindingen[0].bron, /p\. 16/);
});

test('leider-3d: goede en foute ploegen', () => {
  assert.deepEqual(ids(check([d('3*D'), d('1*D', { duiken: 15 }), d('2*D')])), []);
  assert.deepEqual(ids(check([d('3*D'), d('2*D'), d('2*D')])), []);
  assert.deepEqual(ids(check([d('3*D'), d('1*D', { duiken: 20 }), d('1*D', { duiken: 30 })])), ['leider-3d']);
  assert.deepEqual(ids(check([d('3*D'), d('k1D')])), ['leider-3d']);
});

test('leider-2d: met 3*D mag, met 1*D niet', () => {
  assert.deepEqual(ids(check([d('2*D'), d('3*D')])), []);
  assert.deepEqual(ids(check([d('2*D'), d('1*D')])), ['leider-2d']);
  // 2*D + 2*D + 3*D with the 2*D leading: not allowed (the 3*D should lead)
  assert.deepEqual(ids(check([d('2*D'), d('2*D'), d('3*D')])), ['leider-2d']);
});

test('leider-2d: 2*D + 2*D, beiden 18+', () => {
  const minderjarig = check([d('2*D', { duiken: 60 }), d('2*D', { duiken: 60, volwassen: false })]);
  assert.ok(ids(minderjarig).includes('leider-2d'));
  const ok = check([d('2*D', { duiken: 60 }), d('2*D', { duiken: 60 })]);
  assert.ok(!ids(ok).includes('leider-2d'));
});

test('2d-2d-voorwaarden: altijd een waarschuwing bij 2*D + 2*D, nooit bij 3*D + 2*D', () => {
  assert.ok(ids(check([d('2*D', { duiken: 60 }), d('2*D', { duiken: 60 })])).includes('2d-2d-voorwaarden'));
  assert.ok(!ids(check([d('3*D'), d('2*D')])).includes('2d-2d-voorwaarden'));
});

test('2d-2d-50-duiken: zonder instructeur elk 50 duiken', () => {
  const r = check([d('2*D', { duiken: 60 }), d('2*D', { duiken: 40 })]);
  assert.ok(ids(r).includes('2d-2d-50-duiken'));
  assert.equal(r.status, 'fout');
  const ok = check([d('2*D', { duiken: 50 }), d('2*D', { duiken: 50 })]);
  assert.ok(!ids(ok).includes('2d-2d-50-duiken'));
  assert.equal(ok.status, 'waarschuwing');
});

test('2d-2d-instructeur-beslist: met instructeur ter plaatse geen 50-duikenregel', () => {
  const r = check([d('2*D', { duiken: 20 }), d('2*D', { duiken: 20 })], { instructeur: true });
  assert.deepEqual(ids(r), ['2d-2d-instructeur-beslist', '2d-2d-voorwaarden']);
  assert.ok(!ids(check([d('2*D', { duiken: 60 }), d('2*D', { duiken: 60 })])).includes('2d-2d-instructeur-beslist'));
});

test('leider-1d: enkel kandidaat 2*D met minstens AI', () => {
  assert.deepEqual(ids(check([d('1*D', { kandidaat: '2*D' }), d('AI')])), []);
  assert.deepEqual(ids(check([d('1*D', { kandidaat: '2*D' }), d('4*D')])), ['leider-1d']);
  assert.deepEqual(ids(check([d('1*D'), d('1*I')])), ['leider-1d']);
});

test('andere-verboden: kandidaat 1*D kan geen duikleider zijn', () => {
  const k = d('k1D');
  const i = d('1*I');
  assert.deepEqual(ids(check([k, i], { leider: k })), ['andere-verboden']);
  assert.deepEqual(ids(check([k, i], { leider: i })), []);
});

test('diepte-max: laagste brevet bepaalt', () => {
  assert.deepEqual(ids(check([d('3*D'), d('1*D', { duiken: 20 })], { diepte: 20 })), []);
  const r = check([d('3*D'), d('1*D', { duiken: 20 })], { diepte: 25 });
  assert.deepEqual(ids(r), ['diepte-max']);
  assert.equal(r.maxDiepte, 20);
  assert.equal(check([d('1*I'), d('k1D')]).maxDiepte, 15);
  assert.equal(check([d('4*D'), d('3*D')]).maxDiepte, 40);
  assert.equal(check([d('4*D'), d('3*D', { mag60: true })]).maxDiepte, 60);
  assert.equal(check([d('4*D'), d('AI')]).maxDiepte, 40);
  assert.equal(check([d('4*D'), d('AI', { mag60: true })]).maxDiepte, 60);
});

test('diepte-max: 2*D + 2*D max 20 m, 3*D met twee 2*D max 30 m (keuze Sebastien)', () => {
  const twee = check([d('2*D', { duiken: 60 }), d('2*D', { duiken: 60 })], { diepte: 25 });
  assert.equal(twee.maxDiepte, 20);
  assert.ok(ids(twee).includes('diepte-max'));
  const drie = check([d('3*D'), d('2*D'), d('2*D')], { diepte: 30 });
  assert.equal(drie.maxDiepte, 30);
  assert.deepEqual(ids(drie), []);
});

test('nitrox-brevet', () => {
  assert.deepEqual(ids(check([d('3*D', { nitroxBrevet: true, nitrox: true }), d('2*D', { nitroxBrevet: true, nitrox: true })])), []);
  assert.deepEqual(ids(check([d('3*D', { nitroxBrevet: true, nitrox: true }), d('2*D', { nitrox: true })])), ['nitrox-brevet']);
});

test('nitrox-gemengd-leider: gemengde ploeg vraagt duikleider met nitroxbrevet', () => {
  assert.deepEqual(ids(check([d('3*D', { nitroxBrevet: true }), d('2*D', { nitroxBrevet: true, nitrox: true })])), []);
  assert.deepEqual(ids(check([d('3*D'), d('2*D', { nitroxBrevet: true, nitrox: true })])), ['nitrox-gemengd-leider']);
});

test('zelf nakijken: jeugd, ander brevet, opleiding', () => {
  assert.deepEqual(ids(check([d('1*I'), d('ZD')])), ['zelf-nakijken-jeugd']);
  assert.deepEqual(ids(check([d('3*D'), d('ander')])), ['zelf-nakijken-ander-brevet']);
  assert.deepEqual(ids(check([d('3*D'), d('2*D', { opleiding: true })])), ['zelf-nakijken-opleiding']);
  assert.deepEqual(ids(check([d('3*D'), d('2*D')])), []);
});

test('bewust negeren met notitie maakt de ploeg niet meer rood', () => {
  const leden = [d('3*D'), d('2*D', { nitroxBrevet: true, nitrox: true })];
  const r = check(leden, { negeer: { 'nitrox-gemengd-leider': 'NI Tom controleert mengsel' } });
  assert.equal(r.status, 'ok');
  assert.equal(r.bevindingen[0].genegeerd, 'NI Tom controleert mengsel');
});

test('automatische duikleider: hoogste brevet, dan meeste duiken', () => {
  const a = d('2*D'); const b = d('3*D', { duiken: 50 }); const c = d('3*D', { duiken: 200 });
  assert.equal(kiesDuikleider([a, b, c]), c.id);
});

test('nitroxmengsel herkennen', () => {
  assert.equal(gebruiktNitrox('EAN32'), true);
  assert.equal(gebruiktNitrox('32%'), true);
  assert.equal(gebruiktNitrox('Lucht'), false);
  assert.equal(gebruiktNitrox(''), false);
  assert.equal(gebruiktNitrox('21'), false);
});

test('inschrijving wordt duiker', () => {
  const x = maakDuiker({ id: 'i1', naam: 'Jan', antwoorden: { brevet: '1*D', aantalDuiken: 12, volwassen: 'ja', nitrox: 'nee', mengsel: '' } });
  assert.equal(x.aantalDuiken, 12);
  assert.equal(x.volwassen, true);
  assert.equal(x.nitroxMengsel, false);
});

// ---- AI as extra on 3*D or 4*D (Infomap p. 150 and p. 25) ----
const ins = (antwoorden) => ({ id: 'i', naam: 'Test', antwoorden: { aantalDuiken: 100, volwassen: 'ja', ...antwoorden } });

test('AI is een extra op 3*D of 4*D: rang AI, diepte van het basisbrevet (p. 25)', () => {
  const ai3 = maakDuiker(ins({ brevet: '3*D', ai: 'ja' }));
  const ai4 = maakDuiker(ins({ brevet: '4*D', ai: 'ja' }));
  assert.equal(rang(ai3), 5);
  assert.equal(rang(ai4), 5);
  assert.equal(check([ai4, d('4*D')]).maxDiepte, 60);
  assert.equal(check([ai3, d('4*D')]).maxDiepte, 40);
  assert.equal(check([maakDuiker(ins({ brevet: '3*D', ai: 'ja', mag60: 'ja' })), d('4*D')]).maxDiepte, 60);
});

test('AI-vinkje telt niet bij een ander brevet dan 3*D of 4*D', () => {
  assert.equal(isAI({ brevet: '2*D', ai: 'ja' }), false);
  assert.equal(rang(maakDuiker(ins({ brevet: '2*D', ai: 'ja' }))), 2);
  assert.equal(isAI({ brevet: '3*D', ai: 'nee' }), false);
});

test('AI als duikleider: regel leider-ai blijft gelden (goed en fout)', () => {
  const leider = () => maakDuiker(ins({ brevet: '4*D', ai: 'ja' }));
  assert.deepEqual(ids(check([{ ...leider(), id: 'L1' }, d('k1D', { duiken: 2 })])), []);
  assert.deepEqual(ids(check([{ ...leider(), id: 'L2' }, d('k1D', { duiken: 1 })])), ['leider-ai']);
});

test('oude gegevens: brevet "AI" zonder basis werkt zoals vroeger', () => {
  const oud = maakDuiker(ins({ brevet: 'AI' }));
  assert.equal(rang(oud), 5);
  assert.equal(check([oud, d('4*D')]).maxDiepte, 40);
  assert.equal(brevetKort({ brevet: 'AI' }), 'AI');
});

test('nitroxbrevet komt uit de extra brevetten; oude "nitrox: ja" telt tot je het aanpast', () => {
  assert.equal(heeftNitroxBrevet({ extraBrevetten: ['GND', 'TSD'] }), true);
  assert.equal(heeftNitroxBrevet({ extraBrevetten: ['ERD'] }), false);
  assert.equal(heeftNitroxBrevet({ nitrox: 'ja' }), true);
  assert.equal(heeftNitroxBrevet({ nitrox: 'ja', extraBrevetten: [] }), false);
  assert.equal(maakDuiker(ins({ brevet: '2*D', extraBrevetten: ['BND'], mengsel: 'EAN32' })).nitroxBrevet, true);
});

test('labels: badge en uitgebreide tekst', () => {
  assert.equal(brevetKort({ brevet: '4*D', ai: true }), 'AI');
  assert.equal(brevetLang({ brevet: '4*D', ai: 'ja', extraBrevetten: ['GND', 'TSD'] }), 'AI (4*D), GND, TSD');
  assert.equal(brevetLang({ brevet: '2*D', nitrox: true }), '2*D, nitrox');
});
