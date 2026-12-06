/**
 * The room every open page shares.
 *
 * The Mac and the iPhone (over Tailscale) are two pages on ONE agent session:
 * they hear the same conversation and see the same panels and blades, and
 * either may ask. Nothing here refuses, replaces or closes a connection — a new
 * page is added beside the others, and a page that leaves just stops receiving.
 *
 * It owns who is connected, which of them asked the question being answered,
 * and what a page that joins late needs to catch up on. It knows nothing about
 * the agent, so it can be tested with plain objects standing in for sockets.
 */

const OPEN = 1

export function createRoom({ snapshotTurns = 24 } = {}) {
  const clients = new Set()
  let seq = 0

  // The question being answered: who asked, and under which id on their page.
  let answering = null
  let answeringBy = null
  /** Handed to the agent, result not back yet. */
  let turnOpen = false

  // What a late joiner is shown. Kept the way the page keeps it: cards that are
  // not sticky go when the next question starts, "clear" empties them.
  const recent = []
  let jarvisOpen = false
  let panels = []
  let blades = []

  const sendTo = (client, msg) => {
    if (client.socket.readyState === OPEN) client.socket.send(JSON.stringify(msg))
  }
  const byId = (id) => [...clients].find((c) => c.id === id)
  /** The page he is talking to, or failing that any one. */
  const target = () => {
    const owner = byId(answeringBy)
    return owner && owner.socket.readyState === OPEN ? owner : [...clients].find((c) => c.socket.readyState === OPEN)
  }
  /** An id on another page's question that can never collide with one of that page's own. */
  const remoteId = (clientId, id) => `${clientId}:${id}`

  const remember = (msg) => {
    if (msg.type === 'panel' && msg.panel) panels = [...panels, msg.panel].slice(-8)
    else if (msg.type === 'blade' && msg.blade) {
      blades = [...blades.filter((b) => b.id !== msg.blade.id), msg.blade].slice(-6)
    } else if (msg.type === 'ui' && msg.op === 'clear') {
      const what = msg.args?.what
      if (what !== 'transcript') {
        panels = []
        blades = []
      }
      if (what !== 'panels') recent.length = 0
    }
  }

  return {
    get size() {
      return clients.size
    },

    join(socket) {
      const client = { socket, id: `c${++seq}` }
      clients.add(client)
      return client
    },

    leave(client) {
      clients.delete(client)
      return clients.size
    },

    all: () => [...clients],
    sendTo,
    target,

    broadcast(msg) {
      for (const client of clients) sendTo(client, msg)
    },

    /** Panels, blades and interface commands: every page gets them. */
    send(msg) {
      remember(msg)
      // Switching the camera on is for the page he is talking to, not for every
      // screen that happens to be open.
      if (msg.type === 'ui' && msg.op === 'hands') {
        const owner = target()
        if (owner) sendTo(owner, msg)
        return
      }
      for (const client of clients) sendTo(client, msg)
    },

    /** The asker gets their own id back; every other page gets the same frame
     *  marked `remote`, so it can show and (if it likes) speak it. */
    sendTurn(msg) {
      if (msg.type === 'text') {
        if (!jarvisOpen) {
          recent.push({ role: 'jarvis', text: '' })
          jarvisOpen = true
        }
        recent[recent.length - 1].text += msg.delta
      } else if (msg.type === 'done' || msg.type === 'error') {
        jarvisOpen = false
      }
      if (recent.length > snapshotTurns) recent.splice(0, recent.length - snapshotTurns)
      for (const client of clients) {
        if (answeringBy == null || client.id === answeringBy) sendTo(client, { ...msg, ask: answering })
        else sendTo(client, { ...msg, ask: remoteId(answeringBy, answering), remote: true })
      }
    },

    /**
     * A question has arrived from `client`. Tells every other page, and says
     * whether it cuts across a turn another page is still waiting on — in which
     * case that page is told its turn is over, so it settles rather than
     * reporting a failure, and the caller interrupts the agent.
     */
    asked(client, id, text) {
      panels = panels.filter((p) => p.hold === 'sticky')
      blades = blades.filter((b) => b.hold === 'sticky')
      recent.push({ role: 'user', text })
      jarvisOpen = false
      for (const other of clients) {
        if (other.id !== client.id) {
          sendTo(other, { type: 'heard', text, ask: remoteId(client.id, id), remote: true })
        }
      }
      const supersedes = turnOpen && answeringBy !== client.id
      if (supersedes) {
        const owner = byId(answeringBy)
        if (owner) sendTo(owner, { type: 'done', text: '', ask: answering })
      }
      return { supersedes }
    },

    /** The agent has taken the question; its frames now carry this asker. */
    delivered(client, id) {
      answering = id
      answeringBy = client.id
      turnOpen = true
    },

    /** The agent reported a result for the turn. */
    finished() {
      turnOpen = false
    },

    snapshot: () => ({ turns: recent.slice(-snapshotTurns), panels, blades }),
  }
}

/**
 * Accept every connection into the room. The agent session starts with the
 * first page and ends when the last one leaves, so a reload with nobody else
 * connected still starts fresh. Nothing here ever closes or replaces a page
 * that is already connected.
 *
 * `startSession()` returns `{ servers(), onMessage(client, raw), close() }`.
 */
export function serveRoom(wss, room, startSession, log = () => {}) {
  let shared = null
  wss.on('connection', (socket) => {
    const resumed = room.size > 0
    const client = room.join(socket)
    log(`client connected (${room.size} open)`)
    shared ??= startSession()

    // Answer the HUD straight away rather than making it wait for the agent's
    // first turn. Refined later by the real init message.
    room.sendTo(client, { type: 'ready', servers: shared.servers(), resumed })
    if (resumed) room.sendTo(client, { type: 'sync', ...room.snapshot() })

    socket.on('message', (raw) => shared?.onMessage(client, raw))
    socket.on('close', () => {
      const left = room.leave(client)
      log(`client disconnected (${left} open)`)
      if (left === 0) {
        shared?.close()
        shared = null
      }
    })
  })
}
