#!/usr/bin/env python3
"""Fetch current Denner wine promotions ("Aktionen") and regular wine prices.

Usage: python denner_aktionen.py OUTPUT_PATH

Data sources (the JSON endpoints the denner.ch Nuxt frontend itself calls):
  * POST /nuxt-api/promotions  promoFlag=promo_current_week, filtered to the
    "Wein/Champagner" facet -> weekly in-store Aktionen with validity label
    (e.g. "10.12.-16.12.2026").
  * POST /nuxt-api/wines       onlyDiscounted=true -> Weinshop "Wein Aktionen"
    (online shop discounts, no validity dates).
  * POST /nuxt-api/wines       onlyDiscounted=false -> whole wine assortment,
    used for the "prices" map (regular price per bottle).
If the API calls fail, the server-rendered __NUXT_DATA__ of the HTML listing
pages is used as a fallback (first page of each listing only).

Stdlib only (Python 3.11+). Exits non-zero and leaves an existing output file
untouched if no promotions could be fetched at all.
"""
import datetime as dt
import json
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.request

BASE = "https://www.denner.ch"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
TIMEOUT = 30
DELAY = 0.3
PAGE_SIZE = 100          # server caps hitsPerPage at 100
MAX_PAGES = 40
WINE_FACET_FALLBACK = "1144373"   # type_beverages "Wein/Champagner"


def log(*a):
    print(*a, file=sys.stderr, flush=True)


# --------------------------------------------------------------------------- HTTP
def _request(url, data=None, accept="application/json", retries=3):
    headers = {
        "User-Agent": UA,
        "Accept": accept,
        "Accept-Language": "de-CH,de;q=0.9,en;q=0.5",
    }
    body = None
    if data is not None:
        body = json.dumps(data).encode("utf-8")
        headers["Content-Type"] = "application/json"
        headers["Origin"] = BASE
        headers["Referer"] = BASE + "/de/weinshop/wein-aktionen"
    last = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, data=body, headers=headers,
                                         method="POST" if body else "GET")
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                return r.read().decode("utf-8", errors="replace")
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            last = e
            log(f"  request failed ({attempt + 1}/{retries}) {url}: {e}")
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"giving up on {url}: {last}")


def post_json(path, payload):
    time.sleep(DELAY)
    return json.loads(_request(BASE + path, payload))


def paged(path, payload):
    """Yield all items of a paged nuxt-api listing. Returns (items, facets, extra)."""
    items, facets, highlights = [], [], []
    page = 1
    while page <= MAX_PAGES:
        d = post_json(path, dict(payload, page=page, hitsPerPage=PAGE_SIZE))
        if not isinstance(d, dict):
            break
        got = d.get("items") or []
        items.extend(got)
        if page == 1:
            facets = d.get("facets") or []
            highlights = d.get("highlights") or []
        stats = d.get("stats") or {}
        total_pages = int(stats.get("totalPages") or 0)
        if not got or page >= total_pages:
            break
        page += 1
    return items, facets, highlights


# ------------------------------------------------------------------ Nuxt fallback
_NUXT_TAGS = {"Reactive", "ShallowReactive", "Ref", "ShallowRef", "EmptyRef",
              "EmptyShallowRef", "NuxtError", "Set", "Map", "Date", "RegExp", "BigInt"}


def decode_nuxt(html):
    m = re.search(r'<script[^>]*id="__NUXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
    if not m:
        return None
    arr = json.loads(m.group(1))
    memo = {}
    sys.setrecursionlimit(max(10000, sys.getrecursionlimit()))

    def r(i):
        if i in memo:
            return memo[i]
        v = arr[i]
        if isinstance(v, list):
            if v and isinstance(v[0], str) and v[0] in _NUXT_TAGS:
                if v[0] == "Set":
                    out = [r(x) for x in v[1:]]
                elif v[0] in ("Date", "RegExp", "BigInt"):
                    out = v[1] if len(v) > 1 else None
                else:
                    out = r(v[1]) if len(v) > 1 else None
                memo[i] = out
                return out
            out = []
            memo[i] = out
            out.extend(r(x) if isinstance(x, int) and x >= 0 else None for x in v)
            return out
        if isinstance(v, dict):
            out = {}
            memo[i] = out
            for k, x in v.items():
                out[k] = r(x) if isinstance(x, int) and x >= 0 else None
            return out
        return v

    return r(0)


def listing_from_html(path):
    """Items (+highlights) of the first page of a listing page's SSR state."""
    time.sleep(DELAY)
    html = _request(BASE + path, accept="text/html,application/xhtml+xml")
    d = decode_nuxt(html) or {}
    items, highlights = [], []
    for v in (d.get("data") or {}).values():
        if isinstance(v, dict) and isinstance(v.get("items"), list) and "stats" in v:
            items.extend(x for x in v["items"] if isinstance(x, dict))
            highlights.extend(v.get("highlights") or [])
    return items, highlights


# ------------------------------------------------------------------------ parsing
def to_float(x):
    if x is None or x == "":
        return None
    if isinstance(x, (int, float)):
        return float(x)
    s = str(x).strip().replace("’", "").replace("'", "")
    s = re.sub(r"[.,][-–—]+$", "", s)      # "7.–" -> "7"
    s = s.replace(",", ".")
    m = re.search(r"\d+(?:\.\d+)?", s)
    return float(m.group(0)) if m else None


PRICE_RE = r"(\d[\d']*(?:[.,](?:\d{1,2}|[-–—]))?)"


def product_id(it):
    for key in ("itemUrl", "canonical"):
        m = re.search(r"~p(\d+)", str(it.get(key) or ""))
        if m:
            return m.group(1)
    for key in ("articleId", "navisionId", "sku"):
        v = str(it.get(key) or "")
        if v.isdigit():
            return v
    return None


def bottle_prices(it):
    """(price per bottle, regular price per bottle) from a listing item."""
    sub = str(it.get("priceSubText") or "")
    price = regular = None
    m = re.search(r":\s*" + PRICE_RE + r"(?:\s*statt\s*" + PRICE_RE + r")?", sub)
    if m:
        price = to_float(m.group(1))
        regular = to_float(m.group(2)) if m.group(2) else None
    if price is None:
        price = to_float(it.get("unit_price"))
    qty = to_float(it.get("salesQuantity")) or 1.0
    if price is None:
        p = to_float(it.get("price"))
        price = round(p / qty, 2) if p else None
    if regular is None:
        inst = re.search(r"statt\s*" + PRICE_RE, str(it.get("insteadPriceText") or ""))
        if inst:
            regular = round(to_float(inst.group(1)) / qty, 2)
    return price, regular


DATE_RE = re.compile(r"(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})?")


def parse_validity(label):
    """'10.12.–16.12.2026' / '28.12.2026–03.01.2027' -> ('2026-12-10', '2026-12-16')."""
    found = DATE_RE.findall(str(label or ""))
    if not found:
        return "", ""
    parsed = []
    for d, mth, y in found:
        parsed.append([int(d), int(mth), (int(y) + 2000 if y and len(y) == 2 else int(y)) if y else None])
    # fill missing years from the following date (end date normally carries it)
    for i in range(len(parsed) - 1, -1, -1):
        if parsed[i][2] is None:
            nxt = parsed[i + 1] if i + 1 < len(parsed) else None
            if nxt and nxt[2]:
                y = nxt[2]
                if (parsed[i][1], parsed[i][0]) > (nxt[1], nxt[0]):
                    y -= 1           # e.g. 28.12.–03.01.2027
                parsed[i][2] = y
            else:
                parsed[i][2] = dt.date.today().year
    out = []
    for d, mth, y in parsed:
        try:
            out.append(dt.date(y, mth, d).isoformat())
        except ValueError:
            out.append("")
    if len(out) == 1:
        return out[0], ""
    return out[0], out[-1]


def clean_name(s):
    return re.sub(r"\s+", " ", str(s or "")).strip()


def make_item(it, channel, url=None):
    pid = product_id(it)
    if not pid:
        return None
    price, regular = bottle_prices(it)
    if price is None:
        return None
    disc = it.get("discount_percent")
    try:
        disc = int(round(float(disc))) if disc not in (None, "", 0, "0") else None
    except (TypeError, ValueError):
        disc = None
    if disc is None and regular and regular > price:
        disc = int(round((1 - price / regular) * 100))
    vf, vt = parse_validity(it.get("promotionLabel") or it.get("promotionLabelPublication"))
    vol = to_float(it.get("content_size"))
    link = url or it.get("canonical") or it.get("itemUrl") or ""
    if link.startswith("/"):
        link = BASE + link
    return {
        "id": "dn-" + pid,
        "name": clean_name(it.get("name")),
        "price": round(price, 2),
        "regularPrice": round(regular, 2) if regular else None,
        "discount": disc,
        "validFrom": vf,
        "validTo": vt,
        "volume": vol,
        "url": link,
        "channel": channel,
    }


# ------------------------------------------------------------------------ sources
def fetch_all_wines():
    try:
        items, _, _ = paged("/nuxt-api/wines", {"lang": "de", "onlyDiscounted": False,
                                                "selection": {}, "sort": None})
        log(f"wine assortment: {len(items)} items")
        return items
    except Exception as e:  # noqa: BLE001
        log(f"wine assortment failed: {e}")
        return []


def fetch_online_sale():
    try:
        items, _, _ = paged("/nuxt-api/wines", {"lang": "de", "onlyDiscounted": True,
                                                "selection": {}, "sort": None})
        log(f"weinshop sale (api): {len(items)} items")
        return items, True
    except Exception as e:  # noqa: BLE001
        log(f"weinshop sale api failed: {e}; trying HTML")
    try:
        items, _ = listing_from_html("/de/weinshop/wein-aktionen")
        log(f"weinshop sale (html, first page only): {len(items)} items")
        return items, True
    except Exception as e:  # noqa: BLE001
        log(f"weinshop sale html failed: {e}")
        return [], False


def is_wine_promo(it, wine_facet):
    if str(it.get("product_type")) == "wine" or it.get("wine_type_name"):
        return True
    tb = [str(x) for x in (it.get("type_beverages") or [])]
    return wine_facet in tb


def fetch_store_promos():
    base = {"lang": "de", "promoFlag": "promo_current_week", "sort": None,
            "includeHighlights": True}
    wine_facet = WINE_FACET_FALLBACK
    try:
        # discover the facet id for "Wein/Champagner" (falls back to known id)
        d = post_json("/nuxt-api/promotions", dict(base, facetName=None, facetValue=None,
                                                    page=1, hitsPerPage=1))
        for f in d.get("facets") or []:
            if f.get("attributeName") == "type_beverages":
                for o in f.get("options") or []:
                    if re.search(r"wein|champagner", str(o.get("label")), re.I):
                        wine_facet = str(o.get("value"))
                        break
        items, _, highlights = paged("/nuxt-api/promotions",
                                     dict(base, facetName="type_beverages", facetValue=wine_facet))
        for h in highlights:
            items.extend(x for x in (h.get("items") or []) if isinstance(x, dict))
        items = [x for x in items if is_wine_promo(x, wine_facet)]
        log(f"weekly store promotions (api, wine): {len(items)} items")
        return items, True
    except Exception as e:  # noqa: BLE001
        log(f"store promotions api failed: {e}; trying HTML")
    try:
        items, highlights = listing_from_html("/de/aktionen/aktuelle-aktionen")
        for h in highlights:
            items.extend(x for x in (h.get("items") or []) if isinstance(x, dict))
        items = [x for x in items if is_wine_promo(x, wine_facet)]
        log(f"weekly store promotions (html, first page only, wine): {len(items)} items")
        return items, True
    except Exception as e:  # noqa: BLE001
        log(f"store promotions html failed: {e}")
        return [], False


# --------------------------------------------------------------------------- main
def atomic_write(path, obj):
    d = os.path.dirname(os.path.abspath(path)) or "."
    os.makedirs(d, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".aktionen-", suffix=".json", dir=d)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False, indent=1)
            f.write("\n")
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def main(argv):
    if len(argv) != 2:
        print("usage: python denner_aktionen.py OUTPUT_PATH", file=sys.stderr)
        return 2
    out_path = argv[1]

    all_wines = fetch_all_wines()
    canon = {}       # pid -> weinshop URL
    prices = {}
    rng = []
    TYPES = {"rotwein": "rosso", "weisswein": "bianco", "rosé": "rosato", "rose": "rosato", "roséwein": "rosato",
             "schaumwein": "spumante", "süsswein": "dolce", "dessertwein": "dolce"}
    for it in all_wines:
        try:
            pid = product_id(it)
            if not pid:
                continue
            p, reg = bottle_prices(it)
            regular = reg or p
            if regular:
                prices["dn-" + pid] = round(regular, 2)
            link = it.get("canonical") or it.get("itemUrl")
            if link:
                canon[pid] = BASE + link if link.startswith("/") else link
            cat2 = str(it.get("_tracking_item_category2") or "").split("/")[0].strip().lower()
            sub = [x.strip() for x in str(it.get("nameSubline") or "").split(",")]
            rng.append({"id": "dn-" + pid, "name": clean_name(it.get("name")),
                        "type": TYPES.get(cat2, ""), "country": str(it.get("_tracking_item_category") or ""),
                        "region": sub[1] if len(sub) > 2 else "", "volume": to_float(it.get("content_size")),
                        "price": round(regular, 2) if regular else "", "url": canon.get(pid, "")})
        except Exception as e:  # noqa: BLE001
            log(f"skip assortment item: {e}")

    store, ok_store = fetch_store_promos()
    online, ok_online = fetch_online_sale()

    items = {}
    for src, channel in ((store, "stores"), (online, "online")):
        for it in src:
            try:
                pid = product_id(it)
                rec = make_item(it, channel, canon.get(pid) if pid else None)
            except Exception as e:  # noqa: BLE001
                log(f"skip promo item {it.get('sku')}: {e}")
                continue
            if not rec:
                continue
            prev = items.get(rec["id"])
            if prev is None:
                items[rec["id"]] = rec
            else:
                if prev["channel"] != channel:
                    prev["channel"] = "both"
                for k in ("validFrom", "validTo", "regularPrice", "discount", "volume"):
                    if not prev.get(k) and rec.get(k):
                        prev[k] = rec[k]
                # keep the cheaper price if they differ
                if rec["price"] < prev["price"]:
                    prev["price"] = rec["price"]

    # fill regular price from assortment if missing
    for rec in items.values():
        if not rec.get("regularPrice") and prices.get(rec["id"], 0) > rec["price"]:
            rec["regularPrice"] = prices[rec["id"]]
            rec["discount"] = int(round((1 - rec["price"] / rec["regularPrice"]) * 100))

    if not (ok_store or ok_online) or not items:
        # Denner always runs wine promotions; an empty result means the site
        # changed or blocked us -> keep the previous file.
        log("ERROR: no wine promotions could be parsed; output not written")
        return 1

    result = {
        "updated": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "source": "Denner",
        "items": sorted(items.values(), key=lambda r: (-(r["discount"] or 0), r["name"])),
        "prices": dict(sorted(prices.items())),
        "range": sorted(rng, key=lambda r: r["name"]),
    }
    atomic_write(out_path, result)
    log(f"wrote {out_path}: {len(items)} promotions, {len(prices)} prices")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv))
    except KeyboardInterrupt:
        sys.exit(130)
    except Exception as e:  # noqa: BLE001  last-resort guard, never write partial output
        log(f"FATAL: {e}")
        sys.exit(1)
