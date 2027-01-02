import {
  COLOURS,
  type Api,
  type G,
  type Pt,
  disc,
  fit,
  mark,
  path,
  rr,
} from '../lib.ts'
import levels from '../levels/join-up.ts'

/** "w h path path ..." where each path is its cells in base 36, two letters each. */
export function parseJoin(s: string) {
  const [w, h, ...p] = s.split(' ')
  return {
    w: +w,
    h: +h,
    paths: p.map((x) => x.match(/../g)!.map((c) => parseInt(c, 36))),
  }
}

export default function create(level: number, api: Api) {
  const { w, h, paths: answer } = parseJoin(levels[level - 1])
  const L = fit(w, h, 8, 8, 384, 504, 78)
  const ends = answer.map((p) => [p[0], p[p.length - 1]])
  const lines: number[][] = ends.map(() => [])
  let cur = -1
  let goes = 0
  let done = false
  const owner = (i: number) => lines.findIndex((l) => l.includes(i))
  const endOf = (i: number) => ends.findIndex((e) => e.includes(i))
  const joined = (k: number) =>
    lines[k].length > 1 &&
    ends[k].includes(lines[k][0]) &&
    ends[k].includes(lines[k][lines[k].length - 1])
  const near = (a: number, b: number) =>
    Math.abs((a % w) - (b % w)) +
      Math.abs(Math.floor(a / w) - Math.floor(b / w)) ===
    1
  const status = () => {
    const filled = lines.reduce((n, l) => n + l.length, 0)
    const all = ends.every((_, k) => joined(k))
    api.hud(
      all && filled < w * h
        ? 'All joined. Now fill the gaps.'
        : `${ends.filter((_, k) => joined(k)).length} of ${ends.length} joined`,
      `${Math.round((filled / (w * h)) * 100)}% full`
    )
    return all && filled === w * h
  }
  status()

  function step(i: number) {
    const l = lines[cur]
    const last = l[l.length - 1]
    if (i === last) return
    const back = l.indexOf(i)
    if (back >= 0) {
      l.length = back + 1
      return
    }
    if (!near(last, i) || joined(cur)) return
    const e = endOf(i)
    if (e >= 0 && e !== cur) return
    const o = owner(i)
    if (o >= 0) lines[o].length = lines[o].indexOf(i)
    l.push(i)
    if (joined(cur)) {
      api.sfx('good')
      api.burst(L.cx(i % w), L.cy(Math.floor(i / w)), COLOURS[cur % 10], 8)
    } else api.sfx('tap')
  }

  return {
    answer,
    L,
    down(p: Pt) {
      const i = L.at(p)
      if (i < 0 || done) return
      const e = endOf(i)
      const o = owner(i)
      if (e >= 0) {
        cur = e
        lines[e] = [i]
      } else if (o >= 0) {
        cur = o
        lines[o].length = lines[o].indexOf(i) + 1
      } else return
      goes++
      status()
    },
    move(p: Pt) {
      const to = L.at(p)
      if (cur < 0 || to < 0 || done) return
      // Fast drags skip squares, so walk there one at a time.
      for (let guard = 0; guard < 24; guard++) {
        const l = lines[cur]
        const last = l[l.length - 1]
        if (last === to) break
        const dx = (to % w) - (last % w)
        const dy = Math.floor(to / w) - Math.floor(last / w)
        const n = l.length
        step(
          l.includes(to)
            ? to
            : Math.abs(dx) >= Math.abs(dy)
              ? last + Math.sign(dx)
              : last + Math.sign(dy) * w
        )
        if (lines[cur].length === n) break
      }
      status()
    },
    up() {
      cur = -1
      if (done || !status()) return
      done = true
      api.win(goes <= ends.length + 2 ? 3 : goes <= ends.length * 2.5 ? 2 : 1)
    },
    save: () => ({ lines, goes }),
    load(s: any) {
      lines.splice(0, lines.length, ...s.lines)
      goes = s.goes
      status()
    },
    draw(g: G) {
      const T = api.T
      const s = L.s
      for (let i = 0; i < w * h; i++) {
        const x = L.x + (i % w) * s
        const y = L.y + Math.floor(i / w) * s
        rr(g, x + 1.5, y + 1.5, s - 3, s - 3, s * 0.14, T.tile)
        const o = owner(i)
        if (o >= 0) {
          g.globalAlpha = 0.2
          rr(g, x + 1.5, y + 1.5, s - 3, s - 3, s * 0.14, COLOURS[o % 10])
          g.globalAlpha = 1
        }
      }
      lines.forEach((l, k) =>
        path(
          g,
          l.map((i) => ({ x: L.cx(i % w), y: L.cy(Math.floor(i / w)) })),
          COLOURS[k % 10],
          s * 0.3
        )
      )
      ends.forEach((e, k) =>
        e.forEach((i) => {
          const x = L.cx(i % w)
          const y = L.cy(Math.floor(i / w))
          disc(g, x, y, s * 0.34, COLOURS[k % 10])
          mark(g, k, x, y, s * 0.16)
        })
      )
    },
    spots: L.spots,
    grab: true,
  }
}
