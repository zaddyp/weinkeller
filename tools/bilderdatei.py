#!/usr/bin/env python3
"""Private Bilddatei für die App: packt einen Ordner mit Bildern (<Kennung aus catalog.json>.jpg|png|webp) in eine ZIP.

Aufruf: python3 tools/bilderdatei.py <bilderordner> <ziel.zip>
Für scharfe Etiketten: Bilder 1000 bis 1400 Pixel hoch, als WebP, mit schmalem hellem Rand rund um die Flasche. Höchstens 400 MB.
Einlesen in der App: «Mehr» → Weinverzeichnis → «Eigene Bilddatei einlesen».
Nur für den eigenen, privaten Gebrauch. Die ZIP nie ins Repository legen, nicht als Workflow-Artefakt oder Release hochladen
(im öffentlichen Repository kann sie sonst jeder herunterladen) und nicht weitergeben.
"""
import json
import os
import re
import sys
import zipfile

if len(sys.argv) != 3:
    sys.exit(__doc__)
src, dst = sys.argv[1:]
files = sorted(f for f in os.listdir(src) if re.fullmatch(r'[\w.:-]{1,80}\.(jpe?g|png|webp)', f, re.I))
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_STORED) as z:   # unkomprimiert: die App liest stückweise direkt aus der Datei
    z.writestr('bilder.json', json.dumps({'app': 'weinkeller', 'art': 'bilder', 'v': 1, 'name': 'Händlerbilder'}, ensure_ascii=False))
    for f in files:
        z.write(os.path.join(src, f), 'b/' + f)
print(f'{len(files)} Bilder, {os.path.getsize(dst) / 1e6:.0f} MB')
