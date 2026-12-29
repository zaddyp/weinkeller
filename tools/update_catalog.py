#!/usr/bin/env python3
"""Weekly refresh of the wine catalog (catalog.json) of the Weinkeller PWA.

Usage:  python3 tools/update_catalog.py <repo_root>
        python3 tools/update_catalog.py <repo_root> --aktionen-only
          (no network: after a daily denner_aktionen.py run, put the promotions of the
           other shops from the committed aktionen.json (git HEAD) back into aktionen.json)

Run tools/denner_aktionen.py <repo_root>/aktionen.json first; this script reads
its output (Denner assortment + Denner promotions) and adds the other shops.

Auto sources (each one independent, wrapped in try/except):
  * Denner          - from aktionen.json ("range" = whole Weinshop assortment,
                      "items" = current promotions). New ids get their details
                      and image from denner_aktionen.fetch_all_wines().
  * Mövenpick Wein  - category listing pages (/de/<category>.html?p=N, the only
                      query robots.txt allows). Tiles give URL, price, old price,
                      bottle size and image. Product pages are fetched only for
                      URLs that are not yet in the catalog.
  * Lidl            - storefront search API (via curl, like lidl_fetch.py).
  * Riem & Daepp    - PrestaShop listing https://riemdaepp.ch/2-shop?page=N
                      (price + "regular-price" for promotions).
  * Flaschenpost    - listing pages /wein?awarded=true and /wein?country=Schweiz (12 per
                      page, full product data incl. the Swiss merchant in the RSC payload).
  * Martel, Schuler - XML sitemap + JSON-LD of the product pages (new products; known
                      products get their price refreshed in a 4-week rotation).
Static sources (Lidl, Aldi, Cascina Principe, Cascina Cerutti, Valduero, Galaxus) are kept unchanged
(Galaxus: tools/galaxus_import.py, data from the official Galaxus connector).
The whole catalog is capped at MAX_TOTAL wines; new wines beyond it are skipped.

Rules: existing entries keep all curated fields; only price (always the
REGULAR price), currency and srcUrl are updated. New products are added,
products no longer offered are removed when the fetch looks complete
(>= 70 % of the previous count of that source was seen). Bottles < 0.5 l are
dropped (dessert wines >= 0.37 l are kept). Missing images are downloaded (only for
sources with permission, see bildrechte.py) and normalised to 360x360 JPEG on white. Files are only written when their content
changed (timestamps alone do not count).

Stdlib + Pillow only.
"""
import datetime as dt
import gzip
import hashlib
import html
import io
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

import bildrechte

UA = "Weinkeller-Katalog/1.0"
TIMEOUT = 45
DELAY = 0.5
RETRIES = 3
COMPLETE_RATIO = 0.70
STATIC_DEFAULT_UPDATED = "2026-12-11"
MAX_NEW_PAGES = 700           # cap of new product pages per source and run
MAX_TOTAL = 12000            # upper limit of wines in the whole catalog (target ~10'000, Galaxus extra)
MAX_VERIFY = 400              # max. product pages to check before removing Mövenpick entries
# Lidl: API antwortet aus GitHub Actions mit HTTP 401 (Bot-Schutz) -> seit 2.1.0 manuell gepflegt.
AUTO_SOURCES = ["Denner", "Mövenpick Wein", "Riem & Daepp", "Flaschenpost", "Martel", "Schuler"]
STATIC_SOURCES = ["Lidl", "Aldi", "Cascina Principe", "Cascina Cerutti", "Galaxus"]

HERE = os.path.dirname(os.path.abspath(__file__))

COUNTRY = {
    'Italien': 'ITA', 'Frankreich': 'FRA', 'Spanien': 'ESP', 'Schweiz': 'CH', 'Deutschland': 'DEU',
    'Österreich': 'AUT', 'Portugal': 'PRT', 'Vereinigte Staaten': 'USA', 'USA': 'USA', 'Argentinien': 'ARG',
    'Chile': 'CHL', 'Südafrika': 'ZAF', 'Australien': 'AUS', 'Neuseeland': 'NZL', 'Libanon': 'LBN',
    'Griechenland': 'GRC', 'Ungarn': 'HUN', 'Israel': 'ISR', 'Slowenien': 'SVN', 'Kroatien': 'HRV',
    'Georgien': 'GEO', 'Uruguay': 'URY', 'Kanada': 'CAN', 'England': 'GBR', 'Grossbritannien': 'GBR',
    'Vereinigtes Königreich': 'GBR', 'Liechtenstein': 'LIE', 'Luxemburg': 'LUX', 'Moldawien': 'MDA',
    'Rumänien': 'ROU', 'Bulgarien': 'BGR', 'China': 'CHN', 'Japan': 'JPN', 'Marokko': 'MAR', 'Türkei': 'TUR',
    'Mexiko': 'MEX', 'Brasilien': 'BRA', 'Indien': 'IND', 'Tschechien': 'CZE', 'Slowakei': 'SVK',
    'Serbien': 'SRB', 'Nordmazedonien': 'MKD', 'Armenien': 'ARM', 'Zypern': 'CYP', 'Malta': 'MLT',
    'Belgien': 'BEL', 'Niederlande': 'NLD', 'Dänemark': 'DNK', 'Schweden': 'SWE', 'Peru': 'PER',
    'Bolivien': 'BOL', 'Montenegro': 'MNE', 'Bosnien und Herzegowina': 'BIH', 'Tunesien': 'TUN',
    'Kalifornien': 'USA',
}


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def now_iso():
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def clean(s):
    s = html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))
    return re.sub(r'\s+', ' ', s).strip()


def num(s):
    try:
        return float(s)
    except (TypeError, ValueError):
        return None


def country_iso(name):
    name = re.sub(r'\s+', ' ', str(name or '').replace('\xa0', ' ')).strip()
    if not name:
        return ''
    return COUNTRY.get(name, name)


# =============================================================================== HTTP
class Blocked(Exception):
    """The site answered 403/429/503: stop this source, keep old data."""


class Http:
    def __init__(self, delay=DELAY):
        self.delay = delay
        self.last = 0.0
        self.requests = 0

    def _wait(self):
        dtm = time.monotonic() - self.last
        if dtm < self.delay:
            time.sleep(self.delay - dtm)
        self.last = time.monotonic()

    def get(self, url, binary=False, accept="text/html,application/xhtml+xml,*/*", allow_404=False):
        last = None
        for attempt in range(RETRIES):
            self._wait()
            self.requests += 1
            try:
                req = urllib.request.Request(url, headers={
                    "User-Agent": UA, "Accept": accept, "Accept-Encoding": "gzip",
                    "Accept-Language": "de-CH,de;q=0.9"})
                with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                    data = r.read()
                    if r.headers.get("Content-Encoding") == "gzip":
                        data = gzip.decompress(data)
                    return data if binary else data.decode("utf-8", errors="replace")
            except urllib.error.HTTPError as e:
                if e.code in (403, 429, 503):
                    raise Blocked(f"HTTP {e.code} for {url}")
                if e.code in (404, 410):
                    if allow_404:
                        return None
                    raise RuntimeError(f"HTTP {e.code} for {url}")
                last = e
            except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
                last = e
            log(f"  retry {attempt + 1}/{RETRIES} {url}: {last}")
            time.sleep(3 * (attempt + 1))
        raise RuntimeError(f"giving up on {url}: {last}")


# =========================================================================== images
PLACEHOLDER_URL_RE = re.compile(r'/placeholder/|_312x1000_ax_|movenpick_logo|no[-_]?image|platzhalter', re.I)


def process_image(data):
    """Same processing as dlimg.py: alpha on white, trim, fit 340, centre on 360x360."""
    from PIL import Image, ImageChops
    im = Image.open(io.BytesIO(data))
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
        bg = Image.new('RGBA', im.size, (255, 255, 255, 255))
        bg.alpha_composite(im)
        im = bg
    im = im.convert('RGB')
    bb = ImageChops.difference(im, Image.new('RGB', im.size, (255, 255, 255))).point(
        lambda x: 255 if x > 18 else 0).getbbox()
    if bb:
        im = im.crop(bb)
    im.thumbnail((340, 340))
    c = Image.new('RGB', (360, 360), (255, 255, 255))
    c.paste(im, ((360 - im.width) // 2, (360 - im.height) // 2))
    out = io.BytesIO()
    c.save(out, 'JPEG', quality=78, optimize=True)
    return out.getvalue()


# ======================================================================== Denner
DENNER_TYPES = {"rosso", "bianco", "rosato", "spumante", "dolce"}
NON_WINE_RE = re.compile(r'alkoholfrei|alcohol[- ]free|\b0[.,]0\s*%|\bsans alcool|\bzero\b', re.I)


def fetch_denner(ctx):
    """Denner: data from aktionen.json written by denner_aktionen.py."""
    ak = ctx['aktionen_raw']
    if not ak or not ak.get('range'):
        raise RuntimeError("aktionen.json has no Denner range (denner_aktionen.py failed?)")
    upd = ak.get('updated') or ''
    try:
        age = dt.datetime.now(dt.timezone.utc) - dt.datetime.fromisoformat(upd.replace('Z', '+00:00'))
    except ValueError:
        age = dt.timedelta(days=999)
    if age > dt.timedelta(hours=12):
        raise RuntimeError(f"aktionen.json is stale (updated {upd}); denner_aktionen.py probably failed")
    promos = [dict(x, source="Denner") for x in (ak.get('items') or [])
              if x.get('source') in (None, '', 'Denner')]
    seen = {}
    for r in ak['range']:
        seen[r['id']] = {'price': num(r.get('price')), 'srcUrl': r.get('url') or '', 'volume': num(r.get('volume'))}
    for p in promos:  # store-only promotions: count as still offered
        if p['id'] not in seen:
            seen[p['id']] = {'price': num(p.get('regularPrice')), 'srcUrl': p.get('url') or '',
                             'volume': num(p.get('volume'))}
    # Entries that came from in-store promotions (/de/aktionen/ URL) are store-assortment wines
    # that the Weinshop does not list; they only show up while on promotion -> never remove.
    for e in ctx['catalog']:
        if e.get('source') == 'Denner' and e['id'] not in seen and '/de/aktionen/' in (e.get('srcUrl') or ''):
            seen[e['id']] = {'price': None, 'srcUrl': '', 'volume': None, 'store_only': True}
    existing = ctx['existing_ids']
    new_range = [r for r in ak['range'] if r['id'] not in existing and r.get('type') in DENNER_TYPES
                 and not NON_WINE_RE.search(r.get('name', '')) and keep_volume(num(r.get('volume')), r.get('type'))]
    need_img = {i for i in ctx['ids_without_image'] if i.startswith('dn-') and i in seen}
    new_entries, img_urls = [], {}
    if new_range or need_img:
        sys.path.insert(0, HERE)
        sys.dont_write_bytecode = True     # no tools/__pycache__ in the repo
        import denner_aktionen as dn  # noqa: E402
        details = {}
        for it in dn.fetch_all_wines():
            pid = dn.product_id(it)
            if pid:
                details['dn-' + pid] = it
        for i in need_img:
            u = (details.get(i) or {}).get('imageUrl')
            if u and str((details.get(i) or {}).get('imageMissing')) != 'true':
                img_urls[i] = u
        for r in new_range:
            d = details.get(r['id']) or {}
            sub = [x.strip() for x in str(d.get('nameSubline') or '').split(',')]
            year = d.get('year')
            try:
                year = int(year) if year else ''
            except (TypeError, ValueError):
                year = ''
            e = {
                'id': r['id'], 'name': r['name'], 'type': r['type'],
                'country': country_iso(d.get('country_name') or r.get('country')),
                'appellation': '', 'region': d.get('region_name') or r.get('region') or (sub[1] if len(sub) > 2 else ''),
                'grape': ', '.join(d.get('grape_names') or []),
                'vintage': year, 'volume': num(r.get('volume')) or '', 'price': num(r.get('price')) or '',
                'currency': 'CHF', 'dealer': 'Denner', 'source': 'Denner', 'srcUrl': r.get('url') or '',
                'description': clean(d.get('character') or ''),
            }
            if e['region'] and 'verschiedene' in e['region'].lower():
                e['region'] = ''
            new_entries.append(e)
            u = d.get('imageUrl')
            if u and str(d.get('imageMissing')) != 'true':
                img_urls[r['id']] = u
    return {'seen': seen, 'new': new_entries, 'promos': promos, 'img_urls': img_urls, 'complete': True}


# ===================================================================== Mövenpick
MP_BASE = 'https://www.moevenpick-wein.com/de/'
MP_CATEGORIES = [('rotweine', 'rosso'), ('weissweine', 'bianco'), ('roseweine', 'rosato'),
                 ('schaumweine', 'spumante'), ('suessweine', 'dolce'), ('sherry-port-likoerweine', 'dolce')]
MP_TYPE_BY_CAT = {
    'Rotweine': 'rosso', 'Weissweine': 'bianco', 'Roséweine': 'rosato',
    'Champagner & Schaumweine': 'spumante', 'Schaumweine': 'spumante', 'Süssweine': 'dolce',
    'Sherry, Port & Likörweine': 'dolce',
}
MP_TYPE_BY_URLSEG = {'rotweine': 'rosso', 'weissweine': 'bianco', 'roseweine': 'rosato',
                     'champagner-schaumweine': 'spumante', 'schaumweine': 'spumante',
                     'champagner-und-schaumweine': 'spumante', 'suessweine': 'dolce',
                     'sherry-port-likoerweine': 'dolce'}
STRICT_APP_RE = re.compile(r'\b(DOCG|DOCa|DOC|DOQ|DOP|DO|IGT|IGP|AOC|AOP|AC|DAC|VQA|AVA|Vin de France|Vin de Pays|VdP|Vino de la Tierra)\b')
APPELLATION_RE = re.compile(r'\b(DOCG|DOC|DOCa|DOQ|DO|DOP|IGT|IGP|IGP|AOC|AOP|VdP|VDP|Vin de Pays|Vin de France|'
                            r'Qualitätswein|QbA|Prädikatswein|Pago|Grand Cru|Premier Cru|1er Cru|DAC|VQA|WO|AVA|'
                            r'Valley|Napa|Sonoma|Reserva|Crianza|Vino de la Tierra|IG|Cru Classé|Cru Bourgeois|'
                            r'Weinland|Landwein|VQPRD|Denominación|Rioja|Champagne|Cava|Franciacorta|Prosecco)\b')
MP_SKIP_SLUG = re.compile(r'(\d+\s*x\s*\d+\s*cl|\d+x-?\d+-?cl|^set-|caisse|degustations?karton|probierpaket|geschenk|'
                          r'alkoholfrei|weinabo|gutschein|tasting-box)', re.I)


def short_desc(t, maxlen=350):
    t = clean(t)
    if len(t) <= maxlen:
        return t
    cut = t[:maxlen]
    p = max(cut.rfind('. '), cut.rfind('! '), cut.rfind('? '))
    if p > 120:
        return cut[:p + 1]
    return cut[:cut.rfind(' ')].rstrip(',;:') + ' …'


def mp_parse_page(h):
    """Product page -> raw fields (as parse.py)."""
    r = {}
    m = re.search(r'cs-breadcrumbs__list(.*?)</ul>', h, re.S)
    r['bc'] = [clean(x) for x in re.findall(r'<span>\s*([^<]+?)\s*</span>', m.group(1))] if m else []
    ld = None
    for js in re.findall(r'<script type="application/ld\+json"[^>]*>(.*?)</script>', h, re.S):
        try:
            d = json.loads(js)
        except Exception:  # noqa: BLE001
            continue
        for g in d.get('@graph', [d]) if isinstance(d, dict) else d:
            if isinstance(g, dict) and g.get('@type') in ('ProductGroup', 'Product'):
                ld = g
    r['ld'] = ld
    h1 = re.search(r'<h1 class="page-title">(.*?)</h1>', h, re.S)
    r['h1'] = clean(h1.group(1)) if h1 else ''
    attrs = {}
    for m in re.finditer(r'cs-buybox__attribute-([\w]+)[^>]*>\s*<strong class="type">[^<]*</strong>\s*'
                         r'<div class="value"\s*>(.*?)</div>', h, re.S):
        attrs[m.group(1)] = clean(m.group(2))
    r['attrs'] = attrs
    det = {}
    for m in re.finditer(r'<td[^>]*data-th="([^"]*)"[^>]*>(.*?)</td>', h, re.S):
        det[html.unescape(m.group(1))] = m.group(2)
    r['det'] = det
    reg = re.search(r'cs-buybox__section--attributes-region">(.*?)</div>', h, re.S)
    r['region_links'] = re.findall(r'href="([^"]+)"[^>]*>\s*([^<]+?)\s*</a>', reg.group(1)) if reg else []
    gr = re.search(r'cs-buybox__section--attributes-grapes">(.*?)</div>', h, re.S)
    r['grapes_buybox'] = [clean(x) for x in re.findall(r'<a[^>]*>(.*?)</a>', gr.group(1), re.S)] if gr else []
    pid = re.search(r'"productId":"?(\d+)', h)
    r['pid'] = pid.group(1) if pid else ''
    og = (re.search(r'property="og:image"\s+content="([^"]+)"', h)
          or re.search(r'content="([^"]+)"\s+property="og:image"', h))
    r['og'] = html.unescape(og.group(1)) if og else ''
    return r


def mp_build(r, url, fallback_type=None):
    """Raw fields -> (catalog entry, None) or (None, skip reason). Same rules as parse.py."""
    slug = url.rsplit('/', 1)[-1][:-5]
    bc = r['bc']
    cat = bc[1] if len(bc) > 2 else ''
    typ = MP_TYPE_BY_CAT.get(cat)
    if not typ and r['region_links']:
        seg = r['region_links'][0][0].replace(MP_BASE, '').split('/')[0].replace('.html', '')
        typ = MP_TYPE_BY_URLSEG.get(seg)
    if not typ and not cat:
        typ = fallback_type
    if not typ:
        return None, 'not a wine category: ' + (cat or '?')
    ld = r['ld'] or {}
    if re.search(r'\d+\s*x[\s-]*\d+[\s-]*cl|caisse-variation|^set-', slug + ' ' + r['h1'], re.I) \
            or re.match(r'(?:\d{4}\s+)?Set\b', r['h1']):
        return None, 'multi-bottle set'
    offers = []
    for v in (ld.get('hasVariant') or [ld]):
        o = v.get('offers') or []
        offers += o if isinstance(o, list) else [o]

    def ocl(o):
        art = (ld.get('sku') or ld.get('productGroupID') or '')
        sku = o.get('sku') or ''
        mm = (re.match(re.escape(art) + r'(\d{3})', sku) if art and sku.startswith(art)
              else re.match(r'.{7}(\d{3})', sku))
        return int(mm.group(1)) * 10 if mm else None
    instock = [o for o in offers if (o.get('availability') or '').endswith('InStock')]
    if not instock:
        return None, 'out of stock'
    chosen = None
    for pool in ([o for o in instock if ocl(o) == 750], [o for o in offers if ocl(o) == 750], instock, offers):
        if pool:
            chosen = min(pool, key=lambda o: num(o.get('price')) or 1e9)
            break
    vol = ocl(chosen) if chosen else None
    if vol is None:
        mm = re.search(r'([\d.,]+)\s*cl', clean(r['det'].get('Flaschengrösse', '')))
        if mm:
            vol = float(mm.group(1).replace(',', '.')) * 10
    price = num((chosen or {}).get('price'))
    attrs = r['attrs']
    h1 = r['h1']
    vintage = ''
    base_name = h1
    mv = re.match(r'^((?:19|20)\d\d)\s+(.*)$', h1)
    if mv:
        vintage = int(mv.group(1))
        base_name = mv.group(2)
    brand = (ld.get('brand') or {}).get('name') if isinstance(ld.get('brand'), dict) else ''
    producer = brand or attrs.get('mpw_product_name4') or ''
    producer = re.sub(r'\s*\((Biodynamisch|Bio|Organic)\)', '', html.unescape(producer)).strip()
    parts = [base_name] + [p for p in (attrs.get('mpw_product_name_2', ''), attrs.get('mpw_product_name_3', ''))
                           if p and p != producer]
    name = re.sub(r'\s+', ' ', ' '.join(p for p in parts if p)).strip()
    appellation = ''
    n2, n3 = attrs.get('mpw_product_name_2', ''), attrs.get('mpw_product_name_3', '')
    for p in (n2, n3):
        if p and STRICT_APP_RE.search(p):
            appellation = p
            break
    if not appellation:
        mm = STRICT_APP_RE.search(base_name)
        if mm:
            appellation = base_name[:mm.end()]
    if not appellation:
        for p in (n2, n3):
            if p and APPELLATION_RE.search(p):
                appellation = p
                break
    rl = [t for _, t in r['region_links']]
    country = country_iso(rl[0]) if rl else ''
    region = rl[1] if len(rl) > 1 else ''
    sub = clean(r['det'].get('Subregion', ''))
    if not region and sub:
        region = sub
    grapes = []
    gtxt = r['det'].get('Rebsorte(n)')
    if gtxt:
        for g in re.split(r'<br\s*/?>|\n|,', gtxt):
            g = re.sub(r':?\s*\d+(?:[.,]\d+)?\s*%$', '', clean(g)).strip(' :')
            if g and g not in grapes:
                grapes.append(g)
    if not grapes and r['grapes_buybox']:
        grapes = [re.sub(r'^\d+(?:[.,]\d+)?\s*%\s*', '', g).strip() for g in r['grapes_buybox']]
    grapes = [g for g in grapes if g and g != 'Andere Rebsorten']
    ma = re.search(r'([\d.,]+)', clean(r['det'].get('Alkoholgehalt', '')))
    alcohol = num(ma.group(1).replace(',', '.')) if ma else None
    desc = attrs.get('mpw_webtext') or attrs.get('mpw_selling_point') or ld.get('description') or ''
    art = clean(r['det'].get('Artikelnummer', ''))
    pid = art or r['pid'] or ld.get('productGroupID') or slug
    return {
        'id': 'mp-' + pid, 'name': name or base_name, 'producer': producer, 'type': typ,
        'country': country, 'region': region, 'appellation': appellation, 'grape': ', '.join(grapes),
        'vintage': vintage, 'volume': round(vol / 1000, 3) if vol else '', 'alcohol': alcohol or '',
        'price': price or '', 'currency': 'CHF', 'dealer': 'Mövenpick Wein', 'source': 'Mövenpick Wein',
        'srcUrl': url, 'description': short_desc(desc),
    }, None


def mp_tiles(h):
    out = []
    for part in h.split('<div class="cs-product-tile ')[1:]:
        m = re.search(r'<a href="([^"]+)" class="cs-product-tile__name-link', part)
        if not m:
            continue
        url = html.unescape(m.group(1)).split('?')[0]
        prices = dict((t, float(a)) for a, t in
                      re.findall(r'data-price-amount="([\d.]+)"\s*data-price-type="(\w+)"', part))
        size = re.search(r'price-per-unit-size">\s*([\d.,]+)\s*cl', part)
        disc = re.search(r'badge-discount-value">\s*(\d+)', part)
        img = re.search(r'<source\s+srcset="[^"]*?\s1x,\s*([^"\s]+)\s+2x"', part) or \
            re.search(r'<img\s+src="([^"]+)"\s+class="cs-product-tile__img', part)
        sub = re.search(r'name-sub">([^<]*)<', part)
        main = re.search(r'name-main">([^<]*)<', part)
        out.append({
            'url': url,
            'final': prices.get('finalPrice'),
            'old': prices.get('oldPrice'),
            'cl': float(size.group(1).replace(',', '.')) if size else None,
            'disc': int(disc.group(1)) if disc else None,
            'img': html.unescape(img.group(1)) if img else '',
            'name': clean((main.group(1) if main else '') + ' ' + (sub.group(1) if sub else '')),
        })
    return out


def fetch_moevenpick(ctx):
    http = Http()
    tiles = {}
    complete = True
    for cat, typ in MP_CATEGORIES:
        url = f'{MP_BASE}{cat}.html'
        h = http.get(url)
        m = re.search(r'data-reviews-number="(\d+)"', h)
        total = int(m.group(1)) if m else None
        m = re.search(r'data-reviews-last-page-number="(\d+)"', h)
        last = int(m.group(1)) if m else 1
        got = mp_tiles(h)
        for p in range(2, min(last, 400) + 1):
            try:
                got += mp_tiles(http.get(f'{url}?p={p}'))
            except Blocked:
                raise
            except Exception as e:  # noqa: BLE001
                log(f"  Mövenpick {cat} page {p} failed: {e}")
                complete = False
        n = 0
        for t in got:
            if t['url'] not in tiles:
                t['type'] = typ
                tiles[t['url']] = t
                n += 1
        log(f"  Mövenpick {cat}: {len(got)} tiles ({n} new urls), site says {total}, pages {last}")
        if total and len(got) < 0.95 * total:
            complete = False

    by_url = {e['srcUrl']: e['id'] for e in ctx['catalog'] if e.get('source') == 'Mövenpick Wein'}
    existing = ctx['existing_ids']
    seen, new_entries, promos, img_urls = {}, [], [], {}
    skipped, verified = {}, {}
    new_urls = [u for u in tiles if u not in by_url]
    if len(new_urls) > MAX_NEW_PAGES:
        log(f"  Mövenpick: {len(new_urls)} new urls, only the first {MAX_NEW_PAGES} are fetched this run")
    for u in new_urls[:MAX_NEW_PAGES]:
        t = tiles[u]
        slug = u.rsplit('/', 1)[-1]
        if MP_SKIP_SLUG.search(slug) or u.count('/') != 4:
            skipped[u] = 'set/non-wine slug'
            continue
        try:
            h = http.get(u, allow_404=True)
        except Blocked:
            raise
        except Exception as e:  # noqa: BLE001
            log(f"  Mövenpick product page failed {u}: {e}")
            continue
        if not h:
            continue
        raw = mp_parse_page(h)
        e, why = mp_build(raw, u, t['type'])
        if not e:
            skipped[u] = why
            continue
        t['og'] = raw.get('og', '')
        if e['id'] in existing:      # known product under a new URL
            by_url[u] = e['id']
            continue
        if any(x['id'] == e['id'] for x in new_entries):
            by_url[u] = e['id']
            continue
        by_url[u] = e['id']
        new_entries.append(e)
    # Products of the catalog that are not in the listings: the listings hide some
    # products whose product page still says InStock -> check those pages before removal.
    if complete:
        seen_ids = {by_url[u] for u in tiles if by_url.get(u)}
        missing = [e for e in ctx['catalog'] if e.get('source') == 'Mövenpick Wein' and e['id'] not in seen_ids]
        if len(missing) > MAX_VERIFY:
            log(f"  Mövenpick: {len(missing)} catalog entries missing from listings -> no removals this run")
            complete = False
        else:
            kept = 0
            for e in missing:
                try:
                    h = http.get(e['srcUrl'], allow_404=True)
                except Blocked:
                    raise
                except Exception as ex:  # noqa: BLE001
                    log(f"  Mövenpick verify failed {e['srcUrl']}: {ex}")
                    h = 'error'
                if h == 'error':
                    verified[e['id']] = e['srcUrl']      # unknown -> keep
                    continue
                if not h:
                    continue
                ent, _ = mp_build(mp_parse_page(h), e['srcUrl'], e.get('type'))
                if ent:
                    verified[e['id']] = e['srcUrl']
                    kept += 1
            log(f"  Mövenpick: {len(missing)} catalog entries not in listings, {kept} still in stock "
                f"(product page) -> kept")
    new_vol = {e['id']: e['volume'] for e in new_entries}
    vol_of = {e['id']: e.get('volume') for e in ctx['catalog'] if e.get('source') == 'Mövenpick Wein'}
    vol_of.update(new_vol)
    for u, t in tiles.items():
        i = by_url.get(u)
        if not i:
            continue
        regular = t['old'] if t['old'] and t['final'] and t['old'] > t['final'] else t['final']
        vol = num(vol_of.get(i))
        same_size = t['cl'] is not None and vol is not None and abs(t['cl'] / 100 - vol) < 0.006
        seen[i] = {'price': regular if same_size else None, 'srcUrl': u, 'volume': vol}
        if same_size and t['old'] and t['final'] and t['old'] > t['final']:
            promos.append({
                'id': i, 'source': 'Mövenpick Wein', 'name': t['name'],
                'price': round(t['final'], 2), 'regularPrice': round(t['old'], 2),
                'discount': t['disc'] or int(round((1 - t['final'] / t['old']) * 100)),
                'validFrom': '', 'validTo': '', 'volume': vol, 'url': u, 'channel': 'online'})
        if i in new_vol or i in ctx['ids_without_image']:
            cands = [x for x in (t.get('img'), t.get('og')) if x and not PLACEHOLDER_URL_RE.search(x)]
            if cands:
                img_urls[i] = cands[0]
    for i, u in verified.items():
        seen.setdefault(i, {'price': None, 'srcUrl': u, 'volume': None})
    for e in new_entries:        # new entries: regular price from the tile when sizes match
        s = seen.get(e['id'])
        if s and s['price']:
            e['price'] = s['price']
    if skipped:
        log(f"  Mövenpick: skipped {len(skipped)} new urls: " +
            ', '.join(f"{k}={v}" for k, v in sorted(_count(skipped.values()).items())))
    return {'seen': seen, 'new': new_entries, 'promos': promos, 'img_urls': img_urls,
            'complete': complete, 'requests': http.requests}


def _count(vals):
    out = {}
    for v in vals:
        out[v] = out.get(v, 0) + 1
    return out


# ============================================================================ Lidl
LIDL_BASE = "https://www.lidl.ch"
LIDL_COMMON = "locale=de_CH&assortment=CH&version=2.1.0"
LIDL_CATEGORY = "wein-bier-spirituosen/h10096268"
# The search API (q=wein, sekt, ...) found nothing beyond the category in Dec 2026, and the API
# answers HTTP 401 (throttling) for several minutes after a few requests -> category only.
LIDL_QUERIES = []
LIDL_DELAY = 3.0
LIDL_GRAPES = ["Heida", "Malvoisie", "Zweigelt", "Primitivo", "Moscato", "Merlot", "Pinot Noir", "Chasselas", "Gamay",
               "Chardonnay", "Sauvignon Blanc", "Riesling", "Tempranillo", "Garnacha", "Cabernet Sauvignon", "Syrah",
               "Shiraz", "Malbec", "Montepulciano", "Sangiovese", "Negroamaro", "Nero d'Avola", "Petite Arvine",
               "Cornalin", "Humagne Rouge", "Glera", "Pinot Grigio", "Grüner Veltliner", "Blaufränkisch", "Doral"]
LIDL_APPS = [r"Primitivo di Manduria DOC", r"Prosecco Valdobbiadene DOCG", r"Prosecco Treviso DOC", r"Prosecco DOC",
             r"Dão.*DOC", r"Toscana IGT", r"Champagner AOP", r"Heida AOC", r"Malvoisie AOC"]


def lidl_get(url, state):
    """Sequential GET via curl (the API answered urllib with HTTP 401)."""
    for attempt in range(3):
        dtm = time.monotonic() - state['last']
        if dtm < LIDL_DELAY:
            time.sleep(LIDL_DELAY - dtm)
        state['last'] = time.monotonic()
        state['requests'] += 1
        r = subprocess.run(["curl", "-s", "--compressed", "-m", str(TIMEOUT), "-A", UA,
                            "-H", "Accept: application/json", "-w", "\n%{http_code}", url],
                           capture_output=True, text=True)
        body, _, code = r.stdout.rpartition("\n")
        code = int(code or 0) if code.strip().isdigit() else 0
        if code == 200:
            return json.loads(body)
        if code in (403, 429, 503):
            raise Blocked(f"HTTP {code} for {url}")
        log(f"  Lidl retry {attempt + 1}/3 {url}: HTTP {code} {r.stderr.strip()[:100]}")
        if attempt < 2:
            time.sleep((30, 90)[attempt])   # 401 = Lidl's throttling answer
    raise RuntimeError(f"giving up on {url}")


def lidl_dates(g):
    try:
        from zoneinfo import ZoneInfo
        tz = ZoneInfo("Europe/Zurich")
    except Exception:  # noqa: BLE001
        tz = dt.timezone(dt.timedelta(hours=1))
    for b in (g.get('stockAvailability') or {}).get('badgeInfoV2') or []:
        vf, vu = b.get('validFrom'), b.get('validUntil')
        if vf or vu:
            f = dt.datetime.fromtimestamp(vf, tz).date().isoformat() if vf else ''
            u = dt.datetime.fromtimestamp(vu, tz).date().isoformat() if vu else ''
            return f, u
    return '', ''


def fetch_lidl(ctx):
    state = {'last': 0.0, 'requests': 0}
    items = {}
    def paged(base):
        got, offset, total = [], 0, None
        while offset < 2000:
            try:
                d = lidl_get(f"{base}&offset={offset}&fetchsize=1000", state)
            except Blocked:
                raise
            except Exception:
                if not offset:
                    raise
                log(f"  Lidl: page at offset {offset} failed -> listing incomplete")
                return got, -1

            page = d.get("items") or []
            got += page
            total = int(d.get("numFound") or 0)
            offset += len(page)
            if not page or offset >= total:
                break
        return got, total

    complete = True
    got, total = paged(f"{LIDL_BASE}/q/api/category/{LIDL_CATEGORY}?{LIDL_COMMON}")
    for it in got:
        g = (it.get("gridbox") or {}).get("data")
        if g and g.get("productId"):
            items[str(g["productId"])] = g
    if not items:
        raise RuntimeError("Lidl category returned no products")
    if total < 0 or (total and len(items) < 0.95 * total):
        complete = False
    log(f"  Lidl category: {len(items)} products (site says {total})")
    for q in LIDL_QUERIES:
        try:
            got, _ = paged(f"{LIDL_BASE}/q/api/search?q={urllib.parse.quote(q)}&{LIDL_COMMON}")
        except Blocked:
            raise
        except Exception as e:  # noqa: BLE001
            log(f"  Lidl search {q} failed: {e}")
            continue
        for it in got:
            g = (it.get("gridbox") or {}).get("data")
            if g and g.get("productId"):
                items.setdefault(str(g["productId"]), g)
    seen, new_entries, promos, img_urls = {}, [], [], {}
    existing = ctx['existing_ids']
    for pid, g in sorted(items.items()):
        kf = g.get("keyfacts") or {}
        cat = kf.get("wonCategoryPrimary", "")
        leaf = cat.split("/")[-1]
        if not ("/Wein/" in cat or "Champagner, Sekt & Co." in cat or leaf in ("Portwein & Sherry", "Dessertwein")):
            continue
        if "lkoholfrei" in cat or "lkoholfrei" in g.get("fullTitle", ""):
            continue
        full = g.get("fullTitle", "")
        title = re.sub(r"\s*\(Aktion nur .*?\)", "", full).strip()
        bullets = [html.unescape(re.sub(r"<[^>]+>", "", x)).strip()
                   for x in re.findall(r"<li>(.*?)</li>", kf.get("description") or "", re.S)]
        country = region = ""
        vol, n_pack, single, per_l = "", 1, None, None
        for b in bullets:
            m = re.match(r"Pro (?:(\d+) x )?([\d,]+) l", b)
            if m:
                n_pack = int(m.group(1) or 1)
                vol = float(m.group(2).replace(",", "."))
                continue
            m = re.match(r"1 l = ([\d.]+)", b)
            if m:
                per_l = float(m.group(1))
                continue
            m = re.match(r"Einzelflasche = ([\d.]+)", b)
            if m:
                single = float(m.group(1))
                continue
            parts = [x.strip() for x in b.split("–")]
            if parts[0] in COUNTRY and not country:
                country = COUNTRY[parts[0]]
                region = parts[1] if len(parts) > 1 else ""
        pr = g.get("price") or {}
        price, old = num(pr.get("price")), num(pr.get("oldPrice"))
        if price is None and per_l and vol:
            price = round(per_l * vol, 2)
        promo = bool(price and old and old > price)
        regular = old if promo else price
        if n_pack > 1:
            if regular is not None:
                regular = round(regular / n_pack, 2) if (promo or not single) else single
            if price is not None:
                price = round(price / n_pack, 2)
        i = f"li-{pid}"
        src_url = LIDL_BASE + (g.get("canonicalUrl") or g.get("canonicalPath") or "")
        seen[i] = {'price': regular, 'srcUrl': src_url, 'volume': vol or 0.75}
        if promo:
            vf, vt = lidl_dates(g)
            disc = (pr.get('discount') or {}).get('percentageDiscount')
            online = bool(g.get('online') or (g.get('stockAvailability') or {}).get('onlineAvailable'))
            store = bool(g.get('store'))
            promos.append({
                'id': i, 'source': 'Lidl', 'name': full, 'price': price, 'regularPrice': regular,
                'discount': int(disc) if disc else int(round((1 - price / regular) * 100)),
                'validFrom': vf, 'validTo': vt, 'volume': vol or 0.75, 'url': src_url,
                'channel': 'both' if online and store else ('online' if online else 'stores')})
        if i in existing:
            if i in ctx['ids_without_image'] and g.get('image'):
                img_urls[i] = g['image']
            continue
        vintage = ""
        name = title
        m = re.search(r"\b(19[89]\d|20[0-3]\d)\b", title)
        if m:
            vintage = int(m.group(1))
            name = re.sub(r"\s*\b" + m.group(1) + r"\b", "", title).strip()
        low = title.lower()
        if leaf in ("Sekt", "Prosecco", "Champagner") or re.search(
                r"prosecco|spumante|frizzante|secco|sekt|champagn|cava|crémant", low):
            typ = "spumante"
        elif leaf == "Roséwein" or "rosé" in low:
            typ = "rosato"
        elif leaf == "Weißwein":
            typ = "bianco"
        elif leaf in ("Dessertwein", "Portwein & Sherry"):
            typ = "dolce"
        else:
            typ = "rosso"
        grapes = [gr for gr in LIDL_GRAPES if re.search(r"\b" + re.escape(gr) + r"\b", title, re.I)]
        if "prosecco" in low and "Glera" not in grapes:
            grapes.append("Glera")
        app = ""
        for a in LIDL_APPS:
            mm = re.search(a, title)
            if mm:
                app = mm.group(0).replace("Champagner AOP", "Champagne AOP")
                break
        app = app.replace("Dão Reserva DOC", "Dão DOC")
        if app.endswith(" AOC") and country == "CH" and region == "Wallis":
            app = "Valais AOC"
        if "champagn" in low and not country:
            country = "FRA"
        brand = (g.get("brand") or {}).get("name", "") if isinstance(g.get("brand"), dict) else ""
        badges = [b["text"] for b in ((g.get("stockAvailability") or {}).get("badgeInfo") or {}).get("badges", [])]
        desc_parts = [b for b in bullets if not re.match(r"(Pro |1 l = |Einzelflasche)", b)]
        desc = " · ".join(desc_parts + [f"Verfügbarkeit: {', '.join(badges)}"] if badges else desc_parts)
        new_entries.append({
            "id": i, "name": name, "producer": brand.title() if brand.isupper() else brand,
            "type": typ, "country": country, "region": region, "appellation": app,
            "grape": ", ".join(grapes), "vintage": vintage, "volume": vol or 0.75, "alcohol": "",
            "price": regular if regular is not None else "", "currency": "CHF", "dealer": "Lidl", "source": "Lidl",
            "srcUrl": src_url, "description": desc[:350],
        })
        if g.get('image'):
            img_urls[i] = g['image']
    return {'seen': seen, 'new': new_entries, 'promos': promos, 'img_urls': img_urls,
            'complete': complete, 'requests': state['requests']}


# ==================================================================== Riem & Daepp
RD_BASE = "https://riemdaepp.ch"
RD_TYPES = {'Rotwein': 'rosso', 'Weisswein': 'bianco', 'Roséwein': 'rosato', 'Schaumwein': 'spumante',
            'Süsswein': 'dolce', 'Dessertwein': 'dolce'}
RD_CTRY = {'Italien': 'ITA', 'Schweiz': 'CH', 'Spanien': 'ESP', 'Frankreich': 'FRA', 'Österreich': 'AUT',
           'Argentinien': 'ARG', 'Deutschland': 'DEU', 'Portugal': 'PRT', 'Chile': 'CHL', 'Südafrika': 'ZAF',
           'USA': 'USA', 'Australien': 'AUS', 'Neuseeland': 'NZL', 'Griechenland': 'GRC', 'Ungarn': 'HUN',
           'Libanon': 'LBN', 'Kalifornien': 'USA'}


def rd_price(s):
    m = re.search(r"(\d[\d'’]*,\d+|\d[\d'’]*)", s or '')
    return float(m.group(1).replace("'", '').replace('’', '').replace(',', '.')) if m else None


def rd_tiles(h):
    out = []
    for a in re.split(r'<div class="product-miniature js-product-miniature"', h)[1:]:
        pid = re.search(r'data-id-product="(\d+)"', a)
        t = re.search(r'product-title[^>]*>\s*<a href="([^"]+)"[^>]*>(.*?)</a>', a, re.S)
        if not (pid and t):
            continue
        det = re.search(r'product-detail[^>]*>(.*?)</div>', a, re.S)
        pr = re.search(r'class="price">([^<]+)', a)
        reg = re.search(r'class="regular-price">([^<]+)', a)
        flag = re.search(r'<li class="(?:discount|product-flag discount)[^"]*">([^<]+)', a)
        img = re.search(r'data-full-size-image-url\s*=\s*"([^"]+)"', a) or re.search(r'src\s*=\s*"([^"]+home_default[^"]+)"', a)
        out.append({'pid': pid.group(1), 'url': html.unescape(t.group(1)), 'title': clean(t.group(2)),
                    'detail': clean(det.group(1)) if det else '', 'price': rd_price(clean(pr.group(1)) if pr else ''),
                    'regular': rd_price(clean(reg.group(1))) if reg else None,
                    'flag': clean(flag.group(1)) if flag else '',
                    'img': html.unescape(img.group(1)).replace('home_default', 'large_default') if img else ''})
    return out


def fetch_riemdaepp(ctx):
    http = Http()
    tiles = {}
    total = None
    complete = True
    for p in range(1, 41):
        h = http.get(f"{RD_BASE}/2-shop?page={p}")
        if total is None:
            m = re.search(r'Zeige \d+ - \d+ von (\d+) Produkt', h)
            total = int(m.group(1)) if m else None
        got = rd_tiles(h)
        before = len(tiles)
        for t in got:
            tiles.setdefault(t['pid'], t)
        if not got or len(tiles) == before or (total and len(tiles) >= total):
            break
    log(f"  Riem & Daepp: {len(tiles)} products in shop listing (site says {total})")
    if total and len(tiles) < 0.95 * total:
        complete = False
    seen, new_entries, promos, img_urls = {}, [], [], {}
    existing = ctx['existing_ids']
    for pid, t in tiles.items():
        det = t['detail']
        vm = re.search(r'([\d,\.]+)\s*(cl|Liter|l)\b', det)
        if not vm or t['price'] is None:
            continue           # gift cards, accessories, ... (no bottle size)
        if 'alkoholfrei' in (det + ' ' + t['title']).lower():
            continue
        i = 'rd-' + pid
        v = float(vm.group(1).replace(',', '.'))
        v = round(v / 100 if vm.group(2) == 'cl' else v, 3)
        promo = bool(t['regular'] and t['regular'] > t['price'])
        regular = t['regular'] if promo else t['price']
        seen[i] = {'price': regular, 'srcUrl': t['url'], 'volume': v}
        if promo:
            promos.append({'id': i, 'source': 'Riem & Daepp', 'name': t['title'], 'price': t['price'],
                           'regularPrice': regular, 'discount': int(round((1 - t['price'] / regular) * 100)),
                           'validFrom': '', 'validTo': '', 'volume': v, 'url': t['url'], 'channel': 'online'})
        if i in existing:
            if i in ctx['ids_without_image'] and t['img']:
                img_urls[i] = t['img']
            continue
        typ = next((RD_TYPES[k] for k in RD_TYPES if k in det), 'rosso')
        ctry = next((RD_CTRY[k] for k in RD_CTRY if k in det), '')
        vin = re.search(r'\b(19|20)\d{2}\b', det)
        app = re.sub(r'^.*?(Rotwein|Weisswein|Roséwein|Schaumwein|Süsswein|Dessertwein)[, ]*', '', det)
        for k in RD_CTRY:
            app = app.replace(k, '')
        app = re.sub(r'\b(19|20)\d{2}\b|ohne Jahrgang', '', app).strip(' ,')
        name, desc, img = t['title'], '', t['img']
        try:
            ph = http.get(t['url'], allow_404=True) or ''
            m = re.search(r'<h1[^>]*>(.*?)</h1>', ph, re.S)
            if m and clean(m.group(1)):
                name = clean(m.group(1))
            m = re.search(r'class="product-description">\s*(<p.*?)</div>', ph, re.S)
            if m:
                desc = short_desc(m.group(1))
            m = re.search(r'property="og:image"\s+content="([^"]+)"', ph)
            if m:
                img = html.unescape(m.group(1))
        except Blocked:
            raise
        except Exception as e:  # noqa: BLE001
            log(f"  Riem & Daepp product page failed {t['url']}: {e}")
        new_entries.append({'id': i, 'name': name, 'type': typ, 'country': ctry, 'appellation': app,
                            'vintage': int(vin.group()) if vin else '', 'volume': v, 'price': regular,
                            'currency': 'CHF', 'dealer': 'Riem, Daepp & Co. AG', 'source': 'Riem & Daepp',
                            'srcUrl': t['url'], 'description': desc})
        if img:
            img_urls[i] = img
    return {'seen': seen, 'new': new_entries, 'promos': promos, 'img_urls': img_urls,
            'complete': complete, 'requests': http.requests}


# ===================================================================== Flaschenpost
# Marketplace of Swiss wine merchants (www.flaschenpost.ch, Next.js). The listing pages
# /wein?<filter>&page=N are server-rendered (12 products per page) and carry the full
# product data in the React-Server-Components payload (self.__next_f.push), including the
# Swiss merchant that sells the wine (attributes.supplierName). No product pages needed.
# robots.txt allows /wein (only checkout, cart, account, goto, cms/preview are disallowed).
FP_BASE = "https://www.flaschenpost.ch"
# Selection "gute Weine": all wines with critic scores/awards plus all Swiss wines.
FP_QUERIES = ["wein?awarded=true", "wein?country=Schweiz"]
FP_MAX_PAGES = 260            # per query (12 products per page)
FP_TYPES = {'red': 'rosso', 'white': 'bianco', 'rose': 'rosato', 'rosé': 'rosato', 'sparkling': 'spumante',
            'champagne': 'spumante', 'sweet': 'dolce', 'dessert': 'dolce', 'port': 'dolce', 'fortified': 'dolce'}
FP_TYPES_DE = {'Rotwein': 'rosso', 'Weisswein': 'bianco', 'Roséwein': 'rosato', 'Schaumwein': 'spumante',
               'Süsswein': 'dolce', 'Portwein': 'dolce'}


def fp_products(page_html):
    chunks = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)', page_html, re.S)
    s = ''.join(json.loads('"' + c + '"') for c in chunks)
    out = []

    def walk(o):
        if isinstance(o, dict):
            if 'productID' in o and 'sku' in o and isinstance(o.get('attributes'), dict):
                out.append(o)
                return
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    for line in s.split('\n'):
        m = re.match(r'^[0-9a-f]+:([\[{].*)$', line)
        if m:
            try:
                walk(json.loads(m.group(1)))
            except ValueError:
                pass
    return out


def _de(d):
    if isinstance(d, dict):
        return clean(d.get('de-CH') or d.get('en') or '')
    return clean(d) if isinstance(d, str) else ''


def fp_entry(p):
    """Product dict of the listing -> (catalog entry, regular price, promo dict or None, image url)."""
    a = p['attributes']
    wt = a.get('wineType') or {}
    typ = FP_TYPES.get(str(wt.get('key', '')).lower()) or FP_TYPES_DE.get(_de(wt.get('label')))
    if not typ or a.get('isAlcoholFree'):
        return None
    pr = p.get('price') or {}
    ini = (pr.get('initialPrice') or {}).get('amount')
    if not ini:
        return None
    regular = round(ini / 100, 2)
    vol = round(num(a.get('bottleSize')) / 1000, 3) if num(a.get('bottleSize')) else ''
    try:
        grapes = ', '.join(g['name'] for g in json.loads(a.get('grape') or '[]') if g.get('name'))
    except (ValueError, TypeError):
        grapes = ''
    grapes = grapes or clean(a.get('mainGrape') or '')
    vin = a.get('vintage') or a.get('year')
    vin = int(vin) if isinstance(vin, (int, float)) and vin > 1900 else ''
    desc = _de(a.get('description'))
    if len(desc) < 180:
        desc = (desc + ' ' + _de(a.get('tastingNote'))).strip()
    url = FP_BASE + '/' + str(p.get('url') or '').lstrip('/')
    ctry_name = _de(p.get('country'))
    sid = 'fp-' + str(p['sku'])
    e = {'id': sid, 'name': clean(a.get('publicName') or a.get('displayName') or _de(p.get('name'))),
         'producer': clean((a.get('producer') or {}).get('label') or ''), 'type': typ,
         'country': COUNTRY.get(ctry_name, country_iso(ctry_name) if ctry_name else ''),
         'region': _de(p.get('region')), 'appellation': _de(p.get('subregion')), 'grape': grapes,
         'vintage': vin, 'volume': vol, 'alcohol': num(a.get('alcohol')) or '', 'price': regular,
         'currency': 'CHF', 'dealer': clean(a.get('supplierName') or '') or 'Flaschenpost',
         'source': 'Flaschenpost', 'srcUrl': url, 'description': short_desc(desc) if desc else ''}
    promo = None
    dp = pr.get('discountPrice') or {}
    if dp.get('isActive') and dp.get('amount') and dp['amount'] < ini:
        price = round(dp['amount'] / 100, 2)
        promo = {'id': sid, 'source': 'Flaschenpost',
                 'name': (f"{vin} " if vin else '') + e['name'] + (f" – {e['producer']}" if e['producer'] else ''),
                 'price': price, 'regularPrice': regular, 'discount': int(round((1 - price / regular) * 100)),
                 'validFrom': str(dp.get('validFrom') or '')[:10], 'validTo': str(dp.get('validUntil') or '')[:10],
                 'volume': vol, 'url': url, 'channel': 'online'}
    imgs = p.get('images') or []
    img = next((i['url'] for i in imgs if i.get('label') == 'MAIN' and i.get('url')), '') or \
        next((i['url'] for i in imgs if i.get('url')), '')
    return e, regular, promo, img


def fetch_flaschenpost(ctx):
    http = Http()
    prods, complete = {}, True
    for q in FP_QUERIES:
        ended = False
        for page in range(1, FP_MAX_PAGES + 1):
            got = fp_products(http.get(f"{FP_BASE}/{q}&page={page}"))
            before = len(prods)
            for p in got:
                prods.setdefault(str(p['sku']), p)
            # a few tiles per page are only references in the payload -> stop on an empty page only
            if not got or len(prods) == before:
                ended = True
                break
        if not ended:
            complete = False
        log(f"  Flaschenpost {q}: {len(prods)} products so far ({http.requests} requests)")
    seen, new_entries, promos, img_urls = {}, [], [], {}
    existing = ctx['existing_ids']
    for sku, p in prods.items():
        r = fp_entry(p)
        if not r:
            continue
        e, regular, promo, img = r
        seen[e['id']] = {'price': regular, 'srcUrl': e['srcUrl'], 'volume': e['volume']}
        if promo:
            promos.append(promo)
        if e['id'] in existing:
            if e['id'] in ctx['ids_without_image'] and img:
                img_urls[e['id']] = img
            continue
        new_entries.append(e)
        if img:
            img_urls[e['id']] = img
    return {'seen': seen, 'new': new_entries, 'promos': promos, 'img_urls': img_urls,
            'complete': complete, 'requests': http.requests}


# ============================================================ Martel, Schuler (sitemap)
# Both shops list every product in their XML sitemap and describe it on the product page
# with schema.org JSON-LD (Product, offers.price). New products are read from their page;
# known products get their price refreshed in a weekly rotation (1/ROTATE of them per run),
# so a run stays short. Removal only when a product disappears from the sitemap.
ROTATE = 4
SM_TYPES = {'rotwein': 'rosso', 'weisswein': 'bianco', 'roséwein': 'rosato', 'rosewein': 'rosato', 'rosé': 'rosato',
            'schaumwein': 'spumante', 'champagner': 'spumante', 'prosecco': 'spumante', 'sekt': 'spumante',
            'süsswein': 'dolce', 'suesswein': 'dolce', 'dessertwein': 'dolce', 'portwein': 'dolce',
            'sherry': 'dolce', 'likörwein': 'dolce', 'süssweine': 'dolce'}
NOT_WINE_RE = re.compile(r'alkoholfrei|alcohol[- ]?free|\bgrappa\b|\bbrandy\b|whisk|\bgin\b|\brum\b|vodka|'
                         r'likör(?!wein)|\bessig\b|olivenöl|gutschein|geschenk|degustation|seminar|karaffe|glas\b|'
                         r'\bbier\b|cider|cidre|\bsaft\b|\bset\b|\bpaket\b|kiste|probier', re.I)


def sm_urls(http, index_url, pattern):
    b = http.get(index_url, binary=True, accept='application/xml,text/xml,*/*')
    if b[:2] == b'\x1f\x8b':
        b = gzip.decompress(b)
    t = b.decode('utf-8', errors='replace')
    locs = re.findall(r'<loc>\s*([^<]+?)\s*</loc>', t)
    if '<sitemapindex' in t:
        out = []
        for u in locs:
            out += sm_urls(http, html.unescape(u), pattern)
        return out
    return [html.unescape(u) for u in locs if re.search(pattern, u)]


def ld_product(h):
    for m in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', h, re.S):
        try:
            d = json.loads(m)
        except ValueError:
            continue
        for g in (d.get('@graph') or [d]) if isinstance(d, dict) else d:
            if isinstance(g, dict) and g.get('@type') == 'Product':
                return g
    return None


def ld_price(p):
    o = p.get('offers') or {}
    if isinstance(o, list):
        o = o[0] if o else {}
    v = num(o.get('price'))
    return round(v, 2) if v else None


def split_vintage(name):
    m = re.search(r'\s((?:19|20)\d{2})$', name or '')
    if m:
        return name[:m.start()].strip(), int(m.group(1))
    return name, ''


def sm_type(*texts):
    t = ' '.join(x for x in texts if x).lower()
    for k, v in SM_TYPES.items():
        if k in t:
            return v
    return None


def parse_martel(h, url):
    p = ld_product(h)
    if not p:
        return None
    price = ld_price(p)
    stats = dict((k, clean(v)) for k, v in re.findall(
        r'icon-kellerkarte-([a-z-]+)"[^>]*>\s*</span>\s*</th>\s*<td>(.*?)</td>', h, re.S))
    cat = p.get('category') or ''
    typ = sm_type(cat.split(',')[0])
    name, vin = split_vintage(clean(p.get('name')))
    if stats.get('jahrgang', '').isdigit():
        vin = int(stats['jahrgang'])
    vm = re.search(r'\b(\d+(?:[.,]\d+)?)\s*cl\b', h)
    vol = float(vm.group(1).replace(',', '.')) / 100 if vm else ''
    parts = [x.strip() for x in cat.split(',')]
    ci = next((k for k, x in enumerate(parts) if x in COUNTRY), None)
    ctry = parts[ci] if ci is not None else ''
    if ci is not None:
        parts = parts[:1] + parts[ci:]
    alc = re.search(r'([\d.]+)\s*%', stats.get('vol-prozent', ''))
    sku = re.search(r'-([a-z0-9]+)\.html$', url)
    if not (typ and price and sku) or NOT_WINE_RE.search(name):
        return None
    img = p.get('image')
    img = (img[-1] if isinstance(img, list) and img else img) or ''
    return {'id': 'ma-' + sku.group(1).lower(), 'name': name,
            'producer': clean((p.get('brand') or {}).get('name') or stats.get('winzer', '')), 'type': typ,
            'country': COUNTRY.get(ctry, ctry), 'region': stats.get('region') or (parts[2] if len(parts) > 2 else ''),
            'appellation': stats.get('subregion', ''), 'grape': stats.get('rebsorten', ''), 'vintage': vin,
            'volume': round(vol, 3) if vol else '', 'alcohol': float(alc.group(1)) if alc else '', 'price': price,
            'currency': 'CHF', 'dealer': 'Martel AG St.Gallen', 'source': 'Martel', 'srcUrl': url,
            'description': short_desc(p.get('description') or ''), '_img': img}


def parse_schuler(h, url):
    p = ld_product(h)
    if not p:
        return None
    price = ld_price(p)
    props = {x.get('name'): x.get('value') for x in p.get('additionalProperty') or [] if isinstance(x, dict)}
    typ = sm_type(str(props.get('Weinsorte') or ''), p.get('category') or '')
    name, vin = split_vintage(clean(p.get('name')))
    if str(props.get('Jahrgang') or '').isdigit():
        vin = int(props['Jahrgang'])
    vol = num(props.get('Inhalt'))
    vol = round(vol / 100, 3) if vol else ''
    alc = re.search(r'([\d.]+)', str(props.get('Alkoholgehalt') or ''))
    sku = str(p.get('sku') or '').lower()
    if not (typ and price and sku) or NOT_WINE_RE.search(name):
        return None
    ctry = clean(str(props.get('Land') or ''))
    img = p.get('image')
    img = (img[0] if isinstance(img, list) and img else img) or ''
    # price per bottle: the shop shows the bottle price also for products sold in cartons
    return {'id': 'sc-' + re.sub(r'[^a-z0-9-]', '', sku), 'name': name, 'producer': '', 'type': typ,
            'country': COUNTRY.get(ctry, ctry), 'region': clean(str(props.get('Region') or '')), 'appellation': '',
            'grape': clean(str(props.get('Traubensorte') or '')), 'vintage': vin, 'volume': vol,
            'alcohol': float(alc.group(1)) if alc else '', 'price': price, 'currency': 'CHF',
            'dealer': 'Schuler St. Jakobskellerei', 'source': 'Schuler', 'srcUrl': url,
            'description': short_desc(p.get('description') or ''), '_img': img}


SM_SITES = {
    'Martel': {'index': 'https://www.martel.ch/sitemap.xml', 'pattern': r'/shop/[^/]+-[a-z0-9]+\.html$',
               'parse': parse_martel},
    'Schuler': {'index': 'https://www.schuler.ch/sitemap.xml', 'pattern': r'schuler\.ch/p/', 'parse': parse_schuler},
}


def fetch_sitemap_shop(src, ctx):
    site = SM_SITES[src]
    http = Http()
    urls = sorted(set(sm_urls(http, site['index'], site['pattern'])))
    log(f"  {src}: {len(urls)} product URLs in sitemap")
    if not urls:
        raise RuntimeError("empty sitemap")
    by_url = {e.get('srcUrl'): e for e in ctx['catalog'] if e.get('source') == src}
    week = dt.date.today().isocalendar()[1]
    seen, new_entries, img_urls = {}, [], {}
    new_pages = 0
    for u in urls:
        known = by_url.get(u)
        if known:
            seen[known['id']] = {'srcUrl': u}
            refresh = int(hashlib.md5(u.encode()).hexdigest(), 16) % ROTATE == week % ROTATE
            if not refresh and known['id'] not in ctx['ids_without_image']:
                continue
        elif new_pages >= MAX_NEW_PAGES or len(ctx['existing_ids']) + len(new_entries) >= MAX_TOTAL:
            continue
        else:
            new_pages += 1
        try:
            h = http.get(u, allow_404=True)
        except Blocked:
            raise
        except Exception as ex:  # noqa: BLE001
            log(f"  {src} page failed {u}: {ex}")
            if known:
                continue
            continue
        e = site['parse'](h, u) if h else None
        if not e:
            continue
        img = e.pop('_img', '')
        if known:
            seen[known['id']] = {'price': e['price'], 'srcUrl': u}
            if known['id'] in ctx['ids_without_image'] and img:
                img_urls[known['id']] = img
            continue
        if e['id'] in ctx['existing_ids'] or any(x['id'] == e['id'] for x in new_entries):
            continue
        seen[e['id']] = {'price': e['price'], 'srcUrl': u}
        new_entries.append(e)
        if img:
            img_urls[e['id']] = img
    return {'seen': seen, 'new': new_entries, 'promos': [], 'img_urls': img_urls,
            'complete': new_pages < MAX_NEW_PAGES, 'requests': http.requests}


FETCHERS = {"Denner": fetch_denner, "Mövenpick Wein": fetch_moevenpick, "Lidl": fetch_lidl,
            "Riem & Daepp": fetch_riemdaepp, "Flaschenpost": fetch_flaschenpost,
            "Martel": lambda ctx: fetch_sitemap_shop("Martel", ctx),
            "Schuler": lambda ctx: fetch_sitemap_shop("Schuler", ctx)}


# ========================================================================== merge
def keep_volume(v, typ):
    if not isinstance(v, (int, float)) or v <= 0:
        return True
    if typ == 'dolce':
        return v >= 0.37 - 1e-6
    return v >= 0.5 - 1e-6


def merge_source(src, catalog, res, stats, prev_updated=''):
    """Apply a fetch result to the catalog (in place). Returns removed ids.

    priceAt (YYYY-MM-DD) is only set on entries whose price was NOT confirmed in this run
    (rotation of Martel/Schuler, failed pages); all others have the date of their source."""
    seen = res['seen']
    prev = [e for e in catalog if e.get('source') == src]
    prev_ids = {e['id'] for e in prev}
    price_changes = 0
    for e in prev:
        s = seen.get(e['id']) or {}
        p = s.get('price')
        if not (isinstance(p, (int, float)) and p > 0):
            if prev_updated and isinstance(e.get('price'), (int, float)):
                e.setdefault('priceAt', prev_updated[:10])
        else:
            e.pop('priceAt', None)
            p = round(float(p), 2)
            if not isinstance(e.get('price'), (int, float)) or abs(e['price'] - p) > 0.004:
                e['price'] = p
                price_changes += 1
            if e.get('currency') != 'CHF':
                e['currency'] = 'CHF'
        u = s.get('srcUrl')
        if u and u != e.get('srcUrl'):
            e['srcUrl'] = u
    added = []
    for e in res['new']:
        if e['id'] in prev_ids or any(x['id'] == e['id'] for x in catalog):
            continue
        if not keep_volume(num(e.get('volume')), e.get('type')):
            continue
        added.append(e)
    room = max(0, MAX_TOTAL - len(catalog))
    if len(added) > room:
        stats['capped'] = len(added) - room
        added = added[:room]
    # insert new entries after the last entry of the same source
    if added:
        last = max((k for k, e in enumerate(catalog) if e.get('source') == src), default=len(catalog) - 1)
        catalog[last + 1:last + 1] = added
    removed = []
    ratio = len(seen) / len(prev) if prev else 1.0
    if res.get('complete') and ratio >= COMPLETE_RATIO:
        removed = [e['id'] for e in prev if e['id'] not in seen]
        if removed:
            rs = set(removed)
            catalog[:] = [e for e in catalog if e['id'] not in rs]
    else:
        stats['note'] = (f"removal skipped (seen {len(seen)} = {ratio:.0%} of previous {len(prev)}, "
                         f"complete={res.get('complete')})")
    stats.update(seen=len(seen), added=len(added), removed=len(removed), price_changes=price_changes,
                 promotions=len(res['promos']))
    return removed


def download_images(root, catalog, img_urls, stats, rights):
    """Fetch missing cat/<id>.jpg; set/remove 'img'. Returns number of files written.

    New images only for sources with permission in bildrechte.json; blocked images are deleted."""
    cat_dir = os.path.join(root, 'cat')
    os.makedirs(cat_dir, exist_ok=True)
    http = Http(delay=0.3)
    written, failed, placeholders = 0, 0, 0
    new_md5 = {}
    blocked = 0
    for e in catalog:
        if bildrechte.is_blocked(rights, e):
            blocked += bildrechte.remove_image(root, e)
            continue
        f = os.path.join(cat_dir, e['id'] + '.jpg')
        if os.path.exists(f):
            if e.get('img') != f'cat/{e["id"]}.jpg':
                e['img'] = f'cat/{e["id"]}.jpg'
            continue
        u = img_urls.get(e['id']) if bildrechte.may_fetch(rights, e) else None
        if not u:
            if e.get('img'):
                e.pop('img', None)
            continue
        if PLACEHOLDER_URL_RE.search(u):
            placeholders += 1
            e.pop('img', None)
            continue
        try:
            data = process_image(http.get(u, binary=True, accept='image/*'))
        except Blocked as ex:
            log(f"  images: blocked ({ex}); stopping image downloads")
            break
        except Exception as ex:  # noqa: BLE001
            failed += 1
            log(f"  image failed {e['id']} {u}: {ex}")
            e.pop('img', None)
            continue
        md5 = hashlib.md5(data).hexdigest()
        new_md5.setdefault(md5, []).append(e)
        with open(f, 'wb') as fh:
            fh.write(data)
        e['img'] = f'cat/{e["id"]}.jpg'
        written += 1
    # the same processed image for >= 3 differently named products = placeholder ("Bild folgt", logo)
    for md5, es in new_md5.items():
        if len({x.get('name') for x in es}) >= 3:
            for x in es:
                try:
                    os.remove(os.path.join(cat_dir, x['id'] + '.jpg'))
                except OSError:
                    pass
                x.pop('img', None)
                written -= 1
                placeholders += 1
    stats.update(images_written=written, images_failed=failed, image_placeholders=placeholders,
                 images_blocked=blocked)
    return written


# ==================================================================== bildlinks.json
# Nur die Adresse des Bildes beim Händler, nie das Bild selbst. Die App lädt es auf Wunsch der Nutzer direkt von dort.
# Neue Hosts zusätzlich in index.html eintragen (Content-Security-Policy «img-src» und LIVE_HOSTS).
def load_links(root):
    return load_json(os.path.join(root, 'bildlinks.json'), {}) or {}


def small_url(u):
    """Kleinere Fassung, wo der Bilddienst des Händlers sie anbietet."""
    if u.startswith('https://denner.imgix.net/'):
        return u.split('?')[0] + '?w=480&auto=format'
    return re.sub(r'^(https://dm\.emea\.cms\.aldi\.cx/.*/scaleWidth/)\d+/', r'\g<1>480/', u)


def merge_links(root, catalog, img_urls, rights):
    """bildlinks.json {Quelle: {id: url}}: neue Adressen ergänzen, entfernte und gesperrte Weine streichen."""
    old = load_links(root)
    new = {}
    for e in catalog:
        src, i = e.get('source'), e['id']
        u = img_urls.get(i) or (old.get(src) or {}).get(i)
        if u and u.startswith('https://') and not PLACEHOLDER_URL_RE.search(u) and not bildrechte.is_blocked(rights, e):
            new.setdefault(src, {})[i] = small_url(u)
    if new != old:
        write_text(os.path.join(root, 'bildlinks.json'), json.dumps(new, ensure_ascii=False, separators=(',', ':')) + '\n')
        return True
    return False


# ========================================================================== files
def load_json(path, default):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def git_head_json(root, name):
    try:
        r = subprocess.run(['git', '-C', root, 'show', f'HEAD:{name}'], capture_output=True, text=True, timeout=30)
        if r.returncode == 0:
            return json.loads(r.stdout)
    except Exception:  # noqa: BLE001
        pass
    return None


def write_text(path, text):
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        f.write(text)
    os.replace(tmp, path)


def dump_catalog(catalog):
    return json.dumps(catalog, ensure_ascii=False, separators=(',', ':')) + '\n'


def dump_pretty(obj):
    return json.dumps(obj, ensure_ascii=False, indent=1) + '\n'


def without(d, key):
    if isinstance(d, dict):
        return {k: without(v, key) for k, v in d.items() if k != key}
    return d


# =========================================================================== main
def aktionen_only(root):
    """Re-merge the other shops' promotions (from git HEAD) into a fresh Denner aktionen.json."""
    ak_path = os.path.join(root, 'aktionen.json')
    raw = load_json(ak_path, {})
    head = git_head_json(root, 'aktionen.json') or {}
    final_ids = {e['id'] for e in load_json(os.path.join(root, 'catalog.json'), [])}
    today = dt.date.today().isoformat()
    items = [dict(x, source='Denner') for x in (raw.get('items') or []) if x.get('source') in (None, '', 'Denner')]
    others = [x for x in (head.get('items') or []) if x.get('source') not in (None, '', 'Denner')
              and x.get('id') in final_ids and (not x.get('validTo') or x['validTo'] >= today)]
    new = dict(raw, items=items + others, source='Denner, Mövenpick, Riem & Daepp')
    if head and without(head, 'updated') == without(new, 'updated'):
        new['updated'] = head.get('updated', new.get('updated'))
    text = dump_pretty(new)
    if not os.path.exists(ak_path) or open(ak_path, encoding='utf-8').read() != text:
        write_text(ak_path, text)
    print(f"aktionen.json: {len(items)} Denner + {len(others)} other promotions")
    return 0


def main(argv):
    if len(argv) == 3 and argv[2] == '--aktionen-only':
        return aktionen_only(os.path.abspath(argv[1]))
    if len(argv) != 2:
        print("usage: python3 tools/update_catalog.py <repo_root> [--aktionen-only]", file=sys.stderr)
        return 2
    root = os.path.abspath(argv[1])
    t_start = time.monotonic()
    cat_path = os.path.join(root, 'catalog.json')
    ak_path = os.path.join(root, 'aktionen.json')
    meta_path = os.path.join(root, 'catalog_meta.json')

    old_text = open(cat_path, encoding='utf-8').read()
    old_catalog = json.loads(old_text)
    catalog = json.loads(old_text)
    aktionen_raw = load_json(ak_path, {})
    old_meta = load_json(meta_path, {"sources": {}})
    old_sources = old_meta.get('sources') or {}
    old_ids = {e['id'] for e in old_catalog}
    cat_dir = os.path.join(root, 'cat')

    baseline_ak = git_head_json(root, 'aktionen.json') or aktionen_raw
    rights = bildrechte.load_rights(root)
    links = load_links(root)
    today = dt.date.today().isoformat()
    new_sources = {}
    all_promos = {}
    img_urls = {}
    summary = {}
    for src in AUTO_SOURCES:
        t0 = time.monotonic()
        stats = {}
        prev_meta = old_sources.get(src) or {}
        try:
            ctx = {'catalog': catalog, 'aktionen_raw': aktionen_raw,
                   'existing_ids': {e['id'] for e in catalog},
                   'ids_without_image': {e['id'] for e in catalog if e.get('source') == src and not bildrechte.is_blocked(rights, e)
                                         and (e['id'] not in (links.get(src) or {}) or (
                                             bildrechte.may_fetch(rights, e)
                                             and not os.path.exists(os.path.join(cat_dir, e['id'] + '.jpg'))))}}
            log(f"== {src}")
            res = FETCHERS[src](ctx)
            if not res['seen']:
                raise RuntimeError("no products seen")
            merge_source(src, catalog, res, stats, prev_meta.get('updated') or '')
            all_promos[src] = res['promos']
            img_urls.update(res['img_urls'])
            stats['requests'] = res.get('requests', '')
            new_sources[src] = {'updated': now_iso(), 'count': 0, 'ok': True, 'auto': True}
        except Exception as ex:  # noqa: BLE001  (Blocked included)
            log(f"  {src} FAILED: {ex}")
            stats['error'] = str(ex)[:300]
            new_sources[src] = {'updated': prev_meta.get('updated', STATIC_DEFAULT_UPDATED), 'count': 0,
                                'ok': False, 'auto': True, 'error': str(ex)[:300]}
            # keep the previous promotions of this source (if still valid)
            prev_items = (aktionen_raw if src == 'Denner' else baseline_ak).get('items') or []
            all_promos[src] = [dict(x, source=src) for x in prev_items
                               if (x.get('source') or 'Denner') == src
                               and (not x.get('validTo') or x['validTo'] >= today)]
        stats['duration'] = round(time.monotonic() - t0, 1)
        summary[src] = stats

    # size rule (all sources)
    before = len(catalog)
    catalog = [e for e in catalog if keep_volume(num(e.get('volume')), e.get('type'))]
    dropped_small = before - len(catalog)

    # de-duplicate ids (first wins)
    ids, dedup = set(), []
    for e in catalog:
        if e['id'] in ids:
            continue
        ids.add(e['id'])
        dedup.append(e)
    catalog = dedup

    # images
    t0 = time.monotonic()
    img_stats = {}
    try:
        download_images(root, catalog, img_urls, img_stats, rights)
    except Exception as ex:  # noqa: BLE001
        img_stats['error'] = str(ex)
        log(f"images FAILED: {ex}")
    img_stats['duration'] = round(time.monotonic() - t0, 1)
    final_ids = {e['id'] for e in catalog}
    removed_files = 0
    for i in old_ids - final_ids:
        f = os.path.join(cat_dir, i + '.jpg')
        if os.path.exists(f):
            os.remove(f)
            removed_files += 1

    # meta
    counts = {}
    for e in catalog:
        counts[e.get('source')] = counts.get(e.get('source'), 0) + 1
    for src in AUTO_SOURCES:
        new_sources[src]['count'] = counts.get(src, 0)
    for src in STATIC_SOURCES + sorted(s for s in counts if s not in AUTO_SOURCES + STATIC_SOURCES):
        prev = old_sources.get(src) or {}
        new_sources[src] = {'updated': prev.get('updated', STATIC_DEFAULT_UPDATED), 'count': counts.get(src, 0),
                            'auto': False}
    new_meta = {'sources': new_sources}

    # promotions file: Denner structure, items of all sources
    by_id = {e['id']: e for e in catalog}
    for p in all_promos.get('Mövenpick Wein') or []:     # catalog names, e.g. "2021 Name Appellation"
        e = by_id.get(p['id'])
        if e:
            p['name'] = f"{e['vintage']} {e['name']}".strip() if e.get('vintage') else e['name']
    promo_items = []
    for src in AUTO_SOURCES:
        items = all_promos.get(src) or []
        if src != 'Denner':
            items = [p for p in items if p['id'] in final_ids]
            items.sort(key=lambda r: (-(r.get('discount') or 0), r.get('name') or ''))
        promo_items += items
    new_ak = {
        'updated': now_iso(),
        'source': 'Denner, Mövenpick, Riem & Daepp, Flaschenpost',
        'items': promo_items,
        'prices': aktionen_raw.get('prices') or {},
        'range': aktionen_raw.get('range') or [],
    }
    for k, v in aktionen_raw.items():
        if k not in new_ak:
            new_ak[k] = v

    # ---- write only what changed
    written = []
    if merge_links(root, catalog, img_urls, rights):
        written.append('bildlinks.json')
    cat_text = dump_catalog(catalog)
    cat_changed = cat_text != old_text
    if cat_changed:
        write_text(cat_path, cat_text)
        written.append('catalog.json')
    ak_changed = without(baseline_ak, 'updated') != without(new_ak, 'updated')
    if not ak_changed:
        new_ak['updated'] = baseline_ak.get('updated', new_ak['updated'])
    ak_text = dump_pretty(new_ak)
    cur_ak_text = open(ak_path, encoding='utf-8').read() if os.path.exists(ak_path) else ''
    if ak_text != cur_ak_text:
        write_text(ak_path, ak_text)
        written.append('aktionen.json')
    meta_changed = without(old_meta, 'updated') != without(new_meta, 'updated')
    if not (cat_changed or ak_changed or meta_changed or removed_files or img_stats.get('images_written')
            or img_stats.get('images_blocked')):
        new_meta = old_meta     # nothing changed: keep old timestamps
    meta_text = dump_pretty(new_meta)
    cur_meta_text = open(meta_path, encoding='utf-8').read() if os.path.exists(meta_path) else ''
    if meta_text != cur_meta_text:
        write_text(meta_path, meta_text)
        written.append('catalog_meta.json')

    # ---- summary
    print(f"Catalog update {now_iso()}  ({len(old_catalog)} -> {len(catalog)} entries)")
    for src in AUTO_SOURCES:
        s = summary[src]
        if 'error' in s:
            print(f"  {src:15s} ERROR: {s['error']}  ({s['duration']} s, previous data kept)")
        else:
            print(f"  {src:15s} seen {s['seen']:5d}  added {s['added']:4d}  removed {s['removed']:4d}  "
                  f"price changes {s['price_changes']:4d}  promotions {s['promotions']:4d}  "
                  f"count {new_sources[src]['count']:5d}  requests {s.get('requests', '')}  {s['duration']} s"
                  + (f"\n  {'':15s} note: {s['note']}" if s.get('note') else ''))
    for src in STATIC_SOURCES:
        print(f"  {src:15s} static, count {new_sources[src]['count']}")
    print(f"  small bottles dropped: {dropped_small}")
    print(f"  images: written {img_stats.get('images_written', 0)}, failed {img_stats.get('images_failed', 0)}, "
          f"placeholders skipped {img_stats.get('image_placeholders', 0)}, files removed {removed_files}, "
          f"{img_stats['duration']} s" + (f", ERROR {img_stats['error']}" if img_stats.get('error') else ''))
    print(f"  promotions total: {len(promo_items)}")
    print(f"  files written: {', '.join(written) if written else 'none (no changes)'}")
    print(f"  total duration: {round(time.monotonic() - t_start, 1)} s")
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
