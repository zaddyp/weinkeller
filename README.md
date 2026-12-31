# Zaddy's Weinkeller

Eine kleine Web-App für den eigenen Weinkeller: Weine erfassen, Fotos, Trinkfenster, Verkostungen, Wissen zu Trauben und Regionen, Export als PDF und Excel.

Alle Daten bleiben lokal im Browser des Geräts (IndexedDB). Dieses Repository enthält nur die leere App, keine persönlichen Daten.

Privates Hobbyprojekt für einen kleinen Kreis von Weinkennerinnen und Weinkennern: kostenlos, ohne Werbung und ohne kommerziellen Zweck. Der Betreiber erhält von niemandem eine Vergütung. Nutzungsbedingungen, Datenschutz und Bildrechte stehen in der App unter «Mehr» → «Rechtliches und Kontakt» (`TERMS`, `PRIVACY` und `showRights` in `index.html`; bei wesentlichen Änderungen `TERMS_V` erhöhen).

PDF-Rechnungen liest die App auf dem Gerät (`lib/rechnung.js`): [pdf.js](https://github.com/mozilla/pdf.js) 3.11.174 (Apache-2.0, `lib/pdf.min.js` und `lib/pdf.worker.min.js`) holt den Text, danach erkennt die App Positionen, Mengen und Preise und gleicht sie mit dem Verzeichnis ab. pdf.js lädt erst beim ersten Einlesen (rund 1,5 MB). `isEvalSupported:false` muss gesetzt bleiben (CVE-2024-4367). Fotos und eingescannte PDFs bereitet `lib/rechnungsfoto.js` auf (Blatt suchen, entzerren, Schatten ausgleichen) und liest sie mit [tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0 (Apache-2.0, `lib/ocr/`, Sprachdaten Deutsch und Französisch, lädt rund 6 MB beim ersten Foto).

Auf dem iPhone: Seite in Safari öffnen → Teilen → «Zum Home-Bildschirm».

Das Freistellen von Flaschenfotos nutzt [@imgly/background-removal](https://github.com/imgly/background-removal-js) (AGPL-3.0); die Dateien liegen unverändert in `lib/bgr.js` und `bgr/`.

Der 3D-Keller (`lib/keller3d.js`) lädt erst beim Öffnen und nutzt three.js samt `OrbitControls.js` und `RoomEnvironment.js` aus dessen Beispielen (MIT, nur der Import-Pfad ist angepasst). Die Geometrie des Grundrisses steht in `lib/grundriss.js`, Farben und Materialien in `lib/keller3d-stoffe.js`, die Tests laufen mit `node --test tools/grundriss.test.mjs`. Räume, Regale und Plätze liegen je Keller unter `regale3d` in der Datenbank des Geräts und in der Sicherung.

Ein Keller auf mehreren Geräten: Sicherung vom anderen Gerät unter «Mehr» → Datensicherung zusammenführen. Die Regeln dazu stehen in `lib/zusammenfuehren.js`, die Tests laufen mit `node --test tools/zusammenfuehren.test.mjs`.

## Tests vor jeder Veröffentlichung

`.github/workflows/tests.yml` prüft jeden Pull Request in Chrome und im Safari-Motor (WebKit): App öffnen, Wein erfassen und bearbeiten, Sicherung auf einem neuen Gerät einlesen, voller Speicher, Offline-Dateien und Cache-Nummer (`tools/app.test.mjs`), dazu die Rechentests in `tools/`. Zusammengeführt wird nur, wenn alles grün ist. Wer ids oder Funktionen ändert, die der Test nutzt, passt ihn im selben Pull Request an.

## Bildrechte

Flaschenbilder kommen von den Nutzerinnen und Nutzern selbst (eigene Fotos, bleiben auf dem Gerät) oder von Händlern und Weingütern, die sie freigegeben haben. Ohne Freigabe zeigt die App eine neutrale 3D-Flasche mit dem Namen des Weins (`lib/flasche3d.js`, 21 Formen, passend zum Umriss im Foto oder zu Art und Herkunft, gerendert mit [three.js](https://threejs.org), MIT). Aus Fotos im Keller schneidet die App das Etikett auf dem Gerät aus (`lib/etikett.js`: sucht die Etikettkanten, gleicht Schräglage und Wölbung aus) und legt es auf die 3D-Flasche; das Foto bleibt gespeichert. Die Kamera in der App (`camOpen` in `index.html`) zeigt dafür einen Rahmen in Etikettgrösse; das Bild bleibt auf dem Gerät. Form, Farben und Etikett lassen sich pro Wein selbst wählen (`w.look`). Schaltet jemand unter «Mehr» → «Anzeige» «Fotos und Händlerbilder» ein, lädt das Gerät sie direkt vom Server des Händlers, nur zum Anzeigen. `bildlinks.json` enthält dafür nur die Adressen, die wöchentliche Aktualisierung ergänzt sie. Hintergrund und Weinkisten blendet die App beim Anzeigen auf dem Gerät aus (`lib/freistellen.js`). Erlaubt ein Server das Lesen der Bildpunkte nicht, helfen Umrisse aus `umrisse.json` (nur Koordinaten, `tools/umrisse.py`). Eine private Bilddatei (`tools/bilderdatei.py`) kann jede Person für sich einlesen; sie gehört nie ins Repository. Alle Rechte an Bildern, Marken und Etiketten bleiben bei ihren Inhabern.

**Bild entfernen lassen / Image removal request:** In der App unter «Mehr» → «Rechtliches und Kontakt» → «Bildrechte» oder per E-Mail an [zaddyp.weinkeller@gmail.com](mailto:zaddyp.weinkeller@gmail.com), mit Name des Weins oder Link zum Bild und einem Hinweis auf die Rechte. Bitte keine persönlichen Daten in öffentliche Issues schreiben.

Für den Betreiber:

- **Entfernen:** Actions → «Bild entfernen» → Run workflow, Bild-ID aus der Meldung oder Name der Quelle eingeben. Das Bild wird gelöscht und in `bildrechte.json` gesperrt, die wöchentliche Aktualisierung holt es nicht zurück. In der Git-Historie bleibt es abrufbar, bis diese separat bereinigt wird.
- **Freigeben:** Liegt eine schriftliche Erlaubnis vor, die Quelle in `bildrechte.json` unter «erlaubt» eintragen, z. B. `"Weingut Muster": {"seit": "2027-01-15", "nachweis": "E-Mail"}` (keine Personendaten, die Datei ist öffentlich). Die nächste Aktualisierung lädt dann die Bilder, und alle Nutzer sehen sie.

## Neues Weinverzeichnis anfragen

In der App: «Mehr» → Weinverzeichnis → «Neues Verzeichnis anfragen». Die Person gibt Verzeichnis (Name, Website/Adresse, Bemerkung) sowie Vor-/Nachname und E-Mail an. **Per E-Mail senden** öffnet ihr Mailprogramm mit einer fertigen Mail an die Weinkeller-Adresse (`CONTACT.mail` in der App). Name und E-Mail gehen nur an den Betreiber; App und GitHub speichern sie nicht. Ohne eingetragene Adresse wird der Text geteilt oder kopiert.

Ablauf (`.github/workflows/verzeichnis-anfrage.yml`):

1. Die Mail enthält einen Link «Prüfung starten». Der Besitzer tippt ihn an und eröffnet damit ein vorausgefülltes Issue (nur Verzeichnisangaben, keine Personendaten).
2. Automatische Prüfung (Pflichtfelder, Duplikate) und danach eine günstige **Vorprüfung mit Claude Haiku** (Zugang, robots.txt, Bot-Schutz, Anzahl Weine, Aufwand, Kostenschätzung) als Kommentar. Das Label `pruefen` startet sie erneut.
3. Der Besitzer setzt das Label `freigegeben`. Claude Sonnet erstellt das Verzeichnis nach `docs/verzeichnis-erstellen.md`. Der Workflow prüft die Dateien (nur `catalog.json`, `catalog_meta.json`, `cat/`, gültiges JSON), committet auf `main`, kommentiert und schliesst das Issue. GitHub benachrichtigt den Besitzer per Mail.
   Nicht umsetzbar? Statt `freigegeben` das Label `nicht-moeglich` setzen (optional vorher Kommentar «Grund: …»). Der Workflow trägt Name, Grund und Datum in `anfragen.json` ein, kommentiert und schliesst das Issue. Die App zeigt die Liste unter «Mehr» → Weinverzeichnis → «Bereits angefragt, nicht umsetzbar».
4. Der Besitzer antwortet der anfragenden Person auf ihre ursprüngliche Mail.

Einrichtung:

- Secret (Settings → Secrets and variables → Actions) `CLAUDE_CODE_OAUTH_TOKEN` (Claude-Abo, mit `claude setup-token`) oder `ANTHROPIC_API_KEY` (Claude Console, Prepaid-Guthaben). Ohne Secret kommentiert der Workflow, dass die Automatik nicht eingerichtet ist.
- Settings → Actions → General → Workflow permissions: «Read and write permissions».
