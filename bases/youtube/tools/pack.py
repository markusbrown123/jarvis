#!/usr/bin/env python3
"""Upload-pack stage: real chapters, captions.srt, final description, and a checklist. Uploads nothing.

    python3 tools/pack.py <slug>      # needs the render (timeline.json), voice timings and scripts/<slug>/upload.json
Writes into out/pilot/<slug>/: description.txt, captions.srt, UPLOAD_CHECKLIST.md
"""
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent


def ts(sec: float) -> str:
    sec = int(sec)
    return f"{sec // 60}:{sec % 60:02d}"


def srt_ts(sec: float) -> str:
    ms = int(round(sec * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def main() -> int:
    slug = sys.argv[1]
    pdir = ROOT / "out" / "pilot" / slug
    sdir = ROOT / "out" / "scripts" / slug
    up = json.loads((ROOT / "scripts" / slug / "upload.json").read_text())
    thumbs = json.loads((ROOT / "scripts" / slug / "thumbnails.json").read_text())
    tl = json.loads((pdir / "timeline.json").read_text())
    shots = json.loads((sdir / "shots.json").read_text())
    tim = {t["id"]: t for t in json.loads((pdir / "audio" / "timings.json").read_text())["shots"]}
    meta = shots["meta"]

    # chapters from the real timeline
    ch, seen = [], set()
    label = {"HOOK": "Intro", "PROMISE": None, "THE BREAK": "What the story misses", "PAYOFF": "The result", "NEXT": None}
    for s in tl["shots"]:
        if s["title"] in seen:
            continue
        seen.add(s["title"])
        if s["beat"] == "STEP":
            ch.append((s["start"], s["title"].split(":", 1)[1].strip()))
        elif label.get(s["beat"]):
            ch.append((s["start"] if ch else 0.0, label[s["beat"]]))
    ch[0] = (0.0, ch[0][1])
    short = [(a, b) for (a, _), (b, _) in zip(ch, ch[1:]) if b - a < 10]
    chapters = [f"{ts(t)} {name}" for t, name in ch]

    # description: take the linter's file, swap in the real chapters and the summary
    desc = (sdir / "description.txt").read_text()
    desc = re.sub(r"SUMMARY:.*?\n", up["summary"] + "\n", desc, count=1)
    desc = re.sub(r"Chapters \(estimated.*?\n(?:\d+:\d\d .*\n)+", "Chapters:\n" + "\n".join(chapters) + "\n", desc, count=1)
    (pdir / "description.txt").write_text(desc)

    # captions: sentence-sized cues from the word timings
    starts = {s["id"]: s["start"] for s in tl["shots"]}
    cues = []
    for sid, t in tim.items():
        base = starts[sid] + 0.12
        cur = []
        for w in t["words"]:
            cur.append(w)
            if len(cur) >= 9 or re.search(r"[.?!]\W*$", w["w"]) or (len(cur) >= 6 and re.search(r"[,;:]\W*$", w["w"])):
                cues.append((base + cur[0]["start"], base + cur[-1]["end"] + 0.1, " ".join(x["w"] for x in cur)))
                cur = []
        if cur:
            cues.append((base + cur[0]["start"], base + cur[-1]["end"] + 0.1, " ".join(x["w"] for x in cur)))
    (pdir / "captions.srt").write_text("\n".join(f"{i}\n{srt_ts(a)} --> {srt_ts(b)}\n{t}\n" for i, (a, b, t) in enumerate(cues, 1)))

    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_name,width,height",
                            "-of", "default=nw=1", str(pdir / "video.mp4")], capture_output=True, text=True).stdout.split()
    rec = thumbs["recommended"]
    lines = [
        f"# Upload checklist: {meta['title']}", "",
        "Nothing here has been uploaded. Review `video.mp4`, then do the steps yourself in YouTube Studio.", "",
        "## Files (this folder)",
        "- `video.mp4` the film (" + ", ".join(probe) + ")",
        "- `thumbnails/thumb_a.jpg`, `_b`, `_c`: recommended `thumb_" + rec + ".jpg`",
        "- `description.txt` ready to paste: summary, real chapters, sources, disclosure line",
        "- `captions.srt` optional closed captions (the video also has captions burned in)", "",
        "## Titles (pick one)", *[f"- {t}  ({len(t)} characters)" for t in thumbs["titles"]], "",
        "## Studio settings",
        f"- Visibility: **{up['visibility']}** until you have watched it",
        f"- Made for kids: **{'Yes' if up['made_for_kids'] else 'No'}**. Aimed at teens and adults.",
        f"- Category: {up['category']}",
        f"- Tags: {', '.join(up['tags'])}",
        f"- Attributes > AI use: {up['ai_use_setting']}",
        "- Description: paste `description.txt`; the chapters need the first stamp at 0:00 and at least three, each 10 s or more"
        + (f" (**too short:** {short})" if short else " (checked)"), "",
        "## Before you press publish",
        "- Watch it once through with sound; the voice, the pace and the music are provisional (your call).",
        "- Open each source link in the description; `scripts/brain-rot-origin/FACTCHECK.md` lists what each claim rests on.",
        "- Re-read YouTube's Help page on AI disclosure if the date is far from 2026-11-10; the rules move.",
    ]
    (pdir / "UPLOAD_CHECKLIST.md").write_text("\n".join(lines) + "\n")
    print("chapters:", *chapters, sep="\n  ")
    print(f"{len(cues)} caption cues; wrote description.txt, captions.srt, UPLOAD_CHECKLIST.md")
    return 0


if __name__ == "__main__":
    sys.exit(main())
