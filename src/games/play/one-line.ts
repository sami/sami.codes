import {
  type Api,
  type Dir,
  type G,
  type Pt,
  DIRS,
  COLOURS,
  disc,
  fit,
  path,
  rr,
} from '../lib.ts'
import levels from '../levels/one-line.ts'

/** "w cells": the cells of one answer in order, base 36, two letters each. */
export function parseLine(s: string) {
  const [w, h, c] = s.split(' ')
  return { w: +w, h: +h, answer: c.match(/../g)!.map((x) => parseInt(x, 36)) }
}

export default function create(level: number, api: Api) {
  const { w, h, answer } = parseLine(levels[level - 1])
  const L = fit(w, h, 10, 10, 380, 500, 78)
  const open = new Set(answer)
  const line = [answer[0]]
  const colour = COLOURS[[1, 3, 4, 5, 6, 7][level % 6]]
  let undone = 0
  let on = false
  let done = false
  const status = () => api.hud(`${line.length} of ${open.size} squares`)
  status()

  function go(i: number) {
    const last = line[line.length - 1]
    if (done || i === last || !open.has(i)) return false
    const back = line.indexOf(i)
    if (back >= 0) {
      // Dragging back to any earlier square takes the line back to it.
      undone += line.length - back - 1
      line.length = back + 1
      status()
      return true
    }
    if (
      Math.abs((last % w) - (i % w)) +
        Math.abs(Math.floor(last / w) - Math.floor(i / w)) !==
      1
    )
      return false
    line.push(i)
    api.sfx('tap')
    status()
    if (line.length === open.size) {
      done = true
      api.win(undone <= 4 ? 3 : undone <= 30 ? 2 : 1)
    }
    return true
  }

  return {
    answer,
    w,
    go,
    down(p: Pt) {
      on = true
      const i = L.at(p)
      if (i >= 0) go(i)
    },
    move(p: Pt) {
      const to = L.at(p)
      if (!on || to < 0) return
      for (let k = 0; k < 20; k++) {
        const last = line[line.length - 1]
        if (last === to) break
        if (line.includes(to)) {
          go(to)
          break
        }
        const dx = (to % w) - (last % w)
        const dy = Math.floor(to / w) - Math.floor(last / w)
        if (dx && dy && Math.abs(dx) + Math.abs(dy) === 2) {
          // Cut corners go whichever way is free.
          if (!line.includes(last + dx) && go(last + dx)) continue
          if (!line.includes(last + dy * w) && go(last + dy * w)) continue
          break
        }
        const next =
          Math.abs(dx) >= Math.abs(dy)
            ? last + Math.sign(dx)
            : last + Math.sign(dy) * w
        if (line.includes(next) || !go(next)) break
      }
    },
    up() {
      on = false
    },
    dir(d: Dir) {
      if (on) return
      const last = line[line.length - 1]
      const [dx, dy] = DIRS[d]
      const c = (last % w) + dx
      const r = Math.floor(last / w) + dy
      if (c < 0 || r < 0 || c >= w || r >= h) return
      const i = r * w + c
      if (line.includes(i) && line[line.length - 2] !== i) return
      go(i)
    },
    undo() {
      if (line.length > 1) go(line[line.length - 2])
    },
    save: () => ({ line, undone }),
    load(s: any) {
      line.splice(0, line.length, ...s.line)
      undone = s.undone
      status()
    },
    draw(g: G) {
      const T = api.T
      const s = L.s
      for (const i of open)
        rr(
          g,
          L.x + (i % w) * s + 2,
          L.y + Math.floor(i / w) * s + 2,
          s - 4,
          s - 4,
          s * 0.2,
          T.tile
        )
      const at = (i: number) => ({ x: L.cx(i % w), y: L.cy(Math.floor(i / w)) })
      path(g, line.map(at), colour, s * 0.5)
      const a = at(line[0])
      disc(g, a.x, a.y, s * 0.36, colour)
      disc(g, a.x, a.y, s * 0.15, '#fff')
      const z = at(line[line.length - 1])
      if (line.length > 1) disc(g, z.x, z.y, s * 0.3, colour, '#fff', 3)
    },
  }
}
