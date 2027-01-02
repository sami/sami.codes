import {
  COLOURS,
  type Api,
  type G,
  type Pt,
  fit,
  hearts,
  rr,
  txt,
} from '../lib.ts'
import levels from '../levels/sudoku.ts'

/** "clues answer", one digit per square, 0 for blank. */
export function parseSudoku(s: string) {
  const [clues, answer] = s.split(' ').map((x) => [...x].map(Number))
  const n = Math.sqrt(clues.length)
  return { n, bw: n === 4 ? 2 : 3, bh: n === 9 ? 3 : 2, clues, answer }
}

export default function create(level: number, api: Api) {
  const { n, bw, bh, clues, answer } = parseSudoku(levels[level - 1])
  const val = [...clues]
  const notes = val.map(() => new Set<number>())
  const past: { i: number; v: number; notes: number[] }[] = []
  const L = fit(n, n, 10, 6, 380, 380, 80)
  const keyW = Math.min(56, 380 / n)
  const keyX = (k: number) => 200 + (k - (n + 1) / 2) * keyW
  let sel = val.indexOf(0)
  let life = 3
  let pencil = false
  let wrong = { i: -1, v: 0, t: 0 }
  let done = false
  const status = () =>
    api.hud(`${val.filter((v) => !v).length} to go`, hearts(life))
  status()
  const box = (i: number) =>
    Math.floor(Math.floor(i / n) / bh) * n + Math.floor((i % n) / bw)
  const sees = (a: number, b: number) =>
    a % n === b % n ||
    Math.floor(a / n) === Math.floor(b / n) ||
    box(a) === box(b)

  function put(v: number) {
    if (done || sel < 0 || val[sel]) return
    if (v < 1 || v > n) {
      notes[sel].clear()
      return
    }
    if (pencil) {
      past.push({ i: sel, v: 0, notes: [...notes[sel]] })
      if (!notes[sel].delete(v)) notes[sel].add(v)
      api.sfx('tap')
      return
    }
    if (answer[sel] !== v) {
      life--
      wrong = { i: sel, v, t: 0.9 }
      api.sfx('bad')
      if (!life) {
        done = true
        api.lose('That was the last heart.')
      }
    } else {
      val[sel] = v
      notes.forEach((s, i) => sees(i, sel) && s.delete(v))
      notes[sel].clear()
      api.sfx('good')
      api.burst(L.cx(sel % n), L.cy(Math.floor(sel / n)), api.T.brand, 6)
      if (!val.includes(0)) {
        done = true
        api.win(life)
      }
    }
    status()
  }
  const toggle = () => {
    pencil = !pencil
    api.sfx('tap')
    api.say(pencil ? 'Notes on' : 'Notes off')
  }

  return {
    answer,
    val,
    select: (i: number) => (sel = i),
    digit: put,
    alt: toggle,
    dir(d: string) {
      const c = sel % n
      const r = Math.floor(sel / n)
      if (d === 'left' && c) sel--
      if (d === 'right' && c < n - 1) sel++
      if (d === 'up' && r) sel -= n
      if (d === 'down' && r < n - 1) sel += n
    },
    noSwipe: true,
    undo() {
      const p = past.pop()
      if (p && !val[p.i]) notes[p.i] = new Set(p.notes)
    },
    update(dt: number) {
      if (wrong.t > 0) wrong.t -= dt
    },
    down(p: Pt) {
      const i = L.at(p)
      if (i >= 0) {
        sel = i
        api.sfx('tap')
      } else if (p.y > 398 && p.y < 458) {
        const k = Math.round((p.x - 200) / keyW + (n + 1) / 2)
        if (k >= 1 && k <= n) put(k)
      } else if (p.y > 462 && p.x > 130 && p.x < 270) toggle()
    },
    save: () => ({
      val,
      notes: notes.map((n) => [...n]),
      life,
      sel,
      pencil,
      past: past.slice(-60),
    }),
    load(s: any) {
      s.val.forEach((v: number, i: number) => (val[i] = v))
      s.notes.forEach((v: number[], i: number) => (notes[i] = new Set(v)))
      past.push(...s.past)
      life = s.life
      sel = s.sel
      pencil = s.pencil
      status()
    },
    draw(g: G) {
      const T = api.T
      const s = L.s
      rr(g, L.x - 2, L.y - 2, n * s + 4, n * s + 4, 12, T.tile)
      const cur = val[sel]
      g.save()
      g.beginPath()
      g.roundRect(L.x, L.y, n * s, n * s, 10)
      g.clip()
      for (let i = 0; i < n * n; i++) {
        const x = L.x + (i % n) * s
        const y = L.y + Math.floor(i / n) * s
        g.globalAlpha =
          i === sel
            ? 0.42
            : cur && val[i] === cur
              ? 0.3
              : sees(i, sel)
                ? 0.1
                : 0
        g.fillStyle = T.brand
        g.fillRect(x, y, s, s)
        g.globalAlpha = 1
        if (wrong.t > 0 && wrong.i === i)
          txt(g, wrong.v, x + s / 2, y + s / 2, s * 0.56, COLOURS[0], 800)
        else if (val[i])
          txt(
            g,
            val[i],
            x + s / 2,
            y + s / 2,
            s * 0.54,
            T.ink,
            clues[i] ? 800 : 400
          )
        else
          notes[i].forEach((v) =>
            txt(
              g,
              v,
              x + s * (0.2 + 0.3 * ((v - 1) % 3)),
              y + s * (0.2 + 0.3 * Math.floor((v - 1) / 3)),
              s * 0.25,
              T.ink,
              400
            )
          )
      }
      for (let k = 1; k < n; k++) {
        g.strokeStyle = T.line
        g.lineWidth = 1
        g.strokeRect(L.x + k * s, L.y - 2, 0, n * s + 4)
        g.strokeRect(L.x - 2, L.y + k * s, n * s + 4, 0)
      }
      g.strokeStyle = T.dim
      g.lineWidth = 2.5
      for (let k = bw; k < n; k += bw)
        g.strokeRect(L.x + k * s, L.y - 2, 0, n * s + 4)
      for (let k = bh; k < n; k += bh)
        g.strokeRect(L.x - 2, L.y + k * s, n * s + 4, 0)
      g.restore()
      rr(g, L.x, L.y, n * s, n * s, 10, null, T.dim, 2.5)
      for (let k = 1; k <= n; k++) {
        const left = n - val.filter((v) => v === k).length
        g.globalAlpha = left ? 1 : 0.3
        rr(
          g,
          keyX(k) - keyW / 2 + 2.5,
          400,
          keyW - 5,
          54,
          11,
          T.tile,
          pencil ? T.brand : T.line,
          2
        )
        txt(g, k, keyX(k), 427, pencil ? 17 : 24, T.ink, 700)
        g.globalAlpha = 1
      }
      rr(g, 130, 468, 140, 42, 21, pencil ? T.brand : T.tile, T.line, 2)
      txt(
        g,
        pencil ? 'Notes on' : 'Notes off',
        200,
        489,
        16,
        pencil ? T.onBrand : T.ink
      )
    },
  }
}
