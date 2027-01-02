// Makes the levels for the games that need real puzzles, easiest first.
//   node scripts/games/make-levels.ts            all of them
//   node scripts/games/make-levels.ts pour mines  just those
import { mkdirSync, writeFileSync } from 'node:fs'
import {
  int,
  pick,
  ramp,
  rampInt,
  rng,
  shuffle,
  type Dir,
} from '../../src/games/lib.ts'

const LEVELS = Array.from({ length: 99 }, (_, i) => i + 1)
const two = (n: number) => n.toString(36).padStart(2, '0')

/** Picks 99 levels from a pool so the score climbs smoothly to the hardest. */
function climb<T>(
  pool: { score: number; level: T }[],
  from: number,
  curve = 1
) {
  pool.sort((a, b) => a.score - b.score)
  const top = pool[pool.length - 1].score
  const used = new Set<number>()
  return LEVELS.map((l) => {
    const want = ramp(l, from, top, curve)
    let best = -1
    pool.forEach((p, i) => {
      if (
        !used.has(i) &&
        (best < 0 ||
          Math.abs(p.score - want) < Math.abs(pool[best].score - want))
      )
        best = i
    })
    used.add(best)
    return pool[best]
  })
    .sort((a, b) => a.score - b.score)
    .map((p) => p.level)
}

// ---------- Pour ----------
function pour() {
  const solve = (start: number[][], cap: number, r: () => number) => {
    const seen = new Set<string>()
    let nodes = 0
    const go = (t: number[][], depth: number): number => {
      if (
        t.every(
          (x) => !x.length || (x.length === cap && x.every((c) => c === x[0]))
        )
      )
        return depth
      if (++nodes > 6000) return -1
      const key = t
        .map((x) => x.join(''))
        .sort()
        .join('/')
      if (seen.has(key)) return -1
      seen.add(key)
      const ms: [number, number, number][] = []
      t.forEach((a, i) => {
        if (!a.length) return
        const c = a[a.length - 1]
        let run = 0
        while (run < a.length && a[a.length - 1 - run] === c) run++
        if (run === cap) return
        let empty = false
        t.forEach((b, j) => {
          if (i === j || b.length === cap) return
          if (!b.length) {
            if (empty || run === a.length) return
            empty = true
            ms.push([i, j, 1 + r()])
          } else if (b[b.length - 1] === c)
            ms.push([
              i,
              j,
              (cap - b.length >= run ? 5 : 0) +
                (run === a.length ? 3 : 0) +
                r() * 2,
            ])
        })
      })
      ms.sort((a, b) => b[2] - a[2])
      for (const [i, j] of ms) {
        const n = t.map((x) => [...x])
        const c = n[i][n[i].length - 1]
        while (n[i].length && n[i][n[i].length - 1] === c && n[j].length < cap)
          n[j].push(n[i].pop()!)
        const d = go(n, depth + 1)
        if (d >= 0) return d
      }
      return -1
    }
    return go(start, 0)
  }
  return LEVELS.map((l) => {
    const colours = rampInt(l, 3, 10, 0.75)
    const cap = l > 75 && l % 3 === 0 ? 5 : 4
    for (let seed = l * 1000; ; seed++) {
      const r = rng(seed)
      const names = shuffle(r, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, colours)
      const deal = shuffle(
        r,
        names.flatMap((c) => new Array(cap).fill(c))
      )
      const t = Array.from({ length: colours + 2 }, (_, i) =>
        deal.slice(i * cap, i * cap + cap)
      )
      if (t.some((x) => x.length && x.every((c) => c === x[0]))) continue
      let best = 1e9
      for (let k = 0; k < 14; k++) {
        const d = solve(t, cap, r)
        if (d >= 0) best = Math.min(best, d)
      }
      if (best < 1e9)
        return `${t.map((x) => x.map((c) => c.toString(16)).join('')).join('/')}|${best + 1}`
    }
  })
}

// ---------- Parking Jam ----------
function parking() {
  interface V {
    lane: number
    len: number
    across: boolean
  }
  const pool = new Map<string, { score: number; level: string }>()
  const until = Date.now() + 50000
  for (let seed = 1; Date.now() < until; seed++) {
    const r = rng(seed)
    const g = new Array(36).fill(-1)
    const vs: V[] = [{ lane: 2, len: 2, across: true }]
    const start = [int(r, 0, 2)]
    g[12 + start[0]] = g[13 + start[0]] = 0
    const many = int(r, 4, 13)
    for (let t = 0; t < 90 && vs.length < many; t++) {
      const len = r() < 0.33 ? 3 : 2
      const across = r() < 0.45
      const lane = int(r, 0, 5)
      const p = int(r, 0, 6 - len)
      if (across && lane === 2) continue
      const cells = Array.from({ length: len }, (_, k) =>
        across ? lane * 6 + p + k : (p + k) * 6 + lane
      )
      if (cells.some((c) => g[c] >= 0)) continue
      cells.forEach((c) => (g[c] = vs.length))
      vs.push({ lane, len, across })
      start.push(p)
    }
    // Explore everything reachable, then walk back from every solved state.
    const key = (s: number[]) => s.reduce((n, v) => n * 5 + v, 0)
    const states = [start]
    const ids = new Map([[key(start), 0]])
    const links: number[][] = []
    const fill = new Int8Array(36)
    let big = false
    for (let i = 0; i < states.length; i++) {
      const s = states[i]
      const out: number[] = []
      fill.fill(0)
      s.forEach((p, k) => {
        const v = vs[k]
        for (let q = 0; q < v.len; q++)
          fill[v.across ? v.lane * 6 + p + q : (p + q) * 6 + v.lane] = 1
      })
      s.forEach((p, k) => {
        const v = vs[k]
        const at = (q: number) => (v.across ? v.lane * 6 + q : q * 6 + v.lane)
        const add = (q: number) => {
          const n = [...s]
          n[k] = q
          const id = key(n)
          if (!ids.has(id)) {
            ids.set(id, states.length)
            states.push(n)
          }
          out.push(ids.get(id)!)
        }
        for (let q = p - 1; q >= 0 && !fill[at(q)]; q--) add(q)
        for (let q = p + 1; q + v.len <= 6 && !fill[at(q + v.len - 1)]; q++)
          add(q)
      })
      links.push(out)
      if (states.length > 26000) {
        big = true
        break
      }
    }
    if (big) continue
    const dist = new Int16Array(states.length).fill(-1)
    const q: number[] = []
    states.forEach((s, i) => {
      if (s[0] === 4) {
        dist[i] = 0
        q.push(i)
      }
    })
    if (!q.length) continue
    for (let i = 0; i < q.length; i++)
      for (const n of links[q[i]])
        if (dist[n] < 0) {
          dist[n] = dist[q[i]] + 1
          q.push(n)
        }
    const far = q[q.length - 1]
    const wants = [dist[far], Math.round(dist[far] * 0.6)]
    for (const d of wants) {
      const i = q.find((x) => dist[x] === d)!
      if (d < 2) continue
      const map = new Array(36).fill('.')
      states[i].forEach((p, k) => {
        const v = vs[k]
        for (let z = 0; z < v.len; z++)
          map[v.across ? v.lane * 6 + p + z : (p + z) * 6 + v.lane] =
            String.fromCharCode(97 + k)
      })
      // Busy car parks look better than near empty ones at the same difficulty.
      pool.set(map.join(''), {
        score: d + vs.length * 0.05,
        level: `${map.join('')} ${d}`,
      })
    }
  }
  return climb([...pool.values()], 2.3, 1.1)
}

// ---------- Box Push ----------
function boxes() {
  const pool: { score: number; level: string }[] = []
  const until = Date.now() + 55000
  for (let seed = 1; Date.now() < until; seed++) {
    const r = rng(seed * 31)
    const want = (seed % 4) + 1
    const w = int(r, 5, want > 2 ? 9 : 8)
    const h = int(r, 5, want > 2 ? 9 : 8)
    const wall = new Array(w * h).fill(true)
    // Carve rooms by walking about and stamping small shapes.
    let c = int(r, 2, w - 3)
    let q = int(r, 2, h - 3)
    const target = Math.min((w - 2) * (h - 2), 9 + want * 5 + int(r, 0, 8))
    let open = 0
    for (let t = 0; t < 300 && open < target; t++) {
      for (const [dx, dy] of pick(r, [
        [[0, 0]],
        [
          [0, 0],
          [1, 0],
        ],
        [
          [0, 0],
          [0, 1],
        ],
        [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ],
      ])) {
        const x = c + dx
        const y = q + dy
        if (x > 0 && y > 0 && x < w - 1 && y < h - 1 && wall[y * w + x]) {
          wall[y * w + x] = false
          open++
        }
      }
      const [dx, dy] = pick(r, [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
      c = Math.max(1, Math.min(w - 2, c + dx))
      q = Math.max(1, Math.min(h - 2, q + dy))
    }
    const floor = wall.flatMap((x, i) => (x ? [] : [i]))
    if (floor.length < want * 4 + 4) continue
    const goals = shuffle(r, [...floor])
      .slice(0, want)
      .sort((a, b) => a - b)
    const D = [1, -1, w, -w]
    const region = (bs: number[], from: number) => {
      const seen = new Set([from])
      for (const i of seen)
        for (const d of D)
          if (!wall[i + d] && !bs.includes(i + d)) seen.add(i + d)
      return seen
    }
    // Pull boxes away from the marks until no new position turns up.
    const seen = new Map<string, number>()
    let layer: { b: number[]; m: number }[] = []
    const done = new Set<number>()
    for (const f of floor) {
      if (goals.includes(f) || done.has(f)) continue
      const reg = region(goals, f)
      reg.forEach((i) => done.add(i))
      const m = Math.min(...reg)
      seen.set(goals.join() + '|' + m, 0)
      layer.push({ b: goals, m })
    }
    let depth = 0
    const keep: { b: number[]; m: number; d: number }[] = []
    while (layer.length && seen.size < 90000) {
      const next: typeof layer = []
      depth++
      for (const s of layer) {
        const reg = region(s.b, s.m)
        s.b.forEach((b, k) => {
          for (const d of D) {
            const stand = b + d
            const to = b + d * 2
            if (!reg.has(stand) || wall[to] || s.b.includes(to)) continue
            const nb = [...s.b]
            nb[k] = stand
            nb.sort((x, y) => x - y)
            const m = Math.min(...region(nb, to))
            const key = nb.join() + '|' + m
            if (seen.has(key)) continue
            seen.set(key, depth)
            next.push({ b: nb, m })
          }
        })
      }
      if (next.length) {
        const s = pick(r, next)
        keep.push({ ...s, d: depth })
      }
      layer = next
    }
    if (seen.size >= 90000) continue
    // No box should start on its mark unless the level is a tricky one.
    for (const s of [
      keep[keep.length - 1],
      keep[Math.floor(keep.length * 0.6)],
    ]) {
      if (!s || s.d < 2) continue
      const home = s.b.filter((b) => goals.includes(b)).length
      if (home && home >= want - 1) continue
      const me = pick(r, [...region(s.b, s.m)])
      const map = wall.map((x, i) => {
        const g = goals.includes(i)
        if (s.b.includes(i)) return g ? '*' : '$'
        if (i === me) return g ? '+' : '@'
        return x ? '#' : g ? 'o' : '.'
      })
      // Trim blank edges.
      const rows = Array.from({ length: h }, (_, y) =>
        map.slice(y * w, y * w + w)
      )
      const live = rows.flatMap((row, y) =>
        row.some((v) => v !== '#') ? [y] : []
      )
      const cols = Array.from({ length: w }, (_, x) => x).filter((x) =>
        rows.some((row) => row[x] !== '#')
      )
      const cut = rows
        .slice(live[0] - 1, live[live.length - 1] + 2)
        .map((row) =>
          row.slice(cols[0] - 1, cols[cols.length - 1] + 2).join('')
        )
      pool.push({ score: s.d + want * 7, level: `${cut.join('/')} ${s.d}` })
    }
  }
  return climb(pool, 9, 1.15)
}

// ---------- Join Up ----------
/** A random path through every square, by rewiring the ends of a snake. */
function fullPath(w: number, h: number, r: () => number) {
  let p = Array.from({ length: w * h }, (_, i) => {
    const y = Math.floor(i / w)
    return y * w + (y % 2 ? w - 1 - (i % w) : i % w)
  })
  for (let t = 0; t < w * h * 40; t++) {
    if (r() < 0.5) p.reverse()
    const e = p[0]
    const n = [
      e % w ? e - 1 : -1,
      e % w < w - 1 ? e + 1 : -1,
      e - w,
      e + w,
    ].filter((i) => i >= 0 && i < w * h && i !== p[1])
    const k = p.indexOf(pick(r, n))
    p = [...p.slice(0, k).reverse(), ...p.slice(k)]
  }
  return p
}
function join() {
  return LEVELS.map((l) => {
    const w = rampInt(l, 5, 9)
    const h = rampInt(l, 5, 10)
    const k = Math.min(10, rampInt(l, 4, 10))
    let best = { bad: 1e9, s: '' }
    for (let seed = 0; seed < 60; seed++) {
      const r = rng(l * 1000 + seed)
      const p = fullPath(w, h, r)
      for (let t = 0; t < 30; t++) {
        const cuts = shuffle(
          r,
          Array.from({ length: w * h - 1 }, (_, i) => i + 1)
        )
          .slice(0, k - 1)
          .sort((a, b) => a - b)
        const parts = [0, ...cuts].map((c, i) =>
          p.slice(c, [...cuts, w * h][i])
        )
        if (parts.some((x) => x.length < 3)) continue
        // Lines that touch themselves have silly short cuts, so count those as bad.
        let bad = 0
        for (const x of parts) {
          for (let a = 0; a < x.length; a++)
            for (let b = a + 2; b < x.length; b++)
              if (
                Math.abs((x[a] % w) - (x[b] % w)) +
                  Math.abs(Math.floor(x[a] / w) - Math.floor(x[b] / w)) ===
                1
              )
                bad += a === 0 && b === x.length - 1 ? 6 : 1
          bad += x.length === 3 ? 0.5 : 0
        }
        if (bad < best.bad)
          best = {
            bad,
            s: `${w} ${h} ${parts.map((x) => x.map(two).join('')).join(' ')}`,
          }
      }
    }
    return best.s
  })
}

// ---------- One Line ----------
function oneLine() {
  return LEVELS.map((l) => {
    const w = rampInt(l, 3, 8)
    const h = rampInt(l, 3, 10)
    const r = rng(l * 77)
    const holes = l < 4 ? 0 : Math.round(w * h * (0.1 + 0.08 * r()))
    for (;;) {
      const gap = new Set(
        shuffle(
          r,
          Array.from({ length: w * h }, (_, i) => i)
        ).slice(0, holes)
      )
      const n = w * h - holes
      const near = (i: number) =>
        [i % w ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1, i - w, i + w].filter(
          (j) => j >= 0 && j < w * h && !gap.has(j)
        )
      const cells = Array.from({ length: w * h }, (_, i) => i).filter(
        (i) => !gap.has(i)
      )
      if (cells.filter((i) => near(i).length < 2).length > 1) continue
      const path = [pick(r, cells)]
      const on = new Set(path)
      let nodes = 0
      const go = (): boolean => {
        if (path.length === n) return true
        if (++nodes > 4000) return false
        const at = path[path.length - 1]
        const free = (i: number) => near(i).filter((j) => !on.has(j)).length
        const opts = shuffle(
          r,
          near(at).filter((i) => !on.has(i))
        ).sort((a, b) => free(a) - free(b))
        for (const i of opts) {
          path.push(i)
          on.add(i)
          if (go()) return true
          on.delete(path.pop()!)
        }
        return false
      }
      if (go()) return `${w} ${h} ${path.map(two).join('')}`
    }
  })
}

// ---------- Slippy ----------
async function slippy() {
  const { parseIce, slideFrom } = await import('../../src/games/play/slippy.ts')
  const pool: { score: number; level: string }[] = []
  const until = Date.now() + 40000
  for (let seed = 1; Date.now() < until; seed++) {
    const r = rng(seed * 17)
    const grow = r()
    const w = 5 + Math.round(grow * 5)
    const h = 6 + Math.round(grow * 7)
    const n = Math.round(w * h * (0.1 + r() * 0.16))
    const spots = shuffle(
      r,
      Array.from({ length: w * h }, (_, i) => i)
    )
    const fish = Math.floor(grow * 3.9)
    const map = new Array(w * h).fill('.')
    spots.slice(0, n).forEach((i) => (map[i] = '#'))
    map[spots[n]] = 'H'
    map[spots[n + 1]] = '@'
    for (let k = 0; k < fish; k++) map[spots[n + 2 + k]] = 'f'
    const text = Array.from({ length: h }, (_, y) =>
      map.slice(y * w, y * w + w).join('')
    ).join('/')
    const S = parseIce(text + ' 0')
    const seen = new Set([`${S.me}|${S.fish}`])
    let layer = [{ me: S.me, left: S.fish }]
    let d = 0
    let won = 0
    while (layer.length && !won) {
      d++
      const next: typeof layer = []
      for (const s of layer)
        for (const dir of ['up', 'down', 'left', 'right'] as Dir[]) {
          const { to, got } = slideFrom(S, s.me, dir, s.left)
          const left = s.left.filter((f) => !got.includes(f))
          if (to === S.home && !left.length) won = d
          const key = `${to}|${left}`
          if (seen.has(key)) continue
          seen.add(key)
          next.push({ me: to, left })
        }
      layer = next
    }
    if (won > 1) pool.push({ score: won + grow * 3, level: `${text} ${won}` })
  }
  return climb(pool, 2.3)
}

// ---------- Picture Grid ----------
async function pictures() {
  const { runs } = await import('../../src/games/play/picture-grid.ts')
  /** Works out one line: which squares must be filled, which must be empty. */
  const line = (known: number[], clue: number[]) => {
    const n = known.length
    const can = [new Array(n).fill(false), new Array(n).fill(false)]
    const memo = new Map<number, boolean>()
    const go = (i: number, k: number): boolean => {
      if (i >= n) return k === clue.length
      const key = i * 20 + k
      if (memo.has(key)) return memo.get(key)!
      let ok = false
      if (known[i] !== 1 && go(i + 1, k)) {
        can[0][i] = true
        ok = true
      }
      const len = clue[k]
      if (k < clue.length && i + len <= n && known[i + len] !== 1) {
        let fits = true
        for (let j = i; j < i + len; j++) if (known[j] === 0) fits = false
        if (fits && go(Math.min(n, i + len + 1), k + 1)) {
          for (let j = i; j < i + len; j++) can[1][j] = true
          if (i + len < n) can[0][i + len] = true
          ok = true
        }
      }
      memo.set(key, ok)
      return ok
    }
    go(0, 0)
    return known.map((v, i) =>
      can[1][i] && !can[0][i] ? 1 : can[0][i] && !can[1][i] ? 0 : v
    )
  }
  const seen = new Set<string>()
  return LEVELS.map((l) => {
    const w =
      l < 9 ? 5 : l < 22 ? 7 : l < 42 ? 8 : l < 62 ? 9 : l < 80 ? 10 : 11
    const h =
      l < 9 ? 5 : l < 22 ? 7 : l < 42 ? 8 : l < 62 ? 10 : l < 80 ? 11 : 12
    for (let seed = l * 100000; ; seed++) {
      const r = rng(seed)
      // A mirrored blob with eyes and feet reads as a creature.
      const half = Math.ceil(w / 2)
      const g = Array.from({ length: h }, () => new Array(w).fill(0))
      for (let y = 0; y < h; y++)
        for (let x = 0; x < half; x++) {
          const mid = 1 - x / half
          const cy = 1 - Math.abs(y / (h - 1) - 0.48) * 1.5
          g[y][w - 1 - x] = g[y][x] =
            r() < 0.05 + (1 - mid) * 0.6 + cy * 0.42 ? 1 : 0
        }
      const ey = Math.max(1, Math.round(h * 0.36))
      const ex = Math.max(1, Math.round(w * 0.3))
      const set = (x: number, y: number, v: number) =>
        y >= 0 && y < h && (g[y][x] = g[y][w - 1 - x] = v)
      set(ex, ey, 0)
      for (const [x, y] of [
        [ex - 1, ey],
        [ex + 1, ey],
        [ex, ey - 1],
        [ex, ey + 1],
      ])
        set(x, y, 1)
      // Joined up, and no empty rows or columns.
      const on = g.flatMap((row, y) =>
        row.flatMap((v, x) => (v ? [y * w + x] : []))
      )
      const body = new Set([on[0]])
      for (const i of body)
        for (const d of [1, -1, w, -w, w + 1, w - 1, -w + 1, -w - 1]) {
          const j = i + d
          if (on.includes(j) && Math.abs((j % w) - (i % w)) < 2) body.add(j)
        }
      if (body.size !== on.length || g.some((row) => !row.includes(1))) continue
      if (
        Array.from({ length: w }, (_, x) => x).some((x) =>
          g.every((row) => !row[x])
        )
      )
        continue
      const share = on.length / (w * h)
      if (share > 0.72 || share < 0.45) continue
      const rows = g.map((row) => runs(row.map(Boolean)).filter(Boolean))
      const cols = Array.from({ length: w }, (_, x) =>
        runs(g.map((row) => !!row[x])).filter(Boolean)
      )
      const most = l < 9 ? 2 : l < 42 ? 3 : 4
      if ([...rows, ...cols].some((c) => c.length > most)) continue
      // Solvable one line at a time, so nobody ever has to guess.
      const k = Array.from({ length: h }, () => new Array(w).fill(-1))
      let rounds = 0
      for (let moved = true; moved;) {
        moved = false
        rounds++
        for (let y = 0; y < h; y++)
          line(k[y], rows[y]).forEach(
            (v, x) => v !== k[y][x] && ((k[y][x] = v), (moved = true))
          )
        for (let x = 0; x < w; x++)
          line(
            k.map((row) => row[x]),
            cols[x]
          ).forEach((v, y) => v !== k[y][x] && ((k[y][x] = v), (moved = true)))
      }
      if (k.some((row) => row.includes(-1))) continue
      if (l > 50 && rounds < 4) continue
      const s = g.map((row) => row.join('')).join('/')
      if (seen.has(s)) continue
      seen.add(s)
      return s
    }
  })
}

// ---------- Mines ----------
async function mines() {
  const { parseMines } = await import('../../src/games/play/mines.ts')
  return LEVELS.map((l) => {
    const w = rampInt(l, 6, 10)
    const h = rampInt(l, 6, 12)
    const n = Math.round(w * h * ramp(l, 0.1, 0.2))
    for (let seed = l * 100000; ; seed++) {
      const r = rng(seed)
      const start = int(r, 1, h - 2) * w + int(r, 1, w - 2)
      const clear = [-w - 1, -w, -w + 1, -1, 0, 1, w - 1, w, w + 1].map(
        (d) => start + d
      )
      const at = new Set(
        shuffle(
          r,
          Array.from({ length: w * h }, (_, i) => i).filter(
            (i) => !clear.includes(i)
          )
        ).slice(0, n)
      )
      const text = Array.from({ length: h }, (_, y) =>
        Array.from({ length: w }, (_, x) =>
          at.has(y * w + x) ? '*' : y * w + x === start ? 'S' : '.'
        ).join('')
      ).join('/')
      const M = parseMines(text)
      if ((solveMines(M)?.length ?? 0) > 2) return text
    }
  })
}
type Mine = {
  w: number
  h: number
  mine: boolean[]
  near: number[]
  around(i: number): number[]
  start: number
}
/** Plays by logic alone. Gives the order of safe squares, or null if it needs a guess. */
export function solveMines(M: Mine) {
  const N = M.w * M.h
  const known = new Int8Array(N).fill(-1) // 0 open, 1 mine
  const order: number[] = []
  const open = (i: number) => {
    const q = [i]
    while (q.length) {
      const j = q.pop()!
      if (known[j] === 0) continue
      known[j] = 0
      if (!M.near[j]) q.push(...M.around(j))
    }
  }
  open(M.start)
  const total = M.mine.filter(Boolean).length
  for (let moved = true; moved;) {
    moved = false
    const facts: { c: number[]; n: number }[] = []
    for (let i = 0; i < N; i++) {
      if (known[i] !== 0 || !M.near[i]) continue
      const a = M.around(i)
      const c = a.filter((j) => known[j] < 0)
      if (c.length)
        facts.push({ c, n: M.near[i] - a.filter((j) => known[j] === 1).length })
    }
    const rest = Array.from({ length: N }, (_, i) => i).filter(
      (i) => known[i] < 0
    )
    if (rest.length && rest.length < 9)
      facts.push({ c: rest, n: total - known.filter((v) => v === 1).length })
    const safe = new Set<number>()
    const bad = new Set<number>()
    const use = (c: number[], n: number) => {
      if (n === 0) c.forEach((i) => safe.add(i))
      if (n === c.length) c.forEach((i) => bad.add(i))
    }
    facts.forEach((f) => use(f.c, f.n))
    if (!safe.size)
      for (const a of facts)
        for (const b of facts)
          if (
            a !== b &&
            a.c.length < b.c.length &&
            a.c.every((i) => b.c.includes(i))
          )
            use(
              b.c.filter((i) => !a.c.includes(i)),
              b.n - a.n
            )
    for (const i of bad)
      if (known[i] < 0) {
        known[i] = 1
        moved = true
      }
    for (const i of safe)
      if (known[i] < 0) {
        order.push(i)
        open(i)
        moved = true
      }
  }
  return known.some((v) => v < 0) ? null : order
}

// ---------- Sudoku ----------
function sudoku() {
  const shape = (n: number) => {
    const bw = n === 4 ? 2 : 3
    const bh = n === 9 ? 3 : 2
    const units: number[][] = []
    for (let a = 0; a < n; a++) {
      units.push(
        Array.from({ length: n }, (_, b) => a * n + b),
        Array.from({ length: n }, (_, b) => b * n + a)
      )
      const r0 = Math.floor(a / (n / bw)) * bh
      const c0 = (a % (n / bw)) * bw
      units.push(
        Array.from(
          { length: n },
          (_, b) => (r0 + Math.floor(b / bw)) * n + c0 + (b % bw)
        )
      )
    }
    const of = Array.from({ length: n * n }, (_, i) =>
      units.filter((u) => u.includes(i))
    )
    return { units, of }
  }
  /** Solves with "only place" and "only number" steps, which never need a guess. */
  const logic = (g: number[], n: number, S: ReturnType<typeof shape>) => {
    const v = [...g]
    const can = v.map((_, i) => {
      let m = (1 << n) - 1
      for (const u of S.of[i])
        for (const j of u) if (v[j]) m &= ~(1 << (v[j] - 1))
      return m
    })
    let left = v.filter((x) => !x).length
    const put = (i: number, d: number) => {
      v[i] = d
      left--
      for (const u of S.of[i]) for (const j of u) can[j] &= ~(1 << (d - 1))
    }
    for (let moved = true; moved && left;) {
      moved = false
      for (let i = 0; i < n * n; i++)
        if (!v[i] && can[i] && !(can[i] & (can[i] - 1))) {
          put(i, 32 - Math.clz32(can[i]))
          moved = true
        }
      for (const u of S.units)
        for (let d = 1; d <= n; d++) {
          const spots = u.filter((i) => !v[i] && can[i] & (1 << (d - 1)))
          if (spots.length === 1) {
            put(spots[0], d)
            moved = true
          }
        }
    }
    return !left
  }
  const full = (n: number, r: () => number, S: ReturnType<typeof shape>) => {
    const v = new Array(n * n).fill(0)
    const go = (): boolean => {
      let best = -1
      let opts: number[] = []
      for (let i = 0; i < n * n; i++) {
        if (v[i]) continue
        const o = Array.from({ length: n }, (_, k) => k + 1).filter(
          (d) => !S.of[i].some((u) => u.some((j) => v[j] === d))
        )
        if (best < 0 || o.length < opts.length) {
          best = i
          opts = o
        }
      }
      if (best < 0) return true
      for (const d of shuffle(r, opts)) {
        v[best] = d
        if (go()) return true
      }
      v[best] = 0
      return false
    }
    go()
    return v
  }
  return LEVELS.map((l) => {
    const n = l <= 8 ? 4 : l <= 25 ? 6 : 9
    const S = shape(n)
    const want =
      n === 4
        ? 9 - Math.floor(l / 2)
        : n === 6
          ? Math.round(22 - (l - 9) * 0.6)
          : Math.round(46 - ((l - 26) / 73) * 21)
    let best = { k: 99, s: '' }
    for (let t = 0; t < 40 && best.k > want; t++) {
      const r = rng(l * 1000 + t)
      const answer = full(n, r, S)
      const g = [...answer]
      let k = n * n
      for (const i of shuffle(
        r,
        g.map((_, i) => i)
      )) {
        if (k <= want) break
        const was = g[i]
        g[i] = 0
        if (logic(g, n, S)) k--
        else g[i] = was
      }
      if (k < best.k) best = { k, s: `${g.join('')} ${answer.join('')}` }
    }
    return best.s
  })
}

// ---------- Mini Golf ----------
async function golf() {
  const { roll, BALL } = await import('../../src/games/play/mini-golf.ts')
  type Hole = import('../../src/games/play/mini-golf.ts').Hole
  const box = (b: number[], x: number, y: number, m: number) =>
    x > b[0] - m && x < b[0] + b[2] + m && y > b[1] - m && y < b[1] + b[3] + m
  /** Fewest shots found, with shots a person could make: no lucky long bounces. */
  const play = (k: Hole, most: number) => {
    let layer = [{ x: k.tee[0], y: k.tee[1], shots: [] as number[][] }]
    const seen = new Set<string>()
    for (let n = 1; n <= most; n++) {
      const next: typeof layer = []
      for (const s of layer)
        for (let a = 0; a < 60; a++)
          for (const p of [0.25, 0.42, 0.6, 0.8, 1]) {
            const b = {
              x: s.x,
              y: s.y,
              vx: Math.cos((a / 30) * Math.PI) * 620 * p,
              vy: Math.sin((a / 30) * Math.PI) * 620 * p,
            }
            let e = ''
            let knocks = 0
            for (let t = 0; t < 2400; t++) {
              e = roll(k, b)
              if (e === 'wall' || e === 'bump') knocks++
              if (e === 'cup' || e === 'water' || e === 'stop' || knocks > 3)
                break
            }
            const shots = [...s.shots, [a, p]]
            if (e === 'cup') return shots
            if (e !== 'stop') continue
            const key = `${Math.round(b.x / 16)},${Math.round(b.y / 16)}`
            if (seen.has(key)) continue
            seen.add(key)
            next.push({ x: b.x, y: b.y, shots })
          }
      // Keep the most promising spots, plus a few others.
      next.sort(
        (a, b) =>
          Math.hypot(a.x - k.cup[0], a.y - k.cup[1]) -
          Math.hypot(b.x - k.cup[0], b.y - k.cup[1])
      )
      layer = [
        ...next.slice(0, 14),
        ...next
          .slice(14)
          .filter((_, i) => i % 6 === 0)
          .slice(0, 26),
      ]
    }
    return null
  }
  return LEVELS.map((l) => {
    const t = (l - 1) / 98
    for (let seed = l * 1000; ; seed++) {
      const r = rng(seed)
      const k: Hole = {
        tee: [int(r, 60, 340), 470],
        cup: [int(r, 50, 350), int(r, 50, 110)],
        walls: [],
        water: [],
        sand: [],
        slope: [],
        bump: [],
        par: 2,
      }
      const rows =
        l < 4 ? l - 1 : Math.min(4, 1 + Math.round(t * 2.6 + r() * 0.9))
      const kinds = [
        'gap',
        'gap',
        ...(l > 5 ? ['sand'] : []),
        ...(l > 9 ? ['bump', 'bump'] : []),
        ...(l > 14 ? ['water', 'water'] : []),
        ...(l > 22 ? ['slope', 'slope'] : []),
        ...(l > 35 ? ['posts', 'split'] : []),
        ...(l > 55 ? ['bridge', 'bridge'] : []),
      ]
      for (let q = 0; q < rows; q++) {
        const y = Math.round(145 + ((q + 0.5) * 285) / rows)
        const side = r() < 0.5
        // Something has to stand in the way, or it's just one long putt.
        const blocks = l > 55 ? ['gap', 'bridge'] : ['gap']
        const kind =
          l > 20 && q < (l > 60 ? 2 : 1) ? pick(r, blocks) : pick(r, kinds)
        const gap = Math.round(ramp(l, 110, 58) + r() * 24)
        if (kind === 'gap') {
          const x = pick(r, [12, 388 - gap, int(r, 60, 330 - gap)])
          if (x > 20) k.walls.push([12, y, x - 12, 16])
          if (x + gap < 380) k.walls.push([x + gap, y, 388 - x - gap, 16])
        } else if (kind === 'sand')
          k.sand.push([
            int(r, 40, 200),
            y - 25,
            int(r, 110, 170),
            int(r, 44, 64),
          ])
        else if (kind === 'bump')
          for (let i = 0; i < 2 + Math.round(t * 2); i++)
            k.bump.push([int(r, 50, 350), y + int(r, -22, 22), int(r, 13, 19)])
        else if (kind === 'water') {
          const w = int(r, 150, 260)
          k.water.push([side ? 12 : 388 - w, y - 20, w, int(r, 36, 52)])
        } else if (kind === 'slope') {
          const f = int(r, 130, 130 + Math.round(t * 150))
          k.slope.push([
            12,
            y - 30,
            376,
            62,
            ...pick(r, [
              [f, 0],
              [-f, 0],
              [0, Math.round(f * 0.7)],
            ]),
          ])
        } else if (kind === 'posts')
          for (let i = 0; i < 4; i++)
            k.walls.push([
              40 + i * 92 + int(r, -12, 12),
              y + int(r, -14, 14),
              26,
              26,
            ])
        else if (kind === 'split')
          k.walls.push(
            [int(r, 130, 250), y - 40, 16, 84],
            [side ? 12 : 288, y, 100, 16]
          )
        else {
          const x = int(r, 60, 270)
          k.water.push(
            [12, y - 18, x - 12, 40],
            [x + gap, y - 18, 388 - x - gap, 40]
          )
        }
      }
      // The tee and the cup both need some room.
      const tight = [k.tee, k.cup].some(
        ([x, y], i) =>
          [
            ...k.walls,
            ...k.water,
            ...(i ? [] : k.slope),
            ...(i ? k.slope : []),
          ].some((b) => box(b, x, y, 24)) ||
          k.bump.some((b) => Math.hypot(b[0] - x, b[1] - y) < b[2] + 24)
      )
      const crash = k.bump.some(
        (b) =>
          k.walls.some((w) => box(w, b[0], b[1], b[2] + BALL * 2 + 3)) ||
          k.bump.some(
            (c) =>
              c !== b &&
              Math.hypot(c[0] - b[0], c[1] - b[1]) < c[2] + b[2] + BALL * 2 + 3
          )
      )
      if (tight || crash) continue
      const shots = play(k, 5)
      if (!shots) continue
      // Later holes should take more than one good putt.
      if (l > 12 && shots.length < 2) continue
      if (l > 65 && shots.length < 3 && seed % 15) continue
      k.par = Math.max(2, Math.min(5, shots.length + 1))
      return { ...k, answer: shots }
    }
  })
}

const all: Record<string, () => unknown[] | Promise<unknown[]>> = {
  pour,
  'parking-jam': parking,
  'box-push': boxes,
  'join-up': join,
  'one-line': oneLine,
  slippy,
  'picture-grid': pictures,
  mines,
  sudoku,
  'mini-golf': golf,
}
if (process.argv[1].endsWith('make-levels.ts')) {
  mkdirSync('src/games/levels', { recursive: true })
  const ask = process.argv.slice(2)
  for (const name of ask.length ? ask : Object.keys(all)) {
    const t = Date.now()
    const out = await all[name]()
    writeFileSync(
      `src/games/levels/${name}.ts`,
      `// Made by scripts/games/make-levels.ts. Don't edit by hand.\n// prettier-ignore\nexport default [\n${out.map((x) => '  ' + JSON.stringify(x)).join(',\n')},\n]\n`
    )
    console.log(name, out.length, `${((Date.now() - t) / 1000).toFixed(1)}s`)
  }
}
