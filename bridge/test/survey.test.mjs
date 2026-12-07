// node --test bridge/test/*.test.mjs — the survey card's questions out, and its answers back (survey.mjs).
import assert from 'node:assert/strict'
import test from 'node:test'
import { cleanAnswers, cleanQuestions } from '../hub/survey.mjs'

const raw = [
  { question: 'Which price?', header: 'Price', options: [{ label: '$2,500', description: 'The mid tier' }, { label: '$1,800', description: 'Cheaper' }, { label: '', description: 'blank' }] },
  { question: 'Which pages?', header: 'Pages', multiSelect: true, options: [{ label: 'Home' }, { label: 'Tour' }] },
]

test('questions keep their order, drop blank options and carry multi-select', () => {
  const qs = cleanQuestions(raw)
  assert.equal(qs.length, 2)
  assert.deepEqual(qs[0].options.map((o) => o.label), ['$2,500', '$1,800'])
  assert.equal(qs[0].multiSelect, false)
  assert.equal(qs[1].multiSelect, true)
})

test('a question without two usable options, or past the fourth, is dropped', () => {
  assert.deepEqual(cleanQuestions([{ question: 'Only one?', options: [{ label: 'Yes' }] }]), [])
  assert.deepEqual(cleanQuestions('nope'), [])
  const many = Array.from({ length: 6 }, (_, n) => ({ question: `Q${n}?`, options: [{ label: 'a' }, { label: 'b' }, { label: 'c' }, { label: 'd' }, { label: 'e' }] }))
  const qs = cleanQuestions(many)
  assert.equal(qs.length, 4)
  assert.equal(qs[0].options.length, 4)
})

test('answers come back keyed by question text, multi-select joined, and a gap refuses the lot', () => {
  const qs = cleanQuestions(raw)
  assert.deepEqual(cleanAnswers(qs, { 'Which price?': '$1,800', 'Which pages?': ['Home', 'Tour'] }), { 'Which price?': '$1,800', 'Which pages?': 'Home, Tour' })
  assert.deepEqual(cleanAnswers(qs, { 'Which price?': 'Something else', 'Which pages?': 'Home' }), { 'Which price?': 'Something else', 'Which pages?': 'Home' })
  assert.equal(cleanAnswers(qs, { 'Which price?': '$1,800' }), null)
  assert.equal(cleanAnswers(qs, undefined), null)
})
