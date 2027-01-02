import {
  type Api,
  type Dir,
  type G,
  DIRS,
  disc,
  ease,
  fit,
  rr,
  starsFor,
} from '../lib.ts'
import levels from '../levels/box-push.ts'

/** Rows split by "/": # wall, . floor, o mark, $ box, * box on a mark, @ you, + you on a mark. */
export function parseBoxes(s: string) {
  const [map, best] = s.split(' ')
  const rows = map.split('/')
  const w = rows[0].length
  const flat = [...rows.join('')]
  return {
    w,
    h: rows.length,
    wall: flat.map((c) => c === '#'),
    mark: flat.map((c) => 'o*+'.includes(c)),
    boxes: flat.flatMap((c, i) => ('$*'.includes(c) ? [i] : [])),
    me: flat.findIndex((c) => '@+'.includes(c)),
    best: +best,
  }
}

export default function create(level: number, api: Api) {
  const S = parseBoxes(levels[level - 1])
  const { w, h, wall, mark } = S
  const L = fit(w, h, 8, 8, 384, 504, 62)
  const past: { boxes: number[]; me: number; pushes: number }[] = []
  let pushes = 0
  let look: Dir = 'down'
  let slide = { t: 1, dx: 0, dy: 0, box: -1 }
  let done = false
  // Floor you can actually reach, so the outside stays blank.
  const inside = new Set([S.me])
  for (const c of inside)
    for (const d of [1, -1, w, -w]) if (!wall[c + d]) inside.add(c + d)
  const status = () =>
    api.hud(
      `Pushes ${pushes}`,
      `${S.boxes.filter((b) => mark[b]).length} of ${S.boxes.length} home`
    )
  status()

  const game = {
    S,
    update(dt: number) {
      slide.t = Math.min(1, slide.t + dt * 9)
    },
    save: () => ({
      boxes: S.boxes,
      me: S.me,
      pushes,
      look,
      past: past.slice(-80),
    }),
    load(s: any) {
      S.boxes = s.boxes
      S.me = s.me
      pushes = s.pushes
      look = s.look
      past.push(...s.past)
      status()
    },
    draw(g: G) {
      const T = api.T
      const s = L.s
      for (let i = 0; i < w * h; i++) {
        const c = i % w
        const r = Math.floor(i / w)
        const x = L.x + c * s
        const y = L.y + r * s
        if (wall[i]) {
          const near = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1].some((d) =>
            inside.has(i + d)
          )
          if (near) rr(g, x + 1, y + 1, s - 2, s - 2, s * 0.2, T.dim)
        } else if (inside.has(i)) {
          rr(g, x + 1, y + 1, s - 2, s - 2, s * 0.14, T.tile)
          if (mark[i]) {
            disc(g, x + s / 2, y + s / 2, s * 0.2, null, T.brand, 3.5)
            disc(g, x + s / 2, y + s / 2, s * 0.06, T.brand)
          }
        }
      }
      const k = 1 - ease(slide.t)
      S.boxes.forEach((b, i) => {
        const m = slide.box === i ? k : 0
        const x = L.x + ((b % w) - slide.dx * m) * s + 4
        const y = L.y + (Math.floor(b / w) - slide.dy * m) * s + 4
        const z = s - 8
        const on = mark[b]
        rr(
          g,
          x,
          y,
          z,
          z,
          s * 0.16,
          on ? '#23A566' : '#C98A4B',
          'rgba(0,0,0,.28)',
          2
        )
        rr(
          g,
          x + z * 0.16,
          y + z * 0.16,
          z * 0.68,
          z * 0.68,
          s * 0.08,
          null,
          'rgba(255,255,255,.55)',
          2
        )
        g.strokeStyle = on ? '#fff' : 'rgba(255,255,255,.55)'
        g.lineWidth = on ? 4 : 2
        g.lineCap = g.lineJoin = 'round'
        g.beginPath()
        if (on) {
          g.moveTo(x + z * 0.3, y + z * 0.52)
          g.lineTo(x + z * 0.45, y + z * 0.66)
          g.lineTo(x + z * 0.71, y + z * 0.35)
        } else {
          g.moveTo(x + z * 0.18, y + z * 0.82)
          g.lineTo(x + z * 0.82, y + z * 0.18)
        }
        g.stroke()
      })
      const x = L.cx((S.me % w) - slide.dx * k)
      const y = L.cy(Math.floor(S.me / w) - slide.dy * k)
      const [lx, ly] = DIRS[look]
      disc(g, x, y, s * 0.36, COLOURS_ME, 'rgba(0,0,0,.25)', 2)
      for (const e of [-1, 1]) {
        const ex = x + lx * s * 0.12 + (ly ? e * s * 0.13 : e * s * 0.11)
        const ey = y + ly * s * 0.12 - s * 0.03
        disc(g, ex, ey, s * 0.085, '#fff')
        disc(g, ex + lx * s * 0.035, ey + ly * s * 0.035, s * 0.045, '#1b1b1b')
      }
    },
    dir(d: Dir) {
      if (done) return
      look = d
      const [dx, dy] = DIRS[d]
      const v = dx + dy * w
      const to = S.me + v
      if (wall[to]) return
      const b = S.boxes.indexOf(to)
      if (b >= 0 && (wall[to + v] || S.boxes.includes(to + v))) {
        api.sfx('bad')
        return
      }
      past.push({ boxes: [...S.boxes], me: S.me, pushes })
      S.me = to
      slide = { t: 0, dx, dy, box: b }
      if (b >= 0) {
        S.boxes[b] = to + v
        pushes++
        api.sfx(mark[to + v] ? 'good' : 'move')
        if (S.boxes.every((q) => mark[q])) {
          done = true
          api.win(starsFor(pushes, S.best + 2))
        }
      }
      status()
    },
    repeatSwipe: true,
    undo() {
      // Go back to just before the last push, which is what people want.
      let p = past.pop()
      while (p && p.pushes === pushes && past.length) p = past.pop()
      if (!p || done) return
      S.boxes = p.boxes
      S.me = p.me
      pushes = p.pushes
      slide.t = 1
      status()
    },
  }
  return game
}
const COLOURS_ME = '#F2B600'
