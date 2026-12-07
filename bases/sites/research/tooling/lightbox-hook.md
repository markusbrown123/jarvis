# Lightbox hook: the four lines added to sitegen/sitegen.mjs (2026-12-07)

`sitegen/sitegen.mjs` also carries another job's uncommitted premium-generator edits, so these four lines are not in the
commit (committing the file would commit that job's work). The new files ARE committed and self-contained:
`sitegen/fx/lightbox.js`, `sitegen/fx/lightbox.mjs`, `sitegen/fx/lightbox.test.mjs`. Whoever commits sitegen.mjs
keeps these four lines:

1. import (next to the fxCss import):
   `import { lightboxCss, wantsLightbox } from './fx/lightbox.mjs'`
2. stylesheet (end of the css template, after fxCss):
   `${m.fx ? fxCss(m) : ''}${wantsLightbox(m) ? lightboxCss() : ''}`
3. head (after the cinematic.js script tag, inside the `m.fx` block):
   `${wantsLightbox(m) ? '<script src="/assets/lightbox.js" defer></script>\n' : ''}`
4. asset copy (after `files['assets/cinematic.js'] = true`):
   `if (wantsLightbox(m)) { writeFileSync(join(outDir, 'assets/lightbox.js'), readFileSync(join(FX_DIR, 'lightbox.js'), 'utf8')); files['assets/lightbox.js'] = true }`

Test: `node --test sitegen/fx/lightbox.test.mjs` (7 tests, Playwright from ~/premium-client-redesigns).
