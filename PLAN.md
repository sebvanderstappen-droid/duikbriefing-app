# Duikbriefing-app (NELOS)

## Waarom
Een duik organiseren volgens de NELOS-normen vraagt veel controlewerk: wie schrijft in, welke ploegen mogen samen, wat vertel ik in de briefing en wat is het noodplan voor deze duikplaats. Deze app helpt mij als duikleider (Aquamigos) om dat snel en correct te doen op mijn Android-telefoon, ook aan de waterkant zonder internet.

## Eerste versie
Een web-app (PWA) die ik via Chrome op mijn startscherm zet en die offline werkt. Alle gegevens blijven op mijn telefoon.

1. **Ledenlijst**: naam, brevet, nitrox, aantal duiken, kandidaat voor welk brevet, 18+ ja/nee. Inladen vanuit CSV (Excel).
   Test: Als ik een CSV met 10 leden inlaad, dan zie ik 10 leden met hun brevet.
2. **Inschrijven per persoon**: een handig formulier per deelnemer met de nodige vragen (zie "Inschrijfvragen"). Ik kan het snel invullen, of een lid kiest uit de ledenlijst en de gekende velden staan al ingevuld.
   Test: Als ik een lid kies, dan staan brevet en nitrox al ingevuld en vul ik enkel de vragen voor deze duik aan.
3. **Duik aanmaken**: datum, uur, locatie, duikleider, algemeen duikverantwoordelijke.
   Test: Als ik een duik aanmaak en de app sluit, dan staat ze er na heropenen nog.
4. **WhatsApp plakken**: ik plak de inschrijvingen uit de WhatsApp-groep, de app herkent de namen uit de ledenlijst en zet ze bij de deelnemers. Onbekende namen worden gemarkeerd zodat ik ze kan koppelen of toevoegen.
   Test: Als ik "Jan ✅ / Els ik ook / Pieter +1" plak, dan staan Jan, Els en Pieter bij de deelnemers en zie ik een melding voor "+1".
5. **Ploegen maken**: namen verslepen tussen ploegen (ook met de vinger). Elke ploeg wordt groen of rood volgens regels.json, met de regel en de vindplaats in de Infomap. De app waarschuwt, de duikleider beslist.
   Test: Als ik een 1*D met minder dan 15 duiken bij een 3*D zet, dan wordt de ploeg rood en zie ik de regel met paginanummer.
6. **Locaties**: een algemeen sjabloon dat ik kan aanpassen, plus locatiebestanden (JSON) die ik importeer. Inhoud: adres, in- en uitstap, gevaren, diepte, hulpnummers, dichtstbijzijnde ziekenhuis en caisson, plaats zuurstof en EHBO, telefoonbereik.
   Test: Als ik een locatiebestand importeer, dan verschijnt het in de lijst en in het noodplan.
7. **Uitvoer**: briefing op scherm, ploegenblad/duikkaart en noodplan, ook als PDF om via WhatsApp te delen.
   Test: Als ik op "PDF" tik, dan kan ik het bestand delen via WhatsApp.
8. **Back-up**: alles exporteren en terug importeren als één JSON-bestand.

## Inschrijfvragen
Instelbaar in `config/vragen.json`, zodat ik vragen kan toevoegen of schrappen zonder code.
- Naam (uit ledenlijst of nieuw)
- Brevet en eventueel kandidaat voor (bv. kandidaat 2*D)
- Aantal duiken en datum laatste duik
- Nitroxbrevet ja/nee, gewenst mengsel
- Medische keuring geldig tot (enkel de datum, geen medische details)
- NELOS-lidkaart/verzekering in orde ja/nee
- Wat wil je doen: gewone duik, opleidingsduik (welke proef), gewenste diepte
- Materiaal: eigen of huur, wat ontbreekt (fles, lood, jacket, ...)
- Noodcontact: naam en telefoon
- Vervoer/carpool (optioneel)
- Opmerking voor de duikleider

## Later
1. Automatisch voorstel voor de ploegen
2. Leden schrijven zichzelf in via een link
3. In- en uitstaptijden registreren aan de waterkant
4. Nitrox: controle van mengsel en maximale diepte (MOD)
5. Huisstijl Aquamigos en NELOS
6. Franse versie

## Gegevens
Alles in de browser (IndexedDB), nooit op een server. Gedeeld formaat in JSON, zodat het later met andere programma's kan samenwerken.

```json
{
  "lid": { "id": "l-001", "naam": "Jan Peeters", "brevet": "1*D", "kandidaat": null,
           "aantalDuiken": 12, "nitrox": false, "volwassen": true },
  "duik": { "id": "d-2027-05-01", "datum": "2027-05-01", "uur": "10:00",
            "locatieId": "zilvermeer", "duikleider": "l-007", "adv": "l-007",
            "deelnemers": ["l-001"], "ploegen": [["l-007", "l-001"]] },
  "regel": { "id": "1D-met-3D", "tekst": "1*D met 3*D: max 20 m, min. 15 duiken, enige 1*D in de ploeg",
             "bron": "Infomap Sportduiken 2026, p. ..", "ernst": "fout" }
}
```

## Normen en bronnen
- NELOS Infomap Sportduiken 2026 (PDF in `bronnen/`), hoofdstukken ploegsamenstelling en duikorganisatie.
- NELOS-wiki, pagina duikorganisatie (als PDF in `bronnen/`).
- Alle regels staan in `config/regels.json`, elk met tekst, bron en paginanummer. Ik keur elke regel na.

## Mijlpalen
1. **Ledenlijst en inschrijfformulier**, installeerbaar op mijn telefoon. Controle: ik zet de app op mijn startscherm, schrijf 3 mensen in, zet de vliegtuigmodus aan en alles werkt nog.
2. **Duik aanmaken en WhatsApp plakken**. Controle: ik plak een echte WhatsApp-lijst en de namen komen goed binnen.
3. **Ploegen slepen met regelcontrole**. Controle: ik test 5 ploegen die ik zelf ken als goed of fout, en de app geeft telkens hetzelfde oordeel.
4. **Locaties en briefing op scherm**. Controle: ik importeer een locatie en lees de briefing voor zoals aan de waterkant.
5. **PDF en back-up**. Controle: ik deel de PDF via WhatsApp en zet een back-up terug op een andere telefoon.
