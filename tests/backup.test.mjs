// Tests for the back-up format. Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maakBackup, controleerBackup, bestandsnaamBackup } from '../js/backupformaat.js';

const DATA = {
  leden: [{ id: 'l1', naam: 'An', brevet: '3*D', telefoon: '0470 00 00 00' }],
  inschrijvingen: [{ id: 'i1', naam: 'An', duikId: 'd1', antwoorden: { brevet: '3*D' } }],
  duiken: [{ id: 'd1', datum: '2026-12-28', locatieId: 'put', ploegen: [] }],
  locaties: [{ id: 'put', naam: 'Put', hulpnummers: [{ naam: 'Alarm', telefoon: '112' }] }],
};

test('PLAN mijlpaal 5: back-up maken en terugzetten geeft dezelfde gegevens', () => {
  const b = maakBackup(DATA, '2026-12-21T10:00:00Z');
  const r = controleerBackup(JSON.stringify(b));
  assert.deepEqual(r.fouten, []);
  assert.deepEqual(r.telling, { leden: 1, inschrijvingen: 1, duiken: 1, locaties: 1 });
  assert.deepEqual(r.data.leden, DATA.leden);
  assert.deepEqual(r.data.duiken, DATA.duiken);
  assert.equal(r.data.locaties[0].id, 'put');
  assert.equal(r.data.locaties[0].hulpnummers[0].telefoon, '112');
  assert.equal(bestandsnaamBackup(b.gemaakt), 'duikbriefing-backup-2026-12-21.json');
});

test('geen back-up: kapotte JSON, ander formaat, locatiebestand, nieuwere versie', () => {
  assert.match(controleerBackup('{kapot').fouten[0], /geen geldige JSON/);
  assert.match(controleerBackup('{"a":1}').fouten[0], /geen back-up/);
  assert.match(controleerBackup('{"formaat":"duikbriefing-locatie","naam":"x"}').fouten[0], /locatiebestand/);
  assert.match(controleerBackup(JSON.stringify({ ...maakBackup(DATA), versie: 2 })).fouten[0], /nieuwere versie/);
  assert.equal(controleerBackup('{kapot').data, null);
});

test('ongeldige en dubbele items worden overgeslagen met een melding', () => {
  const b = maakBackup({ ...DATA, leden: [...DATA.leden, { id: 'l1', naam: 'Dubbel' }, { naam: 'zonder id' }, 'tekst'] });
  const r = controleerBackup(JSON.stringify(b));
  assert.equal(r.data.leden.length, 1);
  assert.equal(r.data.leden[0].naam, 'An');
  assert.equal(r.waarschuwingen.length, 3);
});

test('een lijst die geen lijst is, is een fout: niets wordt teruggezet', () => {
  const r = controleerBackup(JSON.stringify({ formaat: 'duikbriefing-backup', versie: 1, data: { leden: 'x' } }));
  assert.equal(r.data, null);
  assert.match(r.fouten[0], /geen lijst/);
});
