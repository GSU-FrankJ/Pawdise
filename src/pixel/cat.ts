import type { Coat, Mark, Pose } from '../../shared/pet.ts'
import { type Ink, Paper, type Point, ink, mix } from './paper.ts'

export type Facing = 'left' | 'right'

export interface Look {
  pose: Pose
  facing: Facing
  /** Counts up a few times a second and drives every small movement. */
  beat: number
  eyes: 'open' | 'half' | 'shut'
  /** How wide the mouth is, 0 to 1. */
  mouth: number
  /** Pupils grow in the dark. */
  dark: boolean
  /** Lying on the edge of something, so the tail hangs down. */
  edge: boolean
  /** Where the tail tip is, around -1 to 1. */
  sway: number
  /** One ear turned towards a sound. */
  flick: boolean
}

/** Awake, in daylight, holding still. */
export const STILL: Omit<Look, 'pose'> = {
  facing: 'right',
  beat: 0,
  eyes: 'open',
  mouth: 0,
  dark: false,
  edge: false,
  sway: 0,
  flick: false,
}

export const CAT_WIDTH = 64
export const CAT_HEIGHT = 62
/** Where the cat touches the ground inside its sheet. */
export const CAT_FEET = { x: 32, y: 44 }

const OUTLINE = ink('#241f2d')
const PINK = ink('#e3a097')
const TONGUE = ink('#d9777b')
const MOUTH = ink('#8c4650')

interface Paints {
  fur: Ink
  shade: Ink
  patch: Ink
  sheen: Ink
  nose: Ink
  eyes: Ink
  crease: Ink
  has: (mark: Mark) => boolean
}

function mixPaints(coat: Coat): Paints {
  const fur = ink(coat.fur)
  const patch = ink(coat.patch)
  return {
    fur,
    shade: mix(fur, ink('#6d5f86'), 0.24),
    patch,
    sheen: mix(patch, ink('#a9a4c4'), 0.22),
    nose: ink(coat.nose),
    eyes: ink(coat.eyes),
    crease: mix(fur, OUTLINE, 0.55),
    has: (mark) => coat.marks.includes(mark),
  }
}

// c cap, r and l the pet's right and left eye patch, s smudge on the lip, i inside of the ear.
const HEAD = [
  '..c.........c..',
  '.ccc.......ccc.',
  '.cicc.....ccic.',
  '.ciiccccccciic.',
  'cciicccwccciicc',
  'ccccccwwwcccccc',
  'cccccwwwwwccccc',
  'rrrrcwwwwwlllcl',
  'rrrrrwwwwwlllll',
  'rrrrrwwwwwlllll',
  'rrrrwwnnnwwllll',
  '.rrwwwsmwwwlll.',
  '.wwwwmwwwmwwww.',
  '..wwwwwwwwwww..',
  '....wwwwwww....',
]

const NAPE = [
  '..c.........c..',
  '.ccc.......ccc.',
  '.cccc.....cccc.',
  '.ccccccccccccc.',
  'ccccccccccccccc',
  'ccccccccccccccc',
  'ccccccccccccccc',
  'ccccccccccccccc',
  'wcccccccccccccw',
  'wcccccccccccccw',
  'wwcccccccccccww',
  '.wwcccccccccww.',
  '.wwwwcccccwwww.',
  '..wwwwwwwwwww..',
]

/** The top of the head with one ear folded out sideways. */
const EAR_OUT = ['..c', '.ccc', '.cicc.....ccc', '.ciiccccccciiccc']
const NAPE_EAR_OUT = ['..c', '.ccc', '.cccc.....ccc', '.ccccccccccccccc']

function drawHead(look: Look, paints: Paints): Paper {
  const paper = new Paper(19, 20)
  const { fur, patch, has } = paints
  const over = (mark: Mark) => (has(mark) ? patch : fur)
  paper.stamp(look.flick ? [...EAR_OUT, ...HEAD.slice(4)] : HEAD, 2, 2, {
    w: fur,
    c: over('cap'),
    r: over('right-eye'),
    l: over('left-eye'),
    s: has('lip') ? paints.nose : fur,
    i: PINK,
    n: paints.nose,
    m: paints.crease,
  })
  finish(paper, paints)

  const colors = { y: paints.eyes, P: OUTLINE }
  for (const [side, x, mark] of [
    [0, 4, 'right-eye'],
    [1, 12, 'left-eye'],
  ] as const) {
    const m = has(mark) ? paints.sheen : paints.crease
    if (look.eyes === 'shut') paper.stamp(['m.m', '.m.'], x, 10, { m })
    else if (look.eyes === 'half') paper.stamp(['mmm', 'yPy', '.y.'], x, 10, { ...colors, m })
    else if (look.dark) paper.stamp(['.yy.', 'yPPy', 'yPPy', '.yy.'], x - side, 9, colors)
    else paper.stamp([has(mark) ? '.y.' : '.m.', 'yPy', 'yPy', '.y.'], x, 9, { ...colors, m })
  }
  if (look.mouth > 0.08) {
    const open = look.mouth > 0.55 ? ['.MMM.', '.MTM.', '..T..'] : ['.MMM.', '..T..']
    paper.stamp(open, 7, 14, { M: MOUTH, T: TONGUE })
  }
  return paper
}

/** Outline, a little shade underneath and a sheen on top of the dark patches. */
function finish(paper: Paper, paints: Paints): Paper {
  const before = new Paper(paper.width, paper.height)
  before.px.set(paper.px)
  paper.recolor((color, x, y) => {
    if (color === paints.fur && !before.at(x, y + 2)) return paints.shade
    if (color === paints.patch && !before.at(x, y - 1)) return paints.sheen
    return color
  })
  return paper.outline(OUTLINE)
}

const part = () => new Paper(CAT_WIDTH, CAT_HEIGHT)

export function drawCat(look: Look, coat: Coat): Paper {
  const paints = mixPaints(coat)
  const { fur, patch, has } = paints
  const paper = part()
  const beat = look.beat
  const breath = Math.floor(beat / 6) % 2
  const sway = look.sway
  const tail = has('tail') ? patch : fur
  const belly = mix(fur, PINK, 0.28)

  // Everything is planned facing right. Facing left shows its other side, not a mirror image.
  const flip = look.facing === 'left'
  const put = (paint: (sheet: Paper) => void) => {
    const sheet = part()
    paint(sheet)
    finish(sheet, paints)
    paper.draw(flip ? sheet.mirrored() : sheet, 0, 0)
  }
  const limb = (points: Point[], thick = 4, thin = 3.6, color = fur) =>
    put((sheet) => sheet.stroke(points, color, thick, thin))
  const swish = (points: Point[]) => limb(points, 3.8, 2.8, tail)
  const putHead = (x: number, y: number, eyes = look.eyes) => {
    const head = drawHead({ ...look, eyes }, paints)
    paper.draw(head, (flip ? CAT_WIDTH - x : x) - head.width / 2, y - 10)
  }
  const flank = (sheet: Paper, cx: number, cy: number, squash = 1) =>
    sheet.over((p) => {
      if (has('back') && flip) {
        p.ellipse(cx + 4, cy - 2, 3.4, 6.5 * squash, patch)
        p.ellipse(cx - 2.5, cy - 2, 2.4, 3.6 * squash, patch)
      } else if (has('back')) {
        p.ellipse(cx + 5, cy - 3, 3, 5.5 * squash, patch)
        p.ellipse(cx - 2, cy - 3, 3.6, 6 * squash, patch)
      }
      if (has('hip')) p.ellipse(cx - 10, cy - 4 * squash, flip ? 1.5 : 2.6, 2.6 * squash, patch)
      if (has('tail')) p.ellipse(cx - 16, cy, 3, 4 * squash, patch)
    })
  const upright = () =>
    put((sheet) => {
      sheet.ellipse(32, 34, 9.5, 10, fur).ellipse(32, 27, 7, 9, fur)
      sheet.over((p) => {
        // Seen from the front, so its right side is on our left, whichever way it faces.
        const [near, far] = flip ? [40.5, 22.5] : [23, 41.5]
        if (has('back')) p.ellipse(near, 33, 3.2, 5, patch).ellipse(far, 30, 2.4, 4, patch)
      })
    })
  const legs = () =>
    paper.over((p) => {
      p.stroke(
        [
          [31.5, 35],
          [31.5, 43],
        ],
        paints.crease,
      )
      p.stroke(
        [
          [26.5, 37],
          [26.5, 42],
        ],
        paints.shade,
      )
      p.stroke(
        [
          [36.5, 37],
          [36.5, 42],
        ],
        paints.shade,
      )
    })

  switch (look.pose) {
    case 'sit':
      swish([
        [38, 42],
        [45, 42],
        [49, 38 - sway],
        [47 + sway, 33],
      ])
      upright()
      legs()
      putHead(32, 16 + breath)
      break
    case 'groom': {
      const lick = Math.floor(beat / 2) % 3
      swish([
        [38, 42],
        [45, 42],
        [50, 40],
        [53 + sway, 41],
      ])
      upright()
      legs()
      putHead(31, 19 + (lick === 1 ? 1 : 0), 'shut')
      limb(
        [
          [37, 36],
          [40, 31],
          [35, 28 - lick],
        ],
        4,
        4.4,
      )
      paper.rect(flip ? CAT_WIDTH - 34 : 32, 25, 2, 1, TONGUE)
      break
    }
    case 'back': {
      put((sheet) => {
        sheet.ellipse(32, 34, 9.5, 10, fur).ellipse(32, 26, 7.5, 9, fur)
        sheet.over((p) => {
          if (has('back')) p.ellipse(29, 26, 6, 2.6, patch).ellipse(30, 32, 6.5, 3.2, patch)
          if (has('hip')) p.ellipse(25, 38, 2.4, 2.4, patch)
          if (has('tail')) p.ellipse(35, 43, 4, 3, patch)
        })
      })
      if (look.edge)
        swish([
          [34, 42],
          [37, 47],
          [36 + sway * 2, 53],
          [38 + sway * 3, 58],
        ])
      else
        swish([
          [35, 42],
          [42, 43],
          [47, 41],
          [49 + sway, 37],
        ])
      const nape = new Paper(19, 20)
      nape.stamp(look.flick ? [...NAPE_EAR_OUT, ...NAPE.slice(4)] : NAPE, 2, 2, {
        w: fur,
        c: has('cap') ? patch : fur,
      })
      paper.draw(finish(nape, paints), 32 + Math.round(sway) - 9.5, 7)
      break
    }
    case 'loaf':
      put((sheet) => {
        sheet.ellipse(30, 36 + breath * 0.5, 16, 9, fur).rect(17, 38, 27, 6, fur)
        flank(sheet, 30, 35)
      })
      if (look.edge)
        swish([
          [16, 41],
          [14, 46],
          [16 + sway, 51],
          [14 + sway * 2, 56],
        ])
      else
        swish([
          [15, 40],
          [18, 43],
          [26, 43],
          [33 + sway, 42],
        ])
      putHead(43, 29 + breath)
      break
    case 'curl':
      put((sheet) => {
        sheet.ellipse(31, 36 + breath * 0.5, 16, 8, fur).rect(20, 40, 24, 4, fur)
        flank(sheet, 30, 36, 0.8)
      })
      putHead(42, 36)
      swish([
        [16, 38],
        [19, 42],
        [29, 43],
        [38, 43],
      ])
      break
    case 'sprawl':
      if (look.edge)
        swish([
          [13, 40],
          [10, 45],
          [12 + sway, 51],
          [10 + sway * 2, 57],
        ])
      else
        swish([
          [14, 41],
          [8, 42],
          [4, 40],
          [3 + sway, 36],
        ])
      limb([
        [18, 42],
        [11, 42],
      ])
      put((sheet) => {
        sheet.ellipse(29, 38 + breath * 0.5, 16, 6.5, fur).rect(18, 40, 24, 4, fur)
        flank(sheet, 28, 38, 0.8)
      })
      limb(
        [
          [42, 42],
          [50, 42],
          [55, 42],
        ],
        4,
        4,
      )
      putHead(43, 35 + breath)
      break
    case 'bellyup':
      if (look.edge)
        swish([
          [46, 41],
          [49, 46],
          [47 + sway, 52],
          [49 + sway * 2, 57],
        ])
      else
        swish([
          [45, 42],
          [51, 43],
          [56, 42],
          [59, 39 + sway],
        ])
      limb([
        [43, 40],
        [50, 38],
        [54, 36 + sway * 0.6],
      ])
      put((sheet) => {
        sheet.ellipse(32, 38, 14, 6.5 + breath * 0.4, fur)
        sheet.over((p) => {
          p.ellipse(35, 36, 8, 3.2, belly)
          if (has('back')) p.ellipse(27, 45, 4, 3, patch).ellipse(36, 45, 4, 2.6, patch)
        })
      })
      limb([
        [41, 36],
        [45, 31],
        [43, 27 + sway * 0.6],
      ])
      limb(
        [
          [24, 35],
          [23, 29],
          [27, 27 + breath * 0.5],
        ],
        3.6,
        3.6,
      )
      limb(
        [
          [29, 34],
          [30, 28],
          [34, 27 + breath * 0.5],
        ],
        3.6,
        3.6,
      )
      paper.draw(drawHead(look, paints).turned(), (flip ? CAT_WIDTH - 16 : 16) - 9.5, 28)
      break
    case 'eat': {
      const bob = Math.floor(beat / 2) % 2
      swish([
        [14, 40],
        [8, 42],
        [4, 40 + sway],
      ])
      put((sheet) => {
        sheet.ellipse(25, 34, 11, 9.5, fur).ellipse(33, 36, 10, 7.5, fur).rect(20, 40, 18, 4, fur)
        flank(sheet, 29, 35, 0.9)
      })
      putHead(43, 38 + bob, 'shut')
      break
    }
    case 'play': {
      const pounce = Math.floor(beat / 9) % 3 === 2
      const wiggle = pounce ? 0 : Math.floor(beat / 2) % 2
      swish([
        [15 + wiggle, 29],
        [10, 23],
        [11 + sway * 2, 17],
        [8 + sway * 3, 12],
      ])
      limb([
        [19 + wiggle, 36],
        [18, 43],
      ])
      put((sheet) => {
        sheet.ellipse(22 + wiggle, 32, 9, 8, fur).ellipse(33, 37, 11, 6.5, fur)
        flank(sheet, 29, 35, 0.9)
      })
      limb([
        [27, 38],
        [26, 43],
      ])
      if (pounce)
        limb(
          [
            [42, 41],
            [49, 36],
            [54, 33 + sway],
          ],
          4,
          4.4,
        )
      else
        limb(
          [
            [42, 42],
            [51, 43],
          ],
          4,
          4,
        )
      limb(
        [
          [40, 42],
          [47, 43],
        ],
        4,
        4,
      )
      putHead(43, 34 - (pounce ? 2 : 0))
      break
    }
    case 'walk': {
      const step = (offset: number) => Math.round(3.4 * Math.sin((beat + offset) * (Math.PI / 2)))
      const lift = (offset: number) => (Math.cos((beat + offset) * (Math.PI / 2)) > 0.5 ? 1 : 0)
      const leg = (x: number, offset: number, color: Ink) =>
        limb(
          [
            [x, 33],
            [x + step(offset) * 0.5, 38],
            [x + step(offset), 42.5 - lift(offset)],
          ],
          4,
          3.4,
          color,
        )
      swish([
        [16, 29],
        [11, 24],
        [11, 17],
        [8 + sway, 12],
      ])
      leg(35, 2, paints.shade)
      leg(24, 0, paints.shade)
      put((sheet) => {
        sheet.ellipse(29, 31, 14, 6.8, fur)
        flank(sheet, 29, 32, 0.8)
      })
      leg(39, 0, fur)
      leg(20, 2, fur)
      putHead(44, 22 + (beat % 2))
      break
    }
  }
  return paper
}

/** Its own face as the page's icon. */
export function drawIcon(coat: Coat): string {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 20
  const head = drawHead({ ...STILL, pose: 'sit' }, mixPaints(coat))
  const image = new ImageData(new Uint8ClampedArray(head.px.buffer), head.width, head.height)
  canvas.getContext('2d')?.putImageData(image, 0, 1)
  return canvas.toDataURL()
}
