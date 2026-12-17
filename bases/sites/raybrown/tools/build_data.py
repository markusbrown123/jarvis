"""Split catalog.json into the small JSON files the site loads.

Usage: python3 build_data.py catalog.json ../public/data

Writes:
  site.json                       sections, artists (cover + gallery list), home feed, latest news, office details
  artists/<section>__<path>.json  one artist: every gallery and featured project with all its items
  news/<n>.json                   news in pages of 60, newest first; news/index.json lists the pages
Items are kept short: i=asset id, r=aspect ratio (w/h), v=1 for video, x=file extension when not jpg,
c=caption, h=link. The page builds the Lookbooks URLs from the id: sm_/md_/lg_/gxxl_ for stills,
lgclip_ (preview loop), fullhd_ then hd_ for video.
"""
import json, os, re, sys, shutil
CAT, OUT = sys.argv[1], sys.argv[2]
A = "https://assets.lookbookspro.com/ray-brown-productions/"
d = json.load(open(CAT))

def item(it, keep_href=False):
    o = {"i": it["id"], "r": it["ar"]}
    if it["type"] == "video": o["v"] = 1
    m = re.search(r'/lg_' + re.escape(it["id"]) + r'\.(\w+)$', it["img"] or "")
    if m and m.group(1) != "jpg": o["x"] = m.group(1)
    if not m and it["img"]: o["u"] = it["img"]           # odd filename: keep it whole
    cap = (it.get("cap") or "").strip(" -·")
    if cap: o["c"] = cap
    if keep_href and it.get("href"): o["h"] = it["href"].rstrip('/')
    return o

def coll(g):
    its = [item(x) for x in g["items"]]
    return {"slug": g["slug"], "name": g["name"], "n": len(its),
            "cover": its[0] if its else None, "items": its}

for sub in ("artists", "news"):
    shutil.rmtree(os.path.join(OUT, sub), ignore_errors=True)
    os.makedirs(os.path.join(OUT, sub))

site = {"sections": [], "home": [item(x, True) for x in d["home"]]}
total = {"artists": 0, "images": 0, "videos": 0}
seen_people = set()
for s in d["sections"]:
    sec = {"slug": s["slug"], "name": s["name"], "artists": []}
    for a in s["artists"]:
        gals = [coll(g) for g in a["galleries"] if g["items"]]
        projs = [coll(p) for p in a["projects"] if p["items"]]
        if not gals and not projs: continue
        key = s["slug"] + "__" + a["path"].replace("/", "__")
        json.dump({"section": s["slug"], "path": a["path"], "name": a["name"], "division": a["division"],
                   "galleries": gals, "projects": projs},
                  open(os.path.join(OUT, "artists", key + ".json"), "w"), separators=(",", ":"))
        cover = item(a["cover"]) if a.get("cover") else (gals or projs)[0]["cover"]
        # a few stills for the hover preview and the home reel
        stills = [x for g in gals for x in g["items"] if not x.get("v")][:6]
        sec["artists"].append({"key": key, "path": a["path"], "name": a["name"].replace(" : ", ", "),
                               "division": a["division"], "cover": cover, "stills": stills,
                               "galleries": [{"slug": g["slug"], "name": g["name"], "n": g["n"]} for g in gals],
                               "projects": [{"slug": p["slug"], "name": p["name"], "n": p["n"], "cover": p["cover"]} for p in projs]})
        if a["name"] not in seen_people: seen_people.add(a["name"]); total["artists"] += 1
        for g in gals + projs:
            for x in g["items"]:
                total["videos" if x.get("v") else "images"] += 1
    site["sections"].append(sec)

news = []
for n in d["news"]:
    media = []
    for m in n["media"]:
        o = {}
        if m.get("img"): o["img"] = m["img"]
        if m.get("video"): o["video"] = m["video"]
        if o: media.append(o)
    news.append({"slug": n["slug"], "title": n["title"], "artist": n["artist"],
                 "href": ("/" + n["artist_href"].strip("/")) if n.get("artist_href") else None,
                 "date": n["date"], "body": n["body"], "media": media})
PAGE = 60
pages = [news[i:i + PAGE] for i in range(0, len(news), PAGE)]
for i, p in enumerate(pages):
    json.dump(p, open(os.path.join(OUT, "news", f"{i}.json"), "w"), separators=(",", ":"))
json.dump({"pages": len(pages), "count": len(news),
           "slugs": {n["slug"]: i // PAGE for i, n in enumerate(news)}},
          open(os.path.join(OUT, "news", "index.json"), "w"), separators=(",", ":"))
site["latest"] = news[:12]
site["totals"] = total
site["company"] = {
    "about": [
        "Ray Brown Represents is a renowned international agency representing a diverse group of creatives who provide progressive and award-winning visual solutions. Together with our artists, we create unique inclusive content for the world's leading brands. As a full service production company, we offer a fully-integrated approach incorporating photography, film, animation, social media, and digital entertainment.",
        "Founded in 1994, Ray Brown Represents continues to be driven by creative excellence. We are committed to both elevating emerging talent and accelerating growth for our established artists. With headquarters in New York City and offices in London, our roster of over 60 artists work in a range of creative disciplines: from photographers, directors, and CGI artists to creative directors, hair & makeup artists and stylists.",
        "Our family has evolved to include London's Fresh Film, a BAFTA winning, female-led film production studio. This partnership allows us to expand our capabilities and create streamlined 360 solutions tailored for any and every form of production."],
    "offices": [
        {"city": "New York", "lines": ["117 Ridge Road", "Rumson NJ 07760"], "phone": "212 243 5057", "tel": "+12122435057"},
        {"city": "London", "lines": ["1st Floor", "50 Great Portland Street", "London W1W 7ND"], "phone": "+44 (0)20 3879 0234", "tel": "+442038790234"}],
    "contacts": [
        {"office": "New York", "team": "Photography & Film", "people": [
            {"name": "Ray Brown", "email": "ray@raybrownpro.com", "phone": "732-904-6274"},
            {"name": "Charlie Holtz", "email": "charlie@raybrownpro.com", "phone": "917-686-9959"},
            {"name": "Patrick O'Brien", "email": "patrick@raybrownpro.com", "phone": "781-738-3427"},
            {"name": "Joanna Novelli", "email": "joanna@raybrownpro.com"}]},
        {"office": "New York", "team": "Styling & Beauty", "people": [
            {"name": "Shannon Pincham", "email": "shannon@raybrownpro.com", "phone": "646-361-2433"}]},
        {"office": "New York", "team": "Production", "people": [
            {"name": "Erica Tashiro Gosnell", "email": "erica@raybrownpro.com", "phone": "201-321-9314"},
            {"name": "Camille Fernandez", "email": "camille@raybrownpro.com", "phone": "201-565-6615"}]},
        {"office": "London", "team": "Photography & Film", "people": [
            {"name": "Ray Brown", "email": "ray@raybrownpro.com"},
            {"name": "Helen Morrison", "email": "helen@raybrownpro.com"},
            {"name": "Joanna Novelli", "email": "joanna@raybrownpro.com"}]}],
    "london_fax": "+44 (0)20 7580 6690",
    "instagram": "https://instagram.com/raybrownpro",
    "freshfilm": "https://freshfilmprod.com/",
}
json.dump(site, open(os.path.join(OUT, "site.json"), "w"), separators=(",", ":"))
print("artists", total["artists"], "images", total["images"], "videos", total["videos"], "news", len(news))
