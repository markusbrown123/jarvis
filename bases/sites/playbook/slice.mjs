#!/usr/bin/env node
// Cut a tall full-page screenshot into viewable slices: node playbook/slice.mjs in.png out-prefix [sliceHeight]
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'
const require = createRequire(join(homedir(), 'premium-client-redesigns/package.json'))
const sharp = require('sharp')
const [inp, prefix, h = '1800'] = process.argv.slice(2)
const meta = await sharp(inp).metadata()
const H = Number(h)
let i = 0
for (let y = 0; y < meta.height; y += H, i++) {
  await sharp(inp).extract({ left: 0, top: y, width: meta.width, height: Math.min(H, meta.height - y) }).toFile(`${prefix}-${String(i).padStart(2, '0')}.png`)
}
console.log(i + ' slices')
