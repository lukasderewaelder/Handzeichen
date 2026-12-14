# Handzeichen

Web-App zum Erfassen und Auswerten der mündlichen Mitarbeit, getrennt nach Kurs und Person. Alle Daten bleiben im Browser des Geräts (localStorage, automatische Sicherungen in IndexedDB). Nach dem ersten Aufruf läuft die App offline und lässt sich installieren.

## Starten

```powershell
npm run serve
```

Danach `http://localhost:4310` öffnen. Es gibt keine Abhängigkeiten und keinen Build-Schritt; Node wird nur für den Testserver, die Tests und das Erzeugen der Symbole gebraucht.

Lokal ist der Service Worker abgeschaltet, damit Änderungen sofort sichtbar sind. Mit `?sw=1` in der Adresse wird er auch lokal eingeschaltet (bleibt dann an).

## Tests

```powershell
npm test
```

`tests/model.test.js` prüft die Fachlogik (Namen, Joker, Runde, Sitzplan, Import, Sicherungen), `tests/reports.test.js` den Aufbau der PDF- und CSV-Dateien und ob `sw.js` alle Dateien vorab speichert.

## Aufbau

| Datei | Inhalt |
|---|---|
| `js/model.js` | Fachlogik ohne DOM: Wertungen, Joker, Statistik, Bewertungsrunde, Sitzplan, Namenslisten, Text-Import |
| `js/store.js` | Zustand, Speichern, Rückgängig/Wiederholen (50 Schritte), automatische Sicherungen |
| `js/ctx.js` | Bedienzustand (Reiter, Erfassungsdatum, Auswahl) und gemeinsame Aktionen |
| `js/views/*.js` | Unterricht, Runde, Nachtragen (Strichliste, Import), Auswertung mit Export, Einstellungen |
| `js/pdf.js` | eigener kleiner PDF-Schreiber (Helvetica, Linien, Flächen) |
| `js/reports.js` | Schülerbericht, Kursübersicht, Beobachtungsprotokoll als PDF und CSV |
| `sw.js` | Offline-Cache; neue Version = neue `VERSION` (muss mit `js/version.js` übereinstimmen) |
| `tools/make-icons.mjs` | erzeugt `icons/` ohne Fremdpakete |

## Neue Version veröffentlichen

1. `VERSION` in `js/version.js` und `sw.js` gleich hochsetzen.
2. Neue Dateien in die Liste `FILES` in `sw.js` eintragen (der Test meldet fehlende).
3. `npm test`.

Geöffnete Apps zeigen dann „Eine neue Version ist bereit“. Die Daten bleiben erhalten.

## Datensicherung

- Automatisch im Gerät: die letzten 20 Stände plus je ein Stand der letzten 14 Tage. Ist der normale Speicher leer, stellt die App den letzten Stand beim Start wieder her.
- Sicherungsdatei (JSON) unter Einstellungen speichern und laden. Damit lassen sich Daten zwischen Geräten übertragen. Nach 7 Tagen ohne Sicherungsdatei erinnert die App daran.

## Fremdmaterial

Schriften: IBM Plex Sans und IBM Plex Sans Condensed, SIL Open Font License 1.1, siehe `fonts/QUELLEN.md`. Symbole und Logo sind selbst gezeichnet. Der Code entstand mit Unterstützung von Claude (KI).
