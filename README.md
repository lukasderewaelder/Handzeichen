# Handzeichen

Web-App zum Erfassen und Auswerten der mündlichen Mitarbeit, gedacht vor allem fürs Handy. Alle Daten bleiben im Browser des Geräts (localStorage, automatische Sicherungen in IndexedDB). Nach dem ersten Aufruf läuft die App offline und lässt sich installieren.

## Bedienidee: der Raum

Es gibt keine Reiter und keine Menüleiste. Der Kurs füllt den Bildschirm als Raum, jede Person hat ein Pult (als Liste oder im Sitzplan, Reihe 1 unten an der Tafel). Der Raum scrollt nicht, die Pulte passen sich der Fläche an.

- **Bewerten:** ein Pult kurz gedrückt halten (0,4 s), bis der Ring erscheint, dann in eine Richtung ziehen. Oben ++, rechts oben +, rechts ○, rechts unten −, unten −−; links unten fehlt, links Marker, links oben Joker-Punkt. Loslassen ohne Ziehen lässt den Ring zum Antippen offen, die Mitte öffnet die Person. Kurzes Antippen löst nichts aus.
- **Tafel (unten):** Runde, Nachtragen, Auswertung, Auswahl. Runde, Auswahl, Strichliste und Umsetzen laufen direkt im Raum; die Tafel zeigt dann die passenden Knöpfe.
- **Türschild (oben links):** Kurs und Erfassungstag; öffnet den Flur mit Kursen, Einstellungen, Datensicherung und Hilfe.
- **Leisten:** Person, Auswertung, Export, Kurs bearbeiten usw. kommen als Leiste von der Seite (Handy: ganzer Bildschirm, ab 980 px neben dem Raum).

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
| `js/ctx.js` | Bedienzustand (Modus, Erfassungstag, Auswahl, Linse) und gemeinsame Aktionen |
| `js/room.js` | Raum mit Pulten, Einpassen, Bewertungsring, Zeigergesten, Strichliste, Umsetzen |
| `js/board.js` | Türschild und Werkzeuge oben, Hinweise, Tafel unten je nach Modus |
| `js/round.js` | Bewertungsrunde (Reihenfolge, Fehlt, Später, letzte Wertung ändern) |
| `js/panels/*.js` | Leisten: Person und Auswertung mit Export, Nachtragen und Import, Flur mit Einstellungen und Sicherung, Kurs bearbeiten und Raum einrichten |
| `js/ui.js` | Leisten, Dialoge, Auswahlchips, Meldungen, Symbole |
| `js/pdf.js` | eigener kleiner PDF-Schreiber (Helvetica, Linien, Flächen) |
| `js/reports.js` | Schülerbericht, Kursübersicht, Beobachtungsprotokoll als PDF und CSV |
| `sw.js` | Offline-Cache; neue Version = neue `VERSION` (muss mit `js/version.js` übereinstimmen) |
| `tools/make-icons.mjs` | erzeugt `icons/` (Bewertungsring) ohne Fremdpakete |

## Neue Version veröffentlichen

1. `VERSION` in `js/version.js` und `sw.js` gleich hochsetzen.
2. Neue Dateien in die Liste `FILES` in `sw.js` eintragen (der Test meldet fehlende).
3. `npm test`.

Geöffnete Apps zeigen dann „Eine neue Version ist bereit“. Die Daten bleiben erhalten.

## Datensicherung

- Automatisch im Gerät: die letzten 20 Stände plus je ein Stand der letzten 14 Tage. Ist der normale Speicher leer, stellt die App den letzten Stand beim Start wieder her.
- Sicherungsdatei (JSON) im Flur unter Datensicherung speichern und laden. Damit lassen sich Daten zwischen Geräten übertragen. Nach 7 Tagen ohne Sicherungsdatei erinnert die App daran.

## Fremdmaterial

Schrift: Atkinson Hyperlegible (Braille Institute of America), SIL Open Font License 1.1, siehe `fonts/QUELLEN.md`. Symbole und Logo sind selbst gezeichnet. Der Code entstand mit Unterstützung von Claude (KI).
