// node --test bridge/test/*.test.mjs — the NEED lines runs write, checked before they reach Needs (needline.mjs).
import assert from 'node:assert/strict'
import test from 'node:test'
import { WHY_WORDS, isFilePath, parseNeeds } from '../hub/needline.mjs'

const one = (line) => parseNeeds(line)

test('a complete need keeps its action, link and why, and takes a DO request', () => {
  const { needs, rejected } = one('NEED: Sign up for Cal.com :: Open https://app.cal.com/signup and continue with Google. :: Bookings can\'t reach your calendar without it. :: DO: Open the signup in my Chrome.')
  assert.equal(rejected.length, 0)
  assert.deepEqual(needs[0], { title: 'Sign up for Cal.com', what: 'Open https://app.cal.com/signup and continue with Google.', why: "Bookings can't reach your calendar without it.", doIt: 'Open the signup in my Chrome.' })
})

test('a pointer to a file is reworded away; with nothing else left it is rejected', () => {
  const ok = one('NEED: Add the key :: Put the new key into the Keychain item `RUNWAYML_API_SECRET` (see `docs/KEYS.md`). :: Paid clips fail without it.')
  assert.equal(ok.needs[0].what, 'Put the new key into the Keychain item `RUNWAYML_API_SECRET`.')
  for (const line of [
    'NEED: Put the kit live :: Netlify site, Cal.com account and keys, as in `kit/README.md`. :: The bot cannot reach a site.',
    'NEED: Do the setup :: See `kit/README.md`. :: x',
    'NEED: Make the account :: Make the account and book one test call (see `kit/README.md`). :: Needed to check the join link.',
  ]) assert.equal(one(line).needs.length, 0, line)
})

test('no exact link, command or words to say is rejected', () => {
  assert.equal(one('NEED: Pick a name :: Choose a name for the product soon, whichever you like best. :: It names the repo.').needs.length, 0)
  assert.equal(one('NEED: Go-ahead :: Say "go" to spend about $0.45 on the Runway trial. :: The trial compares the video models.').needs.length, 1)
})

test('a missing why gets the fallback, a long one is cut to under twenty words, old two-part lines still work', () => {
  assert.equal(parseNeeds('NEED: Run it :: Run `npm test` in the kit.', 'Fallback.').needs[0].why, 'Fallback.')
  const long = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twentyone'
  const why = one(`NEED: Run it :: Run \`npm test\` in the kit. :: ${long}`).needs[0].why
  assert.ok(why.replace('…', '').trim().split(/\s+/).length <= WHY_WORDS)
})

test('file paths are recognised, links and commands are not', () => {
  for (const p of ['kit/README.md', 'MEETINGS.md', '~/RealEstate/Inbox/<listing>/', './x.mjs', '/Users/m/a']) assert.ok(isFilePath(p), p)
  for (const c of ['https://app.cal.com/signup', 'npx netlify-cli login', 'HF_KEY', 'tel:+16095550100']) assert.ok(!isFilePath(c), c)
})
