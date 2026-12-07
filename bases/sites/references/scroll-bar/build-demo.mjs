// Assembles recipes-demo.html from the fenced r1..r8 blocks in ../../SCROLL_BAR.md so the tested page IS the documented code.
import fs from 'fs';
const md = fs.readFileSync(new URL('../../SCROLL_BAR.md', import.meta.url), 'utf8');
const get = (kind, n) => [...md.matchAll(new RegExp('```' + kind + ' r' + n + '\\n([\\s\\S]*?)```', 'g'))].map(m => m[1]).join('\n');
const html = n => get('html', n), css = n => get('css', n), js = n => get('js', n);
const allCss = [1, 2, 3, 4, 5, 6, 7, 8].map(css).join('\n');
const allJs = [1, 2, 3, 4, 5, 6, 7, 8].map(js).join('\n');
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Scroll bar recipes (test page)</title>
<style>
:root{--accent:#c9a45c}*{box-sizing:border-box}body{margin:0;background:#0b0f14;color:#ece6da;font:400 1.05rem/1.5 Georgia,serif}
.hero{min-height:100svh;display:grid;place-content:center;padding:2rem;position:relative}.hero img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.35}
.hero h1{position:relative;font:300 clamp(2.6rem,9vw,8rem)/.95 Georgia,serif;margin:0;max-width:14ch}
.block{padding:12vh 6vw}.block h2{font:300 clamp(2rem,6vw,5rem)/1 Georgia,serif;margin:0}.end{height:60svh;display:grid;place-content:center}
${allCss}
</style></head><body>
${html(1)}
${html(2)}
<header class="hero"><img data-preload src="demo-assets/room-a.jpg" alt=""><h1 data-lines data-hold>Built for the hour after sunset</h1></header>
<div class="block"><h2 data-lines>Scroll the whole thing</h2></div>
<div id="s-seq" data-hud="1:42">${html(5)}</div>
<div id="s-pin">${html(4)}</div>
<div class="block"><h2 data-lines>A walk through the house</h2></div>
<div id="s-vs">${html(6)}</div>
<div id="s-portal">${html(7)}</div>
${html(8)}
<div class="end"><h2 data-lines>The end</h2></div>
<script src="https://cdn.jsdelivr.net/npm/lenis@1.3.26/dist/lenis.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/ScrollTrigger.min.js"></script>
<script>
${allJs}
</script></body></html>`;
fs.writeFileSync(new URL('./recipes-demo.html', import.meta.url), page);
console.log('built', page.length, 'bytes');
