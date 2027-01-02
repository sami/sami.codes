import {
  COLOURS,
  type Api,
  type Dir,
  type G,
  DIRS,
  W,
  clamp,
  disc,
  hearts,
  int,
  pick,
  poly,
  ramp,
  rampInt,
  rng,
  rr,
} from '../lib.ts'

export interface Lane {
  kind: 'grass' | 'road' | 'river'
  v: number
  len: number
  /** Start of each car or log, in squares, going round a loop `span` long. */
  at: number[]
  span: number
  trees: number[]
}
const COLS = 9
const S = W / COLS

export default function create(level: number, api: Api) {
  const r = rng(level * 839 + 21)
  const n = rampInt(level, 6, 11)
  const size = 510 / n
  const sy = Math.min(S * 1.35, size)
  const top = (520 - sy * n) / 2
  const trips = level < 15 ? 1 : level < 50 ? 2 : 3
  const lanes: Lane[] = []
  let run = 0
  let last = ''
  for (let q = 0; q < n; q++) {
    const edge = q === 0 || q === n - 1
    const rest = !edge && run >= (level < 30 ? 2 : level < 70 ? 3 : 4)
    if (edge || rest) {
      const trees: number[] = []
      if (!edge)
        for (let c = 0; c < COLS; c++)
          if (r() < 0.25 && trees.length < 4) trees.push(c)
      lanes.push({ kind: 'grass', v: 0, len: 0, at: [], span: 1, trees })
      run = 0
      continue
    }
    run++
    const river =
      level > 8 && r() < (last === 'river' ? 0.55 : ramp(level, 0.25, 0.42))
    last = river ? 'river' : 'road'
    const way = lanes[q - 1]?.v ? -Math.sign(lanes[q - 1].v) : pick(r, [1, -1])
    const len = river
      ? int(r, level > 60 ? 2 : 3, 4)
      : int(r, 1, level > 20 ? 3 : 2)
    const v =
      way * ramp(level, river ? 0.9 : 1.2, river ? 2 : 3.6) * (0.75 + r() * 0.5)
    const gap = river
      ? ramp(level, 1.8, 3)
      : ramp(level, 5, 3.1) + Math.abs(v) * 0.25
    const k = Math.max(2, Math.round((COLS + 4) / (len + gap)))
    const span = Math.max(COLS + len + 0.5, k * (len + gap))
    const off = r() * span
    lanes.push({
      kind: last as 'road',
      v,
      len,
      span,
      trees: [],
      at: Array.from(
        { length: k },
        (_, i) => off + (i * span) / k + r() * gap * 0.35
      ),
    })
  }
  let time = 0
  let x = 4
  let row = n - 1
  let fx = 4
  let fy = n - 1
  let hop = 1
  let life = 3
  let home = 0
  let gone = 0
  let look: Dir = 'up'
  let done = false
  const status = () =>
    api.hud(
      trips > 1 ? `${home} of ${trips} across` : 'Get across',
      hearts(life)
    )
  status()
  /** Left edge of a car or log at a time. */
  const pos = (l: Lane, a: number, t: number) =>
    ((((a + l.v * t) % l.span) + l.span) % l.span) - l.len
  /** Is a duck at x in this lane safe at time t? */
  function safe(q: number, px: number, t: number) {
    const l = lanes[q]
    if (l.kind === 'grass') return true
    const hit = l.at.some((a) => {
      const p = pos(l, a, t)
      return l.kind === 'road'
        ? px + 0.74 > p + 0.06 && px + 0.26 < p + l.len - 0.06
        : px + 0.5 > p - 0.08 && px + 0.5 < p + l.len + 0.08
    })
    return l.kind === 'road' ? !hit : hit
  }
  const ok = (q: number, px: number) =>
    px > -0.45 &&
    px < COLS - 0.55 &&
    q >= 0 &&
    q < n &&
    !lanes[q].trees.includes(Math.round(px))

  function back() {
    x = 4
    row = n - 1
    fx = x
    fy = row
    hop = 1
    look = 'up'
  }
  function ouch(why: string) {
    life--
    gone = 0.7
    api.sfx('bad')
    api.burst(
      (x + 0.5) * S,
      top + (row + 0.5) * sy,
      why === 'wet' ? '#7CC7F5' : '#fff',
      18
    )
    if (!life) {
      done = true
      api.lose(
        why === 'wet' ? 'Splash. Out of hearts.' : 'Squashed. Out of hearts.'
      )
    }
    status()
  }

  return {
    lanes,
    safe,
    ok,
    duck: () => ({ x, row, time, gone, home }),
    dir(d: Dir) {
      if (done || gone > 0 || hop < 0.55) return
      const [dx, dy] = DIRS[d]
      let nx = x + dx
      const nr = row + dy
      look = d
      // Land square on solid ground, but stay where you are on a log.
      if (nr >= 0 && nr < n && lanes[nr].kind !== 'river')
        nx = clamp(Math.round(nx), 0, COLS - 1)
      if (!ok(nr, nx)) return
      fx = x
      fy = row
      x = nx
      row = nr
      hop = 0
      api.sfx('move')
      if (row === 0) {
        home++
        api.sfx('good')
        api.burst((x + 0.5) * S, top + 0.5 * sy, COLOURS[2], 16)
        status()
        if (home >= trips) {
          done = true
          api.win(life)
        } else gone = 0.5
      }
    },
    tapped() {
      this.dir('up')
    },
    update(dt: number) {
      time += dt
      hop = Math.min(1, hop + dt * 9)
      if (gone > 0) {
        if ((gone -= dt) <= 0) back()
        return
      }
      if (done) return
      const l = lanes[row]
      if (l.kind === 'river') {
        x += l.v * dt
        fx += l.v * dt
        if (x < -0.6 || x > COLS - 0.4) return ouch('wet')
      }
      if (hop > 0.5 && !safe(row, x, time))
        ouch(l.kind === 'river' ? 'wet' : 'car')
    },
    save: () => ({ x, row, time, life, home, gone, look }),
    load(s: any) {
      x = fx = s.x
      row = fy = s.row
      time = s.time
      life = s.life
      home = s.home
      gone = s.gone
      look = s.look
      status()
    },
    draw(g: G) {
      lanes.forEach((l, q) => {
        const y = top + q * sy
        g.fillStyle =
          l.kind === 'grass'
            ? q === 0
              ? '#F2C94C'
              : '#7CC576'
            : l.kind === 'road'
              ? '#4A5160'
              : '#4DB2EC'
        g.fillRect(0, y, W, sy + 0.5)
        if (q === 0)
          for (let c = 0; c < 18; c++) {
            g.fillStyle =
              (c + 0) % 2 ? 'rgba(255,255,255,.85)' : 'rgba(0,0,0,.65)'
            g.fillRect((c * W) / 18, y + sy - 7, W / 18, 7)
          }
        if (l.kind === 'road' && lanes[q + 1]?.kind === 'road') {
          g.fillStyle = 'rgba(255,255,255,.45)'
          for (let c = 0; c < 9; c++)
            g.fillRect(c * S + 12, y + sy - 1, S - 24, 2)
        }
        for (const c of l.trees) {
          disc(g, (c + 0.5) * S, y + sy * 0.5, sy * 0.4, '#3E8E4B')
          disc(g, (c + 0.42) * S, y + sy * 0.4, sy * 0.18, '#5CAE66')
        }
        l.at.forEach((a, k) => {
          const px = pos(l, a, time) * S
          const w = l.len * S
          if (px > W || px + w < 0) return
          if (l.kind === 'river') {
            rr(
              g,
              px + 1,
              y + sy * 0.14,
              w - 2,
              sy * 0.72,
              sy * 0.3,
              '#A56B3F',
              '#7C4A26',
              2
            )
            g.fillStyle = 'rgba(0,0,0,.14)'
            for (let z = 0; z < l.len; z++)
              g.fillRect(px + z * S + 14, y + sy * 0.42, S - 24, 3)
            return
          }
          const col = COLOURS[(q * 3 + k * 2) % 8]
          rr(g, px + 2, y + sy * 0.15, w - 4, sy * 0.7, 9, col)
          const f = l.v > 0
          const win = f ? px + w - S * 0.52 : px + S * 0.26
          rr(
            g,
            win,
            y + sy * 0.23,
            S * 0.26,
            sy * 0.54,
            4,
            'rgba(20,30,45,.65)'
          )
          if (l.len > 1)
            rr(
              g,
              f ? px + 7 : px + S * 0.62,
              y + sy * 0.24,
              w - S * 0.72,
              sy * 0.52,
              5,
              'rgba(255,255,255,.28)'
            )
          for (const e of [0.2, 0.66])
            rr(
              g,
              f ? px + w - 6 : px + 2,
              y + sy * e,
              4,
              sy * 0.14,
              2,
              '#FFF3B0'
            )
        })
      })
      if (gone > 0 && row !== 0) return
      const px = (fx + (x - fx) * hop + 0.5) * S
      const py =
        top +
        (fy + (row - fy) * hop + 0.5) * sy -
        Math.sin(hop * Math.PI) * sy * 0.3
      const z = sy * 0.34
      const [lx, ly] = DIRS[look]
      disc(g, px, py + z * 0.15, z, '#FFD84A', 'rgba(0,0,0,.25)', 1.5)
      const hx = px + lx * z * 0.5
      const hy = py + ly * z * 0.5
      disc(g, hx, hy, z * 0.66, '#FFE680')
      const bx = hx + lx * z * 0.5
      const by = hy + ly * z * 0.5
      poly(
        g,
        [
          [bx + ly * z * 0.3, by + lx * z * 0.3],
          [bx - ly * z * 0.3, by - lx * z * 0.3],
          [bx + lx * z * 0.55, by + ly * z * 0.55],
        ],
        '#F4761B'
      )
      for (const e of [-1, 1])
        disc(
          g,
          hx + lx * z * 0.2 + ly * e * z * 0.32,
          hy + ly * z * 0.2 + lx * e * z * 0.32,
          z * 0.12,
          '#222'
        )
    },
  }
}
