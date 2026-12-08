// Before/after slider (named effect 2): the range input moves the split.
// Styling and markup are in before-after.css. No libraries.
document.querySelectorAll('.ba').forEach((fig) => {
  const r = fig.querySelector('.ba-range'); if (!r) return
  const set = () => { fig.style.setProperty('--pos', `${r.value}%`); r.setAttribute('aria-valuetext', `${r.value}% before, ${100 - r.value}% after`) }
  r.addEventListener('input', set); set()
})
