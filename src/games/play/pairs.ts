import {
  COLOURS,
  type Api,
  type G,
  type Pt,
  fit,
  many,
  mark,
  rampInt,
  rng,
  rr,
  shuffle,
} from '../lib.ts'

export default function create(level: number, api: Api) {
  const r = rng(level * 389 + 11)
  const n = rampInt(level, 3, 21)
  const t = (level - 1) / 98
  // Early on every pair has its own shape. Later, shapes repeat in other colours.
  const shapes = Math.max(3, Math.round(Math.min(n, 10) * (1 - 0.45 * t)))
  const faces: number[] = []
  const start = Math.floor(r() * 10)
  for (let k = 0; faces.length < n; k++) {
    const shape = (start + (k % shapes)) % 10
    const colour = (shape + Math.floor(k / shapes) * 3) % 10
    faces.push(shape * 10 + colour)
  }
  const cards = shuffle(r, [...faces, ...faces]).map((face) => ({
    face,
    up: 0,
    want: 0,
    gone: false,
  }))
  const total = cards.length
  const cols =
    total <= 6 ? 2 : total <= 12 ? 3 : total <= 20 ? 4 : total <= 30 ? 5 : 6
  const rows = Math.ceil(total / cols)
  const L = fit(cols, rows, 10, 10, 380, 500, 120)
  const limit = Math.ceil(n * (3.1 - 0.75 * t)) + 1
  let tries = 0
  let open: number[] = []
  let wait = 0
  let done = false
  let peek = level <= 10 ? 1.6 : 0
  const status = () =>
    api.hud(
      `${limit - tries} ${limit - tries === 1 ? 'try' : 'tries'} left`,
      `${cards.filter((c) => c.gone).length / 2} of ${n}`
    )
  status()
  const at = (i: number) => {
    const r = Math.floor(i / cols)
    const inRow = Math.min(cols, total - r * cols)
    return { x: L.cx((i % cols) + (cols - inRow) / 2), y: L.cy(r) }
  }

  function flip(i: number) {
    if (done || i < 0 || cards[i].gone || open.includes(i)) return
    if (open.length === 2) close()
    peek = 0
    open.push(i)
    api.sfx('tap')
    if (open.length < 2) return
    tries++
    const [a, b] = open
    if (cards[a].face === cards[b].face) {
      cards[a].gone = cards[b].gone = true
      open = []
      api.sfx('good')
      for (const k of [a, b])
        api.burst(at(k).x, at(k).y, COLOURS[cards[k].face % 10], 8)
    } else wait = 0.95
    status()
    if (cards.every((c) => c.gone)) {
      done = true
      api.win(tries <= n * 1.6 + 1 ? 3 : tries <= n * 2.1 + 1 ? 2 : 1)
    } else if (tries >= limit) {
      done = true
      api.lose(
        `Out of tries, with ${many(cards.filter((c) => !c.gone).length / 2, 'pair')} to go.`
      )
    }
  }
  function close() {
    open = []
    wait = 0
  }

  return {
    cards,
    flip,
    limit,
    update(dt: number) {
      if (peek > 0) peek -= dt
      if (wait > 0 && (wait -= dt) <= 0) close()
      cards.forEach((c, i) => {
        const want = c.gone || open.includes(i) || peek > 0 ? 1 : 0
        c.up += (want - c.up) * Math.min(1, dt * 13)
      })
    },
    save: () => ({
      gone: cards.map((c) => c.gone),
      tries,
      open: open.length === 1 ? open : [],
    }),
    load(s: any) {
      s.gone.forEach((v: boolean, i: number) => (cards[i].gone = v))
      tries = s.tries
      open = s.open
      peek = 0
      status()
    },
    draw(g: G) {
      const T = api.T
      const s = L.s
      cards.forEach((c, i) => {
        const { x, y } = at(i)
        const k = Math.abs(Math.cos(c.up * Math.PI))
        const z = s - 10
        g.save()
        g.translate(x, y)
        g.scale(Math.max(0.04, k), 1)
        if (c.gone) g.globalAlpha = 0.35
        if (c.up > 0.5) {
          rr(
            g,
            -z / 2,
            -z / 2,
            z,
            z,
            s * 0.18,
            '#FFFFFF',
            COLOURS[c.face % 10],
            3
          )
          mark(g, Math.floor(c.face / 10), 0, 0, s * 0.24, COLOURS[c.face % 10])
        } else {
          rr(g, -z / 2, -z / 2, z, z, s * 0.18, T.brand, T.line, 2)
          // The s. logo's dot, as a card back
          g.globalAlpha = 0.5
          rr(
            g,
            -z / 2 + 6,
            -z / 2 + 6,
            z - 12,
            z - 12,
            s * 0.13,
            null,
            T.onBrand,
            2
          )
        }
        g.restore()
      })
    },
    down(p: Pt) {
      flip(
        cards.findIndex(
          (_, i) =>
            Math.abs(p.x - at(i).x) < L.s / 2 &&
            Math.abs(p.y - at(i).y) < L.s / 2
        )
      )
    },
    spots: () => cards.map((_, i) => at(i)),
  }
}
