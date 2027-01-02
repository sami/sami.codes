import {
  type Api,
  type G,
  type Pt,
  disc,
  ease,
  fit,
  pick,
  rampInt,
  rng,
  rr,
  shuffle,
  starsFor,
} from '../lib.ts'

// Each pipe is four bits: up 1, right 2, down 4, left 8.
const turn = (m: number) => ((m << 1) | (m >> 3)) & 15

export default function create(level: number, api: Api) {
  const r = rng(level * 131 + 7)
  const w = rampInt(level, 4, 9)
  const h = rampInt(level, 4, 11)
  const n = w * h
  const want = new Array(n).fill(0)
  const mid = Math.floor(h / 2) * w + Math.floor(w / 2)
  const step = [-w, 1, w, -1]
  const ok = (i: number, d: number) =>
    d === 0 ? i >= w : d === 1 ? i % w < w - 1 : d === 2 ? i < n - w : i % w > 0
  // Grow a tree from the tap. Later levels wander more and branch less.
  const live = [mid]
  const used = new Set(live)
  const wander = 0.35 + 0.55 * ((level - 1) / 98)
  while (live.length) {
    const k = r() < wander ? live.length - 1 : Math.floor(r() * live.length)
    const i = live[k]
    const opts = shuffle(r, [0, 1, 2, 3]).filter(
      (d) => ok(i, d) && !used.has(i + step[d])
    )
    const bits = [1, 2, 4, 8].filter((b) => want[i] & b).length
    if (!opts.length || bits >= 3) {
      if (!opts.length || live.length > 1) {
        live.splice(k, 1)
        continue
      }
    }
    const d = opts[0]
    want[i] |= 1 << d
    want[i + step[d]] |= 1 << ((d + 2) % 4)
    used.add(i + step[d])
    live.push(i + step[d])
  }
  // A full branch can wall off a corner, so hook up anything left over.
  for (let again = true; again;) {
    again = false
    for (let i = 0; i < n; i++) {
      if (used.has(i)) continue
      const d = shuffle(r, [0, 1, 2, 3]).find(
        (q) => ok(i, q) && used.has(i + step[q])
      )
      if (d === undefined) {
        again = true
        continue
      }
      want[i] |= 1 << d
      want[i + step[d]] |= 1 << ((d + 2) % 4)
      used.add(i)
    }
  }
  const now = want.map((m) => {
    for (let k = pick(r, [0, 1, 2, 3]); k > 0; k--) m = turn(m)
    return m
  })
  if (now.every((m, i) => m === want[i])) now[0] = turn(now[0])
  let par = 0
  now.forEach((m, i) => {
    let k = 0
    while (m !== want[i]) {
      m = turn(m)
      k++
    }
    par += k
  })
  par = Math.ceil(par * 1.15) + 2
  const spin = new Array(n).fill(0)
  let wet = new Set<number>()
  let taps = 0
  let done = false
  const L = fit(w, h, 10, 10, 380, 500, 84)

  function flow() {
    wet = new Set([mid])
    for (const i of wet)
      for (let d = 0; d < 4; d++)
        if (
          now[i] & (1 << d) &&
          ok(i, d) &&
          now[i + step[d]] & (1 << ((d + 2) % 4))
        )
          wet.add(i + step[d])
    api.hud(`Taps ${taps}`, `${wet.size} of ${n} joined`)
  }
  flow()

  return {
    now,
    want,
    tap(i: number) {
      if (done || i < 0) return
      now[i] = turn(now[i])
      spin[i] = 1
      taps++
      const before = wet.size
      flow()
      api.sfx(wet.size > before ? 'good' : 'tap')
      // Everything joined means no open ends, because the pipes form a tree.
      if (wet.size === n) {
        done = true
        api.win(starsFor(taps, par))
      }
    },
    update(dt: number) {
      for (let i = 0; i < n; i++)
        if (spin[i] > 0) spin[i] = Math.max(0, spin[i] - dt * 7)
    },
    save: () => ({ now, taps }),
    load(s: any) {
      s.now.forEach((m: number, i: number) => (now[i] = m))
      taps = s.taps
      flow()
    },
    draw(g: G) {
      const T = api.T
      const s = L.s
      for (let i = 0; i < n; i++) {
        const x = L.cx(i % w)
        const y = L.cy(Math.floor(i / w))
        rr(g, x - s / 2 + 1.5, y - s / 2 + 1.5, s - 3, s - 3, s * 0.16, T.tile)
        g.save()
        g.translate(x, y)
        g.rotate((-(1 - ease(1 - spin[i])) * Math.PI) / 2)
        const col = wet.has(i) ? '#2F9BF6' : T.dim
        g.strokeStyle = col
        g.lineWidth = s * 0.24
        g.lineCap = 'butt'
        g.lineJoin = 'round'
        for (let d = 0; d < 4; d++)
          if (now[i] & (1 << d)) {
            g.beginPath()
            g.moveTo(0, 0)
            g.lineTo(
              [0, 1, 0, -1][d] * (s / 2 - 1),
              [-1, 0, 1, 0][d] * (s / 2 - 1)
            )
            g.stroke()
          }
        disc(g, 0, 0, s * ([1, 2, 4, 8].includes(now[i]) ? 0.24 : 0.12), col)
        g.restore()
        if (i === mid) disc(g, x, y, s * 0.27, T.bg, '#2F9BF6', s * 0.1)
      }
    },
    down(p: Pt) {
      this.tap(L.at(p))
    },
    spots: L.spots,
  }
}
