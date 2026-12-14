# Zaddy's Weinkeller

Eine kleine Web-App für den eigenen Weinkeller: Weine erfassen, Fotos, Trinkfenster, Verkostungen, Wissen zu Trauben und Regionen, Export als PDF und Excel.

Alle Daten bleiben lokal im Browser des Geräts (IndexedDB). Dieses Repository enthält nur die leere App, keine persönlichen Daten.

Auf dem iPhone: Seite in Safari öffnen → Teilen → «Zum Home-Bildschirm».

Das Freistellen von Flaschenfotos nutzt [@imgly/background-removal](https://github.com/imgly/background-removal-js) (AGPL-3.0); die Dateien liegen unverändert in `lib/bgr.js` und `bgr/`.

## Neues Weinverzeichnis anfragen

In der App: Profil → Weinverzeichnis → «Neues Verzeichnis anfragen». Die App sendet nichts selbst. Die Person wählt:

- **Über GitHub senden** öffnet ein vorausgefülltes Issue (Vorlage `.github/ISSUE_TEMPLATE/verzeichnis-anfrage.yml`). Dafür braucht sie ein kostenloses GitHub-Konto.
- **Als Text teilen** teilt den Text (Teilen-Menü) oder kopiert ihn in die Zwischenablage, damit er per Nachricht an den Betreiber geht.

Ablauf (`.github/workflows/verzeichnis-anfrage.yml`):

1. Neues Issue mit Label `verzeichnis-anfrage`: Prüfung (GitHub-Konto mindestens 7 Tage alt, höchstens 3 offene Anfragen pro Person, Website oder Adresse vorhanden, Duplikat-Prüfung gegen `catalog.json`). Bei Erfolg Kommentar und Label `wartet-auf-freigabe`, sonst Kommentar und Issue schliessen. Bei Duplikat-Verdacht zusätzlich Label `duplikat-verdacht`.
2. Der Besitzer setzt das Label `freigegeben` (nur dessen Label löst die Erstellung aus). Dann erstellt `anthropics/claude-code-action@v1` nach `docs/verzeichnis-erstellen.md` das Verzeichnis (`catalog.json`, `cat/`, `catalog_meta.json` mit `auto: false`) und öffnet einen Pull Request.
3. Der Besitzer prüft und merged den Pull Request. Das ist die endgültige Freigabe.

Einrichtung:

- Labels anlegen: `verzeichnis-anfrage`, `wartet-auf-freigabe`, `freigegeben`, `duplikat-verdacht`.
- Secret (Settings → Secrets and variables → Actions) `ANTHROPIC_API_KEY` oder `CLAUDE_CODE_OAUTH_TOKEN` (z. B. mit `claude setup-token`). Ohne Secret kommentiert der Workflow «Automatische Erstellung nicht eingerichtet» und der Besitzer erstellt das Verzeichnis manuell.
- Settings → Actions → General → Workflow permissions: «Read and write permissions» und «Allow GitHub Actions to create and approve pull requests» aktivieren.
