// Recognise registrations in text pasted from a WhatsApp group.
// Pure functions (no DOM), tested in tests/whatsapp.test.mjs.
//
// Understands:
//  - exported chat lines:   21/12/2026, 10:15 - Jan Peeters: ik doe mee
//  - copied messages:       [21/12/26 10:15] Jan Peeters: ik ook
//  - lists:                 1. Jan ✅  /  - Els  /  Jan, Els, Pieter +1
// Result per line: herkend (one member), twijfel (several possible members),
// onbekend (no member), afmelding (says no) or genegeerd (not a name).

import { normaliseerNaam } from './ui.js';

const CHAT_EXPORT = /^(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),?\s+(\d{1,2}[:.]\d{2})(?:\s*[ap]\.?\s?m\.?)?\s+[-–]\s+([^:]{1,60}):\s?(.*)$/i;
const CHAT_KOPIE = /^\[(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),?\s+(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?)(?:\s*[ap]\.?\s?m\.?)?\]\s*([^:]{1,60}):\s?(.*)$/i;
const CHAT_SYSTEEM = /^\[?\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},?\s+\d{1,2}[:.]\d{2}/;

const LIJSTTEKEN = /^\s*(?:\d{1,3}\s*[.)]|[-*•·–])\s*/;
const PLUS = /\+\s?(\d)\b/;
const AFMELDING = /❌|✖|✗|👎|\b(niet|afgemeld|afmelden|afmelding|helaas|uitschrijven|uitgeschreven|kan niet)\b/i;
const EMOJI = /[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}\u200d\uFE0F\u2713\u2717]/gu;

// Words that are not part of a name ("ik doe ook mee", "graag", ...)
const STOPWOORDEN = new Set([
  'ik', 'ook', 'doe', 'doen', 'mee', 'graag', 'aanwezig', 'present', 'ja', 'jaa', 'yes', 'ok', 'oke', 'okay',
  'zeker', 'erbij', 'ben', 'er', 'bij', 'inschrijven', 'ingeschreven', 'schrijf', 'me', 'mij', 'in', 'aub', 'ajb',
  'top', 'super', 'tof', 'cool', 'present', 'hier', 'count', 'partant', 'moi', 'aussi', 'oui', 'ingeschreven',
  'nog', 'plaats', 'please', 'pls', 'svp', 'dank', 'merci', 'x',
]);

function schoonRegel(tekst) {
  return String(tekst || '').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e]/g, '').trim();
}

// Remove list markers, emoji, +N and filler words. Returns { naam, plus, afmelding, woorden, cijfers }
export function ontleedStuk(stuk) {
  let t = stuk.replace(LIJSTTEKEN, '');
  const afmelding = AFMELDING.test(t);
  const plusMatch = t.match(PLUS);
  const plus = plusMatch ? Number(plusMatch[1]) : 0;
  t = t.replace(PLUS, ' ').replace(EMOJI, ' ');
  const cijfers = /\d/.test(t);
  t = t.replace(/[^\p{L}\p{M}\s'’-]/gu, ' ');
  const woorden = t.split(/\s+/).filter(Boolean);
  const naamWoorden = woorden.filter((w) => !STOPWOORDEN.has(normaliseerNaam(w)) && !/^(niet|helaas|afgemeld|kan|sorry)$/i.test(w));
  return { naam: naamWoorden.join(' '), plus, afmelding, woorden: naamWoorden.length, cijfers };
}

function afstand(a, b) {
  // Levenshtein distance, small strings only
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return d[a.length][b.length];
}

// Every word of the typed name must be the start of a different word of the member's name.
function woordenPassen(gezocht, lidWoorden, vergelijk) {
  const vrij = [...lidWoorden];
  return gezocht.every((g) => {
    const i = vrij.findIndex((w) => vergelijk(g, w));
    if (i < 0) return false;
    vrij.splice(i, 1);
    return true;
  });
}

// Find members for a typed name. Returns { status, lidId, kandidaten }
const zonderEmoji = (t) => normaliseerNaam(String(t || '').replace(EMOJI, ' '));

export function zoekLeden(naam, leden) {
  const n = zonderEmoji(naam);
  if (!n) return { status: 'genegeerd', kandidaten: [] };

  const exact = leden.filter((l) => zonderEmoji(l.naam) === n
    || (l.bijnamen || []).some((b) => zonderEmoji(b) === n));
  if (exact.length === 1) return { status: 'herkend', lidId: exact[0].id, kandidaten: [] };
  if (exact.length > 1) return { status: 'twijfel', kandidaten: exact.map((l) => l.id) };

  const gezocht = n.split(' ');
  const woordenVan = (l) => normaliseerNaam(l.naam).split(' ');

  // Whole words: "Jan" matches "Jan Peeters", "Peeters" too
  const heel = leden.filter((l) => woordenPassen(gezocht, woordenVan(l), (g, w) => g === w));
  if (heel.length === 1) return { status: 'herkend', lidId: heel[0].id, kandidaten: [] };
  if (heel.length > 1) return { status: 'twijfel', kandidaten: heel.map((l) => l.id) };

  // Start of words: "Jan P" matches "Jan Peeters"
  const begin = leden.filter((l) => woordenPassen(gezocht, woordenVan(l), (g, w) => w.startsWith(g)));
  if (begin.length === 1) return { status: 'herkend', lidId: begin[0].id, kandidaten: [] };
  if (begin.length > 1) return { status: 'twijfel', kandidaten: begin.map((l) => l.id) };

  // Typing error of one letter (words of 4+ letters): only a suggestion
  const tikfout = leden.filter((l) => woordenPassen(gezocht, woordenVan(l),
    (g, w) => g === w || (g.length >= 4 && afstand(g, w) <= 1)));
  if (tikfout.length) return { status: 'twijfel', kandidaten: tikfout.map((l) => l.id) };

  return { status: 'onbekend', kandidaten: [] };
}

function splitsLijst(tekst) {
  // "Jan / Els", "Jan, Els; Pieter", "Jan & Els". "Pieter +1" stays one piece.
  return tekst.split(/\s*\/\s*|[,;&]/).map((s) => s.trim()).filter(Boolean);
}

// Main entry. leden: [{ id, naam, bijnamen? }]
export function herkenWhatsApp(tekst, leden) {
  const regels = String(tekst || '').slice(0, 50000).split(/\r?\n/).map(schoonRegel).filter(Boolean);
  const resultaten = [];

  for (const regel of regels) {
    const chat = regel.match(CHAT_EXPORT) || regel.match(CHAT_KOPIE);
    if (chat) {
      const afzender = chat[3].replace(EMOJI, ' ').replace(/\s+/g, ' ').trim();
      const bericht = chat[4];
      if (LIJSTTEKEN.test(bericht) && /\p{L}/u.test(bericht.replace(LIJSTTEKEN, ''))) {
        // The sender posts (a line of) the list itself
        verwerkStuk(bericht, regel, resultaten, leden);
      } else if (/\?\s*$/.test(bericht)) {
        // A question ("Wie gaat er mee?") is not a registration
        resultaten.push({ bron: regel, naam: afzender, status: 'genegeerd', reden: 'vraag' });
      } else {
        const o = ontleedStuk(bericht);
        voegToe(resultaten, leden, { bron: regel, naam: afzender, plus: o.plus, afmelding: o.afmelding });
      }
      continue;
    }
    if (CHAT_SYSTEEM.test(regel)) {
      resultaten.push({ bron: regel, naam: '', status: 'genegeerd', reden: 'bericht van WhatsApp zelf' });
      continue;
    }
    if (/<.*weggelaten>|<media omitted>/i.test(regel)) continue;
    for (const stuk of splitsLijst(regel)) verwerkStuk(stuk, regel, resultaten, leden);
  }

  return samenvoegen(resultaten, leden);
}

function verwerkStuk(stuk, bron, resultaten, leden) {
  const o = ontleedStuk(stuk);
  if (!o.naam) return; // only filler words ("ik ook")
  if (o.cijfers || o.woorden > 4 || /:\s*$/.test(stuk)) {
    resultaten.push({ bron, naam: stuk, status: 'genegeerd', reden: 'lijkt geen naam' });
    return;
  }
  voegToe(resultaten, leden, { bron, naam: o.naam, plus: o.plus, afmelding: o.afmelding });
}

function voegToe(resultaten, leden, { bron, naam, plus, afmelding }) {
  const m = zoekLeden(naam, leden);
  resultaten.push({
    bron, naam, plus,
    status: afmelding && m.status !== 'genegeerd' ? 'afmelding' : m.status,
    lidId: m.lidId || null,
    kandidaten: m.kandidaten,
  });
}

// One line per member; a later message wins (sign up, then "toch niet" = afmelding).
function samenvoegen(resultaten, leden) {
  const uit = [];
  const perSleutel = new Map();
  const meldingen = [];
  for (const r of resultaten) {
    const sleutel = r.lidId ? 'lid:' + r.lidId : r.status === 'genegeerd' ? null : 'naam:' + normaliseerNaam(r.naam);
    if (sleutel && perSleutel.has(sleutel)) {
      const vorige = perSleutel.get(sleutel);
      const index = uit.indexOf(vorige);
      const plus = Math.max(vorige.plus || 0, r.plus || 0);
      uit[index] = { ...r, plus, eerder: (vorige.eerder || []).concat(vorige.bron) };
      perSleutel.set(sleutel, uit[index]);
      continue;
    }
    uit.push(r);
    if (sleutel) perSleutel.set(sleutel, r);
  }
  for (const r of uit) {
    if (r.plus && r.status !== 'afmelding') {
      const wie = r.lidId ? leden.find((l) => l.id === r.lidId).naam : r.naam;
      meldingen.push(`${wie} +${r.plus}: wie komt er mee? Schrijf die persoon apart in.`);
    }
  }
  return { regels: uit, meldingen };
}
