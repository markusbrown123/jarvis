"""Markus's hold (Dec 7): inbox.py renders nothing for Ridge Rd or Furman St until tomorrow morning."""
import datetime
import pathlib
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
import inbox  # noqa: E402

DAY = datetime.datetime(2026, 12, 7, 12).timestamp()
AFTER = datetime.datetime(2026, 12, 8, 7).timestamp()


def test_held_names_are_skipped_today():
    for name in ("ridge-rd", "Ridge Rd", "furman-st", "90-furman-st-apt-1010", "117_ridge_road"):
        assert inbox.on_hold(name, DAY), name


def test_other_listings_are_not():
    for name in ("elm-st", "penfield-3", "miami-tower"):
        assert not inbox.on_hold(name, DAY), name


def test_it_lifts_tomorrow_morning():
    assert not inbox.on_hold("ridge-rd", AFTER)
    assert time.time() >= 0
