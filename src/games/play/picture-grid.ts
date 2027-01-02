import {
  COLOURS,
  HEART,
  type Api,
  type G,
  type Pt,
  fit,
  hearts,
  rr,
  txt,
} from '../lib.ts'
import levels from '../levels/picture-grid.ts'

/** "w bits": one letter per square, 1 filled. */
export function parsePicture(s: string) {
  const rows = s.split('/')
  return {
    w: rows[0].length,
    h: rows.length,
    want: [...rows.join('')].map((c) => c === '1'),
  }
}
export const runs = (a: boolean[]) => {
  const out: number[] = []
  let k = 0
  for (const v of [...a, false]) {
    if (v) k++
    else if (k) {
      out.push(k)
      k = 0
    }
  }
  return out.length ? out : [0]
}

export default function create(level: number, api: Api) {
  const { w, h, want } = parsePicture(levels[level - 1])
  const state: number[] = new Array(w * h).fill(0) // 1 filled, 2 cross
  const rowOf = (r: number) => Array.from({ length: w }, (_, c) => r * w + c)
  const colOf = (c: number) => Array.from({ length: h }, (_, r) => r * w + c)
  const rowClue = Array.from({ length: h }, (_, r) =>
    runs(rowOf(r).map((i) => want[i]))
  )
  const colClue = Array.from({ length: w }, (_, c) =>
    runs(colOf(c).map((i) => want[i]))
  )
  const s = Math.min(
    46,
    380 / (w + Math.max(...rowClue.map((c) => c.length)) * 0.6),
    430 / (h + Math.max(...colClue.map((c) => c.length)) * 0.68)
  )
  const side = Math.max(...rowClue.map((c) => c.length)) * s * 0.6
  const head = Math.max(...colClue.map((c) => c.length)) * s * 0.68
  const L = fit(
    w,
    h,
    (400 - side - w * s) / 2 + side,
    (452 - head - h * s) / 2 + head,
    w * s,
    h * s,
    s
  )
  const colour = COLOURS[(level * 3) % 9]
  let life = 3
  let cross = false
  let paint = 0
  let done = false
  let bad = { i: -1, t: 0 }
  const total = want.filter(Boolean).length
  const doneLine = (idx: number[]) =>
    idx.every((i) => !want[i] || state[i] === 1)
  const status = () =>
    api.hud(`${state.filter((v) => v === 1).length} of ${total}`, hearts(life))
  status()

  function set(i: number, v: number) {
    if (done || i < 0 || state[i] === v) return
    if (v === 1) {
      if (state[i]) return
      if (!want[i]) {
        state[i] = 2
        life--
        bad = { i, t: 0.6 }
        api.sfx('bad')
        api.say(`Not that one. ${life} ${HEART} left`)
        paint = 0
        if (!life) {
          done = true
          api.lose('That was the last heart.')
        }
      } else {
        state[i] = 1
        api.sfx('tap')
        // Finished rows and columns get their crosses for free.
        for (const line of [rowOf(Math.floor(i / w)), colOf(i % w)])
          if (doneLine(line)) line.forEach((j) => !state[j] && (state[j] = 2))
        if (state.filter((q) => q === 1).length === total) {
          done = true
          api.win(life)
        }
      }
    } else {
      if (state[i] === 1) return
      state[i] = v
      api.sfx('tap')
    }
    status()
  }
  const toggle = () => {
    cross = !cross
    api.sfx('tap')
    api.say(cross ? 'Marking crosses' : 'Filling squares')
  }

  return {
    want,
    set,
    isDone: () => done,
    update(dt: number) {
      if (bad.t > 0) bad.t -= dt
    },
    down(p: Pt) {
      if (p.y > 462) {
        if (p.x > 90 && p.x < 310 && p.x > 200 !== cross) toggle()
        return
      }
      const i = L.at(p)
      if (i < 0 || state[i] === 1) return
      paint = cross ? (state[i] === 2 ? 3 : 2) : 1
      set(i, paint % 3)
    },
    move(p: Pt) {
      const i = L.at(p)
      if (!paint || i < 0) return
      // A stroke never fills over a cross, or rubs out a filled square.
      if (paint === 1 && state[i]) return
      if (paint === 2 && state[i] === 1) return
      set(i, paint % 3)
    },
    up() {
      paint = 0
    },
    alt: toggle,
    save: () => ({ state, life, cross }),
    load(s: any) {
      s.state.forEach((v: number, i: number) => (state[i] = v))
      life = s.life
      cross = s.cross
      status()
    },
    draw(g: G) {
      const T = api.T
      const won = done && life > 0
      for (let i = 0; i < w * h; i++) {
        const x = L.x + (i % w) * s
        const y = L.y + Math.floor(i / w) * s
        const gap = won ? 0 : 1
        if (!won || state[i] === 1)
          rr(
            g,
            x + gap,
            y + gap,
            s - gap * 2 + (won ? 0.5 : 0),
            s - gap * 2 + (won ? 0.5 : 0),
            won ? 0 : s * 0.16,
            state[i] === 1 ? (won ? colour : T.ink) : T.tile
          )
        if (state[i] === 2 && !won) {
          g.strokeStyle = bad.t > 0 && bad.i === i ? COLOURS[0] : T.dim
          g.lineWidth = bad.t > 0 && bad.i === i ? 4 : 2
          g.lineCap = 'round'
          const q = s * 0.2
          g.beginPath()
          g.moveTo(x + s / 2 - q, y + s / 2 - q)
          g.lineTo(x + s / 2 + q, y + s / 2 + q)
          g.moveTo(x + s / 2 + q, y + s / 2 - q)
          g.lineTo(x + s / 2 - q, y + s / 2 + q)
          g.stroke()
        }
      }
      if (won) return
      g.strokeStyle = T.dim
      g.lineWidth = 1.5
      g.beginPath()
      for (let k = 5; k < w; k += 5) {
        g.moveTo(L.x + k * s, L.y)
        g.lineTo(L.x + k * s, L.y + h * s)
      }
      for (let k = 5; k < h; k += 5) {
        g.moveTo(L.x, L.y + k * s)
        g.lineTo(L.x + w * s, L.y + k * s)
      }
      g.stroke()
      const f = Math.min(17, s * 0.56)
      rowClue.forEach((c, r) => {
        const ok = doneLine(rowOf(r))
        c.forEach((v, k) =>
          txt(
            g,
            v,
            L.x - (c.length - k - 0.5) * s * 0.6 - 2,
            L.cy(r),
            f,
            ok ? T.line : T.ink
          )
        )
      })
      colClue.forEach((c, q) => {
        const ok = doneLine(colOf(q))
        c.forEach((v, k) =>
          txt(
            g,
            v,
            L.cx(q),
            L.y - (c.length - k - 0.5) * s * 0.68 - 2,
            f,
            ok ? T.line : T.ink
          )
        )
      })
      toggleBar(g, T, cross, 'Fill', 'Cross')
    },
    spots: L.spots,
  }
}

/** The two-way switch under the board, shared with Mines. */
export function toggleBar(
  g: G,
  T: Api['T'],
  right: boolean,
  a: string,
  b: string
) {
  rr(g, 90, 466, 220, 46, 23, T.tile, T.line, 2)
  rr(g, right ? 202 : 94, 470, 104, 38, 19, T.brand)
  txt(g, a, 146, 489, 16, right ? T.ink : T.onBrand)
  txt(g, b, 254, 489, 16, right ? T.onBrand : T.ink)
}
