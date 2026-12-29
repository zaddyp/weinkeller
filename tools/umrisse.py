#!/usr/bin/env python3
"""umrisse.json: Umrisse der Flaschen in Händlerbildern, damit die App sie ohne weissen Hintergrund zeigt.

Nur für Händler, deren Server der App das Lesen der Bildpunkte nicht erlaubt (kein CORS) und deren Bilder
einen weissen Hintergrund haben. Alle anderen stellt die App selbst auf dem Gerät frei (lib/freistellen.js).
Gespeichert werden nur Koordinaten, nie ein Bild:
    {"<id>": {"u": Prüfsumme der Bildadresse, "a": Breite/Höhe der Flasche, "b": [x, y, Breite, Höhe] in %, "p": Umriss in %}}

Aufruf: python3 tools/umrisse.py <repo_root>     nur neue und geänderte Bilder; braucht Pillow und Node
"""
import io
import json
import os
import struct
import subprocess
import sys
import zlib

SOURCES = ['Riem & Daepp']
HERE = os.path.dirname(os.path.abspath(__file__))


def outline(data):
    from PIL import Image
    im = Image.open(io.BytesIO(data)).convert('RGBA')
    im.thumbnail((900, 900))
    raw = struct.pack('<II', *im.size) + im.tobytes()
    r = subprocess.run(['node', os.path.join(HERE, 'umrisse.mjs')], input=raw, capture_output=True, check=True, timeout=60)
    return json.loads(r.stdout)


def main(root):
    sys.path.insert(0, HERE)
    sys.dont_write_bytecode = True
    from update_catalog import Http
    path = os.path.join(root, 'umrisse.json')
    links = json.load(open(os.path.join(root, 'bildlinks.json'), encoding='utf-8'))
    old = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    http, new, fails = Http(), {}, 0
    for src in SOURCES:
        for i, url in (links.get(src) or {}).items():
            key = '%08x' % zlib.crc32(url.encode())
            if (old.get(i) or {}).get('u') == key:
                new[i] = old[i]
                continue
            if fails >= 5:   # Server antwortet nicht: nächste Woche wieder versuchen
                continue
            try:
                new[i] = {'u': key, **(outline(http.get(url, binary=True, accept='image/*')) or {})}
                fails = 0
            except Exception as e:  # noqa: BLE001
                fails += 1
                print(f'  {i}: {e}', file=sys.stderr)
    if new != old:
        with open(path, 'w', encoding='utf-8') as f:
            f.write(json.dumps(new, separators=(',', ':')) + '\n')
    print(f'{len(new)} Umrisse, {http.requests} Bilder abgerufen, {sum("p" not in v for v in new.values())} ohne Flasche')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
