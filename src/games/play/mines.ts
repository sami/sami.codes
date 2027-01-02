import {
  COLOURS,
  type Api,
  type G,
  type Pt,
  disc,
  fit,
  hearts,
  many,
  poly,
  rr,
  txt,
} from '../lib.ts'
import levels from '../levels/mines.ts'
import { toggleBar } from './picture-grid.ts'

/** Rows split by "/": * mine, . clear, S the square that starts open. */
export function parseMines(s: string) {
  const rows = s.split('/')
  const flat = [...rows.join('')]
  const w = rows[0].length
  const h = rows.length
  const around = (i: number) => {
    const out: number[] = []
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const c = (i % w) + dx
        const r = Math.floor(i / w) + dy
        if ((dx || dy) && c >= 0 && r >= 0 && c < w && r < h)
          out.push(r * w + c)
      }
    return out
  }
  const mine = flat.map((c) => c === '*')
  const near = flat.map((_, i) => around(i).filter((j) => mine[j]).length)
  return { w, h, mine, near, around, start: flat.indexOf('S') }
}

const NUM = [
  '',
  '#2F7DF6',
  '#23A566',
  '#E5484D',
  '#9B4DF0',
  '#C2571A',
  '#12A9B8',
  '#EC4899',
  '#64748B',
]

export default function create(level: number, api: Api) {
  const { w, h, mine, near, around, start } = parseMines(levels[level - 1])
  const L = fit(w, h, 8, 6, 384, 448, 50)
  const open: boolean[] = new Array(w * h).fill(false)
  const flag: boolean[] = new Array(w * h).fill(false)
  const total = mine.filter(Boolean).length
  let life = 3
  let flags = false
  let done = false
  let hold: { i: number; t: number } | null = null
  const status = () =>
    api.hud(
      `${many(total - flag.filter(Boolean).length, 'mine')} left`,
      hearts(life)
    )

  function reveal(i: number) {
    const q = [i]
    while (q.length) {
      const j = q.pop()!
      if (open[j] || flag[j] || mine[j]) continue
      open[j] = true
      if (!near[j]) q.push(...around(j))
    }
  }
  reveal(start)
  status()

  function dig(i: number) {
    if (done || i < 0 || flag[i]) return
    if (open[i]) {
      // Tapping a finished number opens the rest around it.
      const a = around(i)
      if (!near[i] || a.filter((j) => flag[j]).length !== near[i]) return
      a.filter((j) => !open[j] && !flag[j]).forEach((j) => !done && dig(j))
      return
    }
    if (mine[i]) {
      life--
      flag[i] = true
      api.sfx('bad')
      api.burst(L.cx(i % w), L.cy(Math.floor(i / w)), COLOURS[0], 18)
      if (!life) {
        done = true
        api.lose('Boom. That was the last heart.')
      }
    } else {
      reveal(i)
      api.sfx('tap')
      if (open.every((o, j) => o || mine[j])) {
        done = true
        api.win(life)
      }
    }
    status()
  }
  function mark(i: number) {
    if (done || i < 0 || open[i]) return
    flag[i] = !flag[i]
    api.sfx('move')
    status()
  }
  const toggle = () => {
    flags = !flags
    api.sfx('tap')
    api.say(flags ? 'Placing flags' : 'Digging')
  }

  return {
    M: { w, h, mine, near, around, start },
    open,
    dig,
    alt: toggle,
    altTap: (p: Pt) => mark(L.at(p)),
    update(dt: number) {
      if (hold && (hold.t += dt) > 0.38) {
        mark(hold.i)
        hold = null
      }
    },
    down(p: Pt) {
      if (p.y > 462) {
        if (p.x > 90 && p.x < 310 && p.x > 200 !== flags) toggle()
        return
      }
      const i = L.at(p)
      if (i >= 0) hold = { i, t: open[i] ? -99 : 0 }
    },
    move(p: Pt) {
      if (hold && L.at(p) !== hold.i) hold = null
    },
    up() {
      if (!hold) return
      if (flags && !open[hold.i]) mark(hold.i)
      else dig(hold.i)
      hold = null
    },
    save: () => ({ open, flag, life, flags }),
    load(s: any) {
      s.open.forEach((v: boolean, i: number) => (open[i] = v))
      s.flag.forEach((v: boolean, i: number) => (flag[i] = v))
      life = s.life
      flags = s.flags
      status()
    },
    draw(g: G) {
      const T = api.T
      const s = L.s
      for (let i = 0; i < w * h; i++) {
        const x = L.x + (i % w) * s
        const y = L.y + Math.floor(i / w) * s
        if (open[i]) {
          if (near[i]) {
            disc(g, x + s / 2, y + s / 2, s * 0.36, NUM[near[i]])
            txt(g, near[i], x + s / 2, y + s / 2, s * 0.46, '#fff', 800)
          }
          continue
        }
        rr(g, x + 1.5, y + 1.5, s - 3, s - 3, s * 0.2, T.tile, T.line, 1.5)
        if (done && mine[i] && !flag[i])
          disc(g, x + s / 2, y + s / 2, s * 0.24, T.ink)
        if (flag[i]) {
          g.strokeStyle = T.ink
          g.lineWidth = s * 0.07
          g.lineCap = 'round'
          g.beginPath()
          g.moveTo(x + s * 0.36, y + s * 0.24)
          g.lineTo(x + s * 0.36, y + s * 0.78)
          g.stroke()
          poly(
            g,
            [
              [x + s * 0.38, y + s * 0.2],
              [x + s * 0.76, y + s * 0.36],
              [x + s * 0.38, y + s * 0.54],
            ],
            COLOURS[0]
          )
        }
      }
      toggleBar(g, T, flags, 'Dig', 'Flag')
    },
    spots: L.spots,
  }
}
