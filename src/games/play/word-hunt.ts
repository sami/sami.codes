import {
  COLOURS,
  type Api,
  type G,
  type Pt,
  clamp,
  fit,
  int,
  path,
  pick,
  rampInt,
  rng,
  rr,
  shuffle,
  txt,
} from '../lib.ts'
import { WORDS } from '../words.ts'

const RUDE =
  /ASS|ARSE|FUC|FUK|SHIT|SHT|CUNT|CNT|COCK|DICK|PISS|TIT|CUM|FAG|FAT|GAY|HOE|KKK|NIG|PAKI|POO|PORN|SEX|SLAG|SLUT|TWAT|WANK|WTF|BUM|HELL|DAMN|NAZI|RAPE|BOOB|PEE|WEE|DIE|KILL|CRAP|SUCK|ANUS|ANAL|ALLAH/

export default function create(level: number, api: Api) {
  const t = (level - 1) / 98
  const topic = WORDS[((level - 1) * 10) % 33]
  const w = rampInt(level, 6, 11)
  const h = rampInt(level, 6, 12)
  const count = rampInt(level, 4, 12)
  const ways =
    level < 15
      ? [
          [1, 0],
          [0, 1],
        ]
      : level < 40
        ? [
            [1, 0],
            [0, 1],
            [1, 1],
            [1, -1],
          ]
        : [
            [1, 0],
            [0, 1],
            [1, 1],
            [1, -1],
            [-1, 0],
            [0, -1],
            [-1, -1],
            [-1, 1],
          ]
  const cells: string[] = []
  const words: { word: string; cells: number[]; found: boolean }[] = []

  for (let seed = level * 7919; ; seed++) {
    const r = rng(seed)
    const pool = shuffle(
      r,
      topic.words.filter((x) => x.length <= Math.max(w, h))
    )
      .slice(0, count)
      .sort((a, b) => b.length - a.length)
    cells.length = 0
    cells.push(...new Array(w * h).fill(''))
    words.length = 0
    for (const word of pool) {
      for (let tries = 0; tries < 300; tries++) {
        const [dx, dy] = pick(r, ways)
        const c = int(r, 0, w - 1)
        const q = int(r, 0, h - 1)
        const ec = c + dx * (word.length - 1)
        const er = q + dy * (word.length - 1)
        if (ec < 0 || er < 0 || ec >= w || er >= h) continue
        const at = [...word].map((_, k) => (q + dy * k) * w + c + dx * k)
        if (!at.every((i, k) => !cells[i] || cells[i] === word[k])) continue
        if (words.some((o) => at.every((i) => o.cells.includes(i)))) continue
        at.forEach((i, k) => (cells[i] = word[k]))
        words.push({ word, cells: at, found: false })
        break
      }
    }
    if (words.length < pool.length) continue
    // Later levels fill the gaps with letters from the words, which is meaner.
    const from = pool.join('')
    for (let i = 0; i < w * h; i++)
      if (!cells[i])
        cells[i] =
          r() < 0.3 + t * 0.6
            ? pick(r, [...from])
            : pick(r, [...'BCDEFGHJLMNOPRSTWY'])
    const lines: string[] = []
    for (let i = 0; i < w * h; i++)
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [1, 1],
        [1, -1],
      ]) {
        let s = ''
        for (
          let c = i % w, q = Math.floor(i / w);
          c >= 0 && q >= 0 && c < w && q < h;
          c += dx, q += dy
        )
          s += cells[q * w + c]
        lines.push(s, [...s].reverse().join(''))
      }
    const clean = pool.reduce(
      (all, x) => all.map((l) => l.split(x).join('.')),
      lines
    )
    if (!clean.some((l) => RUDE.test(l))) break
  }

  const L = fit(w, h, 8, 40, 384, 366, 60)
  let a = -1
  let b = -1
  let misses = 0
  let done = false
  const status = () =>
    api.hud(
      topic.name,
      `${words.filter((x) => x.found).length} of ${words.length}`
    )
  status()

  /** The straight run of squares closest to where the finger is. */
  function line() {
    if (a < 0 || b < 0) return []
    const ac = a % w
    const ar = Math.floor(a / w)
    const dx = (b % w) - ac
    const dy = Math.floor(b / w) - ar
    const n = Math.max(Math.abs(dx), Math.abs(dy))
    if (!n) return [a]
    const k = Math.round(Math.atan2(dy, dx) / (Math.PI / 4))
    const sx = Math.round(Math.cos((k * Math.PI) / 4))
    const sy = Math.round(Math.sin((k * Math.PI) / 4))
    const out: number[] = []
    for (let i = 0; i <= n; i++) {
      const c = ac + sx * i
      const r = ar + sy * i
      if (c < 0 || r < 0 || c >= w || r >= h) break
      out.push(r * w + c)
    }
    return out
  }
  const at = (i: number) => ({ x: L.cx(i % w), y: L.cy(Math.floor(i / w)) })

  return {
    words,
    cells,
    L,
    down(p: Pt) {
      if (!done) a = b = L.at(p)
    },
    move(p: Pt) {
      const i = L.at(p)
      if (a >= 0 && i >= 0) b = i
    },
    up() {
      const l = line()
      a = b = -1
      if (l.length < 2 || done) return
      const s = l.map((i) => cells[i]).join('')
      const back = [...s].reverse().join('')
      const hit = words.find(
        (x) => !x.found && (x.word === s || x.word === back)
      )
      if (!hit) {
        misses++
        api.sfx('bad')
        return
      }
      hit.found = true
      hit.cells = l
      api.sfx('good')
      api.say(`Found ${hit.word.toLowerCase()}`)
      l.forEach((i) =>
        api.burst(at(i).x, at(i).y, COLOURS[words.indexOf(hit) % 10], 2)
      )
      status()
      if (words.every((x) => x.found)) {
        done = true
        api.win(misses <= 2 ? 3 : misses <= 6 ? 2 : 1)
      }
    },
    save: () => ({
      found: words.map((x) => (x.found ? x.cells : null)),
      misses,
    }),
    load(s: any) {
      s.found.forEach((c: number[] | null, i: number) => {
        if (!c) return
        words[i].cells = c
        words[i].found = true
      })
      misses = s.misses
      status()
    },
    draw(g: G) {
      const T = api.T
      txt(g, `Find ${words.length} words`, 200, 20, 16, T.ink, 400)
      rr(g, L.x - 4, L.y - 4, w * L.s + 8, h * L.s + 8, 18, T.tile)
      words.forEach((x, k) => {
        if (!x.found) return
        g.globalAlpha = 0.45
        path(
          g,
          [at(x.cells[0]), at(x.cells[x.cells.length - 1])],
          COLOURS[k % 10],
          L.s * 0.76
        )
        g.globalAlpha = 1
      })
      const l = line()
      if (l.length) {
        g.globalAlpha = 0.5
        path(g, [at(l[0]), at(l[l.length - 1])], T.brand, L.s * 0.8)
        g.globalAlpha = 1
      }
      cells.forEach((c, i) =>
        txt(g, c, at(i).x, at(i).y, L.s * 0.54, T.ink, 700)
      )
      const per = words.length > 8 ? 4 : words.length > 4 ? 3 : 2
      const rows = Math.ceil(words.length / per)
      const size = clamp(17 - per, 12, 15)
      words.forEach((x, k) => {
        const px = 200 + ((k % per) - (per - 1) / 2) * (384 / per)
        const py = 434 + Math.floor(k / per) * Math.min(28, 84 / rows)
        txt(
          g,
          x.word[0] + x.word.slice(1).toLowerCase(),
          px,
          py,
          size,
          x.found ? T.dim : T.ink,
          x.found ? 400 : 700
        )
        if (x.found) {
          const q = g.measureText(x.word).width * 0.46
          g.fillStyle = T.dim
          g.fillRect(px - q, py, q * 2, 2)
        }
      })
    },
    spots: L.spots,
    grab: true,
  }
}
