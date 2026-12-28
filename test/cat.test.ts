import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Habit } from '../shared/pet.ts'
import { Cat } from '../src/life/cat.ts'

const habit = (id: string, change: Partial<Habit> = {}): Habit => ({
  id,
  text: id,
  now: `now ${id}`,
  proof: '',
  parts: ['morning', 'afternoon', 'evening', 'night'],
  spots: ['rug'],
  pose: 'loaf',
  days: 5,
  ...change,
})

/** The same dice every time, so a failing run can be repeated. */
function dice(seed = 1) {
  return () => {
    seed = (seed * 48271) % 2147483647
    return seed / 2147483647
  }
}

/** Dice that land high keep the cat from answering. */
const stubborn = () => 0.99

const FRAME = 1 / 14
const pass = (cat: Cat, seconds: number, hour = 15) => {
  for (let i = 0; i < seconds / FRAME; i++) cat.tick(FRAME, hour)
}

test('called, she moves an ear and nothing else', () => {
  const cat = new Cat([habit('a'), habit('b'), habit('c')], 15, stubborn)
  pass(cat, 2)
  const { x, y, doing } = cat
  assert.equal(cat.call(15), false)
  pass(cat, 0.5)
  assert.equal(cat.look(false, 0).flick, true)
  assert.notEqual(cat.now, doing.now)
  pass(cat, 1.5)
  assert.equal(cat.look(false, 0).flick, false)
  assert.deepEqual([cat.x, cat.y, cat.doing], [x, y, doing])
  pass(cat, 4)
  assert.equal(cat.now, doing.now)
})

test('called again right away, she turns her back', () => {
  const cat = new Cat([habit('a'), habit('b'), habit('c')], 15, stubborn)
  cat.call(15)
  pass(cat, 3)
  cat.call(15)
  assert.equal(cat.look(false, 0).pose, 'back')
})

test('asleep, she opens an eye and goes on sleeping', () => {
  const nap = { spots: ['bed'], pose: 'curl' } as const
  const cat = new Cat(
    ['a', 'b', 'c'].map((id) => habit(id, { spots: [...nap.spots], pose: nap.pose })),
    15,
    stubborn,
  )
  pass(cat, 1)
  assert.equal(cat.look(false, 0).eyes, 'shut')
  cat.call(15)
  pass(cat, 0.5)
  assert.equal(cat.look(false, 0).eyes, 'half')
  pass(cat, 2)
  assert.equal(cat.look(false, 0).eyes, 'shut')
  assert.equal(cat.asleep, true)
})

test('she mostly pretends not to hear, but not always', () => {
  const random = dice()
  let answered = 0
  for (let i = 0; i < 1000; i++) {
    if (new Cat([habit('a'), habit('b'), habit('c')], 15, random).call(15)) answered++
  }
  assert.ok(answered > 180 && answered < 320, `answered ${answered} of 1000`)
})

test('a habit the owner crossed out never happens', () => {
  const cat = new Cat(
    [habit('a'), habit('b'), habit('c'), habit('wrong', { days: 500, verdict: 'no' })],
    15,
    dice(),
  )
  for (let i = 0; i < 60; i++) {
    pass(cat, 60)
    assert.notEqual(cat.doing.id, 'wrong')
  }
})

test('she keeps to the hours she was seen at', () => {
  const cat = new Cat(
    [
      habit('day', { parts: ['afternoon'] }),
      habit('late', { parts: ['night'] }),
      habit('late too', { parts: ['night'] }),
    ],
    2,
    dice(),
  )
  let day = 0
  for (let i = 0; i < 200; i++) {
    pass(cat, 30, 2)
    if (cat.doing.id === 'day') day++
  }
  assert.ok(day < 50, `did the daytime thing ${day} of 200 times at night`)
})

test('there is no lying in the sun at night', () => {
  const cat = new Cat(
    [habit('sun', { spots: ['sun'], days: 100 }), habit('a'), habit('b')],
    23,
    dice(),
  )
  for (let i = 0; i < 40; i++) {
    pass(cat, 60, 23)
    assert.notEqual(cat.doing.id, 'sun')
  }
})

test('she meows by herself now and then, never in her sleep', () => {
  const awake = new Cat([habit('a'), habit('b'), habit('c')], 15, dice())
  let meows = 0
  for (let i = 0; i < 3600 / FRAME; i++) if (awake.tick(FRAME, 15)) meows++
  assert.ok(meows >= 14 && meows <= 45, `${meows} meows in an hour`)

  const sleepy = ['a', 'b', 'c'].map((id) => habit(id, { pose: 'curl', spots: ['bed'] }))
  const cat = new Cat(sleepy, 15, dice())
  let slept = 0
  for (let i = 0; i < 1800 / FRAME; i++) {
    const meowed = cat.tick(FRAME, 15)
    if (!cat.asleep) continue
    slept++
    assert.equal(meowed, undefined)
  }
  assert.ok(slept > 10000)
})
