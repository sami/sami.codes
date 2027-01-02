import {
  type Api,
  type G,
  type Pt,
  COLOURS,
  clamp,
  fit,
  rr,
  starsFor,
  W,
} from '../lib.ts'
import levels from '../levels/parking-jam.ts'

export interface Car {
  r: number
  c: number
  len: number
  across: boolean
  off: number
}

/** 36 letters for the 6 by 6 car park, then the fewest moves it can take. */
export function parseCars(s: string) {
  const [map, best] = s.split(' ')
  const cars: Car[] = []
  for (const ch of [...new Set(map)].filter((c) => c !== '.').sort()) {
    const at = [...map].flatMap((x, i) => (x === ch ? [i] : []))
    cars.push({
      r: Math.floor(at[0] / 6),
      c: at[0] % 6,
      len: at.length,
      across: at[1] === at[0] + 1,
      off: 0,
    })
  }
  return { cars, best: +best }
}

export default function create(level: number, api: Api) {
  const { cars, best } = parseCars(levels[level - 1])
  const L = fit(6, 6, 22, 60, W - 52, 400)
  const past: string[] = []
  let moves = 0
  let drag: { i: number; p: Pt; lo: number; hi: number } | null = null
  let out = -1

  const cellsOf = (k: Car) =>
    Array.from({ length: k.len }, (_, j) =>
      k.across ? k.r * 6 + k.c + j : (k.r + j) * 6 + k.c
    )
  const grid = (skip: number) => {
    const g = new Array(36).fill(false)
    cars.forEach(
      (k, i) => i !== skip && cellsOf(k).forEach((c) => (g[c] = true))
    )
    return g
  }
  const range = (i: number) => {
    const k = cars[i]
    const g = grid(i)
    const free = (d: number) => {
      const r = k.across ? k.r : k.r + d
      const c = k.across ? k.c + d : k.c
      return r >= 0 && c >= 0 && r < 6 && c < 6 && !g[r * 6 + c]
    }
    let lo = 0
    let hi = 0
    while (free(lo - 1)) lo--
    while (free(k.len + hi)) hi++
    return { lo, hi }
  }
  const status = () => api.hud(`Moves ${moves}`, `Par ${best}`)
  status()

  function shift(i: number, d: number) {
    const k = cars[i]
    k.off = 0
    if (!d || out >= 0) return
    past.push(JSON.stringify(cars))
    if (k.across) k.c += d
    else k.r += d
    moves++
    api.sfx('move')
    if (i === 0 && range(0).hi + k.c === 4) {
      out = 0
      api.win(starsFor(moves, best + 1))
    }
    status()
  }

  return {
    cars,
    shift,
    range,
    update(dt: number) {
      if (out >= 0 && out < 1.5) out += dt * 2
    },
    save: () => ({
      cars: cars.map((k) => ({ ...k, off: 0 })),
      moves,
      past: past.slice(-60),
    }),
    load(s: any) {
      s.cars.forEach((k: Car, i: number) => Object.assign(cars[i], k))
      past.push(...s.past)
      moves = s.moves
      status()
    },
    draw(g: G) {
      const T = api.T
      const s = L.s
      rr(g, L.x - 10, L.y - 10, s * 6 + 20, s * 6 + 20, 22, T.tile, T.line, 3)
      // The way out
      g.fillStyle = T.tile
      g.fillRect(L.x + s * 6 + 5, L.y + s * 2 + 4, 14, s - 8)
      for (let i = 0; i < 3; i++) {
        g.strokeStyle = T.brand
        g.lineWidth = 4
        g.lineCap = g.lineJoin = 'round'
        g.beginPath()
        const ax = L.x + s * 6 + 8
        g.moveTo(ax, L.y + s * 2.5 - 9)
        g.lineTo(ax + 9, L.y + s * 2.5)
        g.lineTo(ax, L.y + s * 2.5 + 9)
        g.stroke()
      }
      for (let r = 0; r < 6; r++)
        for (let c = 0; c < 6; c++)
          rr(
            g,
            L.x + c * s + 3,
            L.y + r * s + 3,
            s - 6,
            s - 6,
            8,
            null,
            T.line,
            1
          )
      cars.forEach((k, i) => {
        const o = k.off * s + (i === 0 && out > 0 ? out * out * 300 : 0)
        const x = L.x + k.c * s + (k.across ? o : 0)
        const y = L.y + k.r * s + (k.across ? 0 : o)
        const w = (k.across ? k.len : 1) * s
        const h = (k.across ? 1 : k.len) * s
        const col =
          i === 0
            ? COLOURS[0]
            : COLOURS[1 + ((i * 2 + (k.len === 3 ? 1 : 0)) % 9)]
        g.save()
        g.beginPath()
        g.rect(0, 0, W, 520)
        g.clip()
        g.translate(x + w / 2, y + h / 2)
        if (!k.across) g.rotate(Math.PI / 2)
        const l = k.len * s - 8
        const t = s - 12
        rr(g, -l / 2, -t / 2, l, t, 13, col, 'rgba(0,0,0,.22)', 2)
        // roof and windows
        rr(
          g,
          -l / 2 + l * 0.2,
          -t / 2 + 5,
          l * 0.58,
          t - 10,
          9,
          'rgba(0,0,0,.28)'
        )
        rr(g, -l / 2 + l * 0.3, -t / 2 + 5, l * 0.36, t - 10, 5, col)
        rr(g, l / 2 - 7, -t / 2 + 6, 4, 9, 2, '#FFF3B0')
        rr(g, l / 2 - 7, t / 2 - 15, 4, 9, 2, '#FFF3B0')
        g.restore()
      })
    },
    down(p: Pt) {
      const at = L.at(p)
      const i = cars.findIndex((k) => cellsOf(k).includes(at))
      if (i >= 0 && out < 0) {
        drag = { i, p, ...range(i) }
        api.sfx('tap')
      }
    },
    move(p: Pt) {
      if (!drag) return
      const k = cars[drag.i]
      k.off = clamp(
        (k.across ? p.x - drag.p.x : p.y - drag.p.y) / L.s,
        drag.lo,
        drag.hi
      )
    },
    up() {
      if (!drag) return
      const i = drag.i
      drag = null
      shift(i, Math.round(cars[i].off))
    },
    undo() {
      const p = past.pop()
      if (!p || out >= 0) return
      JSON.parse(p).forEach((k: Car, i: number) => Object.assign(cars[i], k))
      moves++
      status()
    },
    spots: L.spots,
    grab: true,
  }
}
