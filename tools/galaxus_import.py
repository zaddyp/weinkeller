#!/usr/bin/env python3
"""Galaxus-Verzeichnis (statisch, manuell) aus Antworten des offiziellen Galaxus-Connectors.

Galaxus sperrt automatische Abfragen der Webseite (Bot-Schutz, auch für Bilder). Die Daten
stammen deshalb aus dem offiziellen MCP-Connector «Galaxus Search» (search_products), den
eine Person in Claude verbunden hat. Dessen JSON-Antworten (je bis 50 Produkte) werden als
Dateien gesammelt und hier zusammengeführt:

    python3 tools/galaxus_import.py <repo_root> antwort1.json antwort2.json ...

Aufgenommen werden nur Flaschenweine (Rot, Weiss, Rosé, Schaumwein, Süsswein), keine
alkoholfreien Weine, Glühwein, Traubensaft oder Miniflaschen. Sortiert wird nach Anzahl
Kundenbewertungen («gefragteste» zuerst). Preise von Mehrfachpackungen werden pro Flasche
umgerechnet. Bilder: siehe tools/bildrechte.py, ohne Erlaubnis kommen keine neuen dazu. Mit Erlaubnis
bekommt ein Galaxus-Wein (die Bildserver sperren automatische Abrufe) das
Flaschenbild desselben Weins von einem anderen Händler: zuerst aus dem Verzeichnis
(cat/<id>.jpg), sonst über die Suche von Flaschenpost (/wein?search=..., erlaubt laut
robots.txt). Gleich heisst: gleiche Weinart, Produzent und Name passen (Wortabdeckung).
"""
import json
import os
import re
import shutil
import sys
import unicodedata
import urllib.parse

TYPES = {'Rotwein': 'rosso', 'Weisswein': 'bianco', 'Roséwein': 'rosato', 'Champagner + Prosecco': 'spumante',
         'Schaumwein': 'spumante', 'Süsswein': 'dolce'}
SKIP = re.compile(r'glühwein|0[,.]0\s*%|alkoholfrei|alcohol[- ]free|\bzero\b|rimuss|traubensaft|piccolo|'
                  r'geschenk|holzkiste|degustationsset|probierset', re.I)
SPARKLING = re.compile(r'\b(sekt|brut|spumante|prosecco|champagne|champagner|cava|crémant|cremant|franciacorta|'
                       r'mousseux|frizzante)\b', re.I)
COUNTRY_HINTS = [
    ('CH', r'\b(schweiz|wallis|valais|waadt|vaud|tessin|ticino|neuenburg|neuchâtel|neuchatel|graubünden|'
           r'bündner|zürich|schaffhausen|genf|genève|lavaux|fendant|dôle|aoc vs|aoc vd|aoc ne|aoc ge|'
           r'staatskellerei|compleo|chasselas|cornalin|humagne|petite arvine|heida|gamaret)\b'),
    ('ITA', r'\b(italien|toskana|toscana|piemont|piemonte|apulien|puglia|sizilien|sicilia|venetien|veneto|'
            r'barolo|barbaresco|chianti|brunello|montepulciano|amarone|ripasso|valpolicella|primitivo|'
            r'prosecco|franciacorta|bolgheri|nero d.avola|negroamaro|sangiovese|lambrusco|abruzz|'
            r'morellino|salento|aglianico|nebbiolo|barbera)\b'),
    ('FRA', r'\b(frankreich|bordeaux|bourgogne|burgund|rhône|rhone|châteauneuf|chateauneuf|champagne|'
            r'champagner|provence|languedoc|loire|elsass|alsace|médoc|medoc|saint-émilion|pomerol|'
            r'pessac|sauternes|chablis|beaujolais|côtes du|cotes du|moët|veuve clicquot|ruinart|dom pérignon|bollinger|'
            r'taittinger|laurent-perrier|pommery|mumm|piper-heidsieck|nicolas feuillatte)\b'),
    ('ESP', r'\b(spanien|rioja|ribera del duero|priorat|toro|rueda|navarra|cava|jumilla|tempranillo|'
            r'garnacha|albariño|albarino|monastrell)\b'),
    ('PRT', r'\b(portugal|douro|porto|port|alentejo|vinho verde|dão|madeira)\b'),
    ('DEU', r'\b(deutschland|pfalz|mosel|rheinhessen|rheingau|baden|franken|württemberg)\b'),
    ('AUT', r'\b(österreich|wachau|burgenland|kamptal|neusiedlersee|grüner veltliner|blaufränkisch|zweigelt)\b'),
    ('ARG', r'\b(argentinien|mendoza|malbec|ojo de agua)\b'),
    ('CHL', r'\b(chile|maipo|colchagua|casablanca|carménère|carmenere)\b'),
    ('ZAF', r'\b(südafrika|stellenbosch|swartland|pinotage|western cape|boekenhoutskloof)\b'),
    ('AUS', r'\b(australien|barossa|mclaren vale|south australia)\b'),
    ('USA', r'\b(kalifornien|california|napa|sonoma|usa)\b'),
    ('NZL', r'\b(neuseeland|marlborough)\b'),
]
GRAPES = ['Pinot Noir', 'Merlot', 'Cabernet Sauvignon', 'Cabernet Franc', 'Syrah', 'Shiraz', 'Primitivo', 'Nebbiolo',
          'Sangiovese', 'Tempranillo', 'Garnacha', 'Malbec', 'Barbera', 'Nero d\'Avola', 'Negroamaro', 'Corvina',
          'Montepulciano', 'Gamay', 'Gamaret', 'Cornalin', 'Humagne Rouge', 'Zinfandel', 'Pinotage', 'Carménère',
          'Chardonnay', 'Sauvignon Blanc', 'Riesling', 'Chasselas', 'Pinot Grigio', 'Pinot Gris', 'Grüner Veltliner',
          'Petite Arvine', 'Müller-Thurgau', 'Gewürztraminer', 'Viognier', 'Vermentino', 'Glera', 'Pinot Blanc',
          'Chenin Blanc', 'Albariño', 'Verdejo', 'Aglianico', 'Blaufränkisch', 'Zweigelt']


def props(s):
    s = s or ''
    m = re.search(r'(\d+)\s*x\s*([\d.,]+)\s*cl', s)
    n, vol = (int(m.group(1)), float(m.group(2).replace(',', '.')) / 100) if m else (1, None)
    if vol is None:
        m = re.search(r'([\d.,]+)\s*cl\b', s) or re.search(r'([\d.,]+)\s*l\b', s)
        if m:
            v = float(m.group(1).replace(',', '.'))
            vol = v / 100 if 'cl' in m.group(0) else v
    y = re.search(r'\b(19|20)\d{2}\b', s)
    return n, vol, int(y.group()) if y else ''


def short_desc(t, maxlen=350):
    t = re.sub(r'\s+', ' ', re.sub(r'^\s*-\s.*$', '', t or '', flags=re.M)).strip()
    t = re.sub(r'^(Verkostungsnotizen?|Degustationsnotiz|Charakter):\s*', '', t)
    if len(t) <= maxlen:
        return t
    cut = t[:maxlen]
    p = max(cut.rfind('. '), cut.rfind('! '), cut.rfind('? '))
    return cut[:p + 1] if p > 120 else cut[:cut.rfind(' ')].rstrip(',;:') + ' …'


def entry(p):
    typ = TYPES.get(p.get('productType'))
    name = (p.get('name') or '').strip()
    desc = p.get('description') or ''
    if not typ or SKIP.search(name + ' ' + (p.get('brand') or '')) or re.search(r'0[,.]0\s*%|alkoholfrei', desc, re.I):
        return None
    if typ in ('rosato', 'bianco') and SPARKLING.search(name + ' ' + desc[:200]) and 'Sekt' in (name + desc[:200]):
        typ = 'spumante'
    n, vol, vin = props(p.get('properties'))
    if vol is not None and vol < (0.37 if typ == 'dolce' else 0.5) - 1e-6:
        return None
    price = (p.get('priceIfAvailable') or {}).get('amountInclusive')
    price = round(price / n, 2) if isinstance(price, (int, float)) and price > 0 else ''
    text = f"{name} {p.get('brand') or ''} {desc}"
    ctry = next((c for c, rx in COUNTRY_HINTS if re.search(rx, text, re.I)), '')
    grape = ', '.join(g for g in GRAPES if re.search(r'\b' + re.escape(g) + r'\b', text, re.I))
    name = re.sub(r'\s+(19|20)\d{2}\b', '', name).strip()
    rc = (p.get('ratingSummaryIfAvailable') or {}).get('ratingCount') or 0
    ar = (p.get('ratingSummaryIfAvailable') or {}).get('averageRating')
    url = re.sub(r'\?utm_[^#]*$', '', p.get('pageUrl') or '')
    return {'id': f"gx-{p['id']}", 'name': name, 'producer': (p.get('brand') or '').strip(), 'type': typ,
            'country': ctry, 'region': '', 'appellation': '', 'grape': grape, 'vintage': vin,
            'volume': round(vol, 3) if vol else '', 'alcohol': '', 'price': price, 'currency': 'CHF',
            'dealer': 'Galaxus', 'source': 'Galaxus', 'srcUrl': url, 'description': short_desc(desc),
            '_rc': rc, '_ar': ar}


STOP = set('vino vin wine wein rosso rouge rose rosé bianco blanc weiss rot doc docg aoc aop igt igp dop do doca '
           'di de del della du la le les el the and et of cuvee cuvée riserva reserva gran grande superiore classico '
           'italia suisse x cl year years old jahre vineyards vineyard winery wines weine weinbau weingut domaine '
           'chateau bodegas bodega cantina cantine tenuta azienda agricola cave caves estate family famille '
           'vigneti vini wein ag sa'.split())


def toks(s):
    s = unicodedata.normalize('NFKD', str(s or '')).encode('ascii', 'ignore').decode().lower()
    return {t for t in re.sub(r'[^a-z0-9]+', ' ', s).split() if len(t) > 1 and t not in STOP and not t.isdigit()}


def same_wine(g, e):
    if g['type'] != e.get('type'):
        return 0
    gp, gn = toks(g['producer']), toks(g['name'])
    en, ep = toks(e.get('name')), toks(e.get('producer'))
    if not gn:
        return 0
    allx = en | ep
    cov_g = len((gn | gp) & allx) / len(gn | gp)
    cov_e = len(en & (gn | gp)) / len(en) if en else 0
    prod_ok = not gp or bool(gp & allx)
    if prod_ok and cov_g >= 0.6 and cov_e >= 0.6:
        return cov_g + cov_e
    return 0


def borrow_images(root, es):
    """Keep existing images. Without permission for Galaxus in bildrechte.json, fetch or copy no new ones."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import bildrechte
    import update_catalog as uc
    rights = bildrechte.load_rights(root)
    cat_dir = os.path.join(root, 'cat')
    cat = json.load(open(os.path.join(root, 'catalog.json'), encoding='utf-8'))
    pool = [e for e in cat if e.get('source') != 'Galaxus' and e.get('img')
            and os.path.exists(os.path.join(root, e['img']))]
    found, fp_found = 0, 0
    http = uc.Http(delay=0.6)
    for g in es:
        if bildrechte.is_blocked(rights, g):
            bildrechte.remove_image(root, g)
            continue
        dst = os.path.join(cat_dir, g['id'] + '.jpg')
        if os.path.exists(dst):
            g['img'] = f"cat/{g['id']}.jpg"
            continue
        if not bildrechte.may_fetch(rights, g):
            g.pop('img', None)
            continue
        best = max(pool, key=lambda e: same_wine(g, e), default=None)
        if best is not None and same_wine(g, best) > 0:
            shutil.copyfile(os.path.join(root, best['img']), dst)
            g['img'] = f"cat/{g['id']}.jpg"
            found += 1
            continue
        q = ' '.join(x for x in (g['producer'], g['name']) if x)[:80]
        try:
            prods = uc.fp_products(http.get(f"{uc.FP_BASE}/wein?search={urllib.parse.quote(q)}"))
        except uc.Blocked:
            break
        except Exception:  # noqa: BLE001
            continue
        cands = [r for r in (uc.fp_entry(p) for p in prods[:12]) if r]
        best = max(cands, key=lambda r: same_wine(g, r[0]), default=None)
        if best and same_wine(g, best[0]) > 0 and best[3]:
            try:
                data = uc.process_image(http.get(best[3], binary=True, accept='image/*'))
            except Exception:  # noqa: BLE001
                continue
            with open(dst, 'wb') as fh:
                fh.write(data)
            g['img'] = f"cat/{g['id']}.jpg"
            fp_found += 1
    print(f"Bilder: {found} aus dem Verzeichnis, {fp_found} über die Flaschenpost-Suche, "
          f"{sum(1 for g in es if not g.get('img'))} ohne Bild")


def main(argv):
    root = argv[1]
    prods = {}
    for f in argv[2:]:
        d = json.load(open(f, encoding='utf-8'))
        if isinstance(d, list):          # tool result wrapper [{"type":"text","text":"{...}"}]
            d = json.loads(d[0]['text'])
        for p in d.get('products') or []:
            prods[p['id']] = p
    es = [e for e in (entry(p) for p in prods.values()) if e]
    es.sort(key=lambda e: (-e['_rc'], -(e['_ar'] or 0), e['name']))
    for e in es:
        e.pop('_rc'), e.pop('_ar')
    path = os.path.join(root, 'catalog.json')
    cat = json.load(open(path, encoding='utf-8'))
    old = {e['id']: e for e in cat if e.get('source') == 'Galaxus'}
    cat = [e for e in cat if e.get('source') != 'Galaxus']
    for e in es:                      # keep curated fields of known entries
        o = old.get(e['id'])
        if o:
            o.update(price=e['price'], srcUrl=e['srcUrl'])
            e.clear(), e.update(o)
    borrow_images(root, es)
    cat += es
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write(json.dumps(cat, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f"Galaxus: {len(es)} Weine aus {len(prods)} Produkten")
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
