// Image accordion (named effect 7): the panel under the pointer, or holding
// keyboard focus, opens; the last one opened stays open. Styling and the
// desktop-only rule live in accordion.css. No libraries.
document.querySelectorAll('.acc').forEach((row) => {
  const panels = [...row.children]
  const open = (p) => panels.forEach((x) => x.classList.toggle('is-open', x === p))
  panels.forEach((p) => {
    p.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') open(p) })
    p.addEventListener('focusin', () => open(p))
  })
  open(panels.find((p) => p.classList.contains('is-open')) || panels[0])
})
