import { type Habit, type Pose, type Spot, partOfDay } from '../../shared/pet.ts'
import type { Facing, Look } from '../pixel/cat.ts'
import { lightAt } from '../pixel/light.ts'
import type { Point } from '../pixel/paper.ts'
import { sunspot } from '../pixel/room.ts'

interface Place {
  at: Point
  /** Where on the floor it jumps up from. */
  from?: Point
  facing?: Facing
}

const PLACES: Record<Spot, Place> = {
  desk: { at: [80, 90], from: [84, 130] },
  bed: { at: [244, 101], from: [240, 133] },
  window: { at: [187, 86], from: [180, 127] },
  sun: { at: [172, 150] },
  rug: { at: [166, 157] },
  scratcher: { at: [58, 155] },
  bowl: { at: [243, 154], facing: 'right' },
  near: { at: [160, 175] },
}

const ALL_DAY = ['morning', 'afternoon', 'evening', 'night'] as const

/** What any cat does. Fills the day while little is known about this one. */
const ORDINARY: Habit[] = (
  [
    ['nap', '睡着了', ['bed'], 'curl', 3],
    ['loaf', '揣着手趴着', ['rug', 'bed'], 'loaf', 3],
    ['watch', '在看外面', ['window'], 'back', 2],
    ['wash', '在舔毛', ['rug', 'bed'], 'groom', 2],
    ['sit', '在看你', ['near'], 'sit', 2],
    ['eat', '在吃饭', ['bowl'], 'eat', 1],
  ] as const
).map(([id, now, spots, pose, days]) => ({
  id: `ordinary-${id}`,
  text: now,
  now,
  proof: '',
  parts: [...ALL_DAY],
  spots: [...spots],
  pose,
  days,
}))

const COMING: Habit = {
  id: 'coming',
  text: '',
  now: '居然过来了',
  proof: '',
  parts: [...ALL_DAY],
  spots: ['near'],
  pose: 'sit',
  days: 0,
}
const SULKING: Habit = { ...COMING, id: 'sulking', now: '转过身去，背对着你', pose: 'back' }

const SLEEPY: Pose[] = ['curl', 'bellyup', 'sprawl']
/** Too busy to turn away, but not to stop for a moment. */
const BUSY: Partial<Record<Pose, string>> = { eat: '吃', groom: '舔毛', play: '玩' }

/** Out of all the times it is called, how often it comes, and how often it only answers. */
const COMES = 0.12
const ANSWERS = 0.13
const REACTION_SECONDS = 5
/** Called again this soon, it has had enough. */
const PATIENCE_SECONDS = 25

const BEATS_PER_SECOND = 7
const WALKING_SPEED = 34
const HOP_SECONDS = 0.5

interface Leg {
  to: Point
  hop: boolean
}

/** Decides where the cat goes and what it does there. Knows nothing about drawing or sound. */
export class Cat {
  x: number
  y: number
  facing: Facing = 'right'
  doing: Habit
  private habits: Habit[] = []
  private readonly random: () => number
  private place: Place
  private spot: Spot
  private legs: Leg[] = []
  private hopped = 0
  private hopFrom: Point = [0, 0]
  private clock = 0
  /** Like the clock, but it stops while the cat listens. */
  private acted = 0
  private calledAt = -Infinity
  private reaction = ''
  private leaveAt = 0
  private awakeUntil = 0
  private blinkAt = 3
  private meowAt = 0

  constructor(habits: readonly Habit[], hour: number, random: () => number = Math.random) {
    this.random = random
    this.learn(habits)
    this.doing = this.choose(hour)
    this.spot = this.pick(this.doing.spots)
    this.place = this.placeFor(this.spot, hour)
    ;[this.x, this.y] = this.place.at
    this.settle()
    this.leaveAt = this.between(25, 45)
    this.meowAt = this.between(40, 90)
  }

  learn(habits: readonly Habit[]) {
    const known = habits.filter((habit) => habit.verdict !== 'no')
    this.habits = known.length >= 3 ? known : [...known, ...ORDINARY]
  }

  get moving() {
    return this.legs.length > 0
  }

  get asleep() {
    return !this.moving && SLEEPY.includes(this.doing.pose) && this.clock > this.awakeUntil
  }

  /** What to say about it right now. */
  get now() {
    return this.sinceCalled < REACTION_SECONDS ? this.reaction : this.doing.now
  }

  private get sinceCalled() {
    return this.clock - this.calledAt
  }

  /** The moment an ear gives it away. */
  private get listening() {
    return this.sinceCalled > 0.15 && this.sinceCalled < 1.4
  }

  look(dark: boolean, mouth: number): Look {
    return {
      pose: this.moving ? 'walk' : this.doing.pose,
      facing: this.facing,
      beat: Math.floor(this.acted * BEATS_PER_SECOND),
      eyes: this.eyes(mouth),
      mouth,
      dark,
      edge: !this.moving && (this.spot === 'desk' || this.spot === 'window'),
      sway: this.sway(),
      flick: this.listening,
    }
  }

  /** Moves life along. Says so when the cat feels like meowing. */
  tick(seconds: number, hour: number): 'meow' | undefined {
    this.clock += seconds
    if (this.moving || !this.listening) this.acted += seconds
    if (this.moving) this.move(seconds)
    else if (this.clock > this.leaveAt) this.start(this.choose(hour), hour)

    if (this.clock > this.blinkAt + 0.9) this.blinkAt = this.clock + this.between(2.5, 7)
    if (this.clock < this.meowAt) return undefined
    this.meowAt = this.clock + this.between(80, 220)
    return this.asleep ? undefined : 'meow'
  }

  /** Someone touched it or said something. */
  stir() {
    this.awakeUntil = this.clock + 5
    this.meowAt = Math.max(this.meowAt, this.clock + 30)
  }

  /**
   * It always hears you. Mostly an ear shows it, and the rest of the cat acts as if nothing
   * happened. True when it answers out loud.
   */
  call(hour: number): boolean {
    const again = this.sinceCalled < PATIENCE_SECONDS
    const mood = this.random()
    const here = this.spot === 'near' && !this.moving
    if (mood >= COMES + ANSWERS) {
      this.reaction = this.pretend(again)
      this.calledAt = this.clock
      return false
    }
    this.stir()
    if (mood < COMES && !here) {
      this.start(COMING, hour)
      this.calledAt = -Infinity
    } else {
      this.reaction = '应了你一声，没动'
      this.calledAt = this.clock
    }
    return true
  }

  private pretend(again: boolean): string {
    const { pose } = this.doing
    if (this.moving) return '听见了，脚步没停'
    if (this.asleep) return '眼睛睁开一条缝，又闭上了'
    if (BUSY[pose]) return `停了一下，接着${BUSY[pose]}`
    if (pose === 'back') return '耳朵转过来了，头没转'
    if (again) {
      this.doing = SULKING
      this.leaveAt = this.clock + this.between(15, 25)
      return SULKING.now
    }
    if (pose === 'sit') return '看着你，就是不动'
    return this.pick(['耳朵动了一下，装没听见', '尾巴尖甩了甩，没理你'])
  }

  start(habit: Habit, hour: number) {
    const place = this.placeFor((this.spot = this.pick(habit.spots)), hour)
    const onFloor = this.moving ? undefined : this.place.from
    this.doing = habit
    this.legs = [
      ...(onFloor ? [{ to: onFloor, hop: true }] : []),
      { to: place.from ?? place.at, hop: false },
      ...(place.from ? [{ to: place.at, hop: true }] : []),
    ]
    this.hopped = 0
    this.hopFrom = [this.x, this.y]
    this.place = place
  }

  private move(seconds: number) {
    const { to, hop } = this.legs[0]
    const [dx, dy] = [to[0] - this.x, to[1] - this.y]
    if (hop) {
      this.hopped = Math.min(1, this.hopped + seconds / HOP_SECONDS)
      const [fromX, fromY] = this.hopFrom
      if (Math.abs(to[0] - fromX) > 1) this.facing = to[0] > fromX ? 'right' : 'left'
      this.x = fromX + (to[0] - fromX) * this.hopped
      this.y = fromY + (to[1] - fromY) * this.hopped - Math.sin(Math.PI * this.hopped) * 14
      if (this.hopped < 1) return
    } else {
      const away = Math.hypot(dx, dy)
      const step = WALKING_SPEED * seconds
      if (Math.abs(dx) > 2) this.facing = dx > 0 ? 'right' : 'left'
      if (away > step) {
        this.x += (dx / away) * step
        this.y += (dy / away) * step
        return
      }
    }
    ;[this.x, this.y] = to
    this.legs.shift()
    this.hopped = 0
    this.hopFrom = to
    if (!this.legs.length) this.settle()
  }

  private settle() {
    this.facing = this.place.facing ?? (this.random() < 0.5 ? 'left' : 'right')
    const [shortest, longest] = SLEEPY.includes(this.doing.pose) ? [60, 130] : [28, 60]
    this.leaveAt = this.clock + this.between(shortest, longest)
  }

  private choose(hour: number): Habit {
    const part = partOfDay(hour)
    const sunny = lightAt(hour).sun > 0.3
    const weights = this.habits.map((habit) => {
      if (habit === this.doing) return 0
      if (habit.spots.every((spot) => spot === 'sun') && !sunny) return 0
      return (
        habit.days * (habit.parts.includes(part) ? 1 : 0.1) * (habit.verdict === 'yes' ? 1.6 : 1)
      )
    })
    let left = this.random() * weights.reduce((sum, weight) => sum + weight, 0)
    return this.habits.find((_, i) => (left -= weights[i]) < 0) ?? this.habits[0]
  }

  private placeFor(spot: Spot, hour: number): Place {
    if (spot !== 'sun') return PLACES[spot]
    const { x, y } = sunspot(lightAt(hour))
    return { at: [x, y] }
  }

  private sway() {
    if (this.sinceCalled < 1.8) return Math.sin(this.sinceCalled * 11)
    return this.asleep ? 0 : Math.sin(this.clock * 1.4)
  }

  private eyes(mouth: number): Look['eyes'] {
    if (this.asleep && mouth === 0) {
      if (this.listening) return 'half'
      const dozing = this.doing.pose === 'sprawl' && this.clock % 26 < 9
      return dozing ? 'half' : 'shut'
    }
    // A slow blink, the way a cat looks at someone it trusts.
    const blinking = this.clock - this.blinkAt
    if (this.moving || mouth > 0 || blinking < 0 || blinking > 0.9) return 'open'
    return blinking < 0.2 || blinking > 0.7 ? 'half' : 'shut'
  }

  private pick<T>(options: readonly T[]): T {
    return options[Math.floor(this.random() * options.length)]
  }

  private between(least: number, most: number) {
    return least + this.random() * (most - least)
  }
}
