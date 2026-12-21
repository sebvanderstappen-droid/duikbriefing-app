# CLAUDE.md: werkafspraken Duikbriefing-app

## Doel
Een offline web-app (PWA) voor Android waarmee Sebastien als duikleider (3*-Instructeur NELOS, club Aquamigos) een duik organiseert volgens de NELOS-normen: inschrijven (ook vanuit WhatsApp), ploegen maken met regelcontrole, briefing, ploegenblad en een noodplan per duiklocatie. Volledige beschrijving en mijlpalen: zie PLAN.md.

## Techniek
- Gewone HTML, CSS en JavaScript, zonder build-stap en zonder framework.
- PWA: `manifest.json` en een service worker, zodat de app op het startscherm komt en offline werkt.
- Opslag: IndexedDB in de browser. Geen server, geen account.
- Slepen met de vinger: Pointer Events (werkt op touch en muis).
- PDF: een kleine bibliotheek lokaal in `lib/` (bv. jsPDF), niet via een CDN, zodat het offline werkt.
- Delen: Web Share API (delen naar WhatsApp), met download als terugval.
- Ontwikkelscherm mobiel eerst: grote knoppen, leesbaar in de zon, werkt met één hand.

## Mappenstructuur
```
index.html
manifest.json
sw.js
css/
js/          (één bestand per onderdeel: leden, inschrijven, duik, whatsapp, ploegen, regels, locaties, briefing, pdf, opslag)
config/
  regels.json      (NELOS-regels, elk met bron)
  vragen.json      (inschrijfvragen)
  brevetten.json   (lijst van brevetten en volgorde)
locaties/
  _sjabloon.json
bronnen/     (Infomap en wiki-PDF's, niet in git als ze groot zijn)
data/        (voorbeeld- en echte ledenlijsten: staat in .gitignore)
tests/       (testgevallen voor de regels)
```

## Werkwijze voor een beginner
- Sebastien heeft weinig programmeerervaring maar veel duikkennis. Werk in kleine stappen.
- Leg na elke stap in gewone Nederlandse taal uit wat er veranderde en hoe hij het test (op pc en op zijn telefoon).
- Vraag bevestiging voor je aan een volgende mijlpaal begint.
- Bij een keuze die hij moet maken: geef 2 of 3 opties met je aanbeveling.

## Testen op de telefoon
- Lokaal testen: start een eenvoudige webserver en leg uit hoe hij de app op pc en via het wifi-adres op zijn telefoon opent.
- Installeren als app vraagt HTTPS: stel voor om de code te hosten via GitHub Pages (gratis). Enkel de code gaat online, nooit ledengegevens.

## Git
- Commit na elke werkende stap met een duidelijke Nederlandse boodschap (bv. "Inschrijfformulier per persoon toegevoegd").
- `data/` en eventuele `.env` staan in `.gitignore`.

## Leesbare logs en foutmeldingen
- Foutmeldingen in de app in gewone taal ("Deze naam staat niet in de ledenlijst") en met wat Sebastien kan doen.
- In de console korte logs met het onderdeel ervoor, bv. `[ploegen] regel 1D-met-3D: fout`.

## Beveiliging en privacy
- Ledengegevens (namen, telefoonnummers, noodcontacten, keuringsdatum) blijven op de telefoon. Nooit naar een server of externe dienst sturen.
- Geen medische details opslaan, enkel de datum tot wanneer de keuring geldig is.
- Geïmporteerde bestanden (CSV, JSON) en geplakte WhatsApp-tekst altijd controleren voor gebruik; nooit als HTML in de pagina zetten (gebruik textContent).
- Geen externe scripts of CDN's.

## Normen: NELOS-regels
- Gebruik ALLEEN de officiële bronnen in `bronnen/`: NELOS Infomap Sportduiken 2026 en de NELOS-wiki (pagina duikorganisatie).
- Verzin nooit zelf een regel, diepte of aantal duiken. Staat iets niet in de bronnen of is het onduidelijk: vraag het aan Sebastien.
- Elke regel in `config/regels.json` heeft: id, korte tekst, voorwaarde, bron met paginanummer, ernst (fout of waarschuwing).
- Zet bij elke nieuwe regel `"nagekeken": false`. Sebastien zet die op true na controle. De app toont niet-nagekeken regels met een merkteken.
- Schrijf voor elke regel minstens één goed en één fout testgeval in `tests/`.
- De app adviseert; de duikleider beslist altijd zelf en kan een waarschuwing bewust negeren (met een notitie).

## Locaties
- `locaties/_sjabloon.json` is het algemene sjabloon dat Sebastien in de app kan aanpassen.
- Nieuwe locaties maakt hij samen met Claude in de chat en importeert hij als JSON-bestand. Houd het formaat stabiel en beschrijf het in `locaties/LEESMIJ.md`.
- Hulpnummers en caissons verschillen per land; de app toont altijd de nummers uit het locatiebestand, nooit verzonnen nummers.

## Taal en huisstijl
- Uitleg aan Sebastien en alle teksten in de app: Nederlands. Code en commentaar mogen Engels zijn.
- Huisstijl Aquamigos/NELOS komt later; vraag dan om logo's en kleuren.
