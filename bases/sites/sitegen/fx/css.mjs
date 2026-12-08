/**
 * Stylesheet for the premium layer, appended to the site's own CSS. Pinned and hidden states exist only under
 * `html.fx:not(.still)` (set by the runtime after it initialises, and never under reduced motion), so with no
 * JS, with the script blocked or with motion turned off the page is a plain, fully visible page.
 * No inline styles are needed anywhere: variation comes from classes and custom properties.
 */
import { PAIR_MONO } from './directions.mjs'

export function fontFaces(d) {
  return d.files.map((f) => `@font-face{font-family:"${f.family}";src:url(fonts/${f.file}.woff2) format("woff2");font-weight:${f.range};font-style:${f.style ?? 'normal'};font-display:swap}`).join('\n')
}

export function fxCss(m) {
  const d = m.look.fx
  const t = d.tokens
  const dark = d.dark
  const chamfer = d.chamfer
  const cut = (n = '1.1rem') => `polygon(0 0,calc(100% - ${n}) 0,100% ${n},100% 100%,${n} 100%,0 calc(100% - ${n}))`
  const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .9 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`
  return `
${fontFaces(d)}
:root{--accent:${t.accent};--accent2:${t.accent2};--accent-text:${t.accentText};--surface2:${t.surface2};--muted:${t.muted};--flood:${t.flood};--sky1:${t.sky1};--sky2:${t.sky2};--mono:${PAIR_MONO};--ease:cubic-bezier(.22,1,.36,1);--grain:${d.grain};--dw:${m.look.font.weight};--lh:${m.look.font.lh};--runway:430svh}
@media(max-width:47.99rem){:root{--runway:360svh}}
@view-transition{navigation:auto}
h1,h2,h3{text-wrap:balance}
body{overflow-x:clip}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.fx-sprite{position:absolute;width:0;height:0;overflow:hidden}
.sp-bar{position:fixed;left:0;top:0;height:3px;width:100%;transform-origin:0 50%;transform:scaleX(var(--sp,0));background:linear-gradient(90deg,var(--accent),var(--accent2));z-index:20;pointer-events:none}
html:not(.fx) .sp-bar{display:none}

/* ---------- reveal-safe: hidden only once the runtime is running, never under reduced motion ---------- */
html.fx:not(.still) [data-rv]{transition:opacity .9s var(--ease),transform 1s var(--ease)}
html.fx-init [data-rv],html.fx-init [data-rv] .ln>span{transition:none!important}
html.fx:not(.still) [data-rv]:not(.in){opacity:0;transform:translate3d(0,28px,0)}
html.fx:not(.still) [data-rv=left]:not(.in){transform:translate3d(-34px,0,0)}
html.fx:not(.still) [data-rv=scale]:not(.in){transform:scale(.94)}
html.fx:not(.still) [data-rv=mask]:not(.in){opacity:1;transform:none}
.ln{display:block;overflow:hidden;padding-bottom:.12em;margin-bottom:-.12em}.ln>span{display:block}
html.fx:not(.still) [data-rv=mask] .ln>span{transition:transform 1.05s var(--ease)}
html.fx:not(.still) [data-rv=mask]:not(.in) .ln>span{transform:translate3d(0,112%,0)}
.k1>span{transition-delay:.09s!important}.k2>span{transition-delay:.18s!important}.k3>span{transition-delay:.27s!important}
.k0{--k:0}.k1{--k:1}.k2{--k:2}.k3{--k:3}

/* ---------- header variants: over the hero on the home page, plain and sticky elsewhere ---------- */
.top{backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
.top-in{min-height:4.5rem}
.brand-name{font-size:1.05rem}
.fx-home .top{position:fixed;left:0;right:0;top:0;background:color-mix(in oklab,var(--bg) 92%,transparent);border-bottom:1px solid color-mix(in oklab,var(--ink) 9%,transparent)}
.nav-hud .top,.nav-hud .nav-wide a,.nav-hud .top-call{font-family:var(--mono);text-transform:uppercase;letter-spacing:.1em;font-size:.74rem}
.nav-wide a,.top-call{white-space:nowrap}
.brand-name{overflow-wrap:normal}.brand{flex:0 1 auto}
@media(min-width:48rem) and (max-width:${d.nav === 'hud' ? '71.99' : '63.99'}rem){.nav-wide{display:none!important}.menu{display:block!important}}
@media(min-width:48rem) and (max-width:${d.nav === 'hud' ? '71.99' : '63.99'}rem){.top-in{gap:.7rem}.top .top-call{display:inline-flex}}
.menu{margin-left:auto}.brand{margin-right:auto}
.top-call{min-height:44px;padding:.5rem 1.1rem}
.nav-hud .nav-wide{counter-reset:nv}.nav-hud .nav-wide a::before{counter-increment:nv;content:"0" counter(nv) " ";color:var(--accent-text);margin-right:.3em}
.nav-hud .top-call{clip-path:${cut('.55rem')};border-radius:0}
.nav-pill .top{background:transparent;border:0;backdrop-filter:none}
.nav-pill .top-in{background:color-mix(in oklab,var(--bg) 88%,transparent);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid color-mix(in oklab,var(--ink) 14%,transparent);border-radius:999px;margin:.7rem auto 0;padding:0 .55rem 0 1.1rem;min-height:3.7rem;max-width:calc(var(--max) - 4rem);width:calc(100% - 1.5rem)}
.nav-pill:not(.fx-home) .top{position:sticky}
.nav-pill .top-call{border-radius:999px}
.nav-bar .top-in{min-height:4.75rem}
.nav-bar .brand-name{letter-spacing:.01em}
.top .top-call{background:var(--btn);color:var(--on-btn);border-color:var(--btn)}
.brand .mark{background:var(--accent);color:var(--on-spark)}
.menu ul{background:var(--surface2);color:var(--ink)}
.callbar{background:var(--btn);color:var(--on-btn);border-color:var(--btn)}

/* ---------- buttons ---------- */
.btn{font-weight:700;letter-spacing:.01em}
.btn-call,.cta .btn-call{background:var(--btn);color:var(--on-btn);border-color:var(--btn)}
.btn-ghost{color:var(--ink);border-color:color-mix(in oklab,var(--ink) 38%,transparent)}
.btn-ghost:hover{border-color:var(--accent);color:var(--accent-text)}
.cta .btn-ghost{color:var(--on-deep);border-color:color-mix(in oklab,var(--on-deep) 45%,transparent)}
.fl-beat .btn-ghost,.ir-copy .btn-ghost{color:inherit;border-color:color-mix(in oklab,currentColor 55%,transparent)}
${d.hud === 2 ? `.btn{font-family:var(--mono);text-transform:uppercase;letter-spacing:.08em;font-size:.84rem;border-radius:0;clip-path:${cut('.6rem')}}` : ''}
${d.hud === 2 ? `.btn-call{box-shadow:0 0 0 1px var(--btn),0 0 22px color-mix(in oklab,var(--btn) 38%,transparent)}.btn:hover{box-shadow:0 0 0 1px var(--btn),0 0 34px color-mix(in oklab,var(--btn) 55%,transparent)}` : ''}

/* ---------- shared typographic bits ---------- */
.chip{font:600 .74rem/1.2 var(--mono);letter-spacing:.2em;text-transform:uppercase;color:var(--accent-text);margin:0 0 1.2rem}
.sec-head{max-width:46rem;margin-bottom:2.2rem}.sec-head h2{font-size:clamp(2rem,1rem + 4.2vw,4.1rem);line-height:var(--lh);margin-bottom:.8rem}
.lead{color:var(--soft)}
.band{padding:clamp(3.5rem,8vw,7rem) 0}
.band.alt{background:var(--alt)}
.cr{position:absolute;width:1.4rem;height:1.4rem;border:0 solid var(--accent);opacity:.75}
.hud .c1{top:1rem;left:1rem;border-top-width:2px;border-left-width:2px}.hud .c2{top:1rem;right:1rem;border-top-width:2px;border-right-width:2px}
.hud .c3{bottom:1rem;left:1rem;border-bottom-width:2px;border-left-width:2px}.hud .c4{bottom:1rem;right:1rem;border-bottom-width:2px;border-right-width:2px}
.hud{position:absolute;inset:0;pointer-events:none;z-index:6;font:500 .7rem var(--mono);letter-spacing:.2em;text-transform:uppercase;color:var(--muted)}

/* ---------- plates: photos, or drawn stand-ins in a world of their own ---------- */
.plate{position:relative;margin:0;overflow:hidden;border-radius:var(--r);background:linear-gradient(var(--sky1),var(--sky2));isolation:isolate;height:100%;min-height:12rem}
.plate img,.plate-svg{display:block;width:100%;height:100%;object-fit:cover;position:absolute;inset:0}
.plate::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(to top,rgba(0,0,0,${dark ? '.5' : '.24'}),transparent 42%)}
.plate::before{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;background-image:${GRAIN};background-size:220px;opacity:calc(var(--grain) * .9);mix-blend-mode:overlay}
.plate figcaption{position:absolute;left:.7rem;bottom:.7rem;z-index:2;font:600 .7rem var(--mono);letter-spacing:.16em;text-transform:uppercase;color:#fff;background:rgba(0,0,0,.72);padding:.3rem .55rem}
.w-a{--sky1:${t.sky1};--sky2:${t.sky2}}
.w-b{--sky1:color-mix(in oklab,var(--accent) 34%,var(--bg));--sky2:color-mix(in oklab,var(--bg) 88%,#000)}
.w-c{--sky1:color-mix(in oklab,var(--accent2) 40%,var(--bg));--sky2:var(--bg);--accent:var(--accent2);--accent2:${t.accent}}
.w-d{--sky1:color-mix(in oklab,var(--ink) 18%,var(--bg));--sky2:color-mix(in oklab,var(--bg) 70%,var(--accent2))}
.w-iris-b{--accent:${t.accent2};--accent2:${t.accent};--sky1:color-mix(in oklab,${t.accent2} 38%,${t.bg});--sky2:color-mix(in oklab,${t.bg} 80%,${t.accent2});--bg:color-mix(in oklab,${t.bg} 78%,${t.accent2});--flood:${t.flood}}
/* scene colours: everything derives from the tokens, so a world re-colours the whole drawing */
.fx-sc .stars circle,.fl-stars circle{fill:#fff;opacity:.7}
.far path,.far rect{fill:color-mix(in oklab,var(--bg) 82%,var(--accent2))}
.mid path,.mid rect,.mid polygon{fill:color-mix(in oklab,var(--bg) 90%,var(--accent2))}
.near .body{fill:color-mix(in oklab,var(--bg) 94%,#000)}
.near .edge{stroke:color-mix(in oklab,var(--accent2) 34%,transparent);fill:none;stroke-width:1.4}
.near .roofline line{stroke:color-mix(in oklab,var(--bg) 66%,var(--accent2));stroke-width:2}
.near .ridge{stroke:var(--accent);stroke-width:3;fill:none;opacity:.8}
.near .mast{stroke:var(--accent2);stroke-width:3}
.win{fill:var(--accent);opacity:.82}.win.dim{opacity:.26}.win.mid2{opacity:.52}
.focal{fill:#fff6dc;filter:drop-shadow(0 0 14px var(--accent))}
.unit rect.u{fill:color-mix(in oklab,var(--bg) 78%,var(--accent2));stroke:color-mix(in oklab,var(--accent2) 55%,transparent);stroke-width:2}
.unit circle{fill:none;stroke:var(--accent2);stroke-width:2;opacity:.85}.unit line{stroke:color-mix(in oklab,var(--accent2) 60%,transparent);stroke-width:2}.unit .cap{fill:var(--accent);opacity:.55}

/* ---------- hero: film (pinned, scroll-scrubbed zoom-through) ---------- */
.film{position:relative;background:var(--bg);color:var(--ink);--f:0;--bar:0}
.film-stage{position:relative;min-height:100svh;overflow:hidden;isolation:isolate;display:flex;background:var(--bg)}
html.fx:not(.still) .film{height:var(--runway)}
html.fx:not(.still) .film-stage{position:sticky;top:0;height:100svh;min-height:0;display:block}
.fl{position:absolute;inset:0;pointer-events:none}.fl svg{width:100%;height:100%;display:block;overflow:visible}
.fl-world{overflow:visible}
@media(min-width:60rem){.fl-world{transform:translateX(15vw)}}
.fl-scrim{background:linear-gradient(to top,color-mix(in oklab,var(--bg) 94%,transparent) 0,color-mix(in oklab,var(--bg) 80%,transparent) 45%,color-mix(in oklab,var(--bg) 38%,transparent) 72%,transparent 100%)}
@media(min-width:60rem){.fl-scrim{background:linear-gradient(90deg,color-mix(in oklab,var(--bg) 86%,transparent) 0,color-mix(in oklab,var(--bg) 55%,transparent) 42%,transparent 72%)}}.fl-far,.fl-mid,.fl-near,.fl-stars{will-change:transform;transform-origin:50% 50%}
.fl-sky{background:linear-gradient(var(--sky1),var(--sky2) 70%)}
canvas.aur,canvas.prt{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none}
canvas.aur.fl{opacity:.9}
.fl-glow{background:radial-gradient(70% 45% at 50% 82%,color-mix(in oklab,var(--accent) 34%,transparent),transparent 72%)}
.fl-flood{background:var(--flood);opacity:0}
.fl-sun{opacity:var(--f,0)}.fl-sun .wl-move{transform:translateX(calc((1 - var(--p,1)) * 220px))}
.wl-shade{fill:color-mix(in oklab,var(--accent) 38%,#4a2e0c);opacity:.17}.wl-beam path{fill:var(--flood);opacity:.6}.wl-lit{fill:var(--flood)}
html.fx-off :is(canvas.aur,canvas.prt,.fl-grain,.fl-glow,.fl-sun,.ft-sun-bg,.foot-mark){display:none}html.fx-off .ft-sun{background:var(--flood)}html.fx.fx-off .marq-in{animation:none}
.ft-sun{position:relative;isolation:isolate;overflow:hidden;background:color-mix(in srgb,var(--flood) 83%,color-mix(in oklab,var(--accent) 38%,#4a2e0c));color:var(--deep);padding:2.6rem 1.5rem 3rem}.ft-sun .chip{color:var(--deep)}
.ft-sun-bg{position:absolute;inset:0;z-index:-1;pointer-events:none}.ft-sun-bg svg{position:absolute;inset:0;width:100%;height:100%;display:block;overflow:visible}
@media(max-width:47.99rem){.ft-sun-bg svg{inset:auto -20% -6% auto;width:auto;aspect-ratio:16/9}}
@media(max-width:59.99rem){.fl-sun svg{transform:translateX(-26vw)}}
.fl-grain{inset:-50%;opacity:var(--grain);background-image:${GRAIN};mix-blend-mode:overlay}
.fl-vig{background:radial-gradient(120% 90% at 50% 45%,transparent 52%,rgba(0,0,0,.6) 100%)}
.fl-bar{position:absolute;left:0;right:0;height:calc(var(--bar,0) * 1svh);background:#000;z-index:5;pointer-events:none}.fl-bar.t{top:0}.fl-bar.b{bottom:0}
.fl-beat{display:none;flex-direction:column;justify-content:flex-end;padding:7rem 6vw 9rem;z-index:3;color:var(--ink)}
@media(min-width:60rem){.fl-beat{justify-content:center;padding:7rem 7vw 5rem}}
.fl-b0{display:flex;position:relative;align-self:center;width:100%;max-width:80rem}
html.fx:not(.still) .fl-beat{display:flex;position:absolute;inset:0;opacity:var(--vis,0);pointer-events:none;max-width:none;align-self:auto;color:color-mix(in oklab,var(--ink) calc((1 - var(--tf,0)) * 100%),var(--deep))}
html.fx:not(.still) .fl-beat.on{pointer-events:auto}
html.fx:not(.still) .fl-beat .chip{color:color-mix(in oklab,var(--accent-text) calc((1 - var(--tf,0)) * 100%),var(--deep))}
.fl-beat h1,.fl-beat h2{font-size:clamp(2.6rem,1rem + 7vw,7.6rem);line-height:var(--lh);margin:0;max-width:14ch;letter-spacing:${m.look.font.track}}
.fl-beat h1{font-size:clamp(2.4rem,1rem + 5.6vw,6rem);max-width:16ch}.fl-beat h1.long{font-size:clamp(2.2rem,1rem + 4.4vw,4.8rem);max-width:20ch}
@media(max-width:47.99rem){.fl-bar{height:calc(var(--bar,0) * .45svh)}.fl-beat .chips{display:none}}
html.fx:not(.still) .fl-beat .ln>span{transform:translateY(calc((1 - clamp(0,var(--v,1) * 1.9 - var(--k,0) * .38,1)) * 112% - var(--x,0) * 112%))}
.fl-p{margin:1.6rem 0 0;max-width:34ch;font-size:clamp(1.02rem,.9rem + .5vw,1.3rem);line-height:1.5;color:color-mix(in oklab,var(--ink) 88%,var(--bg));text-shadow:0 1px 16px color-mix(in oklab,var(--bg) 85%,transparent)}
html.fx:not(.still) .fl-p{opacity:calc(var(--v,1) * (1 - var(--x,0)));color:color-mix(in oklab,color-mix(in oklab,var(--ink) 88%,var(--bg)) calc((1 - var(--tf,0)) * 100%),var(--deep));text-shadow:none}
html.fx:not(.still) .fl-beat .chip{opacity:calc(var(--v,1) * (1 - var(--x,0)))}
.fl-beat .ctas,.fl-beat .chips{position:relative}
html.fx:not(.still) .fl-beat:not(.on) .ctas,html.fx:not(.still) .fl-beat:not(.on) .chips{visibility:hidden}
.hud-ch{position:absolute;left:5vw;bottom:2.4rem;color:color-mix(in oklab,var(--ink) calc((1 - var(--tf,0)) * 100%),var(--deep))}.hud-ch .bn{color:color-mix(in oklab,var(--accent-text) calc((1 - var(--tf,0)) * 100%),var(--deep));font-weight:600}
.hud-pc{position:absolute;right:5vw;bottom:2.4rem;color:color-mix(in oklab,var(--muted) calc((1 - var(--tf,0)) * 100%),var(--deep))}
@media(max-width:47.99rem){.hud-ch,.hud-pc{bottom:5.6rem}.hud .c3,.hud .c4{bottom:5rem}}
.hud-rail{position:absolute;right:3vw;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:12px}
.hud-rail span{display:block;width:2px;height:30px;background:color-mix(in oklab,var(--ink) 24%,transparent);position:relative}.hud-rail span::after{content:"";position:absolute;inset:0;background:var(--accent);transform-origin:0 0;transform:scaleY(var(--t,0))}
html:not(.fx) .hud-ch,html:not(.fx) .hud-rail,html:not(.fx) .hud-pc,.still .hud-ch,.still .hud-rail,.still .hud-pc{display:none}
.fl-hint{position:absolute;left:50%;bottom:1.4rem;transform:translateX(-50%);z-index:5;margin:0;font:500 .66rem var(--mono);letter-spacing:.3em;text-transform:uppercase;color:var(--muted);text-align:center;display:none}
html.fx:not(.still) .fl-hint{display:block;opacity:calc(1 - var(--p,0) * 30)}
.fl-hint::after{content:"";display:block;width:1px;height:34px;margin:10px auto 0;background:linear-gradient(var(--accent),transparent);animation:hint 1.8s ease-in-out infinite;transform-origin:0 0}
@keyframes hint{0%{transform:scaleY(0)}60%{transform:scaleY(1)}100%{transform:scaleY(1);opacity:0}}
.film-text{list-style:none;margin:0;padding:3rem 1.25rem;display:grid;gap:2rem;background:var(--alt);color:var(--ink)}
.film-text li{max-width:var(--max);margin:0 auto;width:100%}.film-text h2{font-size:clamp(1.8rem,1rem + 3vw,3rem)}
html.fx:not(.still) .film-text{display:none}
.film-fade{display:none}
html.fx:not(.still) .film-fade{display:block;height:34svh;background:linear-gradient(var(--flood),var(--bg))}
@media(prefers-reduced-motion:no-preference){.fl-stars circle{animation:tw 4s ease-in-out infinite alternate}@keyframes tw{from{opacity:.15}to{opacity:.9}}.fl-stars circle:nth-child(3n){animation-delay:-1.3s}.fl-stars circle:nth-child(3n+1){animation-delay:-2.6s}}

/* ---------- hero: iris (a second world revealed through a growing circle) ---------- */
.iris{position:relative;background:var(--bg);color:var(--ink);--ir:0vmax}
.iris-stage{position:relative;overflow:hidden;isolation:isolate;display:grid}
.ir-a,.ir-b{position:relative;min-height:100svh;display:flex;align-items:center;overflow:hidden;background:linear-gradient(var(--sky1),var(--sky2) 75%);color:var(--ink)}
.ir-a{z-index:1;filter:brightness(var(--dim,1))}
.ir-b{color:var(--ink)}
.irs{position:absolute;inset:0;width:100%;height:100%;z-index:0}
.ir-copy{position:relative;z-index:3;padding:7rem 7vw 5rem;max-width:80rem;width:100%}
@media(max-width:47.99rem){.ir-copy{align-self:flex-end;padding:6rem 6vw 6.5rem}.ir-a,.ir-b{align-items:flex-end}.ir-copy .chips{display:none}}
.ir-copy h1,.ir-copy h2{font-size:clamp(2.3rem,1rem + 5.2vw,5.8rem);line-height:var(--lh);max-width:16ch;margin:0}
html.fx:not(.still) .iris{height:240svh}
html.fx:not(.still) .iris-stage{position:sticky;top:0;height:100svh;display:block}
html.fx:not(.still) .ir-a,html.fx:not(.still) .ir-b{position:absolute;inset:0;min-height:0}
html.fx:not(.still) .ir-b{z-index:2;clip-path:circle(var(--ir) at 50% 68%)}
html.fx:not(.still) .ir-a .ir-copy{opacity:var(--ca,1)}html.fx:not(.still) .ir-b .ir-copy{opacity:var(--cb,0)}
html.fx:not(.still) .ir-a.off,html.fx:not(.still) .ir-b.off{visibility:hidden}
.ir-b{margin-top:0}
html:not(.fx) .ir-b,.still .ir-b{clip-path:none}
@media(prefers-reduced-motion:no-preference){.irs{animation:drift 26s ease-in-out infinite alternate}@keyframes drift{from{transform:scale(1)}to{transform:scale(1.07) translate3d(-1%,-1%,0)}}}

/* ---------- hero: arch (editorial, light, mask lines + parallax plates) ---------- */
.arch{position:relative;overflow:hidden;padding:8.5rem 0 4rem;background:var(--bg);isolation:isolate}
.arch .aur{opacity:.8;z-index:-1}
.arch-in{display:grid;gap:3rem;align-items:center}
@media(min-width:60rem){.arch-in{grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:5rem}.arch.flip .arch-copy{order:2}}
.arch h1{font-size:clamp(3rem,1rem + 7.4vw,7.6rem);line-height:var(--lh);max-width:13ch;margin:0 0 1.4rem}
.arch .lead{font-size:clamp(1.05rem,.95rem + .6vw,1.35rem);max-width:32rem}
.arch-media{position:relative;min-height:26rem}
.arch-main{width:78%;margin-left:auto;aspect-ratio:3/4}
.arch-main .plate{border-radius:999px 999px 0 0;min-height:0}
.arch-small{position:absolute;left:0;bottom:-1.5rem;width:44%;aspect-ratio:1/1}.arch-small .plate{border-radius:50%;border:.5rem solid var(--bg);min-height:0}
.arch-note{margin-top:3rem!important;font:600 .72rem var(--mono);letter-spacing:.2em;text-transform:uppercase;color:var(--muted)}

/* ---------- hero: poster (type-led, chamfered plate, stage card) ---------- */
.poster{position:relative;overflow:hidden;background:var(--bg);padding:8.5rem 0 0;isolation:isolate}
.grid-bg{position:absolute;inset:0;z-index:-1;background-image:linear-gradient(color-mix(in oklab,var(--ink) 7%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in oklab,var(--ink) 7%,transparent) 1px,transparent 1px);background-size:56px 56px;mask-image:linear-gradient(to bottom,#000 30%,transparent 95%);-webkit-mask-image:linear-gradient(to bottom,#000 30%,transparent 95%)}
.poster canvas.prt{z-index:-1}
.poster h1.long{font-size:clamp(2.8rem,1rem + 6.6vw,7.2rem)}
.arch h1.long{font-size:clamp(2.6rem,1rem + 5.4vw,6rem)}
.ir-copy h1.long{font-size:clamp(2.1rem,1rem + 4.2vw,4.8rem)}
.poster h1{font-size:clamp(3.4rem,1rem + 11vw,11rem);line-height:.9;max-width:none;margin:0 0 2rem;letter-spacing:${m.look.font.track}}
.poster-grid{display:grid;gap:2.5rem;align-items:end;padding-bottom:3rem}
@media(min-width:60rem){.poster-grid{grid-template-columns:minmax(0,.85fr) minmax(0,1.15fr)}}
.poster .lead{font-size:clamp(1.05rem,.95rem + .6vw,1.3rem);max-width:30rem}
.poster-plate{position:relative;aspect-ratio:16/10;clip-path:${cut('2.2rem')}}.poster-plate .plate{border-radius:0}
.stage-card{list-style:none;margin:1rem 0 0;padding:0;display:grid;grid-template-columns:repeat(4,1fr);gap:.5rem;font:600 .72rem var(--mono);letter-spacing:.14em;text-transform:uppercase}
.stage-card li{padding:.7rem .6rem;border-top:3px solid color-mix(in oklab,var(--ink) 22%,transparent);color:var(--muted);display:flex;flex-direction:column;gap:.2rem}.stage-card li:first-child{border-color:var(--accent);color:var(--ink)}.stage-card .bn{color:var(--accent-text)}
@media(max-width:34rem){.stage-card{grid-template-columns:repeat(2,1fr)}}
.statbar-wrap{background:var(--deep);color:var(--on-deep);position:relative;z-index:1}
.statbar{list-style:none;margin:0;padding:1.4rem 0;display:grid;gap:1.2rem;grid-template-columns:repeat(auto-fit,minmax(10rem,1fr))}
.statbar li{display:flex;flex-direction:column;gap:.15rem}.statbar .fact-k{color:var(--soft-deep)}.statbar .fact-big{color:var(--accent-text);font:var(--dw) 2rem/1 var(--display)}.statbar .fact-v a{color:var(--on-deep)}.statbar .fact-v{color:var(--on-deep)}

.chips{margin-top:1.4rem}.chips li{background:color-mix(in oklab,var(--surface2) 80%,transparent);border-color:color-mix(in oklab,var(--ink) 14%,transparent);backdrop-filter:blur(8px)}
.chips .fact-v{color:var(--ink)}.chips .fact-v a{color:var(--accent-text)}.chips .fact-k{color:var(--muted)}

/* ---------- marquee ---------- */
.marq{position:relative;overflow:hidden;border-block:1px solid var(--line);background:var(--alt);padding:1.1rem 0;font:var(--dw) clamp(1.1rem,.9rem + 1.4vw,2rem)/1.2 var(--display);${m.look.font.caps ? 'text-transform:uppercase;' : ''}letter-spacing:${m.look.font.track}}
.marq-in{display:flex;width:max-content}
.marq .track{display:flex;flex:none;gap:0;list-style:none;margin:0;padding:0;align-items:center}
.marq li{white-space:nowrap;padding:0 1.6rem;display:flex;align-items:center;gap:3.2rem;color:var(--ink)}.marq li::after{content:"";width:.55rem;height:.55rem;background:var(--accent);transform:rotate(45deg);flex:none}
@media(prefers-reduced-motion:no-preference){html.fx .marq-in{animation:marq 46s linear infinite}html.fx .marq.paused .marq-in{animation-play-state:paused}@keyframes marq{to{transform:translateX(-50%)}}}
html:not(.fx) .marq-in,.still .marq-in{width:auto;flex-wrap:wrap}html:not(.fx) .marq .track,.still .marq .track{flex:1 1 auto;flex-wrap:wrap;row-gap:.4rem}html:not(.fx) .marq .track[aria-hidden],.still .marq .track[aria-hidden]{display:none}
html:not(.fx) .marq-pause,.still .marq-pause{display:none}
html:not(.fx) .marq-in,.still .marq-in{max-width:100%;box-sizing:border-box;padding-inline:max(1.25rem,calc((100% - var(--max)) / 2 + 1.25rem))}:is(html:not(.fx),.still) .marq li{white-space:normal;padding:0 2.4rem 0 0;gap:.9rem;align-items:flex-start}:is(html:not(.fx),.still) .marq li::after{content:none}:is(html:not(.fx),.still) .marq li::before{content:"";width:.55rem;height:.55rem;background:var(--accent);transform:rotate(45deg);flex:none;margin-top:calc(.6em - .275rem)}
.marq-pause{position:absolute;right:.7rem;top:50%;transform:translateY(-50%);z-index:2;font:600 .68rem var(--mono);letter-spacing:.14em;text-transform:uppercase;background:var(--card);color:var(--ink);border:1px solid var(--line);padding:.45rem .7rem;cursor:pointer;min-height:32px}

/* ---------- counters ---------- */
.statband{border-bottom:1px solid var(--line);background:var(--bg)}
.stats{list-style:none;margin:0 auto;padding:clamp(2rem,5vw,3.4rem) 1.25rem;display:grid;gap:1.6rem 2rem;grid-template-columns:repeat(auto-fit,minmax(11rem,1fr))}
.stats .num{display:block;font:var(--dw) clamp(3rem,2rem + 4vw,5.6rem)/.95 var(--display);color:var(--accent-text);letter-spacing:${m.look.font.track};font-variant-numeric:tabular-nums}
.stats .lbl{display:block;margin-top:.5rem;color:var(--muted);font-size:.95rem}.stats .lbl a{color:inherit}

/* ---------- services: sticky story ---------- */
.story-grid{display:grid;gap:2rem}
.story-i{padding:1.6rem 0;border-top:1px solid var(--line)}
.story-i .sn{font:600 .74rem var(--mono);letter-spacing:.2em;color:var(--accent-text)}
.story-i h3{font-size:clamp(1.6rem,1.1rem + 1.8vw,2.6rem);line-height:1.05;margin:.4rem 0 .6rem}.story-i h3 a{color:inherit;text-decoration:none}
.story-i p{color:var(--soft);max-width:34rem}.sp-m{margin-top:1rem;aspect-ratio:16/10}.sp-m .plate{min-height:0}
.story-right{display:none}
@media(min-width:60rem){
  .story-grid{grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);gap:5rem}
  .story-head{padding-bottom:2rem}
  .story-i{min-height:58svh;display:flex;flex-direction:column;justify-content:center;opacity:.42;transition:opacity .5s var(--ease)}.story-i.on{opacity:1}
  html:not(.fx) .story-i,.still .story-i{opacity:1;min-height:0}
  .sp-m{display:none}
  .story-right{display:block}
  .story-stage{position:sticky;top:12svh;height:76svh;border-radius:var(--r);overflow:hidden;background:var(--surface)}
  .story-plate{position:absolute;inset:0;opacity:0;transform:scale(1.04);transition:opacity .7s var(--ease),transform 1.1s var(--ease)}.story-plate.on{opacity:1;transform:none}
  html:not(.fx) .story-plate:first-child,.still .story-plate:first-child{opacity:1;transform:none}
  .story-plate .plate{border-radius:0;min-height:0}
}

/* ---------- services: missions (HUD bento) ---------- */
.miss{list-style:none;margin:0;padding:0;display:grid;gap:1rem;grid-template-columns:repeat(6,1fr)}
.mi{position:relative;grid-column:span 6;background:var(--surface2);border:1px solid color-mix(in oklab,var(--ink) 12%,transparent);padding:1.5rem 1.5rem 1.7rem;overflow:hidden;isolation:isolate;${chamfer ? `clip-path:${cut('1.3rem')};border-radius:0;` : 'border-radius:var(--r);'}transition:transform .3s var(--ease),border-color .3s}
.mi::before{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(22rem circle at var(--mx,50%) var(--my,0%),color-mix(in oklab,var(--accent) 22%,transparent),transparent 62%);opacity:0;transition:opacity .35s}
.mi:hover::before,.mi:focus-within::before{opacity:1}.mi:hover{border-color:color-mix(in oklab,var(--accent) 60%,transparent)}
.mi-n{display:block;font:600 .72rem var(--mono);letter-spacing:.2em;color:var(--accent-text);margin-bottom:2.4rem}
.mi h3{font-size:clamp(1.35rem,1rem + 1vw,1.9rem);margin:0 0 .5rem}.mi h3 a{color:inherit;text-decoration:none}.mi h3 a::after{content:"";position:absolute;inset:0}
.mi p{margin:0;color:var(--soft);max-width:34rem}
.mi-arrow{position:absolute;right:1.3rem;bottom:1.1rem;font-size:1.4rem;color:var(--accent-text);transition:transform .3s var(--ease)}.mi:hover .mi-arrow{transform:translateX(5px)}
@media(min-width:40rem){.mi.s2,.mi.s3{grid-column:span 3}.mi.s6,.mi.lo{grid-column:span 6}}
@media(min-width:62rem){.mi.s2{grid-column:span 2}.mi.s3{grid-column:span 3}.mi.s6{grid-column:span 6}.mi.lo.s2{grid-column:span 2}.mi.lo.s3{grid-column:span 3}.mi{min-height:15rem}}

/* ---------- services: rows ---------- */
.r2{list-style:none;margin:0;padding:0;border-top:1px solid var(--ink)}
.r2 a{display:grid;grid-template-columns:3rem 1fr;gap:.2rem 1rem;padding:1.4rem .2rem;border-bottom:1px solid var(--line);text-decoration:none;color:var(--ink);align-items:baseline;position:relative;transition:padding .4s var(--ease),background .3s}
.r2-n{font:600 .74rem var(--mono);letter-spacing:.18em;color:var(--accent-text)}
.r2-t{font:var(--dw) clamp(1.6rem,1rem + 2.6vw,3.2rem)/1.05 var(--display);letter-spacing:${m.look.font.track}}
.r2-d{grid-column:2;color:var(--soft);max-width:36rem}.r2-a{display:none;font-size:1.6rem;color:var(--accent-text)}
.r2 a:hover{padding-left:1rem;background:color-mix(in oklab,var(--accent) 8%,transparent)}
@media(min-width:56rem){.r2 a{grid-template-columns:4rem minmax(0,1.1fr) minmax(0,1fr) 2rem;align-items:center}.r2-d{grid-column:auto}.r2-a{display:block}}

/* ---------- photo layouts ---------- */
.bento{display:grid;gap:.8rem;grid-template-columns:repeat(2,1fr);grid-auto-rows:11rem}
.bn-i{min-width:0}.bn-i .plate{min-height:0}
.bn-i.b0{grid-column:span 2;grid-row:span 2}
@media(min-width:56rem){.bento{grid-template-columns:repeat(6,1fr);grid-auto-rows:13rem}.bn-i.b0{grid-column:span 4;grid-row:span 2}.bn-i.b1{grid-column:span 2}.bn-i.b2{grid-column:span 2}.bn-i.b3{grid-column:span 3}.bn-i.b4{grid-column:span 3}.bn-i.b5{grid-column:span 6}}
.strip{display:flex;gap:1rem;overflow-x:auto;scroll-snap-type:x mandatory;padding:0 max(1.25rem,calc((100vw - var(--max)) / 2 + 1.25rem)) 1.4rem;scrollbar-width:thin;scrollbar-color:var(--accent) transparent}
.fs-i{flex:none;width:min(78vw,30rem);aspect-ratio:4/5;scroll-snap-align:center}.fs-i .plate{min-height:0}
.strip:focus-visible{outline:3px solid var(--accent);outline-offset:-3px}
.off{display:grid;gap:1.4rem}.of-i .plate{min-height:0;aspect-ratio:4/3}
@media(min-width:56rem){.off{grid-template-columns:repeat(12,1fr);gap:1.6rem;align-items:start}.of-i.o0{grid-column:1/8}.of-i.o0 .plate{aspect-ratio:5/4}.of-i.o1{grid-column:8/13;margin-top:6rem}.of-i.o1 .plate{aspect-ratio:3/4}.of-i.o2{grid-column:2/6;margin-top:-3rem}.of-i.o3{grid-column:6/13;margin-top:2rem}.of-i.o3 .plate{aspect-ratio:16/9}}
.cmp{position:relative;aspect-ratio:16/9;overflow:hidden;border-radius:var(--r);--c:50%;touch-action:pan-y}
.cmp-layer{position:absolute;inset:0}.cmp-layer .plate{border-radius:0;min-height:0}
.cmp-top{clip-path:inset(0 0 0 var(--c))}
.cmp-ill .cmp-layer:first-child .plate{filter:saturate(.35) brightness(.78) contrast(1.05)}
.cmp-bar{position:absolute;top:0;bottom:0;left:var(--c);width:3px;margin-left:-1.5px;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.35);z-index:3;pointer-events:none}
.cmp-bar::after{content:"";position:absolute;top:50%;left:50%;width:2.6rem;height:2.6rem;margin:-1.3rem;border-radius:50%;background:#fff;box-shadow:0 2px 14px rgba(0,0,0,.4)}
.cmp input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:ew-resize;z-index:4;margin:0}.cmp input:focus-visible+*{outline:none}
.cmp:focus-within{outline:3px solid var(--accent);outline-offset:3px}
.cmp-tag{position:absolute;top:1rem;z-index:3;background:rgba(0,0,0,.62);color:#fff;font:600 .68rem var(--mono);letter-spacing:.16em;text-transform:uppercase;padding:.4rem .65rem}.cmp-tag.l{left:1rem}.cmp-tag.r{right:1rem}

/* ---------- statement: words brighten with scroll ---------- */
.statement{background:var(--bg)}
.st-p{font:var(--dw) clamp(1.7rem,1rem + 3.2vw,3.6rem)/1.15 var(--display);letter-spacing:${m.look.font.track};max-width:24ch;margin:0;max-width:min(60rem,100%)}
html.fx:not(.still) .st-p .w{opacity:.2;transition:opacity .5s var(--ease)}
html.fx:not(.still) .st-p .w.lit{opacity:1}

/* ---------- process: scroll-drawn timeline ---------- */
.tl{list-style:none;margin:0;padding:0 0 0 2.2rem;position:relative;--p:1}
html.fx:not(.still) .tl{--p:0}
.tl::before{content:"";position:absolute;left:.55rem;top:.4rem;bottom:.4rem;width:2px;background:var(--line)}
.tl::after{content:"";position:absolute;left:.55rem;top:.4rem;bottom:.4rem;width:2px;background:var(--accent);transform-origin:0 0;transform:scaleY(var(--p))}
.tl li{position:relative;padding:0 0 3rem}.tl li:last-child{padding-bottom:0}
.tl li::before{content:"";position:absolute;left:-2.05rem;top:.45rem;width:.9rem;height:.9rem;border-radius:50%;background:var(--bg);border:2px solid var(--accent)}
.tl-n{font:600 .74rem var(--mono);letter-spacing:.2em;color:var(--accent-text)}.tl h3{font-size:clamp(1.5rem,1.1rem + 1.6vw,2.4rem);margin:.3rem 0 .4rem}.tl p{color:var(--soft);max-width:32rem;margin:0}
@media(min-width:56rem){.tl{max-width:60rem;margin:0 auto;padding:0}.tl::before,.tl::after{left:50%;margin-left:-1px}.tl li{width:50%;padding:0 3.5rem 4rem 0;text-align:right}.tl li:nth-child(even){margin-left:50%;padding:0 0 4rem 3.5rem;text-align:left}.tl li::before{left:auto;right:-.45rem}.tl li:nth-child(even)::before{right:auto;left:-.45rem}.tl p{margin-left:auto}.tl li:nth-child(even) p{margin-left:0}}

/* ---------- reviews ---------- */
.rv2{display:flex;flex-wrap:wrap;align-items:center;gap:1.4rem 3rem}
.rv-big{margin:0;font:var(--dw) clamp(5rem,12vw,9rem)/.9 var(--display);color:var(--accent-text);letter-spacing:${m.look.font.track}}.rv-big .stars{font-size:.45em;vertical-align:.5em;margin-right:.15em}

/* ---------- closing ---------- */
.cta{position:relative;overflow:hidden;background:var(--deep);color:var(--on-deep);padding:clamp(4rem,9vw,8rem) 0;isolation:isolate}
.cta::before{display:none}
.cta h2{font-size:clamp(2.1rem,1rem + 4.4vw,4.8rem);line-height:var(--lh);color:var(--on-deep);max-width:20ch;margin:0 0 2.2rem}
.cta .chip{color:var(--accent-text)}
.cta-btns{display:flex;flex-wrap:wrap;gap:.8rem;margin-top:2.4rem}
.cta-title{text-align:center}.cta-title h2{margin-left:auto;margin-right:auto}.cta-title .cta-btns{justify-content:center}.cta-title canvas.aur{z-index:-1;opacity:.6}
.cta-title::before,.cta-title::after{display:block;content:"";position:absolute;left:0;right:0;height:9%;background:#000;top:0;border:0;border-radius:0;width:auto;opacity:1}.cta-title::after{top:auto;bottom:0}
.cta-hud .cta-in{display:flex;flex-wrap:wrap;gap:2rem;justify-content:space-between;align-items:end}.cta-hud canvas.prt{z-index:-1}
.cta-plain .cta-in{display:flex;flex-wrap:wrap;gap:1.5rem 3rem;align-items:center;justify-content:space-between}.cta-plain h2{font-size:clamp(2rem,1rem + 4vw,4.2rem);margin:0}
.cta-in{position:relative}
.cta h2,.cta p{color:var(--on-deep)}
.cta .btn-call{background:var(--accent);border-color:var(--accent);color:var(--on-spark)}

/* ---------- footer: oversized wordmark ---------- */
.foot{position:relative;overflow:hidden}
.foot-mark{display:block;font:var(--dw) clamp(4rem,17vw,16rem)/.8 var(--display);letter-spacing:${m.look.font.track};${m.look.font.caps ? 'text-transform:uppercase;' : ''}color:color-mix(in oklab,var(--ink) 8%,transparent);white-space:nowrap;margin:2.4rem 0 -1.2rem;user-select:none;pointer-events:none}

/* ---------- pages inside use the same type and tokens ---------- */
.page-head h1{font-size:clamp(2.4rem,1rem + 5vw,5rem);line-height:var(--lh)}
${dark ? '.card,.tile,.form{background:var(--surface2)}' : ''}
body::selection{background:var(--accent);color:var(--on-spark)}
@media(prefers-reduced-motion:reduce){.sp-bar{display:none}.fl-hint{display:none}}
@media print{.sp-bar,.fl-hint,canvas,.marq-pause{display:none!important}.film,.iris{height:auto!important}.film-stage,.iris-stage{position:relative!important;height:auto!important}[data-rv]{opacity:1!important;transform:none!important}}
`
}
