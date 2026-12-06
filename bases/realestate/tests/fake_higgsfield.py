#!/usr/bin/env python3
"""Stand-in for the `higgsfield` CLI, to test motion.py's hf: backend with no spend."""
import json, os, sys, pathlib
a = sys.argv[1:]
state = pathlib.Path(os.environ["FAKE_HF_STATE"])
if a[:2] == ["account", "status"]:
    print("test@example.com — plus plan, 100.0 credits")
elif a[:2] == ["generate", "cost"]:
    d = int(a[a.index("--duration") + 1]); print(json.dumps({"credits": d * 1.5}))
elif a[:2] == ["generate", "create"]:
    with state.open("a") as f: f.write("create\n")
    print(json.dumps([{"id": "job-123", "status": "queued"}]))
elif a[:2] == ["generate", "wait"]:
    print(json.dumps({"id": a[2], "status": "completed", "result_url": "file://" + os.environ["FAKE_HF_VIDEO"]}))
else:
    sys.exit(2)
