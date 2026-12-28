import type { Glow, Light } from './light.ts'
import { type Ink, Paper, type Point, ink, mix } from './paper.ts'

export const ROOM_WIDTH = 320
export const ROOM_HEIGHT = 180

const C = {
  wall: ink('#d3c8b5'),
  wallShade: ink('#c5b9a5'),
  trim: ink('#f0e9db'),
  trimShade: ink('#c9bfac'),
  board: ink('#8a7463'),
  boardDark: ink('#6f5b4d'),
  boardLight: ink('#9a8472'),
  black: ink('#2d2a33'),
  blackLight: ink('#4b4753'),
  blackDark: ink('#1f1c25'),
  plush: ink('#8e8893'),
  plushLight: ink('#a49eaa'),
  plushDark: ink('#696470'),
  sisal: ink('#d6b98a'),
  sisalDark: ink('#b5966a'),
  wood: ink('#5f4a3c'),
  woodLight: ink('#7b6250'),
  sheet: ink('#aab6c6'),
  sheetDark: ink('#8f9cae'),
  white: ink('#f6f1e6'),
  cream: ink('#ebe3d2'),
  creamDark: ink('#cfc5b1'),
  card: ink('#a98d69'),
  cardDark: ink('#8e7453'),
  steel: ink('#c5cad2'),
  steelDark: ink('#8d939e'),
  orange: ink('#e0883f'),
  shadow: ink('#574840'),
}
const QUILT = ['#dba79f', '#efe4cb', '#b7c3a3', '#c98a8f', '#f3ecda', '#9db0ab', '#e2c08f'].map(ink)

export interface Room {
  /** Everything behind the cat. */
  back: Paper
  /** Things that shine by themselves and never get dark. */
  shining: Paper
  /** Things on the floor the cat can walk behind. */
  floor: { sheet: Paper; ground: number }[]
  glows: Glow[]
}

export function paintRoom(
  light: Light,
  month: number,
  photos: readonly (Paper | undefined)[] = [],
): Room {
  const back = new Paper(ROOM_WIDTH, ROOM_HEIGHT)
  const shining = new Paper(ROOM_WIDTH, ROOM_HEIGHT)
  wallAndFloor(back)
  window(back, shining, light, month)
  desk(back, shining, light)
  catTree(back)
  bed(back)
  if (photos.length) photoLines(back, shining, light, photos)
  rug(back)
  if (light.sun > 0.05) sunbeam(back, light)
  return {
    back,
    shining,
    floor: [scratcher(), bowls()],
    glows: [
      { x: 66, y: 62, reach: 118, color: [0.72 * light.lamp, 0.5 * light.lamp, 0.2 * light.lamp] },
      {
        x: 38,
        y: 70,
        reach: 66,
        color: [0.08 * light.screen, 0.2 * light.screen, 0.42 * light.screen],
      },
      { x: 172, y: 60, reach: 90, color: light.dark ? [0.05, 0.08, 0.2] : [0.06, 0.06, 0.05] },
      ...(photos.length ? LINES : []).map((top) => ({
        x: 264,
        y: top + 16,
        reach: 78,
        color: [0.34 * light.lamp, 0.24 * light.lamp, 0.1 * light.lamp] as const,
      })),
    ],
  }
}

function wallAndFloor(p: Paper) {
  p.rect(0, 0, ROOM_WIDTH, 112, C.wall)
  for (let x = 0; x < ROOM_WIDTH; x += 2) p.dot(x, 3, C.wallShade).dot(x + 1, 1, C.wallShade)
  p.rect(0, 0, ROOM_WIDTH, 1, C.wallShade)

  const rows = [116, 123, 132, 143, 156, 171, 180]
  p.rect(0, 116, ROOM_WIDTH, 64, C.board)
  rows.slice(0, -1).forEach((top, row) => {
    const height = rows[row + 1] - top
    const length = 62 + row * 14
    for (let i = -1; i * length < ROOM_WIDTH; i++) {
      const from = i * length + ((row * 37) % length)
      const tone = [C.board, C.boardLight, C.board, mix(C.board, C.boardDark, 0.4)][
        (i + row * 3 + 4) % 4
      ]
      p.rect(from, top, length, height, mix(C.board, tone, 0.45))
      p.rect(from, top, 1, height, C.boardDark)
      p.rect(
        from + 9,
        top + Math.floor(height / 2),
        12 + row * 2,
        1,
        mix(C.board, C.boardDark, 0.35),
      )
    }
    p.rect(0, top, ROOM_WIDTH, 1, mix(C.board, C.boardDark, 0.8))
  })

  p.rect(0, 110, ROOM_WIDTH, 5, C.trim)
  p.rect(0, 110, ROOM_WIDTH, 1, C.white)
  p.rect(0, 115, ROOM_WIDTH, 1, C.trimShade)
  p.rect(0, 116, ROOM_WIDTH, 2, C.shadow)
}

const LEAVES = {
  winter: ['#6d6a72', '#837f86', '#9b979c'],
  spring: ['#6f9a5a', '#8fb56c', '#e6b9c4'],
  summer: ['#3f7348', '#5a9054', '#7dab61'],
  autumn: ['#b0602f', '#d98a3d', '#e9b454'],
}

function window(p: Paper, shining: Paper, light: Light, month: number) {
  p.rect(136, 20, 72, 66, C.trimShade)
  p.rect(137, 20, 70, 65, C.trim)
  p.rect(141, 24, 62, 58, C.blackDark)

  const [high, middle, low] = light.sky
  for (let y = 24; y < 82; y++) {
    for (let x = 141; x < 203; x++) {
      const depth = (y - 24) / 58 + (((x + y) % 2) - 0.5) * 0.12
      shining.dot(x, y, depth < 0.36 ? high : depth < 0.7 ? middle : low)
    }
  }
  const season =
    month < 2 || month === 11 ? 'winter' : month < 5 ? 'spring' : month < 8 ? 'summer' : 'autumn'
  const night = light.dark ? 0.72 : 0
  const [dark, mid, bright] = LEAVES[season].map((color) => mix(ink(color), ink('#141730'), night))
  shining.over((view) => {
    if (light.dark) {
      for (const [x, y] of [
        [150, 30],
        [163, 38],
        [178, 28],
        [190, 35],
        [197, 27],
        [170, 46],
      ]) {
        view.dot(x, y, ink('#f3ecc8'))
      }
      view.ellipse(188, 34, 4, 4, ink('#f3ecc8')).ellipse(190, 33, 3.4, 3.4, light.sky[0])
    } else {
      view.ellipse(158, 36, 7, 2.4, ink('#f4f4ef')).ellipse(164, 34, 5, 2.4, ink('#f4f4ef'))
      view.ellipse(192, 43, 6, 2, ink('#f4f4ef'))
    }
    view.ellipse(146, 79, 11, 10, dark).ellipse(163, 82, 11, 8, mid).ellipse(181, 80, 12, 10, dark)
    view.ellipse(199, 82, 9, 12, mid)
    for (let i = 0; i < 26; i++) {
      const x = 142 + ((i * 37) % 60)
      const y = 73 + ((i * 23) % 9)
      if (shining.at(x, y) === dark || shining.at(x, y) === mid) view.dot(x, y, bright)
    }
    if (season === 'winter') view.rect(141, 80, 62, 2, mix(C.white, ink('#141730'), night))
    // The frame crosses the view.
    view.rect(171, 24, 2, 58, mix(C.black, C.blackLight, 0.3))
    view.rect(141, 52, 62, 2, mix(C.black, C.blackLight, 0.3))
  })
  for (let y = 24; y < 82; y++) for (let x = 141; x < 203; x++) p.dot(x, y, C.blackDark)

  p.rect(138, 18, 68, 7, C.cream)
  for (const y of [20, 22, 24]) p.rect(138, y, 68, 1, C.creamDark)
  shining.rect(141, 24, 62, 1, 0)
  p.rect(132, 84, 80, 4, C.white).rect(132, 88, 80, 1, C.trimShade)
  p.rect(134, 89, 76, 1, C.wallShade)
}

function desk(p: Paper, shining: Paper, light: Light) {
  p.rect(0, 118, 110, 3, C.shadow)
  p.rect(82, 100, 15, 20, C.blackDark).rect(83, 101, 13, 18, C.black)
  for (let y = 103; y < 117; y += 2) p.rect(85, y, 9, 1, C.blackDark)
  shining.dot(94, 102, ink('#7fd0c4'))
  for (const x of [9, 101]) p.rect(x, 92, 3, 29, C.black).rect(x, 92, 1, 29, C.blackLight)
  p.shape(
    [
      [11, 82],
      [103, 82],
      [108, 92],
      [5, 92],
    ],
    C.black,
  )
  p.rect(5, 92, 104, 3, C.blackDark).rect(5, 91, 104, 1, C.blackLight)

  p.rect(12, 44, 47, 32, C.blackDark).rect(13, 45, 45, 1, C.blackLight)
  p.rect(32, 76, 7, 7, C.blackDark)
    .rect(26, 83, 19, 2, C.blackDark)
    .rect(26, 82, 19, 1, C.blackLight)
  screen(shining, light)

  p.shape(
    [
      [24, 86],
      [50, 86],
      [51, 90],
      [22, 90],
    ],
    C.blackDark,
  )
  for (let x = 25; x < 50; x += 2) {
    shining.dot(x, 87, light.dark ? ink('#5b9bd8') : C.blackLight)
    shining.dot(x - 1, 89, light.dark ? ink('#4a7fc0') : C.blackLight)
  }
  p.ellipse(57, 88, 2, 1.6, C.blackDark)

  // The lamp and the orange toy that sits next to the screen.
  p.rect(66, 82, 9, 2, C.blackLight).rect(70, 62, 1, 20, C.blackLight)
  p.shape(
    [
      [66, 52],
      [75, 52],
      [79, 62],
      [62, 62],
    ],
    C.orange,
  )
  p.rect(66, 52, 9, 1, ink('#f0a45c'))
  if (light.lamp > 0.15) {
    shining.shape(
      [
        [66, 52],
        [75, 52],
        [79, 62],
        [62, 62],
      ],
      ink('#ffd58c'),
    )
    shining.rect(63, 61, 16, 1, ink('#fff0c2'))
  }
  p.ellipse(97, 79, 3.4, 3.8, C.orange).ellipse(97, 74, 2.6, 2.4, C.orange)
  p.dot(95, 72, C.orange).dot(99, 72, C.orange).dot(96, 74, C.blackDark).dot(98, 74, C.blackDark)
}

/** A forest on the screen by day, and something with subtitles at night. */
function screen(p: Paper, light: Light) {
  if (light.dark) {
    p.rect(14, 47, 43, 26, ink('#22386b')).rect(14, 47, 43, 9, ink('#33528f'))
    p.shape(
      [
        [14, 66],
        [26, 57],
        [36, 64],
        [46, 55],
        [57, 63],
        [57, 73],
        [14, 73],
      ],
      ink('#16264c'),
    )
    p.ellipse(46, 53, 3, 3, ink('#cfe0f2'))
    p.rect(23, 69, 24, 1, ink('#e9f0f7'))
    return
  }
  p.rect(14, 47, 43, 26, ink('#a9cbb0'))
  for (const [x, wide] of [
    [16, 4],
    [23, 3],
    [30, 5],
    [39, 3],
    [46, 5],
    [53, 3],
  ]) {
    p.rect(x, 47, wide, 26, ink('#8b5a3c')).rect(x, 47, 1, 26, ink('#a87350'))
  }
  p.rect(14, 68, 43, 5, ink('#5f8f56'))
  for (let x = 14; x < 57; x += 3) p.rect(x, 66, 2, 2, ink('#76a765'))
}

function catTree(p: Paper) {
  const rope = (x: number, y: number, height: number) => {
    p.rect(x, y, 4, height, C.sisal)
    for (let i = 0; i < height; i += 2) p.rect(x, y + i, 4, 1, C.sisalDark)
  }
  p.rect(108, 119, 28, 3, C.shadow)
  rope(112, 66, 52)
  rope(128, 104, 14)
  p.rect(108, 115, 28, 5, C.plush)
    .rect(108, 115, 28, 1, C.plushLight)
    .rect(108, 119, 28, 1, C.plushDark)
  p.rect(109, 84, 26, 21, C.plush)
    .rect(109, 84, 26, 1, C.plushLight)
    .rect(109, 104, 26, 1, C.plushDark)
  p.ellipse(122.5, 96, 7, 7.6, C.plushDark).ellipse(122.5, 97, 6, 6.6, C.blackDark)
  p.rect(109, 103, 26, 2, C.plush)
  p.rect(107, 62, 22, 5, C.plush)
    .rect(107, 62, 22, 1, C.plushLight)
    .rect(107, 66, 22, 1, C.plushDark)
  p.rect(126, 67, 1, 7, C.blackLight).ellipse(126.5, 76, 2.4, 2.4, C.plushLight)
}

function bed(p: Paper) {
  p.rect(210, 122, 106, 3, C.shadow)
  p.rect(308, 72, 6, 51, C.wood).rect(308, 72, 1, 51, C.woodLight).rect(308, 72, 6, 1, C.woodLight)
  p.rect(214, 113, 94, 7, C.wood).rect(214, 113, 94, 1, C.woodLight)
  p.rect(216, 120, 4, 4, C.wood).rect(303, 120, 4, 4, C.wood)

  p.shape(
    [
      [220, 92],
      [308, 92],
      [308, 105],
      [212, 105],
    ],
    C.sheet,
  )
  p.rect(212, 105, 96, 8, C.sheetDark)
  for (let i = 0; i < 34; i++) p.dot(252 + ((i * 29) % 56), 93 + ((i * 13) % 19), C.white)
  p.ellipse(293, 91, 13, 6, C.sheetDark).ellipse(293, 90, 13, 6, ink('#dde3ec'))
  for (const [x, y] of [
    [285, 89],
    [290, 92],
    [295, 87],
    [300, 91],
    [289, 86],
  ])
    p.dot(x, y, C.sheet)

  // The quilt: rows of patches over the top, then hanging down the front.
  const patch = (row: number, column: number) =>
    QUILT[(row * 3 + column * 2 + ((row * column) % 3)) % QUILT.length]
  const lean = (y: number) => (105 - Math.min(105, y)) * 0.62
  for (let y = 91; y < 119; y++) {
    const row = Math.floor((y - 91) / 7)
    const from = 210 + lean(y)
    const to = 272 - lean(y) * 0.3
    for (let x = Math.ceil(from); x < to; x++) {
      const column = Math.floor((x - lean(y) - 210) / 8)
      const seam = (y - 91) % 7 === 0 || Math.floor(x - lean(y) - 210) % 8 === 0
      const color = patch(row, column)
      const fold = y > 105 ? 0.16 : 0
      p.dot(x, y, mix(color, C.wood, (seam ? 0.24 : 0) + fold))
    }
  }
  for (let x = 211; x < 268; x += 6) p.rect(x, 119, 4, 1, mix(QUILT[1], C.wood, 0.2))
}

/** A photo on the wall, and the picture inside its white frame. */
export const PHOTO = { width: 22, height: 26, picture: 18 }
export const PHOTOS_ON_WALL = 6

/** Where each photo hangs, so the page can put something clickable on top. */
export const photoAt = (i: number) => {
  const [row, column] = [Math.floor(i / 3), i % 3]
  return { x: 217 + column * 33 - row * 3, y: 11 + row * 33 + [0, 2, 1, 1, 2, 0][i] }
}

/** How far a line sags at each point along it. */
const sag = (x: number) => 5 * (1 - ((x - 262) / 55) ** 2)
const LINES = [7, 40]

function photoLines(
  p: Paper,
  shining: Paper,
  light: Light,
  photos: readonly (Paper | undefined)[],
) {
  LINES.forEach((top, row) => {
    for (let x = 208; x < 317; x++) p.dot(x, top + sag(x), C.woodLight)
    p.dot(208, top - 1, C.blackDark).dot(316, top - 1, C.blackDark)
    // Little lights, so the photos can still be seen at night.
    for (let x = 213 - row * 3; x < 317; x += 11) {
      const lit = light.lamp > 0.15
      const bulb = lit ? ink(x % 2 ? '#ffd58c' : '#fff0c2') : C.cream
      ;(lit ? shining : p).rect(x, top + sag(x) + 1, 1, 2, bulb)
    }
  })
  photos.slice(0, PHOTOS_ON_WALL).forEach((photo, i) => {
    if (!photo) return
    const { x, y } = photoAt(i)
    p.rect(x + 1, y + 1, PHOTO.width, PHOTO.height, C.wallShade)
    p.rect(x, y, PHOTO.width, PHOTO.height, C.white)
    p.draw(photo, x + 2, y + 2)
    p.rect(x + 10, y - 1, 2, 4, C.orange)
  })
}

function rug(p: Paper) {
  const outer: Point[] = [
    [116, 136],
    [214, 136],
    [228, 167],
    [102, 167],
  ]
  p.shape(
    outer.map(([x, y]) => [x, y + 1] as Point),
    C.shadow,
  )
  p.shape(outer, C.creamDark)
  p.shape(
    [
      [119, 138],
      [211, 138],
      [223, 165],
      [107, 165],
    ],
    C.cream,
  )
  p.over(() => {
    for (let y = 140; y < 164; y += 3) {
      for (let x = 112 + (y % 2) * 3; x < 220; x += 7) {
        if (p.at(x, y) === C.cream) p.dot(x, y, C.creamDark)
      }
    }
  })
}

/** Four panes of light on the floor. They wander sideways through the day. */
function sunbeam(p: Paper, light: Light) {
  const shift = light.drift * 34
  const warm = ink('#fff0c9')
  const pane = (left: number, right: number, top: number, bottom: number) => {
    const lean = (y: number) => shift * ((y - 118) / 44) + (y - 118) * 0.05
    for (let y = top; y < bottom; y++) {
      for (let x = Math.round(left + lean(y)); x < right + lean(y); x++) {
        const color = p.at(x, y)
        if (color) p.dot(x, y, mix(color, warm, 0.42 * light.sun))
      }
    }
  }
  pane(142, 170, 120, 138)
  pane(173, 201, 120, 138)
  pane(142, 170, 140, 160)
  pane(173, 201, 140, 160)
}

export const sunspot = (light: Light) => ({ x: 172 + light.drift * 22, y: 148 })

function scratcher() {
  const p = new Paper(ROOM_WIDTH, ROOM_HEIGHT)
  p.rect(32, 163, 50, 2, C.shadow)
  p.shape(
    [
      [38, 146],
      [84, 146],
      [81, 158],
      [32, 158],
    ],
    C.card,
  )
  for (let y = 147; y < 158; y += 2) {
    for (let x = 33; x < 84; x++) if (p.at(x, y)) p.dot(x, y, C.cardDark)
  }
  p.rect(32, 158, 50, 5, C.white)
  p.over(() => {
    for (let x = 32; x < 80; x += 6) {
      p.rect(x, 158, 3, 3, ink('#d8d2c8')).rect(x + 3, 161, 3, 2, ink('#d8d2c8'))
    }
  })
  // The cat lies on top of it, so all of it counts as further back.
  return { sheet: p, ground: 146 }
}

function bowls() {
  const p = new Paper(ROOM_WIDTH, ROOM_HEIGHT)
  p.shape(
    [
      [256, 147],
      [300, 147],
      [304, 161],
      [252, 161],
    ],
    ink('#76828c'),
  )
  p.rect(252, 161, 52, 1, ink('#59636c'))
  p.ellipse(278, 157, 1.8, 1.4, ink('#aeb8c0'))
  for (const x of [275, 277, 279]) p.dot(x, 154, ink('#aeb8c0'))
  const bowl = (x: number, filling: Ink) => {
    p.ellipse(x, 152, 8, 3.4, C.steelDark)
      .ellipse(x, 151, 8, 3.2, C.steel)
      .ellipse(x, 151, 6.4, 2.2, filling)
  }
  bowl(266, ink('#b07c48'))
  bowl(290, ink('#a9c7d6'))
  for (const [x, y] of [
    [262, 150],
    [265, 151],
    [268, 150],
    [270, 151],
    [266, 152],
  ])
    p.dot(x, y, ink('#8a5c33'))
  return { sheet: p, ground: 148 }
}

export function toyMouse(squeezed: boolean): Paper {
  const p = new Paper(14, 9)
  p.stroke(
    [
      [8, 5],
      [11, 3],
      [13, 5],
    ],
    ink('#c9868c'),
  )
  p.ellipse(5, 5.5, 4, squeezed ? 2 : 2.8, ink('#d9c2a0'))
  p.dot(2, 3, ink('#c9868c')).dot(3, 5, C.blackDark)
  return p
}
