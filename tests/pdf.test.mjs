// Tests for lib/pdf-mini.js. Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PdfDoc, naarWinAnsi, breekAf, tekstBreedte } from '../lib/pdf-mini.js';

const alsTekst = (bytes) => String.fromCharCode(...bytes);

test('tekens: accenten blijven, symbolen worden vervangen, emoji verdwijnen', () => {
  assert.equal(naarWinAnsi('Kristel ★ Zélie'), 'Kristel * Zélie');
  assert.equal(naarWinAnsi('pad → maatregel ⚠ 🤿📞'), 'pad -> maatregel ! ');
  assert.equal(naarWinAnsi('¼ van de begindruk, 270°'), '¼ van de begindruk, 270°');
  assert.equal(naarWinAnsi('中'), '?');
});

test('afbreken houdt regels binnen de breedte', () => {
  const regels = breekAf('Enkele meters stijgen, 360 graden draaien en goed rondkijken, niet langer dan 30 seconden.', 150, 10);
  assert.ok(regels.length > 1);
  for (const r of regels) assert.ok(tekstBreedte(r, 10) <= 150, r);
  assert.deepEqual(breekAf('a\nb', 100, 10), ['a', 'b']);
});

test('een PDF heeft een kop, een geldige xref en het einde', () => {
  const doc = new PdfDoc({ titel: 'Test (duik)', voettekst: 'Duik 28/12' });
  doc.kop('Ploegenblad', { balk: true });
  doc.tekst('Testput – Zélie');
  doc.tabel([{ titel: 'Nr', breedte: 1 }, { titel: 'Naam', breedte: 4 }], [['1', 'An (3*D)'], ['2', 'Bart']]);
  const t = alsTekst(doc.bytes());
  assert.ok(t.startsWith('%PDF-1.4'));
  assert.ok(t.trimEnd().endsWith('%%EOF'));
  // startxref points at the xref table
  const start = Number(t.match(/startxref\n(\d+)/)[1]);
  assert.equal(t.slice(start, start + 4), 'xref');
  // each object offset is correct
  const offsets = [...t.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  offsets.forEach((o, i) => assert.ok(t.startsWith(`${i + 1} 0 obj`, o), 'object ' + (i + 1)));
  // é as octal escape (WinAnsi 0xE9 = 351), – as 0x96 = 226, parentheses escaped
  assert.match(t, /Z\\351lie/);
  assert.match(t, /\\226/);
  assert.match(t, /Test \\\(duik\\\)/);
});

test('lange tabellen lopen door op een nieuwe pagina', () => {
  const doc = new PdfDoc();
  doc.tabel([{ titel: 'Nr', breedte: 1 }], Array.from({ length: 120 }, (_, i) => [String(i + 1)]));
  assert.ok(doc.paginas.length >= 3);
  assert.match(alsTekst(doc.bytes()), /\/Count \d+/);
});

test('duik-PDF: 3 delen, geen telefoonnummers of noodcontacten van deelnemers', async () => {
  const { readFileSync } = await import('node:fs');
  const { maakDuikPdf, bestandsnaam } = await import('../js/pdfinhoud.js');
  const briefingCfg = JSON.parse(readFileSync(new URL('../config/briefing.json', import.meta.url), 'utf8'));
  const regels = JSON.parse(readFileSync(new URL('../config/regels.json', import.meta.url), 'utf8'));
  const ins = (id, naam, brevet) => ({ id, naam, antwoorden: { brevet, aantalDuiken: 80, volwassen: 'ja',
    telefoon: '0470 11 22 33', noodNaam: 'Mama Geheim', noodTel: '0499 99 99 99', keuringTot: '2027-01-01' } });
  const duik = { id: 'd', datum: '2026-12-28', uur: '10:00', locatie: 'Testput Zélie',
    ploegen: [{ id: 'p', leden: ['a', 'b'], duikleider: 'a', diepte: 18 }], briefing: { waarden: { maxDuur: '45 min' } } };
  const locatie = { naam: 'Testput Zélie', hulpnummers: [{ naam: 'Alarm', telefoon: '112' }], zuurstof: 'Koffer' };
  const doc = maakDuikPdf({ duik, locatie, deelnemers: [ins('a', 'An', '3*D'), ins('b', 'Bart', '2*D')], namen: () => null, briefingCfg, regels });
  const t = alsTekst(doc.bytes());
  for (const deel of ['Ploegenblad', 'Briefing', 'Noodplan', 'An \\(3*D\\)', 'Bart \\(2*D\\)', '18 m', '45 min', '112']) assert.ok(t.includes(deel), deel);
  for (const geheim of ['0470', '0499', 'Mama Geheim', '2027-01-01']) assert.ok(!t.includes(geheim), 'mag niet in PDF: ' + geheim);
  assert.ok(t.includes('(caisson\\)'), 'caisson-kop');
  assert.match(t, /ONTBREEKT/);
  assert.equal(bestandsnaam(duik), 'duik-2026-12-28-testput-zelie.pdf');
});

test('duik-PDF bevat de veiligheidscheck met plaats', async () => {
  const { readFileSync } = await import('node:fs');
  const { maakDuikPdf } = await import('../js/pdfinhoud.js');
  const briefingCfg = JSON.parse(readFileSync(new URL('../config/briefing.json', import.meta.url), 'utf8'));
  const regels = JSON.parse(readFileSync(new URL('../config/regels.json', import.meta.url), 'utf8'));
  const duik = { id: 'd', datum: '2026-12-28', ploegen: [], veiligheid: { punten: { aed: { ok: true, waar: 'Ingang zwembad' } } } };
  const t = alsTekst(maakDuikPdf({ duik, locatie: { naam: 'Put', zuurstof: 'Koffer' }, deelnemers: [], namen: () => null, briefingCfg, regels }).bytes());
  assert.match(t, /Veiligheidscheck \\\(1 van \d+ gecontroleerd\\\)/);
  assert.ok(t.includes('Ingang zwembad'));
  assert.ok(t.includes('(AED)'));
});
