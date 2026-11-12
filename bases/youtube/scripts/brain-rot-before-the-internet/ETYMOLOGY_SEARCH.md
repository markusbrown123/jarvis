# Etymology search: "brain rot" between 1854 and 2007

Run 2026-11-12. Fills the gap video 01 left ("no source I found connects 1854 to 2007"). Reproduce with
`python3 tools/etym_search.py "brain rot" --from 1855 --to 2006 --out <file>`; the raw result is
`search/hits.json` (937 distinct pages: id, catalogue year, title, snippet).

## What was tried
| Source | Result |
|---|---|
| Internet Archive full-text search (`archive.org/services/search/beta/page_production`, no key) | **Worked.** Hyphen and space are treated alike, so "brain-rot" and "brain rot" return the same pages. Hit counts by catalogue year: 1855-99: 45; 1900-29: 116; 1930-49: 110; 1950-69: 292; 1970-2006: 865. "brainrot" as one word: 0 / 2 / 1 / 1 / 86. |
| OUP page "Brain rot added to the OED" (26 June 2025), via web.archive.org | Read. OED definition and again "first recorded use ... Walden, 1854". No earlier date. |
| Wiktionary (raw wikitext) and Wikipedia "Brain rot" | Read for leads only. Wiktionary lists 1978, 2003 and 2011 uses; Wikipedia adds nothing before 2007 except Thoreau. Not used as sources. |
| Chronicling America, HathiTrust full-text search | Blocked by Cloudflare. |
| Google Books API | Daily quota exceeded; Google Search blocked. |
| Papers Past, Trove, British Newspaper Archive, ProQuest, the OED entry itself | Not tried (paywall or key needed). **Where a real earlier use, or the OED's own quotations, would be found. Markus's call if it is worth a subscription or a library login.** |

## Method and what was thrown out
Read every catalogued hit dated before 1925 (about 180 pages) and a filtered list for 1925-2006 (media words). Counted only the
phrase used as a noun in English. Excluded: Walden itself and anthologies or critical studies quoting it (hundreds of pages); the
verb in "let the brain rot" (Literary Digest and North American Review 1904, a 1927 Irish Times court item, and so on); veterinary
"rot in sheep" (Gamgee, 1863/1871); German plant catalogues ("brainrot" = brain-red); OCR noise (1866 Democratic Watchman, 1870
Carlisle Herald); a 1973 Congressional Record page that is clearly a later date than its catalogue year.

**Catalogue years are unreliable.** Examples found: Harvard Graduates' Magazine, "1892" in the catalogue, is vol. 35, 1926 (the same
"mere brain-rot corroding" line is in the December 1926 issue); Literary Digest vol. 28 filed as 1890 is 1904; MAD issues, a
Vanity Fair volume and a New Scientist page filed as 1901/1914/1904 are modern. Each find below was dated from the page or issue itself.

**Pre-1854:** 8 catalogue hits for 1000-1853. All read as noise or medicine ("brain, rot" across a line break in a 1732 surgery text, a
1778 Smollett OCR fragment, a 1823 dictionary entry, 1852 plant and trade lists). None is the phrase. Oxford's 1854 is not contradicted by anything here.

## The finds (earliest first)
Tier A = full text of the page opened and the sentence read in context. Tier B = the search snippet only (the scan is access-restricted,
HTTP 401, so context could not be read). Quotes are from the page text, OCR-cleaned.

| Date | Where | Quote | Sense | Tier |
|---|---|---|---|---|
| 1854 | Thoreau, *Walden* (Oxford's earliest) | "will not any endeavor to cure the brain-rot" | dullness of mind | A (video 01) |
| 1898 | Gertrude Atherton, *The Californians* (London: J. Lane), `cu31924022194587` | "Before you know it, you will be morbid. That means brain rot, and no chance of the commonest sort of enjoyment." | mind decaying from its own gloom | A |
| 21 Jul 1900 | *Chicago Daily Tribune*, report of Prohibitionists notifying John G. Woolley of his nomination as President | "Spare their people the brain-rot of the American saloon!" | mental damage from drink: first find where the rot comes from something taken in | A |
| Jan 1903 | *Baconiana* vol. 1 no. 1 | Baconian "brainrot" (for this choice term we acknowledge our indebtedness to The Literary World) is indeed "spreading like wild fire." | insult for a spreading idea; points to an earlier use in The Literary World, **not located** | A |
| Dec 1906 | *Parliamentary Debates* vol. 167, Commons, Workmen's Compensation Bill third reading; Mr Harwood (Bolton). Nearest date heading in the scan: Thursday 13 December 1906 | a disease for MPs themselves, "It arose from their occupation and might be called brain rot." | joke | A |
| 15 Jul 1913 | *The New Freewoman* vol. 1 no. 3 | "he suffers badly from cultural brain-rot" | culture/intellect | A |
| 1916 | Van Doren, *Henry David Thoreau: A Critical Study* | "what he called brain rot was on the way to being cured" | quoting Thoreau | A (not independent) |
| Dec 1946 | *New Blackfriars* vol. 27 no. 321, a review | "Boredom itself was a symptom of brain-rot" | social sickness | A |
| 27 Dec 1952 | *New Statesman and Nation* | "no signs of galloping brain rot" (a book review) | joke | A |
| Jul 1965 | *MAD* no. 96 (`mad_magazine_096_jul_1965`); repeated in MAD Follies 5 (1967), Al Jaffee anthology (1976), Super Special 40 (1982) | "instead of exposing yourself to television brain-rot, your mind can be elevated and nurtured" | television | B (context unreadable) |
| 1984 | *Espionage Magazine* v1n1, Dec 1984 | "Television caused brain rot, he said. He didn't mind a radio or a record player" | television, a character's view | B |
| 1989 | Jamie Gilson, *Double Dog Dare* (Pocket Books) | "I saw this show about TV brain rot just a few weeks ago on channel eleven." | television | B |
| 1990 | Levy, *Elite Education and the Private School* (Exeter) | "the passivity and TV brain rot that eclipses war and rivals drugs" | television | B |
| 1998 | *How to Write a Poem, grades 3-6* | "TV makes your brain rot" | television | B |
| Feb 2006 | *Electronic Gaming Monthly* no. 200 | "they felt those newfangled videogames caused brain rot" | video games, as a memory of adults' views | B |

Also seen, not used: fiction and criticism using it for moral decay (1958 Contemporary Issues; "Immortal brain-rot" in *A Canticle for Leibowitz*, 1959;
literary, not media); 1957 *Psychological Medicine* and 1968 paediatrics texts using "brain rot" as a medical nickname
(general paralysis, 1957; necrotizing meningitis, 1968; a book on AIDS later catalogued as 1963 uses it for toxoplasmosis) — a medical sense worth a mention
if a future script wants it; 1971 Lebanon Valley student paper (cartoons and movies "undergo an amount of brain rot"); the 1982-83
*The Link* student paper ("a mediocre, boring film causes brain rot"); radio-show name *Brainrot Radio Theatre* (WCSB, 1990-92);
Wiktionary's 1978 "Tinseltown brainrot" (Menuhin, not checked against the book).

## What this does and does not show
- **Shows:** the phrase did not vanish between Thoreau and Twitter. Within 45 years it was already being used for a morbid mind (1898),
  for damage from something consumed (drink, 1900) and for a spreading idea (1903); by 1965 the Archive has it attached to television,
  and by 2006 video games are remembered as having been accused of it. The 2024 meaning (rot from trivial content) has a pre-internet shape.
- **Does not show:** that any of these writers knew each other, or that 2007 Twitter users inherited the phrase from them. No chain.
- **Cannot show:** that these are the earliest uses. The Archive's scans are one library, OCR drops words, and the OED's own quotations
  (the real evidence for Oxford's "first recorded use") were not accessible. Absence of an earlier use is a finding about this
  library, not about English.
- Tier B finds are leads. If the video uses them, it says so on screen (the script does).

## Left for Markus
Nothing blocks the script. If he wants the claim "nothing earlier than 1854" and a firm 2007 link to be checked properly, the OED
entry for *brain rot* and a newspaper archive (British Newspaper Archive, Trove, Papers Past, Newspapers.com) are the next places
to look; each needs a login or subscription.
