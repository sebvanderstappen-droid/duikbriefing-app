# Locatiebestanden (formaat versie 1)

Een locatiebestand is een JSON-bestand met alles over één duikplaats: waar, hoe in en uit het water, gevaren en het **noodplan**. Je importeert het in de app via **Locaties › Bestand importeren**.

De app toont in het noodplan **enkel** wat in het bestand staat. Ontbreekt er iets (bv. geen caisson), dan staat het in het rood. Verzin nooit telefoonnummers: neem ze over van een officiële bron en vul `bron` en `nagekekenOp` in.

## Velden

| Veld | Soort | Inhoud |
|---|---|---|
| `formaat` | tekst | altijd `"duikbriefing-locatie"` |
| `versie` | getal | altijd `1` |
| `id` | tekst | korte naam zonder spaties, bv. `"zilvermeer"` (mag weg: dan maakt de app er een uit de naam) |
| `naam` | tekst | **verplicht**, naam van de duikplaats |
| `land` | tekst | bv. `"België"` |
| `adres` | tekst | adres om door te geven aan de hulpdiensten (noodplan) |
| `gps` | tekst | bv. `"51.0921, 5.1287"` |
| `toegangHulpdiensten` | tekst | waar moet de ziekenwagen naartoe, slagboom, sleutel |
| `maxDiepte` | getal | maximale diepte van de duikplaats in meter |
| `orientatie` | tekst | kompasrichting diepte/kant, parcours |
| `inUitstap` | tekst | hoe in en uit het water |
| `waterinfo` | tekst | temperatuur, zicht, getij, stroming |
| `gevaren` | lijst van teksten | vaste gevaren, bv. `["Boeien: hier wordt gevist (fuiken)"]` |
| `reglementering` | tekst | plaatselijke regels |
| `telefoonbereik` | tekst | bv. `"Goed bereik op de parking, niet aan de steiger"` (noodplan) |
| `zuurstof` | tekst | waar staat de zuurstof (noodplan) |
| `ehbo` | tekst | waar staat de EHBO-koffer (noodplan) |
| `aed` | tekst | waar hangt de dichtstbijzijnde AED (optioneel) |
| `hulpnummers` | lijst van contacten | bv. 112 (noodplan) |
| `ziekenhuizen` | lijst van contacten | dichtstbijzijnde ziekenhuis (noodplan) |
| `caissons` | lijst van contacten | hyperbaar centrum (noodplan) |
| `nazorg` | lijst van contacten | ongevalsaangifte, verzekering |
| `opmerkingen` | tekst | vrij |
| `bron` | tekst | waar komen de gegevens vandaan, wie keek ze na |
| `nagekekenOp` | datum | bv. `"2026-12-21"` |

Een **contact** is: `{ "naam": "...", "telefoon": "...", "adres": "...", "opmerking": "..." }`. Naam of telefoon is verplicht. Een telefoonnummer bevat enkel cijfers, spaties, `+ ( ) / . -`.

Een bestand mag ook een lijst van locaties bevatten: `[ {...}, {...} ]`.

## Voorbeeld (verzonnen gegevens, niet gebruiken)

```json
{
  "formaat": "duikbriefing-locatie",
  "versie": 1,
  "naam": "Oefenput (voorbeeld)",
  "land": "België",
  "adres": "Voorbeeldstraat 1, 0000 Voorbeeld",
  "maxDiepte": 12,
  "inUitstap": "Trap aan de steiger",
  "gevaren": ["Steil pad naar de steiger, glad na regen"],
  "telefoonbereik": "Goed",
  "zuurstof": "In de clubkoffer aan de steiger",
  "ehbo": "In de clubkoffer aan de steiger",
  "hulpnummers": [{ "naam": "Algemeen alarmnummer", "telefoon": "112" }],
  "ziekenhuizen": [{ "naam": "Voorbeeldziekenhuis", "telefoon": "000 00 00 00", "adres": "..." }],
  "caissons": [{ "naam": "Voorbeeldcaisson", "telefoon": "000 00 00 00" }],
  "bron": "Verzonnen voorbeeld",
  "nagekekenOp": "2026-12-21"
}
```

## Een nieuwe locatie maken met Claude in de chat

Kopieer deze vraag en vul de naam in:

> Maak een locatiebestand voor de duikplaats **[naam]** volgens het formaat in locaties/LEESMIJ.md (formaat versie 1). Zoek het adres, het dichtstbijzijnde ziekenhuis met spoedgevallen en het dichtstbijzijnde hyperbaar centrum met hun telefoonnummer op officiële websites, en zet bij elk nummer de bron. Laat leeg wat je niet zeker weet. Geef het resultaat als één JSON-blok.

Bewaar het antwoord als `naam.json` (bv. in Google Drive of op je telefoon) en importeer het in de app. Kijk de nummers zelf na voor je het noodplan gebruikt.
