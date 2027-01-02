import {
  type Api,
  type Dir,
  type G,
  DIRS,
  disc,
  fit,
  poly,
  rr,
  starsFor,
} from '../lib.ts'
import levels from '../levels/slippy.ts'

/** Rows split by "/": # rock, . ice, f fish, H igloo, @ penguin. Then the fewest slides. */
export function parseIce(s: string) {
  const [map, best] = s.split(' ')
  const rows = map.split('/')
  const flat = [...rows.join('')]
  return {
    w: rows[0].length,
    h: rows.length,
    rock: flat.map((c) => c === '#'),
    fish: flat.flatMap((c, i) => (c === 'f' ? [i] : [])),
    home: flat.indexOf('H'),
    me: flat.indexOf('@'),
    best: +best,
  }
}
export type Ice = ReturnType<typeof parseIce>

/** Where a slide ends up, and every square it crosses. */
export function slideFrom(S: Ice, at: number, d: Dir, left: number[]) {
  const [dx, dy] = DIRS[d]
  const got: number[] = []
  let c = at % S.w
  let r = Math.floor(at / S.w)
  for (;;) {
    const nc = c + dx
    const nr = r + dy
    if (nc < 0 || nr < 0 || nc >= S.w || nr >= S.h || S.rock[nr * S.w + nc])
      break
    c = nc
    r = nr
    const i = r * S.w + c
    if (left.includes(i)) got.push(i)
    if (i === S.home && left.length === got.length) break
  }
  return { to: r * S.w + c, got }
}

export default function create(level: number, api: Api) {
  const S = parseIce(levels[level - 1])
  const { w, h } = S
  const L = fit(w, h, 8, 8, 384, 504, 56)
  let left = [...S.fish]
  const past: { me: number; left: number[]; moves: number }[] = []
  let moves = 0
  let look: Dir = 'down'
  let x = S.me % w
  let y = Math.floor(S.me / w)
  let queued: Dir | null = null
  let done = false
  const status = () =>
    api.hud(
      `Slides ${moves}`,
      left.length ? `${left.length} fish to go` : `Par ${S.best}`
    )
  status()
  const still = () =>
    Math.abs(x - (S.me % w)) + Math.abs(y - Math.floor(S.me / w)) < 0.01

  function go(d: Dir) {
    if (done) return
    if (!still()) {
      queued = d
      return
    }
    look = d
    const { to, got } = slideFrom(S, S.me, d, left)
    if (to === S.me) return
    past.push({ me: S.me, left, moves })
    left = left.filter((f) => !got.includes(f))
    S.me = to
    moves++
    api.sfx(got.length ? 'good' : 'move')
    status()
    if (to === S.home && !left.length) {
      done = true
      api.win(starsFor(moves, S.best + 1))
    }
  }

  return {
    S,
    dir: go,
    undo() {
      const p = past.pop()
      if (!p || done) return
      S.me = p.me
      left = p.left
      moves = p.moves
      x = S.me % w
      y = Math.floor(S.me / w)
      queued = null
      status()
    },
    update(dt: number) {
      const tx = S.me % w
      const ty = Math.floor(S.me / w)
      const v = 26 * dt
      x = Math.abs(tx - x) <= v ? tx : x + Math.sign(tx - x) * v
      y = Math.abs(ty - y) <= v ? ty : y + Math.sign(ty - y) * v
      if (queued && still()) {
        const q = queued
        queued = null
        go(q)
      }
    },
    save: () => ({ me: S.me, left, moves, look, past: past.slice(-60) }),
    load(s: any) {
      S.me = s.me
      x = S.me % w
      y = Math.floor(S.me / w)
      left = s.left
      moves = s.moves
      look = s.look
      past.push(...s.past)
      status()
    },
    draw(g: G) {
      const T = api.T
      const s = L.s
      rr(g, L.x - 4, L.y - 4, w * s + 8, h * s + 8, 16, '#CFEBF7', T.line, 2)
      for (let i = 0; i < w * h; i++) {
        const cx = L.cx(i % w)
        const cy = L.cy(Math.floor(i / w))
        if (S.rock[i]) {
          rr(
            g,
            cx - s * 0.46,
            cy - s * 0.4,
            s * 0.92,
            s * 0.86,
            s * 0.26,
            '#5F7F95'
          )
          rr(g, cx - s * 0.4, cy - s * 0.44, s * 0.8, s * 0.42, s * 0.2, '#fff')
        } else if (i % 7 === 3) {
          g.strokeStyle = 'rgba(255,255,255,.9)'
          g.lineWidth = 2
          g.lineCap = 'round'
          g.beginPath()
          g.moveTo(cx - s * 0.2, cy + s * 0.1)
          g.lineTo(cx + s * 0.1, cy - s * 0.2)
          g.stroke()
        }
        if (i === S.home) {
          const q = s * 0.5
          g.beginPath()
          g.arc(cx, cy + q * 0.62, q, Math.PI, 0)
          g.closePath()
          g.fillStyle = left.length ? '#9DB9C8' : '#fff'
          g.fill()
          g.strokeStyle = '#3B6B87'
          g.lineWidth = 2
          g.stroke()
          g.beginPath()
          g.arc(cx, cy + q * 0.62, q * 0.42, Math.PI, 0)
          g.fillStyle = '#3B6B87'
          g.fill()
        }
      }
      for (const f of left) {
        const cx = L.cx(f % w)
        const cy = L.cy(Math.floor(f / w))
        g.fillStyle = '#F4761B'
        g.beginPath()
        g.ellipse(cx - s * 0.05, cy, s * 0.22, s * 0.14, 0, 0, Math.PI * 2)
        g.fill()
        poly(
          g,
          [
            [cx + s * 0.1, cy],
            [cx + s * 0.3, cy - s * 0.15],
            [cx + s * 0.3, cy + s * 0.15],
          ],
          '#F4761B'
        )
        disc(g, cx - s * 0.15, cy - s * 0.03, s * 0.03, '#fff')
      }
      const px = L.cx(x)
      const py = L.cy(y)
      const [lx, ly] = DIRS[look]
      g.fillStyle = '#26323F'
      g.beginPath()
      g.ellipse(px, py, s * 0.34, s * 0.42, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#fff'
      g.beginPath()
      g.ellipse(
        px + lx * s * 0.05,
        py + s * 0.08,
        s * 0.22,
        s * 0.3,
        0,
        0,
        Math.PI * 2
      )
      g.fill()
      for (const e of [-1, 1])
        disc(
          g,
          px + e * s * 0.1 + lx * s * 0.08,
          py - s * 0.12 + ly * s * 0.04,
          s * 0.045,
          '#26323F'
        )
      const bx = px + lx * s * 0.1
      poly(
        g,
        [
          [bx - s * 0.08, py - s * 0.04],
          [bx + s * 0.08, py - s * 0.04],
          [bx + lx * s * 0.08, py + s * 0.09],
        ],
        '#F4A11B'
      )
    },
  }
}
