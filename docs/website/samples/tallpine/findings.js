// Inspection findings: a pin or a list item selects one finding; the photo stays still,
// the pin's outline changes and one explanation panel updates. The list carries the same text.
(() => {
  const MEANS = [
    '<b>Scope: reflash the chimney.</b> Water runs into the roof deck through this gap. This is the leak, and it gets fixed whatever else we decide.',
    '<b>Scope: the count decides.</b> We count hits in a 10-by-10-foot square on each slope. Hits spread like these usually mean replacing the slope, not patching shingles.',
    '<b>Scope: a new boot.</b> A small part, sealed in the same visit as any repair, so water stops getting in around the pipe.',
    '<b>Scope: reset the edge, rehang the gutter.</b> Water now runs behind the gutter into the fascia board, which is starting to rot. Soft sections of board get replaced.',
  ]
  const panel = document.getElementById('f-panel')
  if (!panel) return
  const text = panel.querySelector('.f-text')
  const controls = [...document.querySelectorAll('.pin, .f-item')]
  controls.forEach((c) => c.setAttribute('aria-pressed', 'false'))
  const select = (i) => {
    controls.forEach((c) => c.setAttribute('aria-pressed', String(+c.dataset.f === i)))
    panel.classList.remove('swap'); void panel.offsetWidth // a fresh selection restarts the fade
    text.innerHTML = MEANS[i]
    panel.classList.add('swap')
  }
  // Signature brush stroke around finding 1 (EFFECTS_STANDARD.md): draws once when the photo comes into view,
  // again when finding 1 is selected. ?fx=off turns it off for the on/off review.
  const mark = document.querySelector('.stroke-mark')
  const draw = () => { if (!mark) return; mark.classList.remove('drawn'); void mark.getBoundingClientRect(); mark.classList.add('drawn') }
  if (new URLSearchParams(location.search).get('fx') === 'off') document.documentElement.classList.add('fx-off')
  else if (mark) {
    try {
      const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) { draw(); io.disconnect() } }, { threshold: 0.5 })
      io.observe(mark)
    } catch (err) { mark.classList.add('drawn') }
  }
  // The report's request button carries the selected finding's concern into the form (the leak is a leak, not hail)
  const cta = document.querySelector('.report .btn[data-concern]')
  const CONCERN = [['leak', 'A leak'], ['hail', 'Hail or wind damage'], ['repair', 'A repair'], ['repair', 'A repair']]
  const carry = (i) => { if (!cta || !CONCERN[i]) return; cta.dataset.concern = CONCERN[i][1]; cta.setAttribute('href', `?concern=${CONCERN[i][0]}#request`) }
  controls.forEach((c) => c.addEventListener('click', () => { const i = +c.dataset.f; select(i); carry(i); if (i === 0) draw() }))
})()
