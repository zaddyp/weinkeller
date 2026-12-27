#!/usr/bin/env python3
"""Prüft, ob robots.txt das automatische Abrufen einer Website erlaubt.

Aufruf: python3 tools/robots_check.py https://shop.example.ch/weine

Geprüft werden die Startseite und die angegebene Adresse, jeweils für «*», für
unseren eigenen Abruf (Weinkeller-Katalog) und für die Kennungen von Claude.
Sperrt eine Website Claude ausdrücklich, gilt sie als gesperrt, auch wenn die
allgemeinen Regeln («*») den Zugriff erlauben würden.

Exit-Code: 0 = erlaubt, 2 = gesperrt, 3 = nicht prüfbar.
"""
import re
import sys
import urllib.error
import urllib.request
from urllib.parse import urlsplit

UA = "Weinkeller-Katalog/1.0"
AGENTS = ["weinkeller-katalog", "claudebot", "claude-web", "claude-user",
          "claude-searchbot", "claude-code", "anthropic-ai"]
MAX_BYTES = 512 * 1024


def parse(text):
    """robots.txt -> {agent: [(erlaubt, pfad), ...]}; gleiche Agents werden zusammengefasst."""
    groups, current, in_rules = {}, [], False
    for line in text.lstrip("\ufeff").splitlines():
        key, sep, value = line.split("#", 1)[0].partition(":")
        if not sep:
            continue
        key, value = key.strip().lower(), value.strip()
        if key == "user-agent":
            if in_rules:
                current, in_rules = [], False
            agent = value.lower().split("/")[0].strip()
            current.append(agent)
            groups.setdefault(agent, [])
        elif key in ("allow", "disallow"):
            in_rules = True
            if value:
                for agent in current:
                    groups[agent].append((key == "allow", value))
    return groups


def allowed(rules, path):
    """Der längste passende Pfad gewinnt, bei Gleichstand «Allow» (RFC 9309)."""
    best = (-1, True)
    for allow, pattern in rules:
        regex = re.escape(pattern).replace(r"\*", ".*")
        if regex.endswith(r"\$"):
            regex = regex[:-2] + "$"
        if re.match(regex, path):
            best = max(best, (len(pattern), allow))
    return best[1]


def blocked_agents(text, path):
    """Kennungen, für die «/» oder der Pfad gesperrt ist."""
    groups = parse(text)
    paths = {"/", path or "/"}
    names = ["*"] + [a for a in AGENTS if a in groups]
    # Hat unser Abruf eine eigene Gruppe, gelten die allgemeinen Regeln für ihn nicht.
    if "weinkeller-katalog" in groups:
        names.remove("*")
    return [a for a in names if not all(allowed(groups.get(a, []), p) for p in paths)]


def main(url):
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not re.fullmatch(r"[\w.-]+(:\d+)?", parts.netloc):
        print("NICHT PRÜFBAR: keine gültige Adresse")
        return 3
    host = parts.netloc
    request = urllib.request.Request(f"{parts.scheme}://{host}/robots.txt", headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            text = response.read(MAX_BYTES).decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        if error.code in (404, 410):
            print(f"ERLAUBT: {host} hat keine robots.txt")
            return 0
        print(f"NICHT PRÜFBAR: {host}/robots.txt antwortet mit HTTP {error.code}")
        return 3
    except (OSError, ValueError) as error:
        print(f"NICHT PRÜFBAR: {host}/robots.txt nicht erreichbar ({type(error).__name__})")
        return 3
    if text.lstrip().startswith("<"):
        print(f"NICHT PRÜFBAR: {host}/robots.txt liefert eine Webseite statt Regeln")
        return 3
    path = parts.path + ("?" + parts.query if parts.query else "")
    blocked = blocked_agents(text, path)
    if blocked:
        print(f"GESPERRT: {host} verbietet das automatische Abrufen (robots.txt, User-agent: {', '.join(blocked)})")
        return 2
    print(f"ERLAUBT: {host} erlaubt das automatische Abrufen (robots.txt)")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sys.exit(main(sys.argv[1]))
