---
title: TODO working title, plain English, under 60 characters
series: explainer          # build-log | redesign | explainer
number: TODO               # 01, 02 ... within the series
target_minutes: 4          # finished runtime, not voice time
voice_wpm: 150             # pace of the one narrator voice
synthetic: voice           # none | voice | footage | voice+footage
studio_ai_toggle: no       # yes if anything realistic could be mistaken for real; see SCRIPT.md
tools: TODO                # comma list, named in the description
---
<!--
Explainer format: sourced origin story of one internet word, meme or trend. Same six beats as
SCRIPT.md. A shot starts with SCREEN: (a note for the human), then VO: (what the voice says),
then one or more CARD: lines, which the visuals stage draws. Every fact in VO carries [S1]...

CARD: kinds (fields split by " | "; add "| at=N" to show the card from spoken word N of the shot)
  big      | HEADLINE | small line under it
  date     | 1854 | label
  quote    | the words, **mark** a word to highlight it | who said it, where
  stat     | 230% | what it measures
  timeline | 1854 Walden; 2007 First posts; 2024 Word of the Year | active=2
  split    | LEFT HEADING : left text | RIGHT HEADING : right text
Rules: no ripped clips or other people's images; cards are type, numbers and diagrams.
Rules and reasons: SCRIPT.md. Check with: python3 tools/script_lint.py <this file>
-->

## HOOK
SCREEN: TODO the strangest concrete thing, on screen in the first second
VO: TODO a date or number, and what is odd about it.
CARD: big | TODO | TODO

## PROMISE
SCREEN: TODO
VO: TODO what you will find out, and that every claim is sourced.
CARD: big | TODO

## STEP 1: TODO name
SCREEN: TODO
VO: TODO one stage of the story. [S1]
CARD: date | TODO | TODO

## STEP 2: TODO name
SCREEN: TODO
VO: TODO [S1]
CARD: big | TODO

## THE BREAK
SCREEN: TODO where the popular story is wrong, thin or contested
VO: TODO and how that was checked [S1]
CARD: split | TODO : TODO | TODO : TODO

## PAYOFF
SCREEN: TODO
VO: TODO what it says now, and what is still unknown.
CARD: big | TODO

## NEXT
SCREEN: TODO end card
VO: TODO one sentence on the next planned video.
CARD: big | TODO

## SOURCES
<!-- S1: https://... | page title | accessed 2026-11-10 -->
S1: TODO
