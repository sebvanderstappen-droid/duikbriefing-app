// Tests for recognising WhatsApp registrations. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { herkenWhatsApp, zoekLeden } from '../js/whatsapp.js';

const LEDEN = [
  { id: 'l1', naam: 'Jan Peeters' },
  { id: 'l2', naam: 'Els Janssens' },
  { id: 'l3', naam: 'Pieter De Smet' },
  { id: 'l4', naam: 'An Claes' },
  { id: 'l5', naam: 'Koen Mertens', bijnamen: ['Koentje 🐠'] },
  { id: 'l6', naam: 'Jan Wouters' },
  { id: 'l7', naam: "Bart D'Hondt" },
];

const perNaam = (r) => Object.fromEntries(r.regels.filter((x) => x.lidId).map((x) => [x.lidId, x.status]));

test('PLAN test 4: "Jan ✅ / Els ik ook / Pieter +1"', () => {
  const leden = LEDEN.filter((l) => l.id !== 'l6'); // only one Jan in the club
  const r = herkenWhatsApp('Jan ✅ / Els ik ook / Pieter +1', leden);
  assert.deepEqual(perNaam(r), { l1: 'herkend', l2: 'herkend', l3: 'herkend' });
  assert.equal(r.meldingen.length, 1);
  assert.match(r.meldingen[0], /Pieter De Smet \+1/);
});

test('twee leden met dezelfde voornaam geeft twijfel', () => {
  const r = herkenWhatsApp('Jan', LEDEN);
  assert.equal(r.regels[0].status, 'twijfel');
  assert.deepEqual(r.regels[0].kandidaten.sort(), ['l1', 'l6']);
});

test('voornaam + eerste letter beslist', () => {
  assert.equal(zoekLeden('Jan P', LEDEN).lidId, 'l1');
  assert.equal(zoekLeden('jan w.', LEDEN).status, 'onbekend'); // the dot is removed by the parser, not by zoekLeden
  assert.equal(herkenWhatsApp('Jan W.', LEDEN).regels[0].lidId, 'l6');
});

test('onbekende naam wordt gemarkeerd', () => {
  const r = herkenWhatsApp('Marc Vermeulen', LEDEN);
  assert.equal(r.regels[0].status, 'onbekend');
  assert.equal(r.regels[0].naam, 'Marc Vermeulen');
});

test('tikfout geeft een suggestie, geen automatische keuze', () => {
  const r = herkenWhatsApp('Pieterr', LEDEN);
  assert.equal(r.regels[0].status, 'twijfel');
  assert.deepEqual(r.regels[0].kandidaten, ['l3']);
});

test('geexporteerde chat: de afzender schrijft in', () => {
  const chat = [
    '21/12/2026, 10:15 - Jan Peeters: Wie gaat er zaterdag mee naar Vodelée?',
    '21/12/2026, 10:16 - Els Janssens: ik ben erbij 👍',
    '21/12/2026, 10:20 - An Claes: +1 met mijn neef',
    '21/12/2026, 10:30 - Koentje 🐠: ik doe mee',
    '21/12/2026, 10:31 - Jan Peeters heeft Bart toegevoegd',
  ].join('\n');
  const r = herkenWhatsApp(chat, LEDEN);
  assert.equal(perNaam(r).l2, 'herkend');
  assert.equal(perNaam(r).l4, 'herkend');
  assert.equal(perNaam(r).l5, 'herkend'); // via the remembered nickname
  assert.equal(perNaam(r).l1, undefined, 'een vraag is geen inschrijving');
  assert.ok(r.meldingen.some((m) => m.startsWith('An Claes +1')));
});

test('gekopieerde berichten [datum uur] en afmelding', () => {
  const tekst = '[21/12/26 10:15] Pieter De Smet: ik ook\n[21/12/26 18:02] Pieter De Smet: sorry, kan toch niet ❌';
  const r = herkenWhatsApp(tekst, LEDEN);
  const p = r.regels.filter((x) => x.lidId === 'l3');
  assert.equal(p.length, 1, 'Pieter staat maar 1 keer in het resultaat');
  assert.equal(p[0].status, 'afmelding', 'het laatste bericht telt');
});

test('genummerde lijst met kop', () => {
  const tekst = 'Duik Zilvermeer 5/5 om 10u:\n1. Jan Peeters\n2. Els\n3. Bart D\'Hondt ✅\n4.';
  const r = herkenWhatsApp(tekst, LEDEN);
  assert.deepEqual(perNaam(r), { l1: 'herkend', l2: 'herkend', l7: 'herkend' });
  assert.equal(r.regels.filter((x) => x.status === 'onbekend').length, 0);
});

test('dezelfde persoon twee keer telt één keer', () => {
  const r = herkenWhatsApp('Els\nEls Janssens ✅', LEDEN);
  assert.equal(r.regels.filter((x) => x.lidId === 'l2').length, 1);
});

test('enkel opvulwoorden of lege regels geven niets', () => {
  const r = herkenWhatsApp('ik ook!\n\n👍👍\n<Media weggelaten>', LEDEN);
  assert.equal(r.regels.filter((x) => x.status !== 'genegeerd').length, 0);
});

test('HTML in de tekst blijft gewone tekst', () => {
  const r = herkenWhatsApp('<img src=x onerror=alert(1)>', LEDEN);
  assert.ok(r.regels.every((x) => x.status === 'genegeerd' || x.status === 'onbekend'));
});
