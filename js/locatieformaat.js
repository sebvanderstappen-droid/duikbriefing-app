// Location file format (version 1) and its check. Pure functions, tested in tests/locaties.test.mjs.
// The format is described for people in locaties/LEESMIJ.md. Keep both in step.

export const FORMAAT = 'duikbriefing-locatie';
export const VERSIE = 1;

// The fields of a location, in the order of the edit form.
// type: tekst, tekstvak, getal, datum, lijst (list of texts), contacten (list of {naam, telefoon, adres, opmerking})
export const VELDEN = [
  { id: 'naam', label: 'Naam duikplaats', type: 'tekst', verplicht: true },
  { id: 'land', label: 'Land', type: 'tekst', hulp: 'bv. België, Nederland, Frankrijk' },
  { id: 'adres', label: 'Adres duikplaats (door te geven aan de hulpdiensten)', type: 'tekstvak', noodplan: true },
  { id: 'gps', label: 'GPS-positie', type: 'tekst', hulp: 'bv. 51.0921, 5.1287' },
  { id: 'toegangHulpdiensten', label: 'Toegang voor hulpdiensten', type: 'tekstvak', hulp: 'Waar moet de ziekenwagen naartoe? Slagboom, sleutel, ...' },
  { id: 'maxDiepte', label: 'Maximale diepte duikplaats (m)', type: 'getal' },
  { id: 'orientatie', label: 'Oriëntatie en parcours', type: 'tekstvak', hulp: 'Kompasrichting diepte/kant, bezienswaardigheden, ...' },
  { id: 'inUitstap', label: 'In- en uitstap', type: 'tekstvak' },
  { id: 'waterinfo', label: 'Water: temperatuur, zicht, getij, stroming', type: 'tekstvak' },
  { id: 'gevaren', label: 'Vaste gevaren', type: 'lijst', hulp: 'Eén gevaar per regel, bv. "Boeien: hier wordt gevist (fuiken)".' },
  { id: 'reglementering', label: 'Plaatselijke reglementering', type: 'tekstvak' },
  { id: 'telefoonbereik', label: 'Telefoonbereik', type: 'tekst', noodplan: true },
  { id: 'zuurstof', label: 'Plaats zuurstof', type: 'tekst', noodplan: true },
  { id: 'ehbo', label: 'Plaats EHBO-koffer', type: 'tekst', noodplan: true },
  { id: 'aed', label: 'Plaats AED (dichtstbijzijnde)', type: 'tekst', hulp: 'bv. aan de ingang van het duikcentrum' },
  { id: 'hulpnummers', label: 'Hulpnummers', type: 'contacten', noodplan: true },
  { id: 'ziekenhuizen', label: 'Dichtstbijzijnde ziekenhuis', type: 'contacten', noodplan: true },
  { id: 'caissons', label: 'Hyperbaar centrum (caisson)', type: 'contacten', noodplan: true },
  { id: 'nazorg', label: 'Nazorg en verzekering', type: 'contacten' },
  { id: 'opmerkingen', label: 'Opmerkingen', type: 'tekstvak' },
  { id: 'bron', label: 'Bron / nagekeken door', type: 'tekst' },
  { id: 'nagekekenOp', label: 'Laatst nagekeken op', type: 'datum' },
];

const MAX = { tekst: 200, tekstvak: 2000, lijst: 300, contact: 300 };
const CONTACT_VELDEN = ['naam', 'telefoon', 'adres', 'opmerking'];

function schoon(waarde, max) {
  return String(waarde ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

export function maakId(naam) {
  return String(naam || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'locatie';
}

// A phone number may hold digits, spaces, +, (), / . and -
export function isTelefoon(t) {
  return /^[+0-9][0-9 ()/.-]{1,24}$/.test(String(t || '').trim());
}

export function leegLocatie() {
  const l = {};
  for (const v of VELDEN) l[v.id] = v.type === 'lijst' || v.type === 'contacten' ? [] : v.type === 'getal' ? null : '';
  return l;
}

// Checks one location object. Returns { locatie, fouten, waarschuwingen }.
// fouten: cannot be used. waarschuwingen: used, but have a look.
export function valideerLocatie(invoer) {
  const fouten = [];
  const waarschuwingen = [];
  if (!invoer || typeof invoer !== 'object' || Array.isArray(invoer)) {
    return { locatie: null, fouten: ['Dit is geen locatie (verwacht een JSON-object met { }).'], waarschuwingen };
  }
  if (invoer.formaat !== undefined && invoer.formaat !== FORMAAT) {
    fouten.push(`Dit bestand is geen locatiebestand (formaat "${schoon(invoer.formaat, 40)}").`);
  }
  if (invoer.versie !== undefined && Number(invoer.versie) > VERSIE) {
    fouten.push(`Dit locatiebestand heeft versie ${schoon(invoer.versie, 10)}; deze app kent versie ${VERSIE}. Werk de app bij.`);
  }

  const locatie = leegLocatie();
  const naamVoorMelding = schoon(invoer.naam, 60) || 'locatie zonder naam';
  for (const veld of VELDEN) {
    const w = invoer[veld.id];
    if (w === undefined || w === null || w === '') continue;
    switch (veld.type) {
      case 'getal': {
        const n = Number(w);
        if (Number.isFinite(n) && n >= 0 && n < 1000) locatie[veld.id] = Math.round(n);
        else waarschuwingen.push(`${naamVoorMelding}: "${veld.label}" is geen geldig getal en werd weggelaten.`);
        break;
      }
      case 'datum':
        if (/^\d{4}-\d{2}-\d{2}$/.test(String(w))) locatie[veld.id] = String(w);
        else waarschuwingen.push(`${naamVoorMelding}: "${veld.label}" moet een datum zijn als 2026-05-31.`);
        break;
      case 'lijst': {
        const lijst = Array.isArray(w) ? w : [w];
        locatie[veld.id] = lijst.map((x) => schoon(x, MAX.lijst)).filter(Boolean).slice(0, 30);
        break;
      }
      case 'contacten': {
        const lijst = Array.isArray(w) ? w : [w];
        locatie[veld.id] = lijst.filter((c) => c && typeof c === 'object').slice(0, 15).map((c) => {
          const contact = {};
          for (const k of CONTACT_VELDEN) contact[k] = schoon(c[k], MAX.contact);
          if (contact.telefoon && !isTelefoon(contact.telefoon)) {
            waarschuwingen.push(`${naamVoorMelding}: telefoonnummer "${contact.telefoon}" bij "${contact.naam || veld.label}" ziet er vreemd uit. Kijk het na.`);
          }
          return contact;
        }).filter((c) => c.naam || c.telefoon);
        if (lijst.length && !locatie[veld.id].length) waarschuwingen.push(`${naamVoorMelding}: "${veld.label}" bevat geen bruikbare gegevens (naam of telefoon).`);
        break;
      }
      default:
        if (typeof w === 'object') {
          waarschuwingen.push(`${naamVoorMelding}: "${veld.label}" moet tekst zijn en werd weggelaten.`);
        } else {
          locatie[veld.id] = schoon(w, veld.type === 'tekstvak' ? MAX.tekstvak : MAX.tekst);
        }
    }
  }

  const bekend = new Set(['formaat', 'versie', 'id', ...VELDEN.map((v) => v.id)]);
  const onbekend = Object.keys(invoer).filter((k) => !bekend.has(k));
  if (onbekend.length) waarschuwingen.push(`${naamVoorMelding}: deze velden ken ik niet en worden genegeerd: ${onbekend.join(', ')}.`);

  if (!locatie.naam) fouten.push('De locatie heeft geen naam ("naam").');
  locatie.id = invoer.id ? maakId(invoer.id) : maakId(locatie.naam);

  const ontbreekt = ontbrekendNoodplan(locatie);
  if (ontbreekt.length) waarschuwingen.push(`${naamVoorMelding}: noodplan onvolledig, ontbreekt: ${ontbreekt.join(', ')}.`);
  return { locatie: fouten.length ? null : locatie, fouten, waarschuwingen };
}

// Pieces of the emergency plan that are empty
export function ontbrekendNoodplan(locatie) {
  return VELDEN.filter((v) => v.noodplan)
    .filter((v) => {
      const w = locatie[v.id];
      return Array.isArray(w) ? !w.length : !w;
    })
    .map((v) => v.label);
}

// File content: one location, a list, or { locaties: [...] }
export function leesLocatieBestand(tekst) {
  let data;
  try {
    data = JSON.parse(String(tekst).replace(/^\uFEFF/, ''));
  } catch (e) {
    return { locaties: [], fouten: ['Dit bestand is geen geldige JSON. Kopieer het bestand opnieuw uit de chat, volledig van { tot }.'], waarschuwingen: [] };
  }
  const lijst = Array.isArray(data) ? data : data && Array.isArray(data.locaties) ? data.locaties : [data];
  const locaties = [];
  const fouten = [];
  const waarschuwingen = [];
  lijst.slice(0, 100).forEach((item, i) => {
    const r = valideerLocatie(item);
    if (r.locatie) locaties.push(r.locatie);
    fouten.push(...r.fouten.map((f) => (lijst.length > 1 ? `Locatie ${i + 1}: ` : '') + f));
    waarschuwingen.push(...r.waarschuwingen);
  });
  return { locaties, fouten, waarschuwingen };
}

export function naarBestand(locatie) {
  return JSON.stringify({ formaat: FORMAAT, versie: VERSIE, ...locatie }, null, 2);
}
