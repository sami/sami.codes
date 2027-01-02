import {
  COLOURS,
  type Api,
  type G,
  type Pt,
  W,
  clamp,
  ease,
  mark,
  rr,
  starsFor,
  txt,
} from '../lib.ts'
import levels from '../levels/pour.ts'

/** Level text: tubes split by "/", bottom first, then "|" and the par. */
export const parsePour = (s: string) => {
  const [t, par] = s.split('|')
  return {
    tubes: t.split('/').map((x) => [...x].map((c) => parseInt(c, 16))),
    par: +par,
  }
}

export default function create(level: number, api: Api) {
  const { tubes, par } = parsePour(levels[level - 1])
  const cap = Math.max(...tubes.map((t) => t.length))
  // Every fifth level from 30 hides what is underneath.
  const mystery = level >= 30 && level % 5 === 0
  const seen = tubes.map((t) => t.map((_, i) => !mystery || i === t.length - 1))
  /** The colour on top always shows, along with any more of it underneath. */
  const show = (i: number) => {
    const t = tubes[i]
    for (let j = t.length - 1; j >= 0 && t[j] === t[t.length - 1]; j--)
      seen[i][j] = true
  }
  tubes.forEach((_, i) => show(i))
  const past: number[][][] = []
  let held = -1
  let moves = 0
  let fx: { to: number; n: number; t: number } | null = null
  let shake = { i: -1, t: 0 }
  let done = false

  const n = tubes.length
  const rows = n > 6 ? 2 : 1
  const perRow = Math.ceil(n / rows)
  const gap = 14
  const tw = Math.min(50, (W - 24 - gap * (perRow - 1)) / perRow)
  const th = rows === 1 ? 280 : 205
  const unit = (th - 12) / cap
  const pos = (i: number) => {
    const row = Math.floor(i / perRow)
    const count = Math.min(perRow, n - row * perRow)
    const full = count * tw + (count - 1) * gap
    return {
      x: (W - full) / 2 + (i % perRow) * (tw + gap),
      y: rows === 1 ? 130 : 40 + row * (th + 40),
    }
  }

  const top = (i: number) => tubes[i][tubes[i].length - 1]
  const run = (i: number) => {
    let k = 0
    for (let j = tubes[i].length - 1; j >= 0 && tubes[i][j] === top(i); j--) {
      if (!seen[i][j]) break
      k++
    }
    return k
  }
  const can = (a: number, b: number) =>
    a !== b &&
    tubes[a].length > 0 &&
    tubes[b].length < cap &&
    (!tubes[b].length || top(a) === top(b))
  const full = (i: number) =>
    tubes[i].length === cap &&
    tubes[i].every((c, j) => c === tubes[i][0] && seen[i][j])
  const status = () => {
    const stuck =
      !done &&
      !tubes.some((_, a) =>
        tubes.some(
          (t, b) => can(a, b) && !(t.length === 0 && run(a) === tubes[a].length)
        )
      )
    api.hud(
      stuck ? 'No moves left. Undo or restart.' : `Moves ${moves}`,
      `Par ${par}`
    )
  }
  status()

  function tap(i: number) {
    if (done || i < 0) return
    if (held < 0) {
      if (!tubes[i].length || full(i)) return
      held = i
      api.sfx('tap')
      return
    }
    if (held === i) {
      held = -1
      return
    }
    if (!can(held, i)) {
      shake = { i, t: 0.3 }
      held = tubes[i].length && !full(i) ? i : -1
      api.sfx('bad')
      return
    }
    past.push(tubes.map((t) => [...t]))
    const k = Math.min(run(held), cap - tubes[i].length)
    for (let j = 0; j < k; j++) {
      tubes[i].push(tubes[held].pop()!)
      seen[held].pop()
      seen[i].push(true)
    }
    show(held)
    show(i)
    fx = { to: i, n: k, t: 0 }
    held = -1
    moves++
    api.sfx('move')
    if (full(i)) {
      const p = pos(i)
      api.burst(p.x + tw / 2, p.y, COLOURS[tubes[i][0]])
      api.sfx('good')
    }
    if (tubes.every((t, j) => !t.length || full(j))) {
      done = true
      api.win(starsFor(moves, par))
    }
    status()
  }

  return {
    tubes,
    tap,
    update(dt: number) {
      if (fx && (fx.t += dt * 4) >= 1) fx = null
      if (shake.t > 0) shake.t -= dt
    },
    save: () => ({ tubes, seen, held, moves, past: past.slice(-60) }),
    load(s: any) {
      tubes.forEach((_, i) => {
        tubes[i] = s.tubes[i]
        seen[i] = s.seen[i]
      })
      past.push(...s.past)
      held = s.held
      moves = s.moves
      status()
    },
    draw(g: G) {
      const T = api.T
      tubes.forEach((t, i) => {
        const p = pos(i)
        const x =
          p.x + (shake.t > 0 && shake.i === i ? Math.sin(shake.t * 60) * 3 : 0)
        const y = p.y - (held === i ? 16 : 0)
        rr(g, x, y, tw, th, tw / 2.4, T.tile)
        g.save()
        g.beginPath()
        g.roundRect(x + 4, y - 8, tw - 8, th + 4, tw / 2.9)
        g.clip()
        const moving = fx && fx.to === i ? fx.n * (1 - ease(fx.t)) : 0
        t.forEach((c, j) => {
          const yy = y + th - 4 - unit * (j + 1 - 0)
          const late = fx && fx.to === i && j >= t.length - fx.n
          const drop = late ? moving * unit : 0
          g.globalAlpha = 1
          g.fillStyle = seen[i][j] ? COLOURS[c] : T.dim
          g.fillRect(x + 4, yy + drop, tw - 8, unit + 0.6)
          if (!late || drop < 4) {
            if (seen[i][j])
              mark(
                g,
                c,
                x + tw / 2,
                yy + unit / 2,
                Math.min(9, unit * 0.22),
                'rgba(255,255,255,.85)'
              )
            else txt(g, '?', x + tw / 2, yy + unit / 2, 18, T.bg, 800)
          }
        })
        g.restore()
        rr(
          g,
          x,
          y,
          tw,
          th,
          tw / 2.4,
          null,
          held === i ? T.brand : T.line,
          held === i ? 3.5 : 2.5
        )
      })
    },
    down(p: Pt) {
      let best = -1
      for (let i = 0; i < n; i++) {
        const q = pos(i)
        if (
          p.x > q.x - gap / 2 &&
          p.x < q.x + tw + gap / 2 &&
          p.y > q.y - 24 &&
          p.y < q.y + th + 14
        )
          best = i
      }
      tap(best)
    },
    undo() {
      const t = past.pop()
      if (!t || done) return
      t.forEach((row, i) => {
        tubes[i] = row
        seen[i] = row.map((_, j) => seen[i][j] ?? true)
      })
      held = -1
      moves = clamp(moves + 1, 0, 999)
      status()
    },
    spots: () =>
      tubes.map((_, i) => ({ x: pos(i).x + tw / 2, y: pos(i).y + th / 2 })),
  }
}
