/** Lightbox module: stylesheet + the page-level switch. The script is fx/lightbox.js (copied to assets/lightbox.js). */

/** Only pages whose business has real photos get the lightbox; drawn stand-ins are not photos. */
export const wantsLightbox = (m) => Boolean(m.fx && m.photos?.length)

export function lightboxCss() {
  return `
/* ---------- lightbox (native <dialog>; the grid is untouched with no JS) ---------- */
.lb-t{cursor:zoom-in}.lb-t:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
html:has(dialog.lb[open]){overflow:hidden}
dialog.lb{border:0;padding:0;margin:0;max-width:none;max-height:none;width:100vw;height:100dvh;background:color-mix(in oklab,#000 92%,transparent);color:#fff;overflow:hidden}
dialog.lb::backdrop{background:#000}
.lb-f{margin:0;height:100%;display:grid;grid-template-rows:1fr auto;place-items:center;padding:clamp(3rem,6vh,4.5rem) clamp(.5rem,4vw,4.5rem) 1rem;gap:.75rem}
.lb-i{max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;border-radius:var(--r,.25rem);min-height:0}
.lb-c{max-width:60ch;text-align:center;font-size:.95rem;line-height:1.45;color:#e8e8e8;text-wrap:balance}
.lb-b{position:absolute;display:grid;place-items:center;width:3rem;height:3rem;border:1px solid rgba(255,255,255,.35);border-radius:50%;background:rgba(0,0,0,.55);color:#fff;font:inherit;font-size:1.8rem;line-height:1;cursor:pointer}
.lb-b:hover{background:rgba(255,255,255,.16)}.lb-b:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.lb-x{top:.75rem;right:.75rem}.lb-p,.lb-n{top:50%;transform:translateY(-50%)}.lb-p{left:.75rem}.lb-n{right:.75rem}
dialog.lb.one .lb-p,dialog.lb.one .lb-n{display:none}
.lb-k{position:absolute;left:0;right:0;top:.9rem;margin:0;text-align:center;font-size:.85rem;letter-spacing:.08em;color:#cfcfcf;pointer-events:none}
@media(prefers-reduced-motion:no-preference){dialog.lb[open]{animation:lbin .22s ease-out}@keyframes lbin{from{opacity:0}to{opacity:1}}}
@media(max-width:40rem){.lb-p,.lb-n{top:auto;bottom:.75rem;transform:none}.lb-f{padding-bottom:4.5rem}}
@media print{dialog.lb{display:none!important}}
`
}
