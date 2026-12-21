// Builds a form from config/vragen.json. Returns { node, lees() }.
import { el } from './ui.js';

let teller = 0;

function brevetOpties(brevetten, groepen, leegTekst) {
  const namen = { lucht: 'Luchtduiken', ai: 'Assistent-Instructeur', jeugd: 'Jeugd', extra: 'Andere' };
  const opties = [el('option', { value: '', text: leegTekst })];
  for (const g of groepen) {
    const lijst = brevetten[g] || [];
    if (!lijst.length) continue;
    opties.push(el('optgroup', { label: namen[g] || g },
      lijst.map((b) => el('option', { value: b.code, text: `${b.code}  (${b.naam})` }))));
  }
  return opties;
}

function maakVeld(vraag, waarde, brevetten) {
  const id = 'v' + (++teller) + '-' + vraag.id;
  const label = el('label', { for: id, class: 'veld-label', text: vraag.label + (vraag.verplicht ? ' *' : '') });
  let invoer;
  let lees;

  switch (vraag.type) {
    case 'brevet': {
      const groepen = vraag.groepen || ['lucht', 'jeugd', 'extra'];
      invoer = el('select', { id, name: vraag.id }, brevetOpties(brevetten, groepen, vraag.leegToegelaten ? '(geen)' : 'Kies…'));
      invoer.value = waarde || '';
      // Unknown value from an import: keep it visible instead of silently dropping it
      if (waarde && invoer.value !== waarde) {
        invoer.append(el('option', { value: waarde, text: waarde + ' (onbekend)' }));
        invoer.value = waarde;
      }
      lees = () => invoer.value;
      break;
    }
    case 'janee': {
      const naam = id;
      const ja = el('input', { type: 'radio', name: naam, value: 'ja', id: id + '-ja' });
      const nee = el('input', { type: 'radio', name: naam, value: 'nee', id: id + '-nee' });
      if (waarde === 'ja' || waarde === true) ja.checked = true;
      if (waarde === 'nee' || waarde === false) nee.checked = true;
      invoer = el('div', { class: 'janee', role: 'radiogroup', 'aria-label': vraag.label },
        ja, el('label', { for: id + '-ja', text: 'Ja' }),
        nee, el('label', { for: id + '-nee', text: 'Nee' }));
      label.removeAttribute('for');
      lees = () => (ja.checked ? 'ja' : nee.checked ? 'nee' : '');
      break;
    }
    case 'keuze': {
      const knoppen = vraag.opties.map((opt, i) => {
        const r = el('input', { type: 'radio', name: id, value: opt, id: `${id}-${i}` });
        if (waarde === opt) r.checked = true;
        return [r, el('label', { for: `${id}-${i}`, text: opt })];
      });
      invoer = el('div', { class: 'keuze' }, knoppen);
      label.removeAttribute('for');
      lees = () => (invoer.querySelector('input:checked') || {}).value || '';
      break;
    }
    case 'extraBrevetten': {
      // Grouped checkboxes from config/brevetten.json; groups with a choice start open
      const gekozen = Array.isArray(waarde) ? waarde : [];
      const groepen = (brevetten.extraBrevetten || []).map((g, gi) => {
        const vakjes = g.lijst.map((b, i) => {
          const c = el('input', { type: 'checkbox', value: b.code, id: `${id}-${gi}-${i}` });
          if (gekozen.includes(b.code)) c.checked = true;
          return el('div', { class: 'vinkje klein' }, c, el('label', { for: `${id}-${gi}-${i}`, text: `${b.code}  (${b.naam})` }));
        });
        return el('details', { class: 'brevetgroep', open: g.lijst.some((b) => gekozen.includes(b.code)) },
          el('summary', { text: g.groep }), vakjes);
      });
      const bekend = new Set((brevetten.extraBrevetten || []).flatMap((g) => g.lijst.map((b) => b.code)));
      const onbekend = gekozen.filter((c) => !bekend.has(c));
      invoer = el('div', { class: 'extra-brevetten' }, groepen,
        onbekend.length ? el('p', { class: 'hulp', text: 'Onbekende code(s) blijven bewaard: ' + onbekend.join(', ') }) : null);
      label.removeAttribute('for');
      lees = () => [...invoer.querySelectorAll('input:checked')].map((c) => c.value).concat(onbekend);
      break;
    }
    case 'meerkeuze': {
      const gekozen = Array.isArray(waarde) ? waarde : [];
      const vakjes = vraag.opties.map((opt, i) => {
        const c = el('input', { type: 'checkbox', value: opt, id: `${id}-${i}` });
        if (gekozen.includes(opt)) c.checked = true;
        return [c, el('label', { for: `${id}-${i}`, text: opt })];
      });
      invoer = el('div', { class: 'keuze' }, vakjes);
      label.removeAttribute('for');
      lees = () => [...invoer.querySelectorAll('input:checked')].map((c) => c.value);
      break;
    }
    case 'tekstvak':
      invoer = el('textarea', { id, rows: 3, maxlength: 500 });
      invoer.value = waarde || '';
      lees = () => invoer.value.trim();
      break;
    case 'getal':
      invoer = el('input', { id, type: 'number', inputmode: 'numeric', min: vraag.min ?? null, step: 1 });
      invoer.value = waarde ?? '';
      lees = () => (invoer.value === '' ? null : Number(invoer.value));
      break;
    case 'datum':
      invoer = el('input', { id, type: 'date' });
      invoer.value = waarde || '';
      lees = () => invoer.value;
      break;
    case 'tel':
      invoer = el('input', { id, type: 'tel', inputmode: 'tel', autocomplete: 'off', maxlength: 40 });
      invoer.value = waarde || '';
      lees = () => invoer.value.trim();
      break;
    default:
      invoer = el('input', { id, type: 'text', autocomplete: 'off', maxlength: 200 });
      invoer.value = waarde || '';
      lees = () => invoer.value.trim();
  }

  const blok = el('div', { class: 'veld', dataset: { veld: vraag.id } },
    label, invoer, vraag.hulp ? el('div', { class: 'hulp', text: vraag.hulp }) : null);
  return { blok, lees, invoer };
}

// groepen: [{ titel, vragen: [...] }]; waarden: { id: value }
export function maakFormulier(groepen, waarden, brevetten) {
  const velden = {};
  const node = el('div', { class: 'formulier' });

  for (const groep of groepen) {
    if (!groep.vragen.length) continue;
    const fs = el('fieldset', {}, el('legend', { text: groep.titel }));
    for (const vraag of groep.vragen) {
      const v = maakVeld(vraag, waarden[vraag.id], brevetten);
      velden[vraag.id] = { ...v, vraag };
      fs.append(v.blok);
    }
    node.append(fs);
  }

  // Show or hide questions that depend on another answer (toonAls)
  function werkZichtbaarheidBij() {
    for (const { vraag, blok } of Object.values(velden)) {
      if (!vraag.toonAls) continue;
      const ander = velden[vraag.toonAls.veld];
      const huidig = ander && !ander.blok.hidden ? ander.lees() : '';
      const gewenst = [].concat(vraag.toonAls.waarde);
      // A list answer (checkboxes) matches when one of its values is wanted
      blok.hidden = Array.isArray(huidig) ? !huidig.some((w) => gewenst.includes(w)) : !gewenst.includes(huidig);
    }
  }
  node.addEventListener('change', werkZichtbaarheidBij);
  werkZichtbaarheidBij();

  function lees() {
    const uit = {};
    for (const [id, v] of Object.entries(velden)) {
      uit[id] = v.blok.hidden ? (['meerkeuze', 'extraBrevetten'].includes(v.vraag.type) ? [] : '') : v.lees();
    }
    return uit;
  }

  // Returns a list of plain-language problems (empty = ok)
  function controleer() {
    const problemen = [];
    for (const v of Object.values(velden)) {
      if (v.blok.hidden || !v.vraag.verplicht) continue;
      const w = v.lees();
      if (w === '' || w === null || (Array.isArray(w) && !w.length)) problemen.push(`"${v.vraag.label}" is nog niet ingevuld.`);
    }
    return problemen;
  }

  return { node, lees, controleer };
}
