#!/usr/bin/env python3
"""Voice stage: one ElevenLabs request per shot, with word timings. Cached, so re-runs are free.

    python3 tools/voice.py <slug>             # needs out/scripts/<slug>/shots.json (script_lint --emit)
    python3 tools/voice.py <slug> --dry       # only count the characters it would send

Writes out/pilot/<slug>/audio/: one mp3 per shot, and timings.json (per shot: file, length, words
with start/end in seconds inside that shot). The key is read from ELEVENLABS_API_KEY or the
macOS Keychain (service "elevenlabs"), never from a file here.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
API = "https://api.elevenlabs.io/v1/text-to-speech/{voice}/with-timestamps?output_format=mp3_44100_128"
DEFAULT_VOICE = "JBFqnCBsd6RMkjVDRZzb"  # "George", a premade voice; Markus has not picked one yet
MODEL = "eleven_multilingual_v2"
SETTINGS = {"stability": 0.5, "similarity_boost": 0.75, "style": 0.15, "use_speaker_boost": True}


def get_key() -> str:
    k = os.environ.get("ELEVENLABS_API_KEY")
    if k:
        return k
    r = subprocess.run(["security", "find-generic-password", "-s", "elevenlabs", "-w"], capture_output=True, text=True)
    if r.returncode == 0 and r.stdout.strip():
        return r.stdout.strip()
    sys.exit("no ElevenLabs key: set ELEVENLABS_API_KEY or add a Keychain item with service 'elevenlabs'")


def words_from_alignment(al: dict) -> list[dict]:
    words, cur, start = [], "", None
    for ch, t0, t1 in zip(al["characters"], al["character_start_times_seconds"], al["character_end_times_seconds"]):
        if ch.isspace():
            if cur:
                words.append({"w": cur, "start": start, "end": prev_end})
                cur, start = "", None
            continue
        if start is None:
            start = t0
        cur += ch
        prev_end = t1
    if cur:
        words.append({"w": cur, "start": start, "end": prev_end})
    return words


def duration(path: pathlib.Path) -> float:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                       capture_output=True, text=True, check=True)
    return float(r.stdout.strip())


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("slug")
    ap.add_argument("--voice", default=DEFAULT_VOICE)
    ap.add_argument("--dry", action="store_true")
    ap.add_argument("--max-chars", type=int, default=8000, help="refuse to send more than this many new characters")
    a = ap.parse_args()

    shots = json.loads((ROOT / "out" / "scripts" / a.slug / "shots.json").read_text())["shots"]
    spoken = [s for s in shots if s["vo"]]
    adir = ROOT / "out" / "pilot" / a.slug / "audio"
    adir.mkdir(parents=True, exist_ok=True)

    plan = []
    for i, s in enumerate(spoken):
        prev_t = spoken[i - 1]["vo"] if i else ""
        next_t = spoken[i + 1]["vo"] if i + 1 < len(spoken) else ""
        body = {"text": s["vo"], "model_id": MODEL, "voice_settings": SETTINGS}
        if prev_t:
            body["previous_text"] = prev_t
        if next_t:
            body["next_text"] = next_t
        h = hashlib.sha1(json.dumps([a.voice, body], sort_keys=True).encode()).hexdigest()[:16]
        plan.append((s, body, h))
    new = [p for p in plan if not (adir / f"{p[2]}.json").exists()]
    chars = sum(len(p[1]["text"]) for p in new)
    print(f"{len(plan)} shots with narration, {len(new)} not cached, {chars} characters to send")
    if a.dry:
        return 0
    if chars > a.max_chars:
        sys.exit(f"{chars} characters is over --max-chars {a.max_chars}; raise it if that is intended")
    key = get_key() if new else ""

    timings = []
    for s, body, h in plan:
        cache = adir / f"{h}.json"
        mp3 = adir / f"{h}.mp3"
        if not cache.exists():
            r = subprocess.run(
                ["curl", "-sS", "-m", "120", "-X", "POST", API.format(voice=a.voice), "-H", f"xi-api-key: {key}",
                 "-H", "Content-Type: application/json", "-d", "@-"],
                input=json.dumps(body), capture_output=True, text=True)
            try:
                d = json.loads(r.stdout)
                mp3.write_bytes(base64.b64decode(d["audio_base64"]))
                cache.write_text(json.dumps({"alignment": d["alignment"]}))
            except (KeyError, ValueError):
                sys.exit(f"shot {s['id']}: ElevenLabs did not return audio: {r.stdout[:300]} {r.stderr[:200]}")
            print(f"  shot {s['id']:>2}: {len(body['text'])} chars")
        al = json.loads(cache.read_text())["alignment"]
        timings.append({"id": s["id"], "file": str(mp3.relative_to(ROOT)), "length": round(duration(mp3), 3),
                        "words": words_from_alignment(al)})
    (adir / "timings.json").write_text(json.dumps({"voice": a.voice, "model": MODEL, "shots": timings}, indent=1))
    total = sum(t["length"] for t in timings)
    print(f"narration {total:.1f} s over {len(timings)} shots -> {adir / 'timings.json'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
