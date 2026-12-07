// Requests kept in one JSON file (default .data/service.json, git-ignored).
// Every change is written to a temp file and renamed into place.
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from 'node:fs'
import { dirname } from 'node:path'

export function openStore(file) {
  mkdirSync(dirname(file), { recursive: true })
  const state = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { requests: [] }
  const save = () => { writeFileSync(file + '.tmp', JSON.stringify(state, null, 1)); renameSync(file + '.tmp', file) }
  return { state, save }
}
