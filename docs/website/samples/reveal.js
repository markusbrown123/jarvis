// Reveal sections as they scroll in. If this fails, the page shows everything.
try {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { rootMargin: '0px 0px -6% 0px' })
  document.querySelectorAll('.rv').forEach((el) => io.observe(el))
} catch (err) { document.documentElement.classList.remove('js') }
