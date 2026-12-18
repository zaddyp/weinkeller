# Zaddy's Weinkeller

Eine kleine Web-App für den eigenen Weinkeller: Weine erfassen, Fotos, Trinkfenster, Verkostungen, Wissen zu Trauben und Regionen, Export als PDF und Excel.

Alle Daten bleiben lokal im Browser des Geräts (IndexedDB). Dieses Repository enthält nur die leere App, keine persönlichen Daten.

Auf dem iPhone: Seite in Safari öffnen → Teilen → «Zum Home-Bildschirm».

Das Freistellen von Flaschenfotos nutzt [@imgly/background-removal](https://github.com/imgly/background-removal-js) (AGPL-3.0); die Dateien liegen unverändert in `lib/bgr.js` und `bgr/`.

## Neues Weinverzeichnis anfragen

In der App: Profil → Weinverzeichnis → «Neues Verzeichnis anfragen». Die Person gibt Verzeichnis (Name, Website/Adresse, Bemerkung) sowie Vor-/Nachname und E-Mail an. **Per E-Mail senden** öffnet ihr Mailprogramm mit einer fertigen Mail an die Weinkeller-Adresse (`CONTACT.mail` in der App). Name und E-Mail gehen nur an den Betreiber; App und GitHub speichern sie nicht. Ohne eingetragene Adresse wird der Text geteilt oder kopiert.

Ablauf (`.github/workflows/verzeichnis-anfrage.yml`):

1. Die Mail enthält einen Link «Prüfung starten». Der Besitzer tippt ihn an und eröffnet damit ein vorausgefülltes Issue (nur Verzeichnisangaben, keine Personendaten).
2. Automatische Prüfung (Pflichtfelder, Duplikate) und danach eine günstige **Vorprüfung mit Claude Haiku** (Zugang, robots.txt, Bot-Schutz, Anzahl Weine, Aufwand, Kostenschätzung) als Kommentar. Das Label `pruefen` startet sie erneut.
3. Der Besitzer setzt das Label `freigegeben`. Claude Sonnet erstellt das Verzeichnis nach `docs/verzeichnis-erstellen.md`. Der Workflow prüft die Dateien (nur `catalog.json`, `catalog_meta.json`, `cat/`, gültiges JSON), committet auf `main`, kommentiert und schliesst das Issue. GitHub benachrichtigt den Besitzer per Mail.
   Nicht umsetzbar? Statt `freigegeben` das Label `nicht-moeglich` setzen (optional vorher Kommentar «Grund: …»). Der Workflow trägt Name, Grund und Datum in `anfragen.json` ein, kommentiert und schliesst das Issue. Die App zeigt die Liste unter Profil → Weinverzeichnis → «Bereits angefragt, nicht umsetzbar».
4. Der Besitzer antwortet der anfragenden Person auf ihre ursprüngliche Mail.

Einrichtung:

- Secret (Settings → Secrets and variables → Actions) `CLAUDE_CODE_OAUTH_TOKEN` (Claude-Abo, mit `claude setup-token`) oder `ANTHROPIC_API_KEY` (Claude Console, Prepaid-Guthaben). Ohne Secret kommentiert der Workflow, dass die Automatik nicht eingerichtet ist.
- Settings → Actions → General → Workflow permissions: «Read and write permissions».
