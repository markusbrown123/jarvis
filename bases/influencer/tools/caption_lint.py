#!/usr/bin/env python3
"""Lint a caption against the character bible rules.

Usage: caption_lint.py [--sponsored] FILE_OR_-   (one caption per blank-line-separated block)
Exit code 1 if any caption has a problem.
"""
import re
import sys

BANNED_EXPERIENCE = [
    r"\bi (?:tried|tested|use|used|have been using|ve been using|love using)\b",
    r"\bjust (?:landed|arrived|got back)\b",
    r"\bi(?:'|’)?m (?:in|at) [A-Z]",
    r"\bmy (?:boyfriend|husband|mom|mum|dad|ex)\b",
    r"\bi(?:'|’)?m (?:a )?(?:real|human)\b",
]
HYPE = ["obsessed", "game changer", "game-changer", "you need this", "you need", "must-have", "life-changing", "link in bio"]
HEALTH = ["weight loss", "supplement", "detox", "cure", "betting", "crypto", "dating app"]
SPONSOR_MARKERS = ["#ad", "paid partnership", "sponsored", "#sponsored"]
AI_MARKERS = [" ai ", "ai character", "ai-generated", "generated", "rendered", "render"]


def lint(caption: str, sponsored: bool) -> list[str]:
    problems = []
    low = f" {caption.lower()} "
    for pat in BANNED_EXPERIENCE:
        if re.search(pat, caption, re.IGNORECASE if "[A-Z]" not in pat else 0):
            problems.append(f"real-experience claim matches {pat!r}")
    for w in HYPE:
        if w in low:
            problems.append(f"hype phrase: {w!r}")
    for w in HEALTH:
        if w in low:
            problems.append(f"restricted topic: {w!r}")
    if len(re.findall(r"#\w+", caption)) > 5:
        problems.append("more than 5 hashtags")
    if sponsored:
        if not any(m in low for m in SPONSOR_MARKERS):
            problems.append("sponsored post missing sponsorship disclosure (#ad / paid partnership)")
        if not any(m in low for m in AI_MARKERS):
            problems.append("sponsored post missing an AI line")
    return problems


def main() -> int:
    args = sys.argv[1:]
    sponsored = "--sponsored" in args
    args = [a for a in args if a != "--sponsored"]
    if not args:
        print(__doc__)
        return 2
    text = sys.stdin.read() if args[0] == "-" else open(args[0], encoding="utf-8").read()
    bad = 0
    for i, block in enumerate(b.strip() for b in re.split(r"\n\s*\n", text) if b.strip()):
        problems = lint(block, sponsored)
        if problems:
            bad += 1
            print(f"caption {i + 1}: FAIL")
            for p in problems:
                print(f"  - {p}")
        else:
            print(f"caption {i + 1}: ok")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
