#!/usr/bin/env python3
"""Bildrechte: wer darf im Verzeichnis ein Bild haben, und Bilder auf Meldung entfernen.

bildrechte.json im Hauptverzeichnis:
    {"erlaubt":  {"<Quelle>": {"seit": "JJJJ-MM-TT", "nachweis": "E-Mail des Händlers"}},
     "gesperrt": {"bilder": ["<id>", ...], "quellen": ["<Quelle>", ...]}}

- Neue Bilder werden nur für Quellen unter «erlaubt» geladen.
- Gesperrte Bilder und Quellen werden gelöscht und nie wieder geladen. Eine Sperre geht einer Erlaubnis vor.
- Keine Personendaten eintragen, die Datei ist öffentlich.

Aufruf (auch über den Workflow «Bild entfernen»):
    python3 tools/bildrechte.py <repo_root> --bild fp-123,mp-456     Bilder entfernen und sperren
    python3 tools/bildrechte.py <repo_root> --quelle "Denner"        alle Bilder einer Quelle entfernen und sperren
    python3 tools/bildrechte.py <repo_root> --ohne-erlaubnis         alle Bilder von Quellen ohne Erlaubnis entfernen
"""
import argparse
import json
import os
import re
import sys


def load_rights(root):
    """bildrechte.json lesen. Fehlt sie, gilt keine Erlaubnis; ist sie ungültig, wird abgebrochen."""
    try:
        with open(os.path.join(root, 'bildrechte.json'), encoding='utf-8') as fh:
            d = json.load(fh)
    except FileNotFoundError:
        d = {}
    g = d.get('gesperrt') or {}
    return {'erlaubt': d.get('erlaubt') or {},
            'gesperrt': {'bilder': list(g.get('bilder') or []), 'quellen': list(g.get('quellen') or [])}}


def is_blocked(rights, entry):
    g = rights['gesperrt']
    return entry['id'] in g['bilder'] or entry.get('source') in g['quellen']


def may_fetch(rights, entry):
    return entry.get('source') in rights['erlaubt'] and not is_blocked(rights, entry)


def remove_image(root, entry):
    """Datei und Feld «img» entfernen. True, wenn es etwas zu entfernen gab."""
    had = entry.pop('img', None) is not None
    f = os.path.join(root, 'cat', entry['id'] + '.jpg')
    if os.path.exists(f):
        os.remove(f)
        had = True
    return had


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument('root')
    ap.add_argument('--bild', default='', help='IDs, mit Komma oder Leerzeichen getrennt')
    ap.add_argument('--quelle', default='', help='Name der Quelle wie in catalog.json')
    ap.add_argument('--ohne-erlaubnis', action='store_true')
    a = ap.parse_args(argv[1:])
    ids = [x for x in re.split(r'[\s,;]+', a.bild) if x]
    src = a.quelle.strip()
    if not (ids or src or a.ohne_erlaubnis):
        ap.error('Bild-ID oder Quelle angeben')

    cat_path = os.path.join(a.root, 'catalog.json')
    with open(cat_path, encoding='utf-8') as fh:
        catalog = json.load(fh)
    # Tippfehler nicht still übergehen: eine Meldung gilt sonst fälschlich als erledigt.
    unknown = sorted(set(ids) - {e['id'] for e in catalog})
    if unknown:
        ap.error('unbekannte Bild-ID: ' + ', '.join(unknown))
    sources = {e.get('source') for e in catalog}
    if src and src not in sources:
        ap.error(f'unbekannte Quelle «{src}». Vorhanden: ' + ', '.join(sorted(s for s in sources if s)))

    rights = load_rights(a.root)
    g = rights['gesperrt']
    g['bilder'] = sorted(set(g['bilder']) | set(ids))
    if src:
        g['quellen'] = sorted(set(g['quellen']) | {src})
    n = sum(remove_image(a.root, e) for e in catalog
            if is_blocked(rights, e) or (a.ohne_erlaubnis and e.get('source') not in rights['erlaubt']))
    if a.ohne_erlaubnis:            # übrig gebliebene Dateien von Weinen, die nicht mehr im Verzeichnis sind
        known = {e['id'] + '.jpg' for e in catalog}
        for f in os.listdir(os.path.join(a.root, 'cat')):
            if f.endswith('.jpg') and f not in known:
                os.remove(os.path.join(a.root, 'cat', f))
                n += 1

    links_path = os.path.join(a.root, 'bildlinks.json')
    if os.path.exists(links_path):    # auch den Link zum Bild beim Händler streichen
        with open(links_path, encoding='utf-8') as fh:
            links = json.load(fh)
        links = {s: {i: u for i, u in m.items() if i not in g['bilder']} for s, m in links.items() if s not in g['quellen']}
        with open(links_path, 'w', encoding='utf-8') as fh:
            fh.write(json.dumps(links, ensure_ascii=False, separators=(',', ':')) + '\n')

    with open(cat_path, 'w', encoding='utf-8') as fh:
        fh.write(json.dumps(catalog, ensure_ascii=False, separators=(',', ':')) + '\n')
    with open(os.path.join(a.root, 'bildrechte.json'), 'w', encoding='utf-8') as fh:
        fh.write(json.dumps(rights, ensure_ascii=False, indent=1) + '\n')
    print(f'{n} Bilder entfernt. Gesperrt: {len(g["bilder"])} einzelne Bilder, {len(g["quellen"])} Quellen.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
