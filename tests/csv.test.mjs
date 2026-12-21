// Tests for the CSV import. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leesCSV, importeerLeden, leesBrevet, leesDatum, leesJaNee } from '../js/csv.js';

const CODES = ['1*D', '2*D', '3*D', '4*D', 'AI', '1*I', '2*I', '3*I', 'BND', 'GND', 'NI', 'BD', 'ZD', 'GD', 'geen', 'ander'];

test('CSV met 10 leden geeft 10 leden met brevet (PLAN test 1)', () => {
  const regels = ['naam;brevet;nitrox;aantal duiken;18+'];
  for (let i = 1; i <= 10; i++) regels.push(`Lid ${i};${(i % 4) + 1}*D;nee;${i * 5};ja`);
  const { leden, fouten } = importeerLeden(regels.join('\r\n'), CODES);
  assert.equal(fouten.length, 0);
  assert.equal(leden.length, 10);
  assert.ok(leden.every((l) => /^\d\*D$/.test(l.brevet)));
});

test('scheiding met komma en aanhalingstekens', () => {
  const { scheiding, rijen } = leesCSV('naam,opmerking\n"Peeters, Jan","zegt ""hallo"""\n');
  assert.equal(scheiding, ',');
  assert.deepEqual(rijen[1], ['Peeters, Jan', 'zegt "hallo"']);
});

test('voornaam + achternaam worden samengevoegd', () => {
  const { leden } = importeerLeden('Voornaam;Familienaam;Brevet\nEls;Janssens;2*\n', CODES);
  assert.equal(leden[0].naam, 'Els Janssens');
  assert.equal(leden[0].brevet, '2*D');
});

test('regel zonder naam wordt overgeslagen met uitleg', () => {
  const { leden, fouten } = importeerLeden('naam;brevet\n;1*D\nJan;1*D\n', CODES);
  assert.equal(leden.length, 1);
  assert.match(fouten[0], /Regel 2/);
});

test('onbekend brevet geeft een waarschuwing, geen crash', () => {
  const { leden, waarschuwingen } = importeerLeden('naam;brevet\nJan;Open Water\n', CODES);
  assert.equal(leden[0].brevet, '');
  assert.match(waarschuwingen.join(' '), /Open Water/);
});

test('geen naamkolom geeft een duidelijke fout', () => {
  const { leden, fouten } = importeerLeden('wie;brevet\nJan;1*D\n', CODES);
  assert.equal(leden.length, 0);
  assert.match(fouten[0], /kolom "naam"/);
});

test('geboortedatum wordt 18+ ja/nee en niet bewaard', () => {
  const { leden } = importeerLeden('naam;geboortedatum\nKind;01/01/2015\nVolwassene;01/01/1980\n', CODES);
  assert.equal(leden[0].volwassen, false);
  assert.equal(leden[1].volwassen, true);
  assert.equal('geboortedatum' in leden[0], false);
});

test('brevetnotaties', () => {
  assert.equal(leesBrevet('1*', CODES), '1*D');
  assert.equal(leesBrevet('3 ster', CODES), '3*D');
  assert.equal(leesBrevet('2*I', CODES), '2*I');
  assert.equal(leesBrevet('ai', CODES), 'AI');
  assert.equal(leesBrevet('PADI OW', CODES), null);
});

test('datums en ja/nee', () => {
  assert.equal(leesDatum('31/12/2026'), '2026-12-31');
  assert.equal(leesDatum('2026-02-30'), null);
  assert.equal(leesJaNee('JA'), true);
  assert.equal(leesJaNee('GND'), true);
  assert.equal(leesJaNee('misschien'), null);
});

test('CSV: AI wordt een vinkje, nitroxkolom wordt extra brevet', async () => {
  const { importeerLeden } = await import('../js/csv.js');
  const tekst = 'naam;brevet;nitrox\nAn;AI;GND\nBart;3*D;ja\nCis;2*D;nee';
  const r = importeerLeden(tekst, ['1*D', '2*D', '3*D', '4*D', 'AI', '1*I', '2*I', '3*I', 'geen', 'ander']);
  const [an, bart, cis] = r.leden;
  assert.equal(an.brevet, '');
  assert.equal(an.ai, true);
  assert.deepEqual(an.extraBrevetten, ['GND']);
  assert.match(r.waarschuwingen.join(' '), /AI is een extra/);
  assert.deepEqual(bart.extraBrevetten, ['nitrox']);
  assert.deepEqual(cis.extraBrevetten, []);
});
