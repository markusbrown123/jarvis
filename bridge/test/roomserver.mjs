// A bridge with a stand-in agent, for the tests: the real room and the real WebSocket server,
// answering each question in a few frames the way server.mjs does (same room calls, same order).
import { WebSocketServer } from 'ws'
import { createRoom, serveRoom } from '../room.mjs'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function startRoomServer() {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' })
  await new Promise((r) => wss.once('listening', r))
  const url = `ws://127.0.0.1:${wss.address().port}`
  const room = createRoom()
  const agent = { started: 0, closed: 0, interrupted: 0, asks: [], release: null }

  function startSession() {
    agent.started++
    return {
      servers: () => ['jarvis'],
      close: () => agent.closed++,
      onMessage(client, raw) {
        const msg = JSON.parse(raw.toString())
        if (msg.type === 'interrupt') {
          agent.interrupted++
          agent.release?.()
          return
        }
        if (msg.type !== 'ask') return
        const { supersedes } = room.asked(client, msg.id, msg.text)
        if (supersedes) {
          agent.interrupted++
          agent.release?.()
        }
        agent.asks.push(msg.text)
        room.delivered(client, msg.id)
        void (async () => {
          room.sendTurn({ type: 'tool', name: 'mcp__x__look' })
          room.sendTurn({ type: 'text', delta: `Answer to ${msg.text}. ` })
          // A "long story" stays open until it is interrupted or released.
          if (msg.text.includes('long story')) await new Promise((r) => (agent.release = r))
          else await sleep(40)
          room.sendTurn({ type: 'text', delta: 'More.' })
          room.sendTurn({ type: 'text_end' })
          room.finished()
          room.sendTurn({ type: 'done', text: `Answer to ${msg.text}. More.` })
        })()
      },
    }
  }
  serveRoom(wss, room, startSession)

  return {
    url,
    room,
    agent,
    close() {
      for (const c of wss.clients) c.terminate()
      wss.close()
    },
  }
}
