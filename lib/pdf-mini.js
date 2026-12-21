// pdf-mini: a very small PDF writer for text and tables (A4, Helvetica, WinAnsi).
// Written for this app, no outside code. Works in the browser and in Node (tests).
// Limits: only the standard Helvetica fonts, Western European characters; other characters become '?'.

const A4 = { b: 595.28, h: 841.89 };

// Helvetica and Helvetica-Bold glyph widths (1/1000 em) for ASCII 32..126 (Adobe AFM)
const BREEDTE = {
  normaal: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584],
  vet: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584],
};

// Unicode -> WinAnsi byte for the 0x80..0x9F range
const WIN_ANSI = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e,
  '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f };
// Common symbols in this app that WinAnsi does not have
const VERVANG = { '★': '*', '→': '->', '⚠': '!', '✔': 'v', '✓': 'v', '✅': 'v', '❌': 'x', '≤': '<=', '≥': '>=' };

// Makes text safe for WinAnsi: known replacements, drop emoji, unknown -> '?'
export function naarWinAnsi(tekst) {
  let uit = '';
  for (const t of String(tekst ?? '').normalize('NFC')) {
    if (VERVANG[t] !== undefined) { uit += VERVANG[t]; continue; }
    const c = t.codePointAt(0);
    if (c === 0xfe0f || c === 0x200d || (c >= 0x1f000 && c <= 0x1faff) || (c >= 0x2600 && c <= 0x27bf)) continue; // emoji
    if (c === 9) { uit += ' '; continue; }
    if (c === 10 || (c >= 32 && c <= 126) || (c >= 0xa0 && c <= 0xff) || WIN_ANSI[t]) uit += t;
    else if (c >= 0x80 && c < 0xa0) continue;
    else uit += '?';
  }
  return uit;
}

function byteVan(t) {
  const c = t.codePointAt(0);
  return WIN_ANSI[t] ?? c;
}

export function tekstBreedte(tekst, grootte, vet = false) {
  const tabel = vet ? BREEDTE.vet : BREEDTE.normaal;
  let som = 0;
  for (const t of tekst) {
    const basis = t.normalize('NFD')[0];
    const c = basis.charCodeAt(0);
    som += c >= 32 && c <= 126 ? tabel[c - 32] : 556;
  }
  return (som * grootte) / 1000;
}

// Splits text into lines that fit within `max` points
export function breekAf(tekst, max, grootte, vet = false) {
  const regels = [];
  for (const alinea of naarWinAnsi(tekst).split('\n')) {
    let regel = '';
    for (const woord of alinea.split(/ +/)) {
      const kandidaat = regel ? regel + ' ' + woord : woord;
      if (tekstBreedte(kandidaat, grootte, vet) <= max) { regel = kandidaat; continue; }
      if (regel) regels.push(regel);
      // A word longer than the line: cut it
      let rest = woord;
      while (tekstBreedte(rest, grootte, vet) > max && rest.length > 1) {
        let n = rest.length - 1;
        while (n > 1 && tekstBreedte(rest.slice(0, n), grootte, vet) > max) n--;
        regels.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      regel = rest;
    }
    regels.push(regel);
  }
  return regels;
}

function pdfString(tekst) {
  let uit = '(';
  for (const t of tekst) {
    const b = byteVan(t);
    if (t === '(' || t === ')' || t === '\\') uit += '\\' + t;
    else if (b < 32 || b > 126) uit += '\\' + b.toString(8).padStart(3, '0');
    else uit += t;
  }
  return uit + ')';
}

const kleur = (k) => (k || [0, 0, 0]).map((x) => (x / 255).toFixed(3)).join(' ');

export class PdfDoc {
  constructor({ titel = 'Document', marge = 40, voettekst = '' } = {}) {
    this.titel = titel;
    this.marge = marge;
    this.voettekst = voettekst;
    this.paginas = [];
    this.breedte = A4.b - 2 * marge;
    this.nieuwePagina();
  }

  nieuwePagina() {
    this.inhoud = [];
    this.paginas.push(this.inhoud);
    this.y = A4.h - this.marge;
  }

  // Ensure `hoogte` points are free, else start a new page. Returns true when a page was added.
  plaats(hoogte) {
    if (this.y - hoogte < this.marge + 20) { this.nieuwePagina(); return true; }
    return false;
  }

  _tekst(x, y, tekst, grootte, vet, k) {
    this.inhoud.push(`BT /${vet ? 'F2' : 'F1'} ${grootte} Tf ${kleur(k)} rg ${x.toFixed(2)} ${y.toFixed(2)} Td ${pdfString(tekst)} Tj ET`);
  }

  _rechthoek(x, y, b, h, { vul, rand } = {}) {
    if (vul) this.inhoud.push(`${kleur(vul)} rg ${x.toFixed(2)} ${y.toFixed(2)} ${b.toFixed(2)} ${h.toFixed(2)} re f`);
    if (rand) this.inhoud.push(`0.6 w ${kleur(rand)} RG ${x.toFixed(2)} ${y.toFixed(2)} ${b.toFixed(2)} ${h.toFixed(2)} re S`);
  }

  // Paragraph with wrapping. opties: grootte, vet, kleur, inspring, na (space after)
  tekst(tekst, { grootte = 10, vet = false, kleur: k, inspring = 0, na = 4 } = {}) {
    const lijn = grootte * 1.3;
    for (const regel of breekAf(tekst, this.breedte - inspring, grootte, vet)) {
      this.plaats(lijn);
      this.y -= lijn;
      this._tekst(this.marge + inspring, this.y + grootte * 0.25, regel, grootte, vet, k);
    }
    this.y -= na;
  }

  kop(tekst, { grootte = 15, kleur: k = [11, 61, 92], balk = false } = {}) {
    this.plaats(grootte * 3);
    this.y -= 6;
    if (balk) {
      this._rechthoek(this.marge, this.y - grootte * 1.5, this.breedte, grootte * 1.5, { vul: k });
      this.y -= grootte * 1.5;
      this._tekst(this.marge + 6, this.y + grootte * 0.4, naarWinAnsi(tekst), grootte, true, [255, 255, 255]);
      this.y -= 6;
    } else {
      this.tekst(tekst, { grootte, vet: true, kleur: k, na: 4 });
    }
  }

  ruimte(n = 8) { this.y -= n; }

  // Table: kolommen [{ titel, breedte (fraction) }], rijen [[cell text]]. opties: grootte, minHoogte
  tabel(kolommen, rijen, { grootte = 9, minHoogte = 0, kop: kopKleur = [227, 238, 245] } = {}) {
    const totaal = kolommen.reduce((s, k) => s + k.breedte, 0);
    const b = kolommen.map((k) => (k.breedte / totaal) * this.breedte);
    const pad = 3;
    const lijn = grootte * 1.25;
    const rij = (cellen, vet, vul) => {
      const regels = cellen.map((c, i) => breekAf(c ?? '', b[i] - 2 * pad, grootte, vet));
      const h = Math.max(minHoogte && !vet ? minHoogte : 0, Math.max(...regels.map((r) => r.length)) * lijn + 2 * pad);
      return { regels, h, vet, vul };
    };
    const teken = ({ regels, h, vet, vul }) => {
      let x = this.marge;
      this.y -= h;
      regels.forEach((r, i) => {
        this._rechthoek(x, this.y, b[i], h, { vul, rand: [120, 120, 120] });
        r.forEach((t, n) => this._tekst(x + pad, this.y + h - pad - (n + 1) * lijn + grootte * 0.3, t, grootte, vet));
        x += b[i];
      });
    };
    const kopRij = rij(kolommen.map((k) => k.titel), true, kopKleur);
    this.plaats(kopRij.h + lijn * 2);
    teken(kopRij);
    for (const cellen of rijen) {
      const r = rij(cellen, false, null);
      if (this.plaats(r.h)) teken(kopRij);
      teken(r);
    }
    this.y -= 8;
  }

  // Returns the PDF as a Uint8Array
  bytes() {
    const objecten = [];
    const voegToe = (s) => { objecten.push(s); return objecten.length; };
    const catalogus = voegToe(null);
    const paginasObj = voegToe(null);
    const f1 = voegToe('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const f2 = voegToe('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const kinderen = [];
    const n = this.paginas.length;
    this.paginas.forEach((inhoud, i) => {
      const voet = naarWinAnsi(`${this.voettekst}${this.voettekst ? '  -  ' : ''}pagina ${i + 1}/${n}`);
      const stroom = [...inhoud,
        `BT /F1 8 Tf 0.4 0.4 0.4 rg ${this.marge} ${(this.marge / 2).toFixed(2)} Td ${pdfString(voet)} Tj ET`].join('\n');
      const s = voegToe(`<< /Length ${stroom.length} >>\nstream\n${stroom}\nendstream`);
      kinderen.push(voegToe(`<< /Type /Page /Parent ${paginasObj} 0 R /MediaBox [0 0 ${A4.b} ${A4.h}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${s} 0 R >>`));
    });
    objecten[catalogus - 1] = `<< /Type /Catalog /Pages ${paginasObj} 0 R >>`;
    objecten[paginasObj - 1] = `<< /Type /Pages /Kids [${kinderen.map((k) => k + ' 0 R').join(' ')}] /Count ${n} >>`;
    const info = voegToe(`<< /Title ${pdfString(naarWinAnsi(this.titel))} /Producer (Duikbriefing pdf-mini) >>`);

    let uit = '%PDF-1.4\n';
    const posities = [];
    objecten.forEach((o, i) => {
      posities.push(uit.length);
      uit += `${i + 1} 0 obj\n${o}\nendobj\n`;
    });
    const xref = uit.length;
    uit += `xref\n0 ${objecten.length + 1}\n0000000000 65535 f \n`;
    uit += posities.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('');
    uit += `trailer\n<< /Size ${objecten.length + 1} /Root ${catalogus} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    // Everything is ASCII (non-ASCII is written as octal escapes), so 1 char = 1 byte
    const bytes = new Uint8Array(uit.length);
    for (let i = 0; i < uit.length; i++) bytes[i] = uit.charCodeAt(i);
    return bytes;
  }
}
