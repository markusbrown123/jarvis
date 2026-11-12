#!/usr/bin/env python3
"""Search the Internet Archive's full text for a phrase, by period, and list the dated hits.

    python3 tools/etym_search.py "brain rot" --from 1855 --to 2006 --out scripts/<slug>/search/hits.json
    python3 tools/etym_search.py --show scripts/<slug>/search/hits.json --before 1925

Uses the archive.org full-text search (no key). The search treats hyphen and space alike, and the
`year` it reports is the catalogue year of the scan, which is sometimes wrong (a 1926 magazine
catalogued as 1892), so every find still has to be opened and read in context before it is quoted.
Python's own SSL store fails on this machine, so requests go through curl.
"""
import argparse, json, subprocess, urllib.parse

BANDS = [(1855, 1899), (1900, 1929), (1930, 1949), (1950, 1969), (1970, 2006)]


def search(query, page=1, n=50):
    u = ("https://archive.org/services/search/beta/page_production/?service_backend=fts&user_query="
         + urllib.parse.quote(query) + f"&hits_per_page={n}&page={page}")
    out = subprocess.run(["curl", "-sL", "-m", "90", "-A", "Mozilla/5.0", u], capture_output=True, text=True).stdout
    return json.loads(out)["response"]["body"]["hits"]


def collect(phrase, lo, hi, max_pages=6):
    found = {}
    for a, b in BANDS:
        a, b = max(a, lo), min(b, hi)
        if a > b:
            continue
        q, p = f'"{phrase}" AND year:[{a} TO {b}]', 1
        while True:
            h = search(q, p)
            for x in h["hits"]:
                f = x["fields"]
                found[(f["identifier"], f.get("page_num"))] = {
                    "id": f["identifier"], "page": f.get("page_num"), "year": f.get("year"),
                    "title": f.get("title"), "snip": x.get("highlight", {}).get("text", [])}
            print(f"{q}: {h['total']} total, page {p}")
            if p * 50 >= h["total"] or p >= max_pages:
                break
            p += 1
    return list(found.values())


def show(path, before):
    rows = sorted((x for x in json.load(open(path)) if x["year"] and x["year"] < before), key=lambda x: x["year"])
    for x in rows:
        print(x["year"], "|", (x["title"] or "")[:50], "|", x["id"], "|", " ".join(x["snip"])[:200].replace("\n", " "))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("phrase", nargs="?")
    ap.add_argument("--from", dest="lo", type=int, default=1855)
    ap.add_argument("--to", dest="hi", type=int, default=2006)
    ap.add_argument("--out")
    ap.add_argument("--show")
    ap.add_argument("--before", type=int, default=2100)
    a = ap.parse_args()
    if a.show:
        show(a.show, a.before)
    else:
        hits = collect(a.phrase, a.lo, a.hi)
        if a.out:
            json.dump(hits, open(a.out, "w"), indent=1)
        print(len(hits), "distinct pages")
