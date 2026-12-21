// Tests for the location file format. Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { leesLocatieBestand, valideerLocatie, ontbrekendNoodplan, naarBestand, maakId } from '../js/locatieformaat.js';

const SJABLOON = readFileSync(new URL('../locaties/_sjabloon.json', import.meta.url), 'utf8');

const VOLLEDIG = {
  formaat: 'duikbriefing-locatie', versie: 1, naam: 'Oefenput', adres: 'Straat 1', telefoonbereik: 'Goed',
  zuurstof: 'Koffer', ehbo: 'Koffer', hulpnummers: [{ naam: 'Alarm', telefoon: '112' }],
  ziekenhuizen: [{ naam: 'ZH', telefoon: '011 00 00 00' }], caissons: [{ naam: 'C', telefoon: '+32 3 000 00 00' }],
};

test('het sjabloon is een geldig locatiebestand', () => {
  const r = leesLocatieBestand(SJABLOON);
  assert.equal(r.fouten.length, 0);
  assert.equal(r.locaties.length, 1);
  assert.equal(r.locaties[0].caissons.length, 2);
});

test('PLAN test 6: een volledige locatie komt binnen zonder waarschuwingen', () => {
  const r = leesLocatieBestand(JSON.stringify(VOLLEDIG));
  assert.deepEqual(r.fouten, []);
  assert.deepEqual(r.waarschuwingen, []);
  assert.equal(r.locaties[0].id, 'oefenput');
});

test('ontbrekende noodplanstukken worden gemeld', () => {
  const { caissons, ...zonder } = VOLLEDIG;
  const r = valideerLocatie(zonder);
  assert.ok(r.locatie);
  assert.deepEqual(ontbrekendNoodplan(r.locatie), ['Hyperbaar centrum (caisson)']);
  assert.match(r.waarschuwingen.join(' '), /noodplan onvolledig/);
});

test('geen naam of verkeerd formaat is een fout', () => {
  assert.equal(valideerLocatie({ formaat: 'duikbriefing-locatie', adres: 'x' }).locatie, null);
  assert.match(valideerLocatie({ formaat: 'iets-anders', naam: 'x' }).fouten[0], /geen locatiebestand/);
  assert.match(valideerLocatie({ naam: 'x', versie: 2 }).fouten[0], /versie 2/);
});

test('kapotte JSON geeft een duidelijke fout', () => {
  const r = leesLocatieBestand('{ "naam": "Zilvermeer", ');
  assert.match(r.fouten[0], /geen geldige JSON/);
});

test('vreemd telefoonnummer en onbekend veld geven een waarschuwing', () => {
  const r = valideerLocatie({ ...VOLLEDIG, caissons: [{ naam: 'C', telefoon: 'bel Jan' }], kleur: 'blauw' });
  const tekst = r.waarschuwingen.join(' ');
  assert.match(tekst, /bel Jan/);
  assert.match(tekst, /kleur/);
});

test('HTML en stuurtekens blijven gewone tekst, lange tekst wordt ingekort', () => {
  const r = valideerLocatie({ naam: '<img src=x onerror=alert(1)>\u0007', opmerkingen: 'x'.repeat(5000) });
  assert.equal(r.locatie.naam, '<img src=x onerror=alert(1)>');
  assert.equal(r.locatie.opmerkingen.length, 2000);
});

test('lijst van locaties en { locaties: [...] }', () => {
  assert.equal(leesLocatieBestand(JSON.stringify([VOLLEDIG, { ...VOLLEDIG, naam: 'Tweede' }])).locaties.length, 2);
  assert.equal(leesLocatieBestand(JSON.stringify({ locaties: [VOLLEDIG] })).locaties.length, 1);
});

test('exporteren en opnieuw importeren geeft dezelfde locatie', () => {
  const eerst = valideerLocatie(VOLLEDIG).locatie;
  const terug = leesLocatieBestand(naarBestand(eerst)).locaties[0];
  assert.deepEqual(terug, eerst);
});

test('id uit naam', () => {
  assert.equal(maakId('Vodelée – Put'), 'vodelee-put');
});
