// Live call assistant, served as responder.js with `const DATA = {...}` in front (see responder.mjs).
// The transcript lives in this page's memory only: no audio is kept and no text is saved.
;(() => {
  'use strict'
  const $ = (s, el = document) => el.querySelector(s)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition
  const base = location.pathname.replace(/\/[^/]*$/, '')
  const URLS = { suggest: base + '/suggest', outcome: base + '/outcome' }
  const topicRes = DATA.topics.map((t) => ({ ...t, rx: new RegExp(t.re, t.flags) }))
  const topicOf = (text) => topicRes.find((t) => t.rx.test(text))?.id ?? null
  const labelOf = (id) => DATA.topics.find((t) => t.id === id)?.label ?? ''

  const css = `
#live-ov{position:fixed;inset:0;z-index:50;background:var(--bg);color:var(--ink);display:none;grid-template-rows:auto auto 1fr;font:16px/1.45 system-ui,-apple-system,Segoe UI,sans-serif}
#live-ov.open{display:grid}
#live-ov header{display:flex;flex-wrap:wrap;align-items:center;gap:.6rem 1rem;padding:.6rem 1rem;border-bottom:1px solid var(--line)}
#live-ov header h2{margin:0;border:0;padding:0;font-size:1.1rem}
#live-ov .chip{font-size:.8rem;padding:.15rem .55rem;border-radius:99px;border:1px solid var(--line);color:var(--soft)}
#live-ov .chip.on{border-color:var(--ok);color:var(--ok)}
#live-ov .chip.bad{border-color:#c0392b;color:#c0392b}
#live-ov header .sp{flex:1}
#live-ov button{font:inherit;cursor:pointer;color:inherit;background:transparent;border:1px solid var(--line);border-radius:.45rem;padding:.45rem .85rem;min-height:40px}
#live-ov button.go{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}
#live-ov .note{padding:.45rem 1rem;font-size:.85rem;color:var(--soft);border-bottom:1px solid var(--line);background:color-mix(in srgb,var(--warn) 9%,transparent)}
#live-ov .note summary{cursor:pointer;color:var(--ink)}
#live-ov .note p{margin:.4rem 0 0;max-width:62rem}
#live-ov .cols{display:grid;grid-template-columns:minmax(18rem,2fr) 3fr;min-height:0}
#live-ov .left{display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--line)}
#live-ov .tx{flex:1;overflow:auto;padding:.8rem 1rem;display:flex;flex-direction:column;gap:.5rem}
#live-ov .b{max-width:92%;padding:.5rem .75rem;border-radius:.8rem;background:color-mix(in srgb,var(--soft) 14%,transparent);align-self:flex-start;cursor:pointer;overflow-wrap:anywhere}
#live-ov .b.me{align-self:flex-end;background:color-mix(in srgb,var(--accent) 18%,transparent)}
#live-ov .b.interim{opacity:.6;font-style:italic}
#live-ov .b small{display:block;font-size:.7rem;color:var(--soft);font-style:normal}
#live-ov .empty{color:var(--soft);margin:auto;text-align:center;padding:1rem}
#live-ov .right{display:flex;flex-direction:column;min-height:0}
#live-ov .cards{flex:1;overflow:auto;padding:.8rem 1rem;display:flex;flex-direction:column;gap:.7rem}
#live-ov .topic{font-size:.85rem;color:var(--soft)}
#live-ov .card{border:1px solid var(--line);border-radius:.8rem;padding:.9rem 1rem;display:flex;gap:.8rem;align-items:flex-start;background:color-mix(in srgb,var(--soft) 6%,transparent)}
#live-ov .card.ai{border-color:var(--accent)}
#live-ov .card .t{flex:1;font-size:1.45rem;line-height:1.35}
#live-ov .card .tag{display:block;font-size:.7rem;text-transform:uppercase;letter-spacing:.05em;color:var(--soft);margin-bottom:.2rem}
#live-ov .card.said{opacity:.55}
#live-ov .bar{padding:.6rem 1rem;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;background:var(--bg)}
#live-ov .bar button{min-height:48px;flex:1 1 6rem}
#live-ov .bar button.dnc{border-color:#c0392b;color:#c0392b;font-weight:600}
#live-ov .bar button.dnc.hot{background:#c0392b;color:#fff;animation:pulse 1s infinite}
#live-ov .bar input{flex:1 1 11rem;font:inherit;color:inherit;background:transparent;border:1px solid var(--line);border-radius:.4rem;padding:.4rem;min-height:40px}
#live-ov .bar .st{flex-basis:100%;font-size:.85rem;color:var(--soft);min-height:1.2em}
@keyframes pulse{50%{opacity:.7}}
@media (max-width:800px){#live-ov .cols{grid-template-columns:1fr;grid-template-rows:30vh 1fr}#live-ov .left{border-right:0;border-bottom:1px solid var(--line)}#live-ov .card .t{font-size:1.2rem}}
.live-open{display:inline-block;margin:.6rem .6rem .6rem 0;padding:.7rem 1.1rem;border-radius:.5rem;border:2px solid var(--accent);background:transparent;color:var(--accent);font:inherit;font-weight:600;font-size:1.1rem;cursor:pointer}
`
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)

  const ov = document.createElement('div')
  ov.id = 'live-ov'
  ov.setAttribute('role', 'dialog')
  ov.setAttribute('aria-label', 'Live call assistant')
  ov.innerHTML = `
<header>
  <h2></h2><span class="chip" id="l-mic">mic off</span><span class="chip" id="l-ai"></span><span class="chip" id="l-lat"></span>
  <span class="sp"></span><button class="go" id="l-start">Start listening</button><button id="l-close">Back to sheet</button>
</header>
<details class="note"><summary>Disclosure: tell the owner if call assistance or transcription needs disclosure in their state (details)</summary>
<p>Nothing is recorded or saved here: the words appear on this screen only, and are gone when you close it. To turn speech into text, your browser sends the audio to its speech service (Chrome: Google), and the text of the conversation goes to Anthropic to draft the replies. Some states require everyone on the call to agree to recording, and some treat live transcription or call assistance like recording. Look up the owner's state (for example California, Florida, Illinois, Maryland, Massachusetts, Pennsylvania and Washington are all-party states). If in doubt, say: "I use a tool on my screen that helps me with notes while we talk. Nothing is recorded." This is not legal advice. The microphone only hears the owner if the call is on speaker. You make every call yourself; this page never dials, texts or emails.</p></details>
<div class="cols">
  <section class="left"><div class="tx" id="l-tx"><div class="empty">Press <b>Start listening</b>, then call. Tap a bubble if it was put on the wrong side.</div></div></section>
  <section class="right"><div class="cards" id="l-cards"><div class="topic" id="l-topic"></div></div>
    <div class="bar"><button data-o="interested">Interested</button><button data-o="callback">Callback</button><input type="datetime-local" id="l-when" aria-label="Call back at (their time)" title="Their local time, needed for Callback">
    <button data-o="not_interested">Not interested</button><button data-o="no_answer">No answer</button><button data-o="voicemail">Voicemail</button><button data-o="do_not_call" class="dnc" id="l-dnc">Do not call</button><div class="st" id="l-st"></div></div></section>
</div>`
  document.body.append(ov)
  $('h2', ov).textContent = `Live: ${DATA.ctx.business}`

  const els = { mic: $('#l-mic'), ai: $('#l-ai'), lat: $('#l-lat'), start: $('#l-start'), tx: $('#l-tx'), cards: $('#l-cards'), topic: $('#l-topic'), st: $('#l-st'), dnc: $('#l-dnc'), when: $('#l-when') }

  const turns = []
  let interim = ''
  let listening = false
  let rec = null
  let shown = []
  let shownTopic = null
  let ctl = null
  let askedText = ''
  let stableTimer = null
  let aiOk = null

  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean)
  const echoesCard = (text, c) => {
    const w = norm(text)
    if (w.length < 4) return false
    const cw = new Set(norm(c.text))
    return w.filter((x) => cw.has(x)).length / w.length >= 0.7
  }
  const echoes = (text) => shown.some((c) => echoesCard(text, c))

  function drawTx() {
    els.tx.textContent = ''
    if (!turns.length && !interim) {
      const e = document.createElement('div')
      e.className = 'empty'
      e.textContent = 'Listening… speak, or start the call.'
      els.tx.append(e)
      return
    }
    turns.forEach((t, i) => {
      const b = document.createElement('div')
      b.className = 'b ' + t.who
      const s = document.createElement('small')
      s.textContent = t.who === 'me' ? 'You' : 'Owner'
      b.append(s, document.createTextNode(t.text))
      b.title = 'Tap to switch between You and Owner'
      b.onclick = () => ((t.who = t.who === 'me' ? 'owner' : 'me'), drawTx())
      els.tx.append(b)
    })
    if (interim) {
      const b = document.createElement('div')
      b.className = 'b interim'
      b.textContent = interim
      els.tx.append(b)
    }
    els.tx.scrollTop = els.tx.scrollHeight
  }

  function drawCards() {
    els.cards.querySelectorAll('.card').forEach((n) => n.remove())
    els.topic.textContent = shownTopic ? `Heard: ${labelOf(shownTopic)}` : ''
    els.dnc.classList.toggle('hot', shownTopic === 'dnc')
    shown.forEach((c) => {
      const d = document.createElement('div')
      d.className = 'card ' + c.src + (c.said ? ' said' : '')
      const t = document.createElement('div')
      t.className = 't'
      const tag = document.createElement('span')
      tag.className = 'tag'
      tag.textContent = c.src === 'ai' ? 'AI reply' : 'Instant'
      t.append(tag, document.createTextNode(c.text))
      const b = document.createElement('button')
      b.textContent = 'Copy'
      b.onclick = () => copy(c.text, b)
      d.append(t, b)
      els.cards.append(d)
    })
  }

  function copy(text, btn) {
    const done = () => ((btn.textContent = 'Copied'), setTimeout(() => (btn.textContent = 'Copy'), 1200))
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, () => legacy())
    else legacy()
    function legacy() {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.append(ta)
      ta.select()
      try {
        document.execCommand('copy')
        done()
      } catch {}
      ta.remove()
    }
  }

  function showCanned(topic) {
    shownTopic = topic
    shown = (DATA.canned[topic] ?? []).slice(0, 3).map((text) => ({ text, src: 'canned' }))
    drawCards()
  }

  function parseReplies(buf) {
    return buf
      .split('\n')
      .map((l) => l.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)$/)?.[1]?.replace(/^["“]|["”]$/g, '').replace(/\*\*/g, '').trim())
      .filter(Boolean)
      .slice(0, 3)
  }

  async function ask(last, topic) {
    if (aiOk === false) return
    ctl?.abort()
    ctl = new AbortController()
    const mine = ctl
    askedText = norm(last).join(' ')
    const started = performance.now()
    let buf = ''
    let first = true
    els.ai.textContent = 'AI thinking…'
    try {
      const r = await fetch(URLS.suggest, {
        method: 'POST',
        signal: mine.signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ turns: turns.slice(-12), last, topic }),
      })
      if (!r.ok) {
        const j = await r.json().catch(() => ({}))
        if (j.error === 'no_key') {
          aiOk = false
          els.ai.textContent = 'AI off: no Anthropic key, instant replies only'
          els.ai.className = 'chip bad'
        } else els.ai.textContent = 'AI error, instant replies kept'
        return
      }
      const rd = r.body.getReader()
      const dec = new TextDecoder()
      for (;;) {
        const { value, done } = await rd.read()
        if (done) break
        buf += dec.decode(value, { stream: true })
        const items = parseReplies(buf)
        if (!items.length) continue
        if (first) {
          first = false
          els.lat.textContent = `first words ${((performance.now() - started) / 1000).toFixed(1)}s`
        }
        shown = items.map((text) => ({ text, src: 'ai' }))
        drawCards()
      }
      els.ai.textContent = 'AI ready'
      els.ai.className = 'chip on'
    } catch (e) {
      if (e.name !== 'AbortError') els.ai.textContent = 'AI error, instant replies kept'
    }
  }

  function onFinal(text) {
    text = text.trim()
    if (!text) return
    clearTimeout(stableTimer)
    interim = ''
    const who = echoes(text) ? 'me' : 'owner'
    if (who === 'me') shown.forEach((c) => (c.said = c.said || echoesCard(text, c)))
    turns.push({ who, text })
    drawTx()
    if (who === 'me') return drawCards()
    const topic = topicOf(text)
    if (topic && topic !== shownTopic) showCanned(topic)
    else if (topic) drawCards()
    if (norm(text).join(' ') !== askedText) ask(text, topic)
  }

  function onInterim(text) {
    interim = text
    drawTx()
    clearTimeout(stableTimer)
    const w = norm(text)
    if (w.length < 2 || echoes(text)) return
    const topic = topicOf(text)
    if (topic && topic !== shownTopic) showCanned(topic)
    // A pause in the middle of a sentence is a good moment to ask, without waiting for the browser to finalise.
    if (w.length >= 4)
      stableTimer = setTimeout(() => {
        if (interim === text && norm(text).join(' ') !== askedText) ask(text, topicOf(text))
      }, 900)
  }

  function setMic(on, msg) {
    listening = on
    els.mic.textContent = msg ?? (on ? 'mic on' : 'mic off')
    els.mic.className = 'chip' + (on ? ' on' : msg ? ' bad' : '')
    els.start.textContent = on ? 'Stop listening' : 'Start listening'
  }

  function start() {
    if (!SR) return setMic(false, 'Use Chrome or Safari for speech')
    rec = new SR()
    rec.continuous = true
    rec.interimResults = true
    rec.lang = 'en-US'
    rec.onresult = (ev) => {
      let live = ''
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i]
        if (r.isFinal) onFinal(r[0].transcript)
        else live += r[0].transcript
      }
      if (live) onInterim(live)
    }
    rec.onerror = (ev) => {
      if (ev.error === 'no-speech' || ev.error === 'aborted') return
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setMic(false, 'mic blocked: allow the microphone for this page (needs https or localhost)')
        rec = null
      } else if (ev.error === 'network') els.mic.textContent = 'speech service unreachable, retrying'
    }
    rec.onend = () => {
      if (listening && rec) setTimeout(() => { try { rec.start() } catch {} }, 250)
    }
    try {
      rec.start()
      setMic(true)
      drawTx()
    } catch {
      setMic(false, 'could not start the microphone')
    }
  }

  function stop() {
    const r = rec
    rec = null
    setMic(false)
    clearTimeout(stableTimer)
    ctl?.abort()
    try { r?.stop() } catch {}
    interim = ''
    drawTx()
  }

  els.start.onclick = () => (listening ? stop() : start())

  async function outcome(o) {
    const form = new URLSearchParams({ outcome: o })
    if (o === 'callback') {
      if (!els.when.value) {
        els.st.textContent = 'Pick their callback time first (their local time), then press Callback.'
        els.when.focus()
        return
      }
      form.set('callbackAt', els.when.value)
    }
    els.st.textContent = 'Saving…'
    try {
      const r = await fetch(URLS.outcome, { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' }, body: form })
      if (!r.ok) throw new Error(await r.text())
      els.st.textContent = `Saved: ${o.replace(/_/g, ' ')}. Listening stopped.`
      stop()
    } catch (e) {
      els.st.textContent = `Not saved (${String(e.message).slice(0, 80)}). Try again, or use the form on the sheet.`
    }
  }
  ov.querySelectorAll('.bar button[data-o]').forEach((b) => (b.onclick = () => outcome(b.dataset.o)))

  const open = () => {
    ov.classList.add('open')
    document.body.style.overflow = 'hidden'
    history.replaceState(null, '', '#live')
  }
  const close = () => {
    stop()
    ov.classList.remove('open')
    document.body.style.overflow = ''
    history.replaceState(null, '', location.pathname + location.search)
  }
  $('#l-close', ov).onclick = close
  document.querySelectorAll('.live-open').forEach((b) => (b.onclick = open))
  if (location.hash === '#live') open()
  els.ai.textContent = 'AI: instant replies, then Haiku'
})()
