#!/usr/bin/env python3
"""Read-only handle / domain availability probe for the influencer name check.

Instagram: fetches the public profile page logged-out. A taken handle returns a
page whose <title> carries the account name; a free one returns a bare "Instagram"
title. Two known controls (a real account and a nonsense handle) are run first, and
the script refuses to report if the controls don't behave. Results are indicative
only: Instagram can also hide banned or deactivated names, and can change the page
at any time. The real test is typing the handle into the signup form (Markus).

Domains: RDAP via rdap.org, .com and .ai only (404 = not registered; controls google.* / nonsense
passed for these two; .co and .studio are not served by rdap.org so they are left out).

Usage: handle_check.py name1 name2 ...   (names like "Maren Voss")
Writes out/names/handle_check.json and prints a table. Never logs in, never posts.
"""
import json, re, subprocess, sys, time, pathlib

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15"
OUT = pathlib.Path(__file__).resolve().parent.parent / "out" / "names"


def fetch(url, timeout=20):
    # curl, not urllib: the system Python here has no CA bundle
    try:
        r = subprocess.run(["curl", "-sSL", "-m", str(timeout), "-A", UA, "-o", "-", "-w", "\n%{http_code}", url],
                           capture_output=True, text=True, errors="replace")
    except Exception as e:
        return 0, str(e)
    body, _, code = r.stdout.rpartition("\n")
    return (int(code) if code.isdigit() else 0), body


def ig_state(handle):
    code, body = fetch(f"https://www.instagram.com/{handle}/")
    if code != 200:
        return "unknown", f"http {code}"
    m = re.search(r"<title[^>]*>(.*?)</title>", body, re.S)
    title = (m.group(1).strip() if m else "")
    if title and title != "Instagram":
        return "taken", title[:60]
    return "free?", "no profile title"


def domain_state(domain):
    code, _ = fetch(f"https://rdap.org/domain/{domain}", timeout=20)
    return {200: "registered", 404: "free?"}.get(code, f"unknown ({code})")


def variants(name):
    parts = re.sub(r"[^a-z ]", "", name.lower()).split()
    first, last = parts[0], parts[-1]
    return [
        f"{first}{last}", f"{first}.{last}", f"{first}_{last}",
        f"{first}.{last}.ai", f"{first}{last}.ai", f"{first}{last}.studio",
        f"{first}.renders", f"{first}{last}_ai", f"the{first}{last}",
    ]


def main(names):
    OUT.mkdir(parents=True, exist_ok=True)
    c_taken, _ = ig_state("instagram")
    c_free, _ = ig_state("zzqxv8k2jw9plq")
    if (c_taken, c_free) != ("taken", "free?"):
        sys.exit(f"controls failed (instagram={c_taken}, nonsense={c_free}); Instagram changed its page, not reporting")
    results = {}
    for name in names:
        row = {"instagram": {}, "domains": {}}
        for h in variants(name):
            row["instagram"][h] = ig_state(h)[0]
            time.sleep(1.5)
        parts = re.sub(r"[^a-z ]", "", name.lower()).split()
        first, last = parts[0], parts[-1]
        for d in (f"{first}{last}.com", f"{first}{last}.ai"):
            row["domains"][d] = domain_state(d)
            time.sleep(0.5)
        results[name] = row
        print(f"\n{name}")
        print("  instagram:", ", ".join(f"{h}={s}" for h, s in row["instagram"].items()))
        print("  domains:  ", ", ".join(f"{d}={s}" for d, s in row["domains"].items()))
    (OUT / "handle_check.json").write_text(json.dumps(results, indent=2))
    print(f"\nwrote {OUT / 'handle_check.json'}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1:])
