"""Copy the agency's pictures and films off Lookbooks into a folder you own.

Usage:
  python3 tools/mirror.py public/data public/media            # stills: lg_ and gxxl_ (about 15 GB)
  python3 tools/mirror.py public/data public/media --small    # lg_ only (about 2 GB): enough to browse
  python3 tools/mirror.py public/data public/media --films    # also the preview loops and full films (tens of GB)

It reads the site's data files, so it fetches exactly what the site shows. It can be stopped and run
again: files already there are skipped. When it's done, add
  <meta name="rb-media" content="/media/">
to public/index.html (or the address of wherever you upload the folder, such as a CDN bucket).
"""
import json, os, sys, glob, urllib.request, concurrent.futures as cf
A = "https://assets.lookbookspro.com/ray-brown-productions/"
data, out = sys.argv[1], sys.argv[2]
small, films = "--small" in sys.argv, "--films" in sys.argv
os.makedirs(out, exist_ok=True)
want = set()
def add_item(it):
    if it.get("u"): want.add(it["u"].replace(A, "")); return
    ext = it.get("x", "jpg")
    for s in (["lg"] if small else ["lg", "gxxl"]): want.add(f"{s}_{it['i']}.{ext}")
    if it.get("v") and films:
        want.update([f"lgclip_{it['i']}.mp4", f"fullhd_{it['i']}.mp4", f"hd_{it['i']}.mp4"])
site = json.load(open(os.path.join(data, "site.json")))
for it in site["home"]: add_item(it)
for f in glob.glob(os.path.join(data, "artists", "*.json")):
    a = json.load(open(f))
    for g in a["galleries"] + a["projects"]:
        for it in g["items"]: add_item(it)
for f in glob.glob(os.path.join(data, "news", "[0-9]*.json")):
    for n in json.load(open(f)):
        for m in n["media"]:
            if m.get("img"):
                name = m["img"].replace(A, ""); want.add(name)
                if not small: want.add(name.replace("lg_", "gxxl_", 1))
            if m.get("video") and films: want.add(m["video"].replace(A, ""))
todo = sorted(w for w in want if not os.path.exists(os.path.join(out, w)))
print(f"{len(want)} files wanted, {len(todo)} to fetch")
def get(name):
    try:
        with urllib.request.urlopen(urllib.request.Request(A + name, headers={"User-Agent": "rb-mirror"}), timeout=120) as r:
            tmp = os.path.join(out, name + ".part")
            with open(tmp, "wb") as fh:
                while chunk := r.read(1 << 16): fh.write(chunk)
            os.replace(tmp, os.path.join(out, name)); return None
    except Exception as e:  # missing variants (e.g. no fullhd_ for older films) are expected
        return f"{name}: {e}"
fails = 0
with cf.ThreadPoolExecutor(8) as ex:
    for i, err in enumerate(ex.map(get, todo), 1):
        if err: fails += 1
        if i % 500 == 0: print(f"{i}/{len(todo)} ({fails} not available)", flush=True)
print(f"done; {fails} not available on Lookbooks (normal for film sizes that were never made)")
