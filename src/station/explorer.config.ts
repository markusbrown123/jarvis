import type { Tile } from './feed'

/**
 * The tower explorer that mission control's Automaton and Premium websites tiles open
 * (the Tower explorer tile keeps its own panel). To show another client's building, change
 * the address here; the page's CSP (index.html, frame-src) must allow its origin.
 * Served by the site kit: `cd bases/sites/kit && KIT_FAKE_MODEL=1 node dev.mjs` (port 8888).
 */
export const EXPLORER = {
  title: 'Aurelle Tower',
  url: 'http://localhost:8888/explorer/?p=aurelle',
  tiles: ['automaton', 'premium'] as Tile[],
}
