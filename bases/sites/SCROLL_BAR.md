# SCROLL_BAR: what the four reference sites do, and 8 original scroll beats

Markus's scroll-quality bar, studied 2026-12-07. Patterns only. No code, text, images or shaders were copied; every recipe below is written from scratch and was run in a test page (`references/scroll-bar/recipes-demo.html`, built from the fenced blocks in this file by `references/scroll-bar/build-demo.mjs`).

How this was measured: real Google Chrome (Playwright, `channel: chrome`) at 1440x900 and 390x844, a wheel step of 0.75 of a screen every 0.7 s from top to bottom, screenshots along the way, network responses logged, DOM and globals read. The `chrome_*` tools were not available in this background session, so this is not Markus's own signed-in Chrome. Limits: I read page structure, requests and behaviour, not the minified source of every site, so "stack" lines marked *inferred* are inference. Byte counts are `Content-Length` sums. Contra's total is an upper bound (it fetches each mp4 whole and plays it from a blob, so the same file shows up twice). Files: `references/scroll-bar/` (screenshots, `*-desk.json` and `*-mob.json` raw probes, contact sheets `sheet-*.jpg`).

---

## 1. The four sites at a glance

| | Venus Aurelia 105 (yacht) | Mohit Sharma (portfolio) | Switched On (light pollution) | Contra Labs report |
|---|---|---|---|---|
| Stack (measured) | Next.js + Tailwind classes; **Lenis 1.3.26**; one fixed full-screen **WebGL canvas** loading `models/aurelia-v10.glb` (three.js-style, library not exposed, *inferred*); many muted mp4s | **three.js r160** (ESM from jsdelivr) + **CSS3DRenderer** (DOM panels inside the 3D scene); procedural low-poly (InstancedMesh, fog), no model files; **no Lenis, no GSAP**; native scroll + own lerp | **Hand-written vanilla**: one 121 KB HTML, inline JS, **no libraries**, no Lenis; **2D canvas image sequences** (`drawImage`), `position: sticky` stages, IntersectionObserver, rAF; one mp4 loop | **Framer** site; **Lenis 1.3.19** (`lerp 0.1, smoothWheel, syncTouch false, wheelMultiplier 1`); no GSAP; 49 mp4 files; `position: sticky` scene; Segment analytics |
| Page length (desktop / phone) | 35,585 px / 32,018 px | 10,125 px / 8,176 px | 45,162 px / **103,120 px** | 47,929 px / 47,945 px |
| Weight over a full scroll | 51 MB desktop, **22 MB phone** (separate `-phone.mp4` files: hero 11.6 -> 7.6 MB, fly-in 16 -> 5.3 MB) | **0.81 MB** (254 KB HTML, 200 KB three, 229 KB images, 121 KB fonts) | **40 MB both** (620 image requests: 242 + 300 frame jpgs ~27.6 MB, 68 png bird frames, ~5.4 MB mp4); same payload on phones | up to ~290 MB phone / ~580 MB desktop counted (49 mp4, 20-35 MB each); images only 1.6 MB |
| Scroll model | Lenis-smoothed progress drives a WebGL camera and model orbit; chapters highlight by position; room videos play/pause by visibility | Native scroll = distance along a 3D running track (km counter 0 -> 42.195); camera rides a path, billboards are CSS3D | Sticky stage inside a very tall track; progress sets the frame index; text and numbers are scrubbed; some fades triggered | Lenis smoothing; Framer scroll effects; full-bleed looping video chapters between white chart cards; one pinned scene (sticky parent 4,170 px) |
| Horizontal scroll | none | none | headline slides across the screen on a vertical scrub ("and 60 % of Europeans.") | none |
| Preloader | helm wheel with progress arc + coordinates counter, scroll locked (`lenis-stopped`) until the hero video is ready | bib-number card, "START THE RUN" (sound) or "or start muted"; `html.gated` | "LIGHT POLLUTION 37%" counter with bar while frames load | none; hero is a looping video straight away |
| Typography | Cormorant Garamond. h2 60/62 px weight 500, -0.01em; labels 13 px caps +0.3em, gold | Archivo 900 caps (width axis), h2 56/51.5 px, -0.01em; JetBrains Mono 12 px caps +0.32em | Anton 176 px hero, 54 px h2, caps; Space Grotesk 16 px body | Source Serif 4 variable, h1 180/153 px (line-height 0.85), h2 42 px -0.04em; GT Standard 17 px UI |
| Palette | near-black navy, deep blue night, gold `#e0c695` / `#c9a66b`, cream `#ece6da` text; the sky goes sunset -> night | near-black green `rgb(14,15,12)`, bone `rgb(242,241,236)`, acid lime accent, terracotta track | near-black green `rgb(10,18,16)`, off-white, teal section, one white panel for contrast | warm cream `rgb(251,250,246)`, sage chips, lime buttons, painterly video chapters |
| Cursor | `cursor: grab` on the 3D canvas only | none | none | none |
| Mobile | same experience, 390x844 canvas, phone video files, chapter list becomes a bottom strip | cards re-flow to the bottom, same 3D; shorter page | same payload, page is 2.3x longer; a "designed for portrait" notice exists | same page; chart cards and chip nav; videos still stream |

None of the four uses a custom cursor, horizontal scroll sections, CSS `animation-timeline` (Contra has 1 unrelated rule), Lottie, Locomotive or Splitting libraries. The bar is **one big scrubbed media layer plus very little DOM**, not lots of DOM animation.

---

## 2. Beat by beat

### Venus Aurelia 105 (`/en`)
Scroll positions are desktop px. Sections (read from the DOM): hero 0, profile 900, exterior 2,070, flybridge 15,660, interior 20,340, configure 30,760, specs 34,360.

1. **Gate (0).** Black globe of gold meridian lines, a brass helm wheel whose rim arc fills as the 11.6 MB hero video loads, latitude/longitude digits change. Scroll is locked. Press the helm: hero video (sunset, yacht under way) cross-fades in, nav fades in from the top with a dark gradient.
2. **Profile (900).** "Built for the hour after sunset", 60 px serif. The sky starts turning from sunset to dusk with scroll.
3. **Exterior (2,070 -> 15,660, 13.6k px, the longest beat).** A fixed WebGL canvas shows the 3D yacht. Scroll orbits camera and model: aerial 3/4 view, side on, front, rear. A left list (Sky lounge, Panoramic salon, Foredeck lounge, Beach club, Hybrid hull) lights one row at a time with a gold anchor bullet and a roman numeral, and a hotspot ring sits on the matching spot on the hull. A thin gold rope-shaped SVG on the right edge draws as you go and carries chapter labels ("III . EXTERIOR"). Water has a reflection and a light beam. Ocean colour deepens over the 13k px.
4. **Step aboard (about 16,800).** The 3D yacht slides left, a one-line outline drawing of the yacht and "STEP ABOARD" appears centre: a pause beat before the cut.
5. **Fly-in (about 20,200).** A video of the stern (by file name the 16 MB `flyin8` clip, not confirmed which request fed which frame), soft feathered top edge, the camera flies onto the aft deck (scroll gives the feeling of entering). Top mask is a blur/gradient, not a hard edge.
6. **Interior (20,340 -> 30,760).** Six full-bleed muted loop videos in sequence (salon, side deck, flybridge view, helm, owner's suite, VIP suite), one heading each. Only one or two videos play at once (measured), the rest are paused.
7. **Configure (30,760).** "Atelier: a bespoke hull": swatches for hull and accent metal, drag-to-rotate, reset. The 3D yacht returns in night lighting.
8. **Specs (34,360).** Quiet spec table, gold pill "Arrange a private viewing". Nav item for each section underlines in gold as you pass.

- **Mapping:** scrub for camera and model, trigger for text and list rows, visibility play/pause for videos. Lenis smoothing measured by sampling `scrollY` after one 800 px wheel tick: 70, 359, 535, 641, 705, 747 ... 799 at 100 ms steps, a 40% shrink of the remaining distance per 100 ms = **lerp about 0.1**, about 1 s to settle.
- **Easing / durations:** exponential follow (0.1), UI fades short (about 0.4 to 0.8 s, by eye).
- **Performance:** heaviest GPU of the four (live 3D + video), but ships separate phone mp4s (22 MB vs 51 MB) and caps nothing else I could see. Scroll lock during load hides the wait.

### Mohit Sharma (`mohitsharma.net`)
Scroll = a marathon. 10,125 px of page maps to 42.195 km. Native wheel scroll (a 800 px wheel tick jumps instantly), the 3D camera is smoothed in code (`lerp`, `easeIO` in the source).

1. **Gate.** The page is a **race bib** pinned over the track at night: "MOHIT SHARMA / lead product designer . wannabe athlete / **0011 years on the course**", logo strip (Fatherhood, Meetings, & Races), lime pill "START THE RUN", small "or start muted" under it (sound is optional, the consent click doubles as the audio unlock).
2. **Run (0 -> end).** Fixed HUD bottom-left: `STAGE 03/07 . ELEVATION`, km counter `03.002 km`, pace `4:14`, time `00:43`, all driven by scroll. A lime progress line crosses the top. Mile markers (02K, 04K, 06K...) stand beside the track.
3. **Stage billboards.** Content is a **billboard standing beside the track**: "11 YEARS, ONE LONG CLIMB" with an elevation chart (about 5 km), "BETTER IN PAIRS" arch banner + case card "Font pairing, made simple 12.72%" (8-10 km), "SECOND WIND" (16 km, "+34%"), "OLD FAVOURITE(S)" (26 km), "EARLIER MILES" archive list (30 km), aid station "OFF THE CLOCK, STILL RUNNING" with a GPS route sketch (36 km). Arch banner words are huge and bleed off the screen edges on purpose.
4. **Finish (42.195 km).** Confetti, medal, "YOU MADE IT. LET'S RUN THE NEXT ONE." plus email, LinkedIn, resume buttons.
- **Stack:** one self-contained HTML (254 KB, inline module), `three@0.160` + `CSS3DRenderer`, `InstancedMesh` for trees and crowd, fog, `setPixelRatio(min(dpr, width < 720 ? 1.5 : 2))`, `prefers-reduced-motion` handled (9 hits), 8 `backdrop-filter`s for HUD glass. **0.81 MB total.**
- **Why it works:** the concept (scroll = distance) makes the scroll length meaningful and the HUD makes scrub visible. It proves a 3D scroll site can weigh under 1 MB if it is procedural.

### Switched On (`lab.patricia-zart.de/switched-on/demo/`)
Hand-built; tall tracks from 250 vh up to 3,000 dvh each holding one sticky 100 vh stage. Progress = clamp((scrollY - top) / (height - vh)). Easing token seen twice: `cubic-bezier(0.16, 1, 0.3, 1)` (expo-out).

1. **Loader.** Black screen, "LIGHT POLLUTION 37%" counting up with a thin bar while ~540 frames and images decode.
2. **Hero light bulb (0 -> ~4k).** 242-frame canvas sequence of a bulb switching on; the percent stat (42% -> 81%) scrubs up by scroll.
3. **Stations (~12k).** Full-bleed city night photo, "It lights the sky." top-left, text enters from one side.
4. **Planet (~16k -> 20k).** 300-frame globe sequence (city lights across Africa/Europe); the headline "and 60 % of Europeans." is oversized and **crosses the screen horizontally as you scroll vertically**.
5. **Wildlife (~24k -> 33k, 9k px of dwell).** Teal field, birds on bare branches; 68-frame png bird flap sprite, slow, the longest rest in the piece.
6. **Moths (~36k).** Split layout: mayfly video loop in the circle of a street lamp on the left, white panel with dark headline "Light they can't resist." on the right. The only light panel in a dark site: a deliberate palette break.
7. **Solution (~40k).** Dark alley, one lamp, "Light that knows where to stop."
8. **End (44k).** Milky Way over a hill, tent glowing, "The sky is still there." then a short line of hope.
- **Mapping:** almost all scrub. **Weight:** the whole sequence is downloaded up front on every device (40 MB), which is the one thing not to copy.

### Contra Labs, Creative Intelligence Report 2026
1. **Hero.** 180 px Source Serif "Creative Intelligence 2026" over a looping dark-garden video with drifting gold particles; pale top strip.
2. **Floating faces (~4k).** Portrait cards drift over a pastel gradient (parallax at different speeds), introducing the 2M+ creative network.
3. **Data cards.** White rounded cards on a coloured field: bar chart "Barriers to AI adoption" where some bars are replaced by painted images, interview video tiles (names, role), "Fastest-growing AI tools" bars. Left: fixed dot index of sections. Bottom: fixed chip nav (Adoption, Tools & Models, Workflow, What's next).
4. **Painted video chapters (~16k, 20k, 24k, 29k, 32k, 37k).** Between chart blocks, full-bleed AI-painted videos (glowing mushrooms, ferns, crystals underwater, a cave tunnel "Three distinct phases where AI fuels creative workflows."). Colour of the whole page background crossfades between chapters (pink -> green -> gold -> teal), so the white cards float on a shifting mood.
5. **What's next (~37k).** Starfield + painted portrait, 120 px serif "What's next".
6. **Door (~44.7k).** Library door opens onto a sky, report CTA fades in over it; ends on a laptop in a flower meadow with the Contra Labs logo.
- **Mapping:** Lenis lerp 0.1 smoothing; background media autoplay loops; chapter colour transitions on trigger; one sticky parent 4,170 px. **Weight:** images tiny, **video enormous** (49 mp4s, many 20-35 MB), which is why it will stutter on a cheap phone.

---

## 3. Ingredients the four share (what actually creates the level)

1. **One metaphor for the whole scroll.** Sunset to night, a marathon, switching lights off, descending a painted garden to a door. The metaphor decides palette, pacing, chapter names and the HUD. A page without one reads as a list of sections.
2. **A long scroll budget with pinned dwell.** 35k to 48k px desktop (40 to 53 screens) with 3 to 14 screens per beat. Length is cheap; it is what makes it feel like a film.
3. **One big media layer does the work, the DOM is small.** WebGL scene, frame sequence, or full-bleed video fills the screen; text is one headline, a tiny caps label and a few numbers. Nothing competes with the picture.
4. **Eased follow, never 1:1.** Lenis lerp 0.1 (Venus, Contra) or an in-code lerp (Mohit), or a sequence index chased with a lerp (Patricia). Input is smoothed; visuals trail by about 0.3 to 1 s.
5. **Sparse type with extreme contrast.** A very large display face (60 to 180 px, tight leading 0.85 to 1.0, slight negative tracking) plus a 12 to 13 px caps label tracked +0.3em. Two faces, sometimes a mono for numbers.
6. **A tight palette that shifts by chapter.** 2 or 3 hues plus one accent; the background colour or time of day changes by beat, so the page has a visible arc.
7. **A gate or loader that turns waiting into a moment.** Helm ring, bib number, percent counter. The gate also locks scroll and unlocks audio.
8. **A visible HUD or index.** Km counter, anchor-bullet list with rope line, percent stat, dot index, chip nav. It makes scrub legible and tells you where you are.
9. **Phone discipline is partial.** Only Venus ships lighter phone video; Mohit caps pixel ratio. Patricia and Contra ship everything. This is the gap we can win on: same feel, phone-appropriate weight.
10. **Reduced motion and no-JS were not visible on three of four.** Only Mohit mentions `prefers-reduced-motion` in code. Ours must be better: content readable with JS off and motion off.

---

## 4. Eight original recipes

Shared rules for all eight:
- **Reveal-safe:** every hidden or pinned state exists only under `html.fx`. `fx` is added by recipe 1 only after Lenis, GSAP and ScrollTrigger actually loaded and `prefers-reduced-motion` is not set. No script, blocked script, CDN failure or reduced motion = the page is a plain readable stack of sections with the poster images.
- **Reduced-motion version:** `fx` is never added, so there is no pinning, no scrub, no smoothing, no gate. Recipe 6 and 7 degrade to the poster / both scenes stacked.
- **Cheap phones:** `SB.low` (width < 700 or deviceMemory <= 4 or cores <= 4) is set in recipe 1 and used by 2, 5, 6, 7.
- **Test result (real Chrome, `references/scroll-bar/test-demo.mjs`):** full motion: gate lifts, hero words rise, pinned chapters flip Arrive/Inspect/Install at 10/50/90%, sequence `ready`, video `currentTime` follows scroll (0.19 -> 0.99 -> 1.79 of 2.0 s), portal radius 0 -> 75 -> 150%, floor counter 05 -> 22 -> 38 -> 42, rail dot follows; JS off, reduced motion and blocked CDN: every heading, chapter, poster, video and scene visible, no overlay, no page errors; 390 px phone: `low` true, video and portal switch to the light versions (opacity 0.54 mid-portal).
- **Library versions tested:** Lenis 1.3.26 (5.4 KB gzip), GSAP 3.12.5 (28.1 KB gzip) and ScrollTrigger (17.7 KB gzip), about 51 KB gzip together. Self-host the three files for client sites (no runtime CDN). GSAP's core and ScrollTrigger are free to use.
- Each recipe's HTML, CSS and JS fences are labelled `rN` and are concatenated verbatim by `build-demo.mjs` into the tested page. Replace the `demo-assets/...` paths with real ones.

### Recipe 1: smooth scroll base + hairline progress (Lenis lerp 0.1 + GSAP ticker)
Foundation for all other beats. Touch devices keep native scrolling (`syncTouch: false`), so phones get no smoothing cost.

```html r1
<div class="hair" aria-hidden="true"><i></i></div>
```

```css r1
html.lenis, html.lenis body { height: auto; }
html.lenis-stopped { overflow: hidden; }
.hair { position: fixed; inset: 0 0 auto 0; height: 2px; z-index: 60; pointer-events: none; }
.hair i { display: block; height: 100%; background: var(--accent, #c9a45c);
  transform: scaleX(var(--sp, 0)); transform-origin: 0 50%; }
```

```js r1
(() => {
  const root = document.documentElement;
  const SB = window.SB = {
    rm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    low: innerWidth < 700 || (navigator.deviceMemory || 8) <= 4 ||
         (navigator.hardwareConcurrency || 8) <= 4 || !!(navigator.connection && navigator.connection.saveData),
    lenis: null,
    track(el, cb, start = 'top top', end = 'bottom bottom') {
      ScrollTrigger.create({ trigger: el, start, end, onUpdate: s => cb(s.progress, s) });
    },
  };
  try {
    if (SB.rm || !window.Lenis || !window.gsap || !window.ScrollTrigger) throw 0;
    gsap.registerPlugin(ScrollTrigger);
    SB.lenis = new Lenis({ lerp: 0.1, smoothWheel: true, syncTouch: false });
    SB.lenis.on('scroll', ScrollTrigger.update);
    SB.lenis.on('scroll', e => root.style.setProperty('--sp', e.progress.toFixed(4)));
    gsap.ticker.add(t => SB.lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    addEventListener('load', () => ScrollTrigger.refresh());
    root.classList.add('fx');
  } catch (_) {
    root.classList.remove('fx');
    addEventListener('scroll', () => root.style.setProperty('--sp',
      (scrollY / Math.max(1, root.scrollHeight - innerHeight)).toFixed(4)), { passive: true });
  }
})();
```
Use anchors with `SB.lenis.scrollTo('#id', { duration: 1.4 })`. Stop it with `SB.lenis.stop()` while a modal or the explorer walk mode has focus.

### Recipe 2: gate that loads real assets, then lifts (preloader -> hero reveal)
The loader is only in the DOM flow under `html.fx`, so with no JS there is no overlay to get trapped behind. It counts real decoded images and fonts, locks scroll, and always leaves after 6 s.

```html r2
<div class="gate" aria-hidden="true"><b class="gate-n">00</b><i class="gate-bar"><u></u></i><span>Loading the view</span></div>
```

```css r2
.gate { display: none; }
html.fx .gate { position: fixed; inset: 0; z-index: 100; display: grid; place-content: center; gap: 1.1rem;
  justify-items: center; background: #07090c; color: #e9e2d2; text-align: center;
  font: 500 .72rem/1 ui-monospace, Menlo, monospace; letter-spacing: .3em; text-transform: uppercase; }
.gate-n { font: 300 clamp(3rem, 10vw, 7rem)/1 Georgia, serif; letter-spacing: 0; }
.gate-bar { display: block; width: 12rem; height: 1px; background: #ffffff26; }
.gate-bar u { display: block; height: 100%; background: #c9a45c; transform: scaleX(var(--g, 0)); transform-origin: 0 50%; }
.gate.out { transform: translateY(-100%); transition: transform .9s cubic-bezier(.76, 0, .24, 1); }
```

```js r2
(() => {
  const root = document.documentElement, g = document.querySelector('.gate');
  if (!g) return;
  if (!root.classList.contains('fx')) { g.remove(); return; }
  const n = g.querySelector('.gate-n');
  const jobs = [...document.querySelectorAll('img[data-preload]')]
    .map(i => (i.decode ? i.decode() : Promise.resolve()).catch(() => {}));
  jobs.push(document.fonts ? document.fonts.ready : Promise.resolve());
  let done = 0, shown = 0, over = false;
  jobs.forEach(p => p.then(() => { done++; }));
  SB.lenis && SB.lenis.stop();
  const leave = () => {
    if (over) return; over = true;
    gsap.ticker.remove(draw);
    g.classList.add('out'); root.classList.add('go');
    document.querySelectorAll('[data-hold]').forEach(e => e.classList.add('in'));
    SB.lenis && SB.lenis.start();
    setTimeout(() => g.remove(), 1100);
  };
  const draw = () => {
    shown += (done / jobs.length - shown) * 0.1;
    g.style.setProperty('--g', shown.toFixed(3));
    n.textContent = String(Math.round(shown * 100)).padStart(2, '0');
    if (done === jobs.length && shown > 0.985) leave();
  };
  gsap.ticker.add(draw);
  setTimeout(leave, 6000);
})();
```
Mark the hero image `data-preload` and the hero headline `data-hold` (recipe 3 releases it when the gate lifts).

### Recipe 3: word-mask headline rise (trigger, no scrub)
Words slide up out of a clip. Pure CSS transition with a per-word delay; IntersectionObserver only. The text is real text with an `aria-label`, so readers and SEO see the sentence.

```html r3
<h2 data-lines>Built for the hour after sunset</h2>
```

```css r3
.w { display: inline-block; overflow: hidden; vertical-align: top; padding-bottom: .14em; margin-bottom: -.14em; }
.w > i { display: inline-block; font-style: normal; }
html.fx [data-lines]:not(.in) .w > i { transform: translateY(112%); }
html.fx [data-lines] .w > i { transition: transform 1.1s cubic-bezier(.16, 1, .3, 1) calc(var(--i) * 55ms); }
```

```js r3
(() => {
  if (!document.documentElement.classList.contains('fx')) return;
  const els = [...document.querySelectorAll('[data-lines]')];
  els.forEach(el => {
    const text = el.textContent.trim().replace(/\s+/g, ' ');
    el.setAttribute('aria-label', text);
    el.textContent = '';
    text.split(' ').forEach((word, i) => {
      const w = document.createElement('span'), s = document.createElement('i');
      w.className = 'w'; w.setAttribute('aria-hidden', 'true'); w.style.setProperty('--i', i);
      s.textContent = word; w.appendChild(s);
      el.appendChild(w); el.appendChild(document.createTextNode(' '));
    });
  });
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -12% 0px' });
  els.filter(e => !e.hasAttribute('data-hold')).forEach(e => io.observe(e));
})();
```

### Recipe 4: pinned chapter stage (CSS sticky + scroll progress variable)
A tall track with a sticky full-screen stage. One CSS variable `--pp` (0 to 1) drives a slow push-in on the media; the active chapter flips by progress. No `pin-spacer`, so layout stays normal and it is cheap. Without `fx` the chapters simply read as a list under the picture.

```html r4
<section class="pin" data-pin>
  <div class="pin-stage">
    <div class="pin-media"><img src="demo-assets/room-a.jpg" alt="Open-plan living room"></div>
    <ol class="pin-ch">
      <li><h3>Arrive</h3><p>Light, ventilation and a clear plan for the day.</p></li>
      <li><h3>Inspect</h3><p>We measure, photograph and quote on the spot.</p></li>
      <li><h3>Install</h3><p>One crew, one day, nothing left behind.</p></li>
    </ol>
  </div>
</section>
```

```css r4
.pin-media img { display: block; width: 100%; height: 40svh; object-fit: cover; }
.pin-ch { list-style: none; margin: 1.2rem 0 0; padding: 0; display: grid; gap: 1.2rem; }
.pin-ch h3 { margin: 0 0 .2rem; font-size: clamp(1.8rem, 5vw, 3.4rem); line-height: 1; }
html.fx .pin { height: calc(var(--n, 3) * 85svh); }
html.fx .pin-stage { position: sticky; top: 0; height: 100svh; overflow: hidden; }
html.fx .pin-media, html.fx .pin-media img { position: absolute; inset: 0; width: 100%; height: 100%; }
html.fx .pin-media img { transform: scale(calc(1.12 - var(--pp, 0) * .12)); will-change: transform; }
html.fx .pin-media::after { content: ''; position: absolute; inset: 0; background: linear-gradient(0deg, #000a, transparent 60%); }
html.fx .pin-ch { position: absolute; left: clamp(1rem, 6vw, 5rem); bottom: 12svh; display: block; color: #fff; max-width: 30rem; }
html.fx .pin-ch li { position: absolute; left: 0; bottom: 0; opacity: 0; transform: translateY(24px);
  transition: opacity .6s ease, transform .8s cubic-bezier(.16, 1, .3, 1); }
html.fx .pin-ch li.on { opacity: 1; transform: none; }
```

```js r4
(() => {
  if (!document.documentElement.classList.contains('fx')) return;
  document.querySelectorAll('[data-pin]').forEach(pin => {
    const items = [...pin.querySelectorAll('.pin-ch > li')], n = items.length;
    pin.style.setProperty('--n', n);
    items[0].classList.add('on');
    let last = 0;
    SB.track(pin, p => {
      pin.style.setProperty('--pp', p.toFixed(4));
      const i = Math.min(n - 1, Math.floor(p * n));
      if (i !== last) {
        items.forEach((li, k) => li.classList.toggle('on', k === i));
        last = i;
        pin.dispatchEvent(new CustomEvent('chapter', { detail: i }));
      }
    });
  });
})();
```

### Recipe 5: scroll-scrubbed image sequence on canvas (coarse-to-fine loading)
Frame index follows scroll with a lerp of 0.18. Loads every 16th frame first, then refines, so it plays from the first second; draws the nearest loaded frame. Only runs its loop while near the viewport. Phones load every 2nd frame and render at a lower pixel ratio. The poster image is what no-JS and reduced motion get.

```html r5
<section class="seq" data-seq data-src="demo-assets/frames/f{n}.jpg" data-count="48" data-pad="2">
  <div class="seq-stage">
    <img class="seq-poster" src="demo-assets/frames/f01.jpg" alt="The tower rising from the street to the crown">
    <canvas class="seq-cv" aria-hidden="true"></canvas>
  </div>
</section>
```

```css r5
.seq-stage { position: relative; height: 60svh; background: #0b0f14; }
.seq-poster, .seq-cv { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.seq-cv { display: none; opacity: 0; transition: opacity .5s; }
html.fx .seq { height: 320svh; }
html.fx .seq-stage { position: sticky; top: 0; height: 100svh; overflow: hidden; }
html.fx .seq-cv { display: block; }
html.fx .seq.ready .seq-cv { opacity: 1; }
```

```js r5
(() => {
  if (!document.documentElement.classList.contains('fx')) return;
  document.querySelectorAll('[data-seq]').forEach(sec => {
    const cv = sec.querySelector('canvas'), ctx = cv.getContext('2d');
    const count = +sec.dataset.count, pad = +sec.dataset.pad || 4, step = SB.low ? 2 : 1;
    const url = i => sec.dataset.src.replace('{n}', String(i).padStart(pad, '0'));
    const frames = [], order = [];
    for (let s = 16; s >= step; s = Math.floor(s / 2))
      for (let i = 1; i <= count; i += s) if (!order.includes(i)) order.push(i);
    let w = 0, h = 0, cur = 1, tgt = 1, lastF = -1, on = false, raf = 0, started = false;
    const near = f => { for (let d = 0; d < count; d++) { const a = frames[f - d] || frames[f + d]; if (a) return a; } };
    const draw = f => {
      const im = near(f); if (!im) return;
      const k = Math.max(w / im.naturalWidth, h / im.naturalHeight), iw = im.naturalWidth * k, ih = im.naturalHeight * k;
      ctx.drawImage(im, (w - iw) / 2, (h - ih) / 2, iw, ih);
      sec.classList.add('ready');
    };
    const loop = () => {
      cur += (tgt - cur) * 0.18;
      const f = Math.round(cur);
      if (f !== lastF) { lastF = f; draw(f); }
      raf = on ? requestAnimationFrame(loop) : 0;
    };
    const load = i => new Promise(res => {
      const im = new Image(); im.decoding = 'async';
      im.onload = () => { frames[i] = im; lastF = -1; res(); };
      im.onerror = res; im.src = url(i);
    });
    const start = async () => {
      for (let k = 0; k < order.length; k += 4) await Promise.all(order.slice(k, k + 4).map(load));
    };
    const size = () => {
      const r = Math.min(devicePixelRatio || 1, SB.low ? 1.25 : 2);
      w = cv.width = Math.round(cv.clientWidth * r); h = cv.height = Math.round(cv.clientHeight * r); lastF = -1;
    };
    new ResizeObserver(size).observe(cv); size();
    new IntersectionObserver(([e]) => {
      on = e.isIntersecting;
      if (on && !started) { started = true; start(); }
      if (on && !raf) raf = requestAnimationFrame(loop);
    }, { rootMargin: '100% 0px' }).observe(sec);
    SB.track(sec, p => { tgt = 1 + p * (count - 1); });
  });
})();
```
Budget: 1280x720 webp at about 35 KB x 120 frames is about 4 MB. Do not ship 240 to 300 frames at 1920 wide the way Switched On does (about 27 MB, plus decoded memory of about 4 MB per frame).

### Recipe 6: scroll-scrubbed video (a walkthrough clip you steer with the wheel)
The clip's `currentTime` follows scroll with a lerp. Cheap phones do not scrub: the clip plays on a loop while it is on screen, in a normal-height section. Encode for seeking, not for size: `ffmpeg -i in.mp4 -vf scale=1280:-2 -an -c:v libx264 -preset slow -crf 24 -g 6 -pix_fmt yuv420p -movflags +faststart walk.mp4` (a keyframe every 6 frames costs about 2 to 3 times the size of a normal encode). Note: Chromium-for-testing builds have no H.264; test in real Chrome or Safari.

```html r6
<section class="vs" data-vscrub>
  <div class="vs-stage">
    <video muted playsinline preload="metadata" poster="demo-assets/frames/f01.jpg" src="demo-assets/walk.mp4"></video>
    <p class="vs-cap">Kitchen to terrace</p>
  </div>
</section>
```

```css r6
.vs-stage { position: relative; background: #000; }
.vs video { display: block; width: 100%; height: 56svh; object-fit: cover; }
.vs-cap { position: absolute; left: 1rem; bottom: 1rem; margin: 0; color: #fff; font: 500 .72rem/1 ui-monospace, Menlo, monospace;
  letter-spacing: .3em; text-transform: uppercase; }
html.fx .vs:not(.lite) { height: 300svh; }
html.fx .vs:not(.lite) .vs-stage { position: sticky; top: 0; height: 100svh; }
html.fx .vs:not(.lite) video { height: 100%; }
```

```js r6
(() => {
  if (!document.documentElement.classList.contains('fx')) return;
  document.querySelectorAll('[data-vscrub]').forEach(sec => {
    const v = sec.querySelector('video');
    if (SB.low) {
      sec.classList.add('lite'); v.loop = true;
      new IntersectionObserver(([e]) => { e.isIntersecting ? v.play().catch(() => {}) : v.pause(); }, { threshold: .4 }).observe(sec);
      return;
    }
    v.preload = 'auto';
    let tgt = 0, cur = 0, on = false, raf = 0;
    const loop = () => {
      if (v.duration) {
        cur += (tgt - cur) * 0.12;
        const t = cur * v.duration;
        if (!v.seeking && Math.abs(v.currentTime - t) > 1 / 30) { v.fastSeek ? v.fastSeek(t) : (v.currentTime = t); }
      }
      raf = on ? requestAnimationFrame(loop) : 0;
    };
    new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on && !raf) raf = requestAnimationFrame(loop); },
      { rootMargin: '50% 0px' }).observe(sec);
    SB.track(sec, p => { tgt = p; });
  });
})();
```

### Recipe 7: clip-path portal between two scenes
Scene B opens as a growing circle over scene A from a chosen point (the doorway, the window). On cheap phones it cross-fades instead, because animating `clip-path` on a full-screen photo repaints every frame. Without `fx` the two scenes are stacked, each readable.

```html r7
<section class="portal" data-portal data-x="50%" data-y="58%">
  <div class="portal-stage">
    <figure class="scene a"><img src="demo-assets/room-a.jpg" alt="Hallway"><figcaption>Hallway</figcaption></figure>
    <figure class="scene b"><img src="demo-assets/room-b.jpg" alt="Living room"><figcaption>Living room</figcaption></figure>
  </div>
</section>
```

```css r7
.scene { position: relative; margin: 0; }
.scene img { display: block; width: 100%; height: 56svh; object-fit: cover; }
.scene figcaption { position: absolute; left: 1rem; bottom: 1rem; color: #fff; font: 500 .72rem/1 ui-monospace, Menlo, monospace;
  letter-spacing: .3em; text-transform: uppercase; }
html.fx .portal { height: 260svh; }
html.fx .portal-stage { position: sticky; top: 0; height: 100svh; overflow: hidden; }
html.fx .scene { position: absolute; inset: 0; }
html.fx .scene img { height: 100%; }
html.fx .portal:not(.lite) .b { clip-path: circle(var(--r, 0%) at var(--x, 50%) var(--y, 50%)); will-change: clip-path; }
html.fx .portal.lite .b { opacity: var(--o, 0); }
```

```js r7
(() => {
  if (!document.documentElement.classList.contains('fx')) return;
  const ease = t => t * t * (3 - 2 * t), clamp = t => Math.min(1, Math.max(0, t));
  document.querySelectorAll('[data-portal]').forEach(sec => {
    sec.style.setProperty('--x', sec.dataset.x || '50%'); sec.style.setProperty('--y', sec.dataset.y || '50%');
    if (SB.low) sec.classList.add('lite');
    SB.track(sec, p => {
      const e = ease(clamp((p - 0.15) / 0.7));
      if (SB.low) sec.style.setProperty('--o', e.toFixed(3));
      else sec.style.setProperty('--r', (e * 150).toFixed(2) + '%');
    });
  });
})();
```

### Recipe 8: scroll HUD: chapter rail + live counter (the "legible scrub" beat)
Two small parts: a left dot rail that is a real in-page nav (works with no JS), and a right counter whose number follows the scroll through a tracked section (`data-hud="from:to"`, floors 1 to 42, km 0 to 42, price, anything). Both are cheap and lift the other beats.

```html r8
<nav class="rail" aria-label="Sections">
  <a href="#s-seq"><span>Tower</span></a><a href="#s-pin"><span>Process</span></a>
  <a href="#s-vs"><span>Walkthrough</span></a><a href="#s-portal"><span>Rooms</span></a>
</nav>
<aside class="hud" aria-hidden="true"><b class="hud-n">01</b><span>FLOOR</span></aside>
```

```css r8
.rail { position: fixed; left: .9rem; top: 50%; transform: translateY(-50%); z-index: 40; display: grid; gap: .9rem; }
.rail a { display: block; width: .6rem; height: .6rem; border-radius: 50%; border: 1px solid #fffc; background: #0006; position: relative; }
.rail a span { position: absolute; left: 1.2rem; top: 50%; transform: translateY(-50%); white-space: nowrap; font: 500 .65rem/1 ui-monospace, Menlo, monospace;
  letter-spacing: .25em; text-transform: uppercase; color: #fff; opacity: 0; pointer-events: none; transition: opacity .3s; text-shadow: 0 1px 6px #000; }
.rail a:hover span, .rail a:focus-visible span { opacity: 1; }
.rail a.on { background: var(--accent, #c9a45c); border-color: var(--accent, #c9a45c); }
.hud { display: none; }
html.fx .hud { position: fixed; right: 1.1rem; top: 50%; transform: translateY(-50%); z-index: 40; display: grid; justify-items: end; gap: .3rem;
  color: #fff; font: 500 .65rem/1 ui-monospace, Menlo, monospace; letter-spacing: .3em; opacity: 0; transition: opacity .4s; mix-blend-mode: difference; }
html.fx .hud.on { opacity: 1; }
.hud-n { font: 300 clamp(2.4rem, 6vw, 4.5rem)/1 Georgia, serif; letter-spacing: 0; font-variant-numeric: tabular-nums; }
```

```js r8
(() => {
  const rail = document.querySelector('.rail');
  const links = rail ? [...rail.querySelectorAll('a')] : [];
  if (links.length) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id));
    }), { rootMargin: '-45% 0px -45% 0px' });
    links.forEach(a => { const t = document.querySelector(a.getAttribute('href')); t && io.observe(t); });
    rail.addEventListener('click', e => {
      const a = e.target.closest('a');
      if (a && SB.lenis) { e.preventDefault(); SB.lenis.scrollTo(a.getAttribute('href'), { duration: 1.4 }); }
    });
  }
  const hud = document.querySelector('.hud'), sec = document.querySelector('[data-hud]');
  if (!hud || !sec || !document.documentElement.classList.contains('fx')) return;
  const [a, b] = sec.dataset.hud.split(':').map(Number), num = hud.querySelector('.hud-n');
  let tgt = a, cur = a, raf = 0;
  const show = v => { num.textContent = String(Math.round(v)).padStart(2, '0'); };
  const loop = () => {
    cur += (tgt - cur) * 0.15;
    show(cur);
    raf = Math.abs(tgt - cur) > 0.05 ? requestAnimationFrame(loop) : 0;
    if (!raf) show(tgt);
  };
  new IntersectionObserver(([e]) => hud.classList.toggle('on', e.isIntersecting), { threshold: 0.05 }).observe(sec);
  SB.track(sec, p => { tgt = a + (b - a) * p; if (!raf) raf = requestAnimationFrame(loop); });
})();
```

---

## 5. Cheap-phone verdict (what to skip or swap)

| Recipe | Cost on a cheap phone | Rule |
|---|---|---|
| 1 Lenis + ticker | Low. Touch scroll stays native; the ticker is one rAF. 51 KB gzip of libraries. | Safe. Skip Lenis entirely on a trade-site if only reveals are needed (recipes 3 and 8 work without it). |
| 2 Gate | Low CPU, but blocks content for up to 6 s. | **Not on trade sites** (a customer who needs a plumber should see the phone number at once). Real-estate Signature only. |
| 3 Word mask | Very low (CSS transition, IntersectionObserver). | Use everywhere. |
| 4 Pinned chapters | Low (one CSS variable per frame, transform only). | Use everywhere. |
| 5 Image sequence | **High**: network (every frame is a request), memory (decoded frames), main-thread draws. | Cap at 60 to 90 frames of 960 to 1280 px webp; `SB.low` halves the frames; poster only if saveData. Switched On's 540 frames and 40 MB on every phone is the anti-pattern. |
| 6 Video scrub | **High**: frequent seeking drains battery and stutters on iOS; the file is 2 to 3x bigger (dense keyframes). | `SB.low` already switches to a looping clip. Ship a `-phone.mp4` at 720 p as Venus does. |
| 7 Clip-path portal | **High** repaint of a full-screen photo every frame. | `SB.low` already cross-fades instead. |
| 8 HUD + rail | Very low. | Use everywhere. |
| Not a recipe: a live WebGL scene (Venus, Mohit) | High GPU, long first paint. | Only the tower explorer; cap pixel ratio at 1.5 on phones as Mohit does, keep a pre-rendered fallback. Mohit proves the file weight can be 0.8 MB if the world is procedural. |

---

## 6. How to apply to our three products

Our existing no-library runtime (`sitegen/fx/runtime.js`, 16 KB: `data-rv`, `data-words`, `data-story`, `data-film`, `data-iris`, `data-line`, `data-par`, `data-count`) already covers cousins of recipes 3, 4 and 7 without Lenis. What it does not have, and what these recipes add: **a smoothed scroll feel (1), a real-asset gate (2), image sequence (5), video scrub (6) and the HUD/rail (8)**. Plan: add those as new opt-in modules in the same style, and ship Lenis only on the Premium and Signature packages. Do not touch the shared files from this job.

### Trade site (HVAC, roofing, plumbing, electrical)
Goal: feels premium, never slows a stressed customer who needs a quote.
- **Recipe 3** on the hero H1 and each section H2 ("Cold house at 2 a.m.? We pick up."). 
- **Recipe 4** as "How a call goes": Call, Inspect, Fix (three chapters over one real photo of the crew's van or a unit), a 3-step explanation with a slow push-in. Chapters are real list items without JS.
- **Recipe 8** reduced to the rail (dots for Services, Process, Reviews, Quote) plus a sticky Call/Quote bar. A live counter works for "since 1998, 4,200 homes".
- **Recipe 7** as a before/after of an install (old unit -> new unit), origin on the unit.
- Skip 1 (Lenis) on Launch; skip 2, 5 and 6. Palette and type should differ per trade so sites do not look alike: copper/black for roofing, ice-blue/white for HVAC, etc. One huge condensed display face plus a 12 px caps label is enough.

### Real estate agent site
Goal: one listing feels like a film.
- **Recipe 1** (Lenis) and **recipe 2** gate: the hero photo and font load behind an address counter ("14 Ridge Rd" with a loading ring), then lift to the hero. This is the Venus move on a house.
- **Recipe 6** is the signature beat: the Higgsfield/Kling room-to-room clip, scrubbed by the wheel, with the room name as caption. Phones get the looping clip. This uses assets Markus already makes.
- **Recipe 7** between the hallway and the living room frames (the start/end frames of a Kling transition), origin on the doorway.
- **Recipe 4** for the feature chapters (kitchen, primary suite, terrace) and **recipe 3** on headlines. Palette moves across the day like Venus: morning photo to dusk twilight shot, which real estate shoots already include.

### Tower explorer (click a floor, room views, WASD/arrow walk)
- **Recipe 5** is the tower ascent: a frame sequence of the tower from street to crown (render once, 90 frames at 1280 wide), scrubbed by scroll or by arrow/W-S keys, with the existing floor hotspots layered above the canvas.
- **Recipe 8 (counter)**: `data-hud="1:42"` becomes the floor level readout ("FLOOR 21") that follows the camera, exactly like Mohit's km counter. The dot rail becomes the amenity/floor index.
- **Recipe 7** as the portal into a unit: the floor-plate image opens into the room photo from the unit's hotspot (`data-x/data-y` set from the hotspot position).
- **Recipe 6** for a walk inside a unit when a Kling room clip exists: the arrow keys call the same `currentTime` follow function (`tgt += 0.02`) so keyboard and wheel share one code path.
- Call `SB.lenis.stop()` while walk mode owns the keyboard; start it on exit. For the 3D (if we ever render the tower live), copy Mohit's budget: procedural geometry, InstancedMesh, fog, pixel ratio <= 1.5 on phones, a pre-rendered sequence fallback.

---

## 7. The five beats to build first (in order)

1. **Recipe 1: smooth base + hairline** (the feel and the dependency of the rest; 51 KB).
2. **Recipe 3: word-mask headline** (cheapest, used on every site, works with or without libraries).
3. **Recipe 4: pinned chapter stage** (the universal "how it works / features" beat; low cost).
4. **Recipe 6: scroll-scrubbed video** (turns the Kling walkthroughs Markus already makes into the hero move on real-estate sites).
5. **Recipe 5 + the counter from recipe 8: tower ascent sequence with a floor readout** (the explorer's signature, and the thing the four bar sites share).

Then gate (2) for Signature only, and portal (7) once there are two matching start/end frames.

## 8. Next step
Add recipes 1, 3, 4, 6 as opt-in modules to the shared sitegen runtime (another job is editing `sitegen/`, so do it after those edits land), build one real demo from a Kling clip that already exists, and test it on a real mid-range Android phone (Chrome remote debugging) before pricing it into the Premium package. No code in this job touched `sitegen/`, `kit/` or `engine/`.
