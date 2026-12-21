# Duikbriefing-app

Offline web-app (PWA) om duiken te organiseren volgens de NELOS-normen. Zie `PLAN.md` en `CLAUDE.md`.

## Starten op de pc
Dubbelklik `start-app.cmd` en open http://localhost:8080 in Chrome.
Laat het zwarte venster open zolang je test.

## Testen op de telefoon (zelfde wifi)
Open op de telefoon in Chrome het adres dat `start-app.cmd` toont bij "Op je telefoon".
Zo kan je alles testen, behalve installeren en offline (daarvoor is HTTPS nodig: GitHub Pages).

## Tests (CSV-import en WhatsApp-herkenning)
```
node --test tests/*.test.mjs
```

## Instellingen zonder code
- `config/vragen.json`: de inschrijfvragen.
- `config/brevetten.json`: de brevetlijst (Infomap 2026, p. 40-41).

## Iconen opnieuw maken
`node tools/maak-iconen.mjs`

## Na een wijziging aan de bestandenlijst
Verhoog `VERSIE` in `sw.js` (bv. `duikbriefing-v2`) zodat de telefoon de nieuwe versie ophaalt.
