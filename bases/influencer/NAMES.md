# Name and handle check

Run 2026-11-12. Read-only: logged-out Instagram profile pages (`tools/handle_check.py`, controls pass), RDAP for .com/.ai, and web searches for real people with the same name. Raw results: `out/names/handle_check.json` (git-ignored; rerun the script to regenerate).

**"free?" is only a hint.** Instagram also hides banned or deactivated names, and the page can change. The real test is typing the handle into the signup form (Markus). Nothing was registered or reserved.

## Result per candidate

| Name | Instagram (plain / dotted / underscore) | .com | .ai | Real people with this exact name |
|---|---|---|---|---|
| **Noa Aldrin** | noaaldrin free?, noa.aldrin free?, noa_aldrin free? | free? | free? | None found. (Surname alone evokes astronaut Buzz Aldrin; harmless, but not a trademark of him as a name.) |
| **Isla Reyne** | islareyne free?, isla.reyne **taken**, isla_reyne free? | free? | free? | None found. Near-misses: @isla_rayne on X, Isla Rhyne (young musician, Oregon). |
| **Juno Calder** | junocalder free?, juno.calder **taken**, juno_calder **taken** | free? | free? | Yes: Juno Calder is a published fantasy author (Catalyst, 2025). Avoid. |
| **Tess Halloran** | tesshalloran **taken**, others free? | free? | free? | Near-miss: Tess O'Halloran, a content creator (also lifestyle). Avoid. |
| **Maren Voss** (working name) | marenvoss **taken**, maren.voss **taken**, themarenvoss **taken**, maren_voss free? | **registered** | free? | Yes, several: a Lisbon photographer, an organizational scientist (Harvard Extension), a marine scientist. Avoid. |

Dotted/suffixed variants checked for each (all "free?" unless noted above): `first.last.ai`, `firstlast.ai`, `firstlast.studio`, `firstlast_ai`, `thefirstlast`. `.renders` handles are taken for Isla, Juno, Noa (not Maren, Tess), so skip that pattern.

## Recommendation

**Noa Aldrin**, handle **`noaaldrin`** (plain, free?) with `noa.aldrin` as the fallback; domain `noaaldrin.com` (free?). It is the only candidate where every variant came back free and the web search found nobody of the same name. Runner-up: **Isla Reyne**, handle `islareyne` plain (free?), but the dotted form is taken and there are look-alike accounts.

Putting ".ai" in the handle (e.g. `noaaldrin.ai`) is optional. The AI label and bio carry the disclosure (DISCLOSURE.md), so the plain handle is fine.

## Still Markus's to do
1. Pick the name (or say keep Maren Voss, against this advice).
2. Type the handle into Instagram signup to confirm it is truly free (and check on a phone/logged in, where Instagram also hides deactivated names).
3. If he wants the domain, register it himself (JARVIS does not pay).
4. Trademark: not checked. Searching USPTO/EUIPO for the name in fashion/lifestyle classes is a quick optional step before brand deals.

## Not covered
TikTok, YouTube, X handles; trademark databases; a full lookalike check of the face (separate milestone: reverse-image search the anchor).

## Recheck 2026-12-06
Handle script rerun for Noa Aldrin: every plain/dotted/underscore/`.ai`/`.studio` variant still "free?", `noa.renders` taken, `noaaldrin.com` and `.ai` still unregistered (RDAP). A web search for "Noa Aldrin" with trademark/influencer/instagram found no person, brand or trademark by that name (only unrelated "Noa" accounts such as @noaismay, @this.is.noa). Trademark databases themselves are not searchable by JARVIS; the check is the two links below.

## Markus's 3-minute test (nothing here costs money)
1. Open https://www.instagram.com/accounts/emailsignup/ in a private window, enter any email, then type `noaaldrin` in the username box. Green tick = free. A red cross = taken or reserved; try `noa.aldrin`.
2. Stop before confirming the account if you are not ready to create it. Create it only when you are, with AI disclosure in the bio (DISCLOSURE.md).
3. Optional trademark glance: https://tmsearch.uspto.gov (search "Noa Aldrin") and https://www.tmdn.org (EU).
4. Tell JARVIS "name is Noa Aldrin" (or another pick) and the next run swaps it into character.json and the bible.
