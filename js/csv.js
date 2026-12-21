// CSV reading and member import. Pure functions (no DOM), so they can be tested with Node.

// Split CSV text into rows. Handles quotes, ; , or tab as separator, and Windows line endings.
export function leesCSV(tekst) {
  tekst = String(tekst || '').replace(/^\uFEFF/, '');
  const eersteRegel = tekst.split(/\r?\n/, 1)[0] || '';
  const tel = (t) => eersteRegel.split(t).length - 1;
  const kandidaten = [';', ',', '\t'];
  const scheiding = kandidaten.reduce((best, t) => (tel(t) > tel(best) ? t : best), ';');

  const rijen = [];
  let rij = [];
  let veld = '';
  let inQuotes = false;
  for (let i = 0; i < tekst.length; i++) {
    const c = tekst[i];
    if (inQuotes) {
      if (c === '"') {
        if (tekst[i + 1] === '"') { veld += '"'; i++; } else inQuotes = false;
      } else veld += c;
    } else if (c === '"') inQuotes = true;
    else if (c === scheiding) { rij.push(veld); veld = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && tekst[i + 1] === '\n') i++;
      rij.push(veld); rijen.push(rij); rij = []; veld = '';
    } else veld += c;
  }
  if (veld !== '' || rij.length) { rij.push(veld); rijen.push(rij); }
  return { scheiding, rijen: rijen.filter((r) => r.some((v) => v.trim() !== '')) };
}

const normKop = (k) => String(k || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9+*]/g, '');

// Which column headers mean what. Add names here if your Excel uses other headers.
const KOLOMMEN = {
  naam: ['naam', 'volledigenaam', 'name', 'lid', 'duiker'],
  voornaam: ['voornaam', 'firstname'],
  achternaam: ['achternaam', 'familienaam', 'lastname'],
  brevet: ['brevet', 'niveau', 'brevetlucht', 'graad'],
  kandidaat: ['kandidaat', 'kandidaatvoor', 'opleiding', 'inopleiding'],
  nitrox: ['nitrox', 'nitroxbrevet'],
  aantalDuiken: ['aantalduiken', 'duiken', 'aantal', 'nrduiken', 'logboek'],
  volwassen: ['18+', '18', 'volwassen', 'meerderjarig', '18jaar', 'ouderdan18'],
  geboortedatum: ['geboortedatum', 'geboren', 'gebdatum'],
  telefoon: ['telefoon', 'gsm', 'tel', 'telefoonnummer', 'gsmnummer'],
  noodNaam: ['noodcontact', 'noodcontactnaam', 'ice', 'icenaam'],
  noodTel: ['noodcontacttelefoon', 'noodtelefoon', 'noodnummer', 'icetelefoon', 'icetel', 'noodcontacttel'],
  keuringTot: ['keuring', 'keuringtot', 'keuringgeldigtot', 'medischekeuring', 'medischekeuringgeldigtot'],
  laatsteDuik: ['laatsteduik', 'datumlaatsteduik'],
};

export function herkenKolommen(koppen) {
  const kaart = {};
  koppen.forEach((kop, index) => {
    const n = normKop(kop);
    for (const [veld, namen] of Object.entries(KOLOMMEN)) {
      if (kaart[veld] === undefined && namen.includes(n)) { kaart[veld] = index; break; }
    }
  });
  return kaart;
}

export function leesJaNee(waarde) {
  const v = String(waarde || '').trim().toLowerCase();
  if (['ja', 'j', 'yes', 'y', '1', 'x', 'true', 'waar', 'oui'].includes(v)) return true;
  if (['nee', 'n', 'no', '0', 'false', 'onwaar', 'non', '-'].includes(v)) return false;
  // A nitrox brevet code also means "yes"
  if (['bnd', 'gnd', 'ni'].includes(v)) return true;
  return null;
}

// Accepts 31/12/2026, 31-12-2026, 31.12.2026 and 2026-12-31. Returns YYYY-MM-DD or null.
export function leesDatum(waarde) {
  const v = String(waarde || '').trim();
  if (!v) return null;
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let j, mm, d;
  if (m) [, j, mm, d] = m;
  else {
    m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
    if (!m) return null;
    [, d, mm, j] = m;
    if (j.length === 2) j = '20' + j;
  }
  const dt = new Date(Number(j), Number(mm) - 1, Number(d));
  if (dt.getMonth() !== Number(mm) - 1 || dt.getDate() !== Number(d)) return null;
  return `${j}-${String(mm).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// Turn what people type (1*, 1 ster, 1*duiker, 2*I, AI ...) into a known code, or null.
export function leesBrevet(waarde, bekendeCodes) {
  const ruw = String(waarde || '').trim();
  if (!ruw) return '';
  const v = ruw.toLowerCase().replace(/\s+/g, '');
  const direct = bekendeCodes.find((c) => c.toLowerCase() === v);
  if (direct) return direct;
  let m = v.match(/^(\d)(\*|ster|sterren)?(d|duiker)?$/);
  if (m) return bekendeCodes.find((c) => c === `${m[1]}*D`) || null;
  m = v.match(/^(\d)(\*|ster|sterren)?(i|instructeur|instr)$/);
  if (m) return bekendeCodes.find((c) => c === `${m[1]}*I`) || null;
  if (['assistent-instructeur', 'assistentinstructeur'].includes(v)) return bekendeCodes.includes('AI') ? 'AI' : null;
  return null;
}

function schoon(tekst, max = 100) {
  // Strip control characters and limit length.
  return String(tekst || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function isVolwassen(geboortedatum, opDatum = new Date()) {
  const [j, m, d] = geboortedatum.split('-').map(Number);
  const achttien = new Date(j + 18, m - 1, d);
  return achttien <= opDatum;
}

// Convert CSV text into member objects. Returns { leden, fouten, waarschuwingen, kolommen }.
export function importeerLeden(tekst, bekendeCodes) {
  const { rijen } = leesCSV(tekst);
  const fouten = [];
  const waarschuwingen = [];
  if (rijen.length < 2) {
    fouten.push('Het bestand bevat geen leden. Is de eerste regel de kolomnamen en staan de leden eronder?');
    return { leden: [], fouten, waarschuwingen, kolommen: {} };
  }
  const koppen = rijen[0];
  const k = herkenKolommen(koppen);
  if (k.naam === undefined && k.voornaam === undefined) {
    fouten.push('Ik vind geen kolom "naam" (of "voornaam" en "achternaam"). Gevonden kolommen: ' + koppen.join(', '));
    return { leden: [], fouten, waarschuwingen, kolommen: k };
  }
  const herkend = Object.keys(k);
  const nietHerkend = koppen.filter((_, i) => !Object.values(k).includes(i) && String(_).trim());
  if (nietHerkend.length) waarschuwingen.push('Deze kolommen gebruik ik niet: ' + nietHerkend.join(', '));

  const leden = [];
  const cel = (rij, veld) => (k[veld] === undefined ? undefined : (rij[k[veld]] ?? '').trim());

  rijen.slice(1).forEach((rij, i) => {
    const regel = i + 2;
    let naam = cel(rij, 'naam');
    if (naam === undefined || naam === '') {
      naam = [cel(rij, 'voornaam'), cel(rij, 'achternaam')].filter(Boolean).join(' ');
    }
    naam = schoon(naam);
    if (!naam) { fouten.push(`Regel ${regel} overgeslagen: geen naam.`); return; }

    const lid = { naam };
    if (herkend.includes('brevet')) {
      const b = leesBrevet(cel(rij, 'brevet'), bekendeCodes);
      if (b === null) {
        waarschuwingen.push(`Regel ${regel} (${naam}): brevet "${schoon(cel(rij, 'brevet'), 30)}" ken ik niet. Kies het brevet later in de ledenlijst.`);
        lid.brevet = '';
      } else if (b === 'AI') {
        // AI is an extra on 3*D or 4*D; the CSV does not say which
        lid.brevet = '';
        lid.ai = true;
        waarschuwingen.push(`Regel ${regel} (${naam}): AI is een extra bovenop 3*D of 4*D. Kies in de ledenlijst 3*D of 4*D.`);
      } else lid.brevet = b;
    }
    if (herkend.includes('kandidaat')) {
      const ruw = cel(rij, 'kandidaat');
      const b = leesBrevet(ruw, bekendeCodes);
      if (b === null) {
        waarschuwingen.push(`Regel ${regel} (${naam}): kandidaat "${schoon(ruw, 30)}" ken ik niet.`);
        lid.kandidaat = '';
      } else lid.kandidaat = b;
    }
    if (herkend.includes('nitrox')) {
      const n = leesJaNee(cel(rij, 'nitrox'));
      if (n === null && cel(rij, 'nitrox')) waarschuwingen.push(`Regel ${regel} (${naam}): nitrox "${schoon(cel(rij, 'nitrox'), 20)}" is geen ja/nee.`);
      // A nitrox brevet code is kept as extra brevet; plain "ja" = level not known
      const code = String(cel(rij, 'nitrox') || '').trim().toUpperCase();
      lid.extraBrevetten = ['BND', 'GND', 'NI'].includes(code) ? [code] : n === true ? ['nitrox'] : [];
    }
    if (herkend.includes('aantalDuiken')) {
      const ruw = cel(rij, 'aantalDuiken');
      if (ruw === '') lid.aantalDuiken = null;
      else if (/^\d{1,5}$/.test(ruw)) lid.aantalDuiken = Number(ruw);
      else {
        waarschuwingen.push(`Regel ${regel} (${naam}): aantal duiken "${schoon(ruw, 20)}" is geen getal.`);
        lid.aantalDuiken = null;
      }
    }
    if (herkend.includes('volwassen')) {
      lid.volwassen = leesJaNee(cel(rij, 'volwassen'));
    } else if (herkend.includes('geboortedatum')) {
      // We only keep 18+ yes/no, not the birth date itself.
      const g = leesDatum(cel(rij, 'geboortedatum'));
      lid.volwassen = g ? isVolwassen(g) : null;
    }
    for (const veld of ['telefoon', 'noodNaam', 'noodTel']) {
      if (herkend.includes(veld)) lid[veld] = schoon(cel(rij, veld), 40);
    }
    for (const veld of ['keuringTot', 'laatsteDuik']) {
      if (herkend.includes(veld)) {
        const ruw = cel(rij, veld);
        const d = leesDatum(ruw);
        if (ruw && !d) waarschuwingen.push(`Regel ${regel} (${naam}): datum "${schoon(ruw, 20)}" begrijp ik niet (gebruik dd/mm/jjjj).`);
        lid[veld] = d || '';
      }
    }
    leden.push(lid);
  });
  return { leden, fouten, waarschuwingen, kolommen: k };
}

export function sjabloonCSV() {
  const kop = 'naam;brevet;kandidaat;nitrox;aantal duiken;18+;telefoon;noodcontact;noodcontact telefoon;keuring geldig tot';
  const voorbeeld = 'Jan Peeters;1*D;2*D;nee;12;ja;;;;31/12/2027';
  return '\uFEFF' + kop + '\r\n' + voorbeeld + '\r\n';
}
