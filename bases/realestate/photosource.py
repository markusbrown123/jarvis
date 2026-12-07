#!/usr/bin/env python3
"""Where can photos of this address come from, and what may we do with them?

    python3 photosource.py "117 Ridge Rd, Rumson, NJ 07760" [--json] [--offline] [--out DIR]
                           [--probe-portals] [--page URL ...] [--download]

Prints a ranked table of candidate photo sources for one address. For each source it
records: where to look (URL), how that was obtained (fetched / needs key / manual link
only / blocked), typical quality and count, and WHAT USE IS ALLOWED. Where a source can be
reached legitimately and for free it also lists candidate image URLs:

  * US Census geocoder (free, no key)        -> lat/lon of the address
  * USGS NAIP ImageServer export (no key)    -> aerial image URL (public domain)
  * Wikimedia Commons geosearch (no key)     -> nearby Commons files (per-file licences)
  * Mapillary (free key, only if set)        -> street-level frames (CC BY-SA)
  * --page URL (a listing/brokerage page the agent or Markus gives us) -> og:image / JSON-LD images
  * --probe-portals (off by default; see below) -> og:image from the portals' address pages

Hard rules built in:
  * No paid calls, ever. Google Street View / Maps Static need a billing-enabled key, so the
    script only prints the URL pattern; it never calls Google.
  * No keys in files. Keys come from environment variables or the macOS Keychain
    (`security find-generic-password`). With none set, keyed sources are skipped and the
    output says which key it would need and where to get it.
  * Never logs in, posts or sends anything. Read-only GETs.
  * robots.txt is fetched per host and honoured (wildcards and $ supported). A host whose
    robots.txt answers 401/403 is treated as "no access" (bot wall), not as "allowed".
  * One request per host at most every 1.5 s, one attempt per URL, no retries, no evasion:
    a 403/429/captcha page is recorded as blocked and we move on.
  * --offline makes ZERO network calls (and does not read the Keychain): it prints the manual
    links and the usage rules only. The tests use this.

Portal terms (Redfin, Zillow, Realtor.com ...) forbid automated access, so the portals are
manual links by default. --probe-portals does ONE robots-checked GET per portal address page
and reads og:image / JSON-LD only if robots.txt allows it and no bot wall appears.

Client photos never go into git: --out writes under that directory only (use a path below
the git-ignored out/ folder).
"""
from __future__ import annotations

import argparse
import html.parser
import json
import os
import pathlib
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

CONTACT = os.environ.get("PHOTOSOURCE_CONTACT", "brownmarkus212@gmail.com")
USER_AGENT = (f"photosource/0.1 (Jarvis real-estate walkthrough tool; internal address-to-photo-source "
              f"lookup; read-only, honours robots.txt; contact {CONTACT})")
ROBOTS_TOKEN = "photosource"
MIN_INTERVAL = 1.5          # seconds between requests to the same host
TIMEOUT = 20
SLOW_API_TIMEOUT = 90       # USGS ImageServer: first (uncached) render of an area took ~25 s
MAX_BODY = 2_000_000

CENSUS_URL = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress"
NAIP_EXPORT = "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage"
COMMONS_API = "https://commons.wikimedia.org/w/api.php"
MAPILLARY_API = "https://graph.mapillary.com/images"

BLOCK_MARKERS = ("captcha", "px-captcha", "access denied", "pardon our interruption",
                 "unusual traffic", "are you a robot", "are you a human", "verify you are human",
                 "request blocked", "bot detection")

# how a source was obtained
FETCHED, NEEDS_KEY, MANUAL, BLOCKED, SKIPPED, FAILED = (
    "fetched", "needs key", "manual link only", "blocked", "skipped", "failed")


# --------------------------------------------------------------------------- http

_last_hit: dict[str, float] = {}
_robots_cache: dict[str, "Robots | None"] = {}
NETWORK_CALLS = 0


def _throttle(host: str) -> None:
    wait = _last_hit.get(host, 0) + MIN_INTERVAL - time.monotonic()
    if wait > 0:
        time.sleep(wait)
    _last_hit[host] = time.monotonic()


def http_get(url: str, timeout: int = TIMEOUT) -> tuple[int, dict, bytes]:
    """One polite GET. Returns (status, lower-cased headers, body). status 0 = network error.
    Tests replace this function. No retries."""
    global NETWORK_CALLS
    host = urllib.parse.urlsplit(url).netloc.lower()
    _throttle(host)
    NETWORK_CALLS += 1
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "*/*"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, {k.lower(): v for k, v in r.headers.items()}, r.read(MAX_BODY)
    except urllib.error.HTTPError as e:
        try:
            body = e.read(MAX_BODY)
        except Exception:
            body = b""
        return e.code, {k.lower(): v for k, v in (e.headers or {}).items()}, body
    except Exception as e:  # URLError, timeout, ssl
        return 0, {"error": str(e)}, b""


# --------------------------------------------------------------------------- robots.txt

class Robots:
    """Minimal RFC 9309 matcher: group by user-agent, longest matching pattern wins, Allow wins ties.
    Supports * and $. (urllib.robotparser ignores wildcards, which Zillow/Realtor.com rely on.)"""

    def __init__(self, text: str, agent: str = ROBOTS_TOKEN):
        groups: list[tuple[list[str], list[tuple[bool, str]]]] = []
        agents: list[str] = []
        rules: list[tuple[bool, str]] = []
        in_rules = False
        for raw in text.splitlines():
            line = raw.split("#", 1)[0].strip()
            if ":" not in line:
                continue
            k, v = (s.strip() for s in line.split(":", 1))
            k = k.lower()
            if k == "user-agent":
                if in_rules:
                    groups.append((agents, rules))
                    agents, rules, in_rules = [], [], False
                agents.append(v.lower())
            elif k in ("allow", "disallow"):
                in_rules = True
                rules.append((k == "allow", v))
        if agents:
            groups.append((agents, rules))
        agent = agent.lower()
        specific = [r for a, r in groups if any(x != "*" and x in agent for x in a)]
        star = [r for a, r in groups if "*" in a]
        self.rules = [x for r in (specific or star) for x in r]

    @staticmethod
    def _match(pattern: str, path: str) -> int:
        if pattern == "":
            return -1
        anchored = pattern.endswith("$")
        pat = pattern[:-1] if anchored else pattern
        rx = "".join(".*" if c == "*" else re.escape(c) for c in pat)
        if re.match(rx + ("$" if anchored else ""), path):
            return len(pattern)
        return -1

    def allowed(self, path: str) -> bool:
        best_len, best_allow = -1, True
        for allow, pat in self.rules:
            n = self._match(pat, path)
            if n > best_len or (n == best_len and n >= 0 and allow):
                best_len, best_allow = n, allow
        return best_allow


# Machine APIs their operators publish for programs (robots.txt is written for page crawlers and
# on these hosts either disallows the API path or is a bot-wall error page). These are called
# directly, with the clear User-Agent and the rate limit, and each one is checked on its own terms:
#   Census geocoder (public API), Wikimedia API (mediawiki.org/wiki/API:Etiquette: UA + serial requests),
#   USGS TNM ArcGIS REST ImageServer (public service), Mapillary Graph API (token-gated).
# Everything else (portals, brokerage pages, --page URLs) goes through the strict robots check.
DOCUMENTED_APIS = (
    ("geocoding.geo.census.gov", "/geocoder/"),
    ("commons.wikimedia.org", "/w/api.php"),
    ("imagery.nationalmap.gov", "/arcgis/rest/services/"),
    ("graph.mapillary.com", "/images"),
)


def is_documented_api(url: str) -> bool:
    p = urllib.parse.urlsplit(url)
    return any(p.netloc.lower() == h and p.path.startswith(path) for h, path in DOCUMENTED_APIS)


LEGAL_NOTICE = re.compile(r"#[^\n]*scrap\w*[^\n]*(unauthori[sz]ed|prohibit|forbid|not permitted|not allowed)", re.I)


def robots_check(url: str) -> tuple[bool, str]:
    """(allowed, reason). Fetches robots.txt once per host. 404 = no rules. 401/403/5xx/network
    error = we cannot confirm permission, so do not fetch. Documented machine APIs are exempt."""
    if is_documented_api(url):
        return True, "documented public API (robots.txt is for page crawlers)"
    parts = urllib.parse.urlsplit(url)
    base = f"{parts.scheme}://{parts.netloc}"
    if base not in _robots_cache:
        st, _h, body = http_get(base + "/robots.txt")
        if st == 200:
            text = body.decode("utf-8", "replace")
            _robots_cache[base] = Robots(text)
            # a plain-English notice in robots.txt (Realtor.com has one) is a terms statement: honour it too
            if LEGAL_NOTICE.search(text):
                _robots_cache[base].notice = True
        elif 400 <= st < 500 and st not in (401, 403, 429):
            _robots_cache[base] = Robots("")      # no robots.txt (404/410): everything allowed
        else:
            _robots_cache[base] = None
            _robots_cache[base + "#status"] = st  # type: ignore[assignment]
    r = _robots_cache[base]
    if r is None:
        return False, f"robots.txt unavailable (HTTP {_robots_cache.get(base + '#status')}), not fetching"
    if getattr(r, "notice", False):
        return False, "robots.txt carries a legal notice forbidding scraping, not fetching"
    path = parts.path or "/"
    if parts.query:
        path += "?" + parts.query
    if r.allowed(path):
        return True, "robots.txt allows"
    return False, "robots.txt disallows this path"


def polite_get(url: str) -> tuple[str, int, dict, bytes, str]:
    """robots-checked GET. Returns (state, status, headers, body, note); state is
    'ok' | 'robots' | 'blocked' | 'error'."""
    ok, why = robots_check(url)
    if not ok:
        return "robots", 0, {}, b"", why
    st, h, body = http_get(url)
    if st == 0:
        return "error", 0, h, b"", h.get("error", "network error")
    low = body[:200_000].decode("utf-8", "replace").lower()
    if st in (401, 403, 429, 503) or (st != 200 and any(m in low for m in BLOCK_MARKERS)) \
            or any(m in low[:20000] for m in ("px-captcha", "pardon our interruption", "are you a robot")):
        return "blocked", st, h, body, f"HTTP {st}"
    return "ok", st, h, body, f"HTTP {st}"


# --------------------------------------------------------------------------- html -> images

class _Meta(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.meta: list[tuple[str, str]] = []
        self.ld: list[str] = []
        self._in_ld = False
        self._buf: list[str] = []

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or "") for k, v in attrs}
        if tag == "meta":
            key = (a.get("property") or a.get("name") or "").lower()
            if key and a.get("content"):
                self.meta.append((key, a["content"]))
        elif tag == "script" and a.get("type", "").lower() == "application/ld+json":
            self._in_ld, self._buf = True, []

    def handle_data(self, data):
        if self._in_ld:
            self._buf.append(data)

    def handle_endtag(self, tag):
        if tag == "script" and self._in_ld:
            self.ld.append("".join(self._buf))
            self._in_ld = False


def _walk_images(node, out: list[str]) -> None:
    if isinstance(node, dict):
        for k, v in node.items():
            if k in ("image", "photo", "thumbnailUrl", "contentUrl") or k.lower() == "images":
                _collect(v, out)
            else:
                _walk_images(v, out)
    elif isinstance(node, list):
        for v in node:
            _walk_images(v, out)


def _collect(v, out: list[str]) -> None:
    if isinstance(v, str):
        out.append(v)
    elif isinstance(v, list):
        for x in v:
            _collect(x, out)
    elif isinstance(v, dict):
        if isinstance(v.get("url"), str):
            out.append(v["url"])
        elif isinstance(v.get("contentUrl"), str):
            out.append(v["contentUrl"])
        else:
            _walk_images(v, out)


def extract_images(page_html: str, base_url: str = "") -> list[str]:
    """og:image / twitter:image meta tags and JSON-LD image fields, absolute and de-duplicated."""
    p = _Meta()
    try:
        p.feed(page_html)
    except Exception:
        pass
    found = [c for k, c in p.meta if k in ("og:image", "og:image:url", "og:image:secure_url",
                                            "twitter:image", "twitter:image:src")]
    for blob in p.ld:
        try:
            _walk_images(json.loads(blob), found)
        except ValueError:
            continue
    seen, out = set(), []
    for u in found:
        u = urllib.parse.urljoin(base_url, u.strip())
        if u.startswith(("http://", "https://")) and u not in seen:
            seen.add(u)
            out.append(u)
    return out


# --------------------------------------------------------------------------- keys

def get_key(env_name: str, keychain_service: str | None = None) -> str:
    """Environment first, then the macOS Keychain (service = env name, or `jarvis-secret`'s
    service 'jarvis' with account = env name). The value is never printed or written."""
    if os.environ.get(env_name):
        return os.environ[env_name]
    for args in (["-s", keychain_service or env_name], ["-s", "jarvis", "-a", env_name]):
        try:
            r = subprocess.run(["security", "find-generic-password", *args, "-w"],
                               capture_output=True, text=True, timeout=10)
        except (OSError, subprocess.TimeoutExpired):
            return ""
        if r.returncode == 0 and r.stdout.strip():
            return r.stdout.strip()
    return ""


# --------------------------------------------------------------------------- address

def parse_address(addr: str) -> dict:
    """'117 Ridge Rd, Rumson, NJ 07760' -> street/city/state/zip (best effort)."""
    parts = [p.strip() for p in addr.split(",") if p.strip()]
    street = parts[0] if parts else addr.strip()
    city = parts[1] if len(parts) > 2 else ""
    m = re.search(r"\b([A-Za-z]{2})\b\.?\s*(\d{5})?(?:-\d{4})?\s*$", parts[-1]) if len(parts) > 1 else None
    state = m.group(1).upper() if m else ""
    zipc = (m.group(2) or "") if m else ""
    if len(parts) == 2 and m:   # "street, NJ 07760" -> no city
        city = ""
    return {"full": addr.strip(), "street": street, "city": city, "state": state, "zip": zipc}


def q(s: str) -> str:
    return urllib.parse.quote_plus(s)


def dash(s: str) -> str:
    return re.sub(r"[^A-Za-z0-9]+", "-", s).strip("-")


# --------------------------------------------------------------------------- geocode

def geocode(addr: str) -> dict:
    """US Census one-line-address geocoder (free, no key). Returns {'lat','lon','matched'} or {'error'}."""
    url = f"{CENSUS_URL}?address={q(addr)}&benchmark=Public_AR_Current&format=json"
    ok, why = robots_check(url)
    if not ok:
        return {"error": why, "url": url}
    st, _h, body = http_get(url)
    if st != 200:
        return {"error": f"HTTP {st}", "url": url}
    try:
        m = json.loads(body)["result"]["addressMatches"]
    except (ValueError, KeyError):
        return {"error": "unparseable response", "url": url}
    if not m:
        return {"error": "no address match", "url": url}
    c = m[0]["coordinates"]
    return {"lat": float(c["y"]), "lon": float(c["x"]), "matched": m[0].get("matchedAddress", ""), "url": url}


# --------------------------------------------------------------------------- usage rules
# Every claim carries `check`: "verified <url>" (I read the sentence there), "partly verified ..."
# or "unverified". Do not upgrade a claim without reading the source.

RULE_AGENT = {
    "use": "BEST. The listing agent (or seller) sends their own MLS/photographer originals. They hold "
           "the licence from the photographer; get it in writing (email is enough) that we may make a "
           "derivative walkthrough video for the listing and that they are authorised to grant that. "
           "Fine for the agent's own walkthrough; outreach samples still need explicit OK.",
    "check": "unverified (practice; photographer copyright is the general rule, "
             "see https://www.copyright.gov/circs/circ01.pdf for the basics)",
}
RULE_LISTING_PHOTOS = (
    "Listing photos are owned by the photographer / listing broker and shared under MLS/IDX terms: "
    "only use with the listing agent's permission. Fine for that agent's own walkthrough once they "
    "OK it; NOT for outreach samples shown to other agents or for anything public without OK. ")

SOURCES_STATIC = [
    # id, name, rank, kind
    dict(id="agent", rank=1, name="Listing agent / seller sends originals (MLS or photographer files)",
         quality="Best: full-resolution originals, typically 25-60 photos, professional.",
         use=RULE_AGENT["use"], check=RULE_AGENT["check"], terms_url="",
         how=MANUAL, url="(email/text the listing agent; ask for the full-size originals + permission)"),
]


def static_sources(a: dict, geo: dict | None) -> list[dict]:
    full, street, city, state, zipc = a["full"], a["street"], a["city"], a["state"], a["zip"]
    slug = f"{dash(street)}-{dash(city)}-{state}-{zipc}".strip("-")
    lat = geo.get("lat") if geo else None
    lon = geo.get("lon") if geo else None
    ll = f"{lat:.6f},{lon:.6f}" if lat is not None else "LAT,LON"
    S = []
    S.append(dict(SOURCES_STATIC[0]))

    S.append(dict(
        id="brokerage", rank=2, name="Listing brokerage / agent website (IDX page for the address)",
        url=f"https://www.google.com/search?q={q(full + ' for sale')}",
        how=MANUAL,
        quality="Often the same full-size gallery as the MLS; 20-60 photos. Gallery images usually load as large JPGs.",
        use=RULE_LISTING_PHOTOS + "If the agent gave us the page URL, pass it with --page to read its og:image.",
        check="unverified (brokerage terms differ; the general rule is the MLS/IDX participation rules)",
        terms_url=""))

    S.append(dict(
        id="zillow", rank=5, name="Zillow",
        url=f"https://www.zillow.com/homes/{dash(street)},-{dash(city)},-{state}-{zipc}_rb/",
        how=MANUAL,
        quality="Up to ~50 photos, large; bot-walled (plain fetch gets 403/captcha).",
        use="Zillow Terms of Use prohibit automated queries/scraping and bypassing captchas, and allow copying "
            "only without automated processes and for personal use; photos belong to the photographer/listing "
            "broker. Look in Markus's signed-in browser to see what exists; do not download for reuse without "
            "the agent's permission.",
        check="partly verified: wording seen via search summary of https://www.zillow.com/z/corp/terms/ "
              "(direct fetch returned 403); robots.txt header verified https://www.zillow.com/robots.txt",
        terms_url="https://www.zillow.com/z/corp/terms/"))

    S.append(dict(
        id="redfin", rank=3, name="Redfin",
        url="https://www.redfin.com/",
        how=MANUAL,
        quality="Up to ~50 photos, large; also 3D tour / floor plan on some. No stable address URL; paste the address into the search box.",
        use="Redfin Terms: 'You may not automatedly crawl or query the Services for any purpose or by any means'; "
            "information is for personal, non-commercial use; no redistribution. Photos belong to the photographer/"
            "listing broker. Manual viewing only; reuse needs the agent's permission.",
        check="verified https://www.redfin.com/about/terms-of-use",
        terms_url="https://www.redfin.com/about/terms-of-use"))

    S.append(dict(
        id="realtor", rank=4, name="Realtor.com",
        url=f"https://www.realtor.com/realestateandhomes-search/{dash(street)}_{dash(city)}_{state}_{zipc}",
        how=MANUAL,
        quality="Up to ~50 photos, large (URL pattern is a best guess; may redirect to a city search).",
        use="Realtor.com's robots.txt states that scraping is unauthorized without express written permission from "
            "Move Sales, Inc. Photos belong to the photographer/listing broker. Manual viewing only; reuse needs the agent's permission.",
        check="verified (robots.txt header) https://www.realtor.com/robots.txt; terms page itself unverified (fetch blocked)",
        terms_url="https://www.realtor.com/terms-of-use/"))

    S.append(dict(
        id="homes", rank=6, name="Homes.com",
        url="https://www.homes.com/",
        how=MANUAL,
        quality="Large gallery on active listings; bot-walled (Akamai 'Access Denied' even on robots.txt).",
        use=RULE_LISTING_PHOTOS + "Site is bot-walled; use a signed-in browser by hand. Do not automate.",
        check="unverified (terms page returned 403 to my fetch); bot wall observed on https://www.homes.com/robots.txt",
        terms_url="https://www.homes.com/terms-of-use/"))

    S.append(dict(
        id="trulia", rank=7, name="Trulia",
        url="https://www.trulia.com/",
        how=MANUAL,
        quality="Same listing feed as Zillow Group; ~50 photos. No stable address URL.",
        use=RULE_LISTING_PHOTOS + "Zillow Group site; assume the same no-automation rule as Zillow (unverified for Trulia).",
        check="unverified (terms page returned 403 to my fetch); robots.txt exists https://www.trulia.com/robots.txt",
        terms_url="https://www.trulia.com/terms-of-use"))

    S.append(dict(
        id="mls-monmouth", rank=8, name="Monmouth-Ocean MLS (MOREMLS) - the MLS for Monmouth/Ocean counties",
        url="https://monmouthoceanrealtors.com/",
        how=MANUAL,
        quality="Source of truth for the listing photos, but access is for licensed members; only the agent can pull originals.",
        use=RULE_LISTING_PHOTOS + "MLS access is members-only: ask the listing agent; do not try to get in.",
        check="partly verified: MOREMLS = Monmouth-Ocean MLS owned by Monmouth Ocean Regional REALTORS (web search result, "
              "https://monmouthoceanrealtors.com/); public consumer search URL and its terms not verified. NB moremls.com "
              "is a DIFFERENT, Missouri MLS - do not use it.",
        terms_url="https://monmouthoceanrealtors.com/"))

    S.append(dict(
        id="mls-gsmls", rank=9, name="Garden State MLS (GSMLS) public site (northern NJ; Monmouth is normally NOT covered)",
        url="https://www2.gsmls.com/publicsite/",
        how=MANUAL,
        quality="Public search with gallery for listings in GSMLS counties (Bergen, Essex, Hudson, Morris, Middlesex, ...). Probably nothing for Rumson.",
        use=RULE_LISTING_PHOTOS + "https://www.mlsnj.com/robots.txt is 'Disallow: /' for all bots (verified by fetch). Manual only.",
        check="partly verified: coverage from web search of https://www.gsmls.com/; robots on mlsnj.com verified by fetch; terms unverified",
        terms_url="https://www.gsmls.com/"))

    S.append(dict(
        id="google-sv", rank=10, name="Google Street View Static API (keyed)",
        url=f"https://maps.googleapis.com/maps/api/streetview?size=640x640&location={ll}&source=outdoor&key=YOUR_GOOGLE_MAPS_KEY",
        how=NEEDS_KEY, key_env="GOOGLE_MAPS_API_KEY",
        key_help="Create a key at https://console.cloud.google.com/google/maps-apis (needs a billing-enabled project; "
                 "free monthly cap 10,000 requests per SKU, then $7.00 per 1,000 for Street View Static). "
                 "This script never calls Google, key or not.",
        quality="640x640 max per request, current exterior street-level; can be old or blocked by trees; one angle per call.",
        use="Google imagery: ToS forbids saving/reusing outside Google's APIs. Maps Platform ToS 3.2.3: no scraping/storing/"
            "rehosting of Google Maps Content (incl. bulk Street View images) outside the Services, and no caching beyond "
            "what the service terms allow. Showing it live via Google's API inside an app is allowed; baking it into a "
            "video we deliver is not safe: do not use.",
        check="partly verified: free cap + price https://developers.google.com/maps/billing-and-pricing/pricing ; "
              "clause 3.2.3 text via search summary of https://cloud.google.com/maps-platform/terms (direct fetch truncated)",
        terms_url="https://cloud.google.com/maps-platform/terms"))

    S.append(dict(
        id="google-sat", rank=11, name="Google Maps Static API satellite (keyed)",
        url=f"https://maps.googleapis.com/maps/api/staticmap?center={ll}&zoom=20&size=640x640&maptype=satellite&key=YOUR_GOOGLE_MAPS_KEY",
        how=NEEDS_KEY, key_env="GOOGLE_MAPS_API_KEY",
        key_help="Same key as Street View. Free cap 10,000 per month, then $2.00 per 1,000 for Maps Static. Never called by this script.",
        quality="640x640 (scale=2 gives 1280), recent aerial, good for a drone-like establishing shot.",
        use="Google imagery: ToS forbids saving/reusing outside Google's APIs (no scraping/storing/rehosting, no derived "
            "content). Do not put it in a delivered video; use NAIP instead.",
        check="partly verified: https://developers.google.com/maps/billing-and-pricing/pricing and "
              "https://www.google.com/intl/en_us/help/terms_maps/ ('mass download', 'redistribute') ; clause 3.2.3 via search summary",
        terms_url="https://cloud.google.com/maps-platform/terms"))

    S.append(dict(
        id="mapillary", rank=12, name="Mapillary street-level imagery (free key)",
        url="https://graph.mapillary.com/images?fields=id,thumb_2048_url,captured_at&bbox=LON-0.0005,LAT-0.0005,LON+0.0005,LAT+0.0005&access_token=YOUR_MAPILLARY_TOKEN",
        how=NEEDS_KEY, key_env="MAPILLARY_TOKEN",
        key_help="Register an app at https://www.mapillary.com/dashboard/developers and copy its client token "
                 "(docs: https://www.mapillary.com/developer/api-documentation). Free-ness unverified: docs state no price.",
        quality="Crowd-sourced dashcam/phone frames up to 2048 px; 0 to a few dozen near a house; hit and miss, often blurry.",
        use="User images are CC BY-SA (share-alike, attribution to the contributor) unless marked otherwise: usable "
            "commercially with attribution, but ShareAlike may attach to derivative works; get advice before putting into a "
            "client video. Not a listing-quality photo.",
        check="verified https://www.mapillary.com/terms (CC BY-SA); API limits verified https://www.mapillary.com/developer/api-documentation; free key unverified",
        terms_url="https://www.mapillary.com/terms"))

    S.append(dict(
        id="naip", rank=13, name="USGS NAIP aerial (The National Map ImageServer, no key)",
        url="(built from the geocoded point; see image URLs)",
        how=FETCHED if geo and "lat" in geo else SKIPPED,
        quality="Aerial/orthophoto, ~0.6 m per pixel (a house is ~15-25 px wide): fine for an establishing/lot-context shot, not a facade. Latest NJ flight, check the date. The Census point is interpolated along the street, so frames centre on the road: use the wider frame and eyeball the roof.",
        use="Public domain: USGS-authored/produced data and information are in the U.S. public domain; credit "
            "'U.S. Geological Survey' is requested. NAIP is flown for USDA and released public domain (the TNM service "
            "description says so for download; not stated on the USGS copyright page).",
        check="partly verified: public domain https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits ; "
              "service description https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer ; "
              "NAIP-specific public-domain wording unverified",
        terms_url="https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits"))

    S.append(dict(
        id="earthexplorer", rank=14, name="USGS EarthExplorer (NAIP/historic aerials)",
        url="https://earthexplorer.usgs.gov/",
        how=MANUAL,
        quality="Same NAIP plus historical aerial photography; full-size downloads need a free USGS login.",
        use="USGS imagery is public domain (see NAIP). Downloads need a login, and this tool never logs in: Markus does it by hand if wanted.",
        check="partly verified: public domain https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits ; login requirement unverified",
        terms_url="https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits"))

    S.append(dict(
        id="esri-osm", rank=15, name="Esri World Imagery / OpenStreetMap (map context only)",
        url=f"https://www.openstreetmap.org/?mlat={lat if lat is not None else 'LAT'}&mlon={lon if lon is not None else 'LON'}#map=19/{lat if lat is not None else 'LAT'}/{lon if lon is not None else 'LON'}",
        how=MANUAL,
        quality="OSM is a vector map (no photos). Esri World Imagery is aerial, recent, up to ~0.3 m in cities.",
        use="OSM data is ODbL (attribution '© OpenStreetMap contributors'); OSM's tile server forbids bulk download/offline "
            "prefetch and needs a real User-Agent. Esri World Imagery is NOT public domain (Esri terms/attribution apply) - view only; do not save into deliverables.",
        check="OSM tile policy verified https://operations.osmfoundation.org/policies/tiles/ ; Esri terms unverified (page fetched had no imagery terms)",
        terms_url="https://operations.osmfoundation.org/policies/tiles/"))

    S.append(dict(
        id="commons", rank=16, name="Wikimedia Commons geosearch (free, no key)",
        url=(f"{COMMONS_API}?action=query&list=geosearch&gscoord={lat:.6f}|{lon:.6f}&gsradius=1000&gsnamespace=6&gslimit=20&format=json"
             if lat is not None else f"{COMMONS_API}?action=query&list=geosearch&gscoord=LAT|LON&gsradius=1000&gsnamespace=6&gslimit=20&format=json"),
        how=FETCHED if geo and "lat" in geo else SKIPPED,
        quality="Usually 0 files near a private house; useful for landmarks, parks, historic houses, streets. Files up to full size.",
        use="Every file is free-licensed or public domain (no NC/ND), but each file has its own licence and attribution "
            "duty: 'it is the responsibility of reusers to ensure that the use of the media is according to the license'. "
            "Read the file page; credit as it says. Rare to hit the actual house.",
        check="verified https://commons.wikimedia.org/wiki/Commons:Licensing",
        terms_url="https://commons.wikimedia.org/wiki/Commons:Licensing"))

    S.append(dict(
        id="county-tax", rank=17, name="Monmouth County Tax Board (OPRS: MOD-IV, tax maps, sales, assessment)",
        url="https://oprs.co.monmouth.nj.us/oprs/taxboard/TaxMap.aspx",
        how=MANUAL,
        quality="No exterior photos by default; gives lot size, year built, sq ft, bedrooms: facts for the script/caption, and a tax-map outline of the lot.",
        use="Public records (NJ MOD-IV assessment data). Facts are not copyrightable but check the site's terms before bulk "
            "export; fine to read for the agent's job. Does not supply photos.",
        check="partly verified: portal exists (web search result, https://oprs.co.monmouth.nj.us/oprs/taxboard/TaxMap.aspx); terms and photo availability unverified",
        terms_url="https://oprs.co.monmouth.nj.us/oprs/taxboard/TaxMap.aspx"))

    S.append(dict(
        id="county-gis", rank=18, name="Monmouth County Property Viewer (ArcGIS parcels + MOD-IV)",
        url="https://data-monmouthnj.hub.arcgis.com/datasets/monmouth-county-nj-property-viewer",
        how=MANUAL,
        quality="Parcel outline, owner/assessment facts, aerial basemap. No building photos.",
        use="County open-data hub; parcel/MOD-IV data. Licence text on the dataset page not read; unverified. Facts only.",
        check="partly verified: exists (web search result); licence unverified",
        terms_url="https://data-monmouthnj.hub.arcgis.com/datasets/monmouth-county-nj-property-viewer"))

    S.append(dict(
        id="muni-assessor", rank=19, name="Borough of Rumson - Assessor / construction office (property card, permits, sketches)",
        url="https://www.rumsonnj.gov/assessor",
        how=MANUAL,
        quality="Property record cards often include a sketch/footprint and sometimes a street photo; building-permit files may hold plans/floor-plan sketches (request required).",
        use="Public record: viewing is fine; copies of permit plans may be copyrighted by the architect and need an OPRA request "
            "(NJ Open Public Records Act). Use as a reference for room layout, not as imagery. Rumson-specific availability unverified.",
        check="partly verified: assessor office page exists (web search result https://www.rumsonnj.gov/assessor); photo/permit availability and OPRA wording unverified",
        terms_url="https://www.rumsonnj.gov/assessor"))

    S.append(dict(
        id="web-image-search", rank=20, name="Generic web image search (manual: Google / Bing Images)",
        url=f"https://www.google.com/search?tbm=isch&q={q(full)}",
        how=MANUAL,
        quality="Finds the pages that host photos (brokerage, old listings, news). Thumbnails only; results are not licensed.",
        use="Search results are NOT licensed for reuse. Use it only to find the originating page, then get permission from its owner "
            "(usually the listing agent/broker). Do not scrape the results page (Google forbids it).",
        check="unverified (general copyright rule); Bing alternative: https://www.bing.com/images/search?q=" + q(full),
        terms_url=""))

    S.append(dict(
        id="maps-link", rank=21, name="Google Maps / Street View in a browser (look only)",
        url=f"https://www.google.com/maps/search/?api=1&query={q(full)}",
        how=MANUAL,
        quality="Lets Markus eyeball the street view and the roof to judge what a walkthrough could show.",
        use="Look only. Google imagery: ToS forbids saving/reusing outside Google's APIs (no screenshots into deliverables).",
        check="partly verified: https://www.google.com/intl/en_us/help/terms_maps/ ; Maps URLs format unverified",
        terms_url="https://www.google.com/intl/en_us/help/terms_maps/"))
    return S


# --------------------------------------------------------------------------- live lookups

def naip_urls(lat: float, lon: float) -> dict:
    """exportImage URLs (image bytes straight back with f=image): a lot-level and a wider-context frame.
    Boxes are in EPSG:4326 degrees, scaled for the latitude so the pixels are square."""
    import math
    out = {}
    for label, half_m, px in (("lot ~120 m", 60, 1024), ("context ~400 m", 200, 1024)):
        dlat = half_m / 111_320
        dlon = half_m / (111_320 * math.cos(math.radians(lat)))
        bbox = f"{lon - dlon:.6f},{lat - dlat:.6f},{lon + dlon:.6f},{lat + dlat:.6f}"
        out[label] = (f"{NAIP_EXPORT}?bbox={bbox}&bboxSR=4326&imageSR=4326&size={px},{px}"
                      f"&format=jpg&interpolation=RSP_BilinearInterpolation&f=image")
    return out


def run_naip(src: dict, geo: dict) -> None:
    urls = naip_urls(geo["lat"], geo["lon"])
    src["url"] = list(urls.values())[0]
    src["images"] = [{"url": u, "label": k, "licence": "public domain (USGS/USDA NAIP)", "credit": "U.S. Geological Survey"}
                     for k, u in urls.items()]
    # one cheap check that the service answers (f=json creates a small server-side file, no image bytes)
    check = urls["lot ~120 m"].replace("&f=image", "&f=json")
    ok, why = robots_check(check)
    if not ok:
        src["how"], src["status"] = MANUAL, f"URLs built but not tested: {why}"
        return
    st, _h, body = http_get(check, timeout=SLOW_API_TIMEOUT)   # cold NAIP renders took ~25 s
    if st == 200 and b'"href"' in body:
        src["how"], src["status"] = FETCHED, "service answered; image URLs are live (f=image returns the JPEG)"
    elif st == 200:
        src["how"], src["status"] = FAILED, "HTTP 200 but no image href: " + body[:120].decode("utf-8", "replace")
    else:
        src["how"], src["status"] = FAILED, f"HTTP {st}" + (f" ({_h.get('error')})" if st == 0 else "")


def run_commons(src: dict, geo: dict) -> None:
    ok, why = robots_check(src["url"])
    if not ok:
        src["how"], src["status"] = MANUAL, why
        return
    st, _h, body = http_get(src["url"])
    if st != 200:
        src["how"], src["status"] = FAILED, f"HTTP {st}"
        return
    try:
        hits = json.loads(body)["query"]["geosearch"]
    except (ValueError, KeyError):
        src["how"], src["status"] = FAILED, "unparseable response"
        return
    src["how"] = FETCHED
    src["images"] = [{"url": "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(h["title"].replace(" ", "_"), safe=":/"),
                      "label": f'{h["title"]} ({round(h.get("dist", 0))} m away; page URL, licence on that page)',
                      "licence": "per file: see file page"} for h in hits]
    src["status"] = f"{len(hits)} file(s) within 1 km" if hits else \
        "0 files within 1 km (normal for a private house; try gsradius up to 10000)"


def run_mapillary(src: dict, geo: dict, offline: bool) -> None:
    key = "" if offline else get_key("MAPILLARY_TOKEN")
    if not key:
        src["status"] = ("not checked offline; " if offline else "") + \
            "skipped: set MAPILLARY_TOKEN (env or Keychain service MAPILLARY_TOKEN). " + src["key_help"]
        return
    d = 0.0005
    bbox = f'{geo["lon"] - d:.6f},{geo["lat"] - d:.6f},{geo["lon"] + d:.6f},{geo["lat"] + d:.6f}'
    url = f"{MAPILLARY_API}?fields=id,thumb_2048_url,captured_at&limit=20&bbox={bbox}"
    ok, why = robots_check(url)
    if not ok:
        src["status"] = f"skipped: {why}"
        return
    st, _h, body = http_get(url + "&access_token=" + urllib.parse.quote(key))
    src["url"] = url + "&access_token=YOUR_MAPILLARY_TOKEN"     # never keep the key
    if st != 200:
        src["how"], src["status"] = FAILED, f"HTTP {st}"
        return
    try:
        data = json.loads(body).get("data", [])
    except ValueError:
        src["how"], src["status"] = FAILED, "unparseable response"
        return
    src["how"] = FETCHED
    src["images"] = [{"url": i["thumb_2048_url"], "label": f'frame {i["id"]}, captured_at {i.get("captured_at")}',
                      "licence": "CC BY-SA (credit the Mapillary contributor)"} for i in data if i.get("thumb_2048_url")]
    src["status"] = f"{len(src['images'])} frame(s) within ~50 m"


PORTAL_PROBES = {"zillow": True, "realtor": True}   # portals that have a guessable address URL


def probe_page(src: dict, url: str, label: str = "") -> None:
    """Robots-checked single GET of a page; fills src['images'] from og:image / JSON-LD."""
    state, st, _h, body, note = polite_get(url)
    if state == "robots":
        src["how"], src["status"] = MANUAL, f"{note}: use Markus's signed-in Chrome, manual link"
    elif state == "blocked":
        src["how"], src["status"] = BLOCKED, f"blocked ({note}): use Markus's signed-in Chrome, manual link"
    elif state == "error":
        src["how"], src["status"] = FAILED, note
    else:
        imgs = extract_images(body.decode("utf-8", "replace"), url)
        if imgs:
            src["how"], src["status"] = FETCHED, f"{note}: {len(imgs)} og:image/JSON-LD image URL(s)"
            src["images"] = [{"url": u, "label": label or "page image", "licence": "see use rule"} for u in imgs]
        else:
            src["how"], src["status"] = MANUAL, f"{note}: page loaded but no og:image/JSON-LD image (listing not found or JS-rendered): manual link"


def run_live(addr: dict, args, sources: list[dict], geo: dict) -> None:
    by = {s["id"]: s for s in sources}
    if "lat" in geo:
        run_naip(by["naip"], geo)
        run_commons(by["commons"], geo)
        run_mapillary(by["mapillary"], geo, offline=False)
    else:
        for i in ("naip", "commons", "mapillary"):
            by[i]["status"] = f"skipped: no coordinates ({geo.get('error')})"
            by[i]["how"] = SKIPPED if i != "mapillary" else NEEDS_KEY
    for i in ("google-sv", "google-sat"):
        k = bool(get_key("GOOGLE_MAPS_API_KEY"))
        by[i]["status"] = ("key found, but this script never calls Google (billing). URL pattern only."
                           if k else "skipped: no GOOGLE_MAPS_API_KEY. " + by[i]["key_help"])
    if args.probe_portals:
        for i in PORTAL_PROBES:
            probe_page(by[i], by[i]["url"], by[i]["name"])
    else:
        for i in ("zillow", "redfin", "realtor", "homes", "trulia"):
            by[i]["status"] = "manual only (portal terms forbid automation; --probe-portals tries one robots-checked fetch)"
    for n, page in enumerate(args.page or []):
        s = dict(id=f"page-{n + 1}", rank=2, name=f"Page given by user: {page}", url=page, how=MANUAL,
                 quality="Whatever the page's og:image / JSON-LD exposes (usually 1 hero image, sometimes the gallery).",
                 use=RULE_LISTING_PHOTOS, check="unverified (depends on the site)", terms_url="")
        probe_page(s, page, "page image")
        sources.append(s)
    for i in ("brokerage", "mls-monmouth", "mls-gsmls", "county-tax", "county-gis", "muni-assessor",
              "web-image-search", "maps-link", "earthexplorer", "esri-osm", "agent"):
        by[i].setdefault("status", "no automated access attempted")


def run_offline(sources: list[dict], geo_note: str) -> None:
    for s in sources:
        if s["how"] == NEEDS_KEY:
            s["status"] = f"offline: not checked. Would need {s['key_env']}. {s['key_help']}"
        elif s["how"] in (FETCHED, SKIPPED):
            s["how"] = MANUAL
            s["status"] = f"offline: nothing fetched ({geo_note}); URL pattern only"
        else:
            s["status"] = "no automated access attempted"


# --------------------------------------------------------------------------- output

def build(addr_text: str, offline: bool, args) -> dict:
    a = parse_address(addr_text)
    geo: dict | None = None
    if not offline:
        geo = geocode(a["full"])
    sources = static_sources(a, geo if geo and "lat" in geo else None)
    if offline:
        run_offline(sources, "geocoder not called, so no coordinates")
    else:
        run_live(a, args, sources, geo or {})
    sources.sort(key=lambda s: (s["rank"], s["id"]))
    for s in sources:
        s.setdefault("images", [])
        s.setdefault("status", "")
    return {"address": a, "offline": offline, "geocode": geo, "user_agent": USER_AGENT,
            "network_calls": NETWORK_CALLS, "sources": sources}


def render(res: dict) -> str:
    L = []
    a, g = res["address"], res["geocode"]
    L.append(f"Photo sources for: {a['full']}")
    if res["offline"]:
        L.append("OFFLINE: no network calls made; manual links and usage rules only.")
    elif g and "lat" in g:
        L.append(f"Geocoded (US Census): {g['lat']:.6f}, {g['lon']:.6f}  matched '{g['matched']}'")
    else:
        L.append(f"Geocode failed: {g and g.get('error')}")
    L.append("")
    w = [3, 62, 17, 0]
    L.append(f"{'#':<{w[0]}} {'source':<{w[1]}} {'how obtained':<{w[2]}} images")
    L.append("-" * 90)
    for s in res["sources"]:
        L.append(f"{s['rank']:<{w[0]}} {s['name'][:w[1] - 1]:<{w[1]}} {s['how']:<{w[2]}} {len(s['images']) or '-'}")
    L.append("")
    for s in res["sources"]:
        L.append(f"[{s['rank']}] {s['name']}")
        L.append(f"    how:     {s['how']}" + (f"  ({s['status']})" if s.get("status") and s["status"] != s["how"] else ""))
        L.append(f"    url:     {s['url']}")
        L.append(f"    quality: {s['quality']}")
        L.append(f"    ALLOWED: {s['use']}")
        L.append(f"    claim:   {s['check']}")
        if s.get("key_env"):
            L.append(f"    key:     {s['key_env']}  - {s['key_help']}")
        for im in s["images"][:12]:
            L.append(f"    image:   {im['url']}   [{im.get('label', '')}; {im.get('licence', '')}]")
        if len(s["images"]) > 12:
            L.append(f"    ... {len(s['images']) - 12} more in --json")
        L.append("")
    L.append(f"network calls this run: {res['network_calls']}")
    return "\n".join(L)


def download_images(res: dict, out: pathlib.Path) -> list[str]:
    """Only public-domain NAIP images, only with --download. Client photos are never fetched."""
    got = []
    for s in res["sources"]:
        if s["id"] != "naip" or s["how"] != FETCHED:
            continue
        for n, im in enumerate(s["images"]):
            ok, _ = robots_check(im["url"])
            if not ok:
                continue
            st, h, body = http_get(im["url"], timeout=SLOW_API_TIMEOUT)
            if st == 200 and body[:2] == b"\xff\xd8":
                p = out / f"naip-{n + 1}.jpg"
                p.write_bytes(body)
                got.append(str(p))
    return got


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("address")
    ap.add_argument("--json", action="store_true", help="print JSON instead of the table")
    ap.add_argument("--offline", action="store_true", help="zero network calls; manual links and rules only")
    ap.add_argument("--out", help="directory for sources.json (and --download files); keep it under the git-ignored out/")
    ap.add_argument("--probe-portals", action="store_true",
                    help="one robots-checked GET each of the Zillow / Realtor.com address pages, og:image only")
    ap.add_argument("--page", action="append", help="a listing/brokerage page URL to read og:image/JSON-LD from (repeatable)")
    ap.add_argument("--download", action="store_true", help="with --out: save the public-domain NAIP JPEGs")
    args = ap.parse_args(argv)

    res = build(args.address, args.offline, args)
    if args.out:
        out = pathlib.Path(args.out)
        out.mkdir(parents=True, exist_ok=True)
        if args.download and not args.offline:
            res["downloaded"] = download_images(res, out)
            res["network_calls"] = NETWORK_CALLS
        (out / "sources.json").write_text(json.dumps(res, indent=2) + "\n")
    print(json.dumps(res, indent=2) if args.json else render(res))
    return 0


if __name__ == "__main__":
    sys.exit(main())
