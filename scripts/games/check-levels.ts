// Plays all 99 levels of every game with a simple bot and fails if any can't be won.
//   node scripts/games/check-levels.ts            all of them
//   node scripts/games/check-levels.ts snake pour  just those
//   node scripts/games/check-levels.ts --leave    the same, but the bot keeps leaving each level
//                                                 part way through and coming back to the save
import { GAMES } from '../../src/games/list.ts'
import type { Api, Dir, Game, Pt } from '../../src/games/lib.ts'
import { solveMines } from './make-levels.ts'

const DT = 1 / 120
const theme = {
  bg: '#fff',
  ink: '#000',
  dim: '#555',
  brand: '#00f',
  onBrand: '#fff',
  tile: '#eee',
  line: '#ccc',
}
// Accepts any drawing call, so draw() runs too and would throw on a bad value.
const pen = new Proxy({} as Record<string, unknown>, {
  get: (o, k) =>
    k in o
      ? o[k as string]
      : k === 'measureText'
        ? () => ({ width: 10 })
        : (...a: unknown[]) => {
            for (const v of a)
              if (typeof v === 'number' && !Number.isFinite(v))
                throw new Error(`${String(k)} was given ${v}`)
          },
  set: (o, k, v) => ((o[k as string] = v), true),
}) as unknown as CanvasRenderingContext2D

interface Run {
  g: any
  won: number
  lost: string
  step(seconds?: number): void
  tap(p: Pt): void
  drag(ps: Pt[]): void
}
const LEAVE = process.argv.includes('--leave')
async function start(slug: string, level: number): Promise<Run> {
  const make = (await import(`../../src/games/play/${slug}.ts`)).default
  const run = { won: 0, lost: '' } as Run
  const api: Api = {
    T: theme,
    win: (s) => (run.won = s),
    lose: (w) => (run.lost = w),
    hud() {},
    say() {},
    sfx() {},
    burst() {},
  }
  let g: Game = make(level, api)
  /** Leaves and comes back: a new copy of the level, filled in from what was saved. */
  const leave = () => {
    if (!LEAVE || run.won || run.lost) return
    const kept = JSON.stringify(g.save(), (k, v) => {
      if (v === undefined || (typeof v === 'number' && !Number.isFinite(v)))
        throw new Error(`${k} can't be saved as ${v}`)
      return v
    })
    g = make(level, api)
    g.load(JSON.parse(kept))
    g.draw(pen)
    if (JSON.stringify(g.save()) !== kept)
      throw new Error('came back different')
  }
  let looks = 0
  let ticks = 0
  Object.defineProperty(run, 'g', {
    get: () => (++looks % 23 || leave(), g),
  })
  run.step = (s = DT) => {
    for (let t = 0; t < s - 1e-9; t += DT) {
      g.update?.(DT)
      if (++ticks % 97 === 0) leave()
    }
  }
  run.tap = (p) => {
    g.down?.(p)
    g.up?.(p)
    leave()
  }
  run.drag = (ps) => {
    g.down?.(ps[0])
    ps.slice(1).forEach((p) => g.move?.(p))
    g.up?.(ps[ps.length - 1])
    leave()
  }
  g.draw(pen)
  return run
}
const ALL: Dir[] = ['up', 'down', 'left', 'right']
/** Shortest list of moves from a start to a goal. */
function search<S>(
  from: S,
  key: (s: S) => string | number,
  next: (s: S) => [S, unknown][],
  goal: (s: S) => boolean,
  cap = 400000
) {
  const seen = new Map<string | number, { p: string | number; m: unknown }>([
    [key(from), { p: '', m: null }],
  ])
  const q = [from]
  for (let i = 0; i < q.length && q.length < cap; i++) {
    if (goal(q[i])) {
      const out: unknown[] = []
      for (let k = key(q[i]); k !== key(from); k = seen.get(k)!.p)
        out.push(seen.get(k)!.m)
      return out.reverse()
    }
    for (const [s, m] of next(q[i]))
      if (!seen.has(key(s))) {
        seen.set(key(s), { p: key(q[i]), m })
        q.push(s)
      }
  }
  return null
}

const bots: Record<string, (r: Run, level: number) => void | Promise<void>> = {
  pour(r) {
    const cap = Math.max(...r.g.tubes.map((t: number[]) => t.length))
    const bad = new Set<string>()
    const plan: number[][] = []
    const go = (t: number[][]): boolean => {
      if (
        t.every(
          (x) => !x.length || (x.length === cap && x.every((c) => c === x[0]))
        )
      )
        return true
      const k = t
        .map((x) => x.join())
        .sort()
        .join('/')
      if (bad.has(k) || bad.size > 300000) return false
      bad.add(k)
      const ms: number[][] = []
      t.forEach((a, i) =>
        t.forEach((b, j) => {
          if (
            i === j ||
            !a.length ||
            b.length >= cap ||
            (a.length === cap && a.every((c) => c === a[0]))
          )
            return
          const c = a[a.length - 1]
          if (b.length ? b[b.length - 1] === c : !a.every((x) => x === c))
            ms.push([i, j, b.length])
        })
      )
      for (const [i, j] of ms.sort((a, b) => b[2] - a[2])) {
        const n = t.map((x) => [...x])
        const c = n[i][n[i].length - 1]
        while (n[i].length && n[i][n[i].length - 1] === c && n[j].length < cap)
          n[j].push(n[i].pop()!)
        plan.push([i, j])
        if (go(n)) return true
        plan.pop()
      }
      return false
    }
    go(r.g.tubes)
    // Hidden colours pour one at a time, so repeat a pour until it is finished.
    const sim = r.g.tubes.map((t: number[]) => [...t])
    for (const [i, j] of plan) {
      const c = sim[i][sim[i].length - 1]
      while (
        sim[i].length &&
        sim[i][sim[i].length - 1] === c &&
        sim[j].length < cap
      )
        sim[j].push(sim[i].pop()!)
      for (let k = 0; k < cap && r.g.tubes[i].length !== sim[i].length; k++) {
        r.g.tap(i)
        r.g.tap(j)
      }
    }
  },
  'parking-jam'(r) {
    const cars = r.g.cars
    const at = (c: number[]) => {
      const g = new Array(36).fill(0)
      cars.forEach((k: any, i: number) => {
        for (let q = 0; q < k.len; q++)
          g[k.across ? k.r * 6 + c[i] + q : (c[i] + q) * 6 + k.c] = 1
      })
      return g
    }
    const plan = search(
      cars.map((k: any) => (k.across ? k.c : k.r)) as number[],
      (s) => s.join(''),
      (s) => {
        const g = at(s)
        const out: [number[], unknown][] = []
        cars.forEach((k: any, i: number) => {
          const cell = (q: number) => g[k.across ? k.r * 6 + q : q * 6 + k.c]
          for (const d of [-1, 1])
            for (
              let p = s[i] + d;
              p >= 0 && p + k.len <= 6 && !cell(d < 0 ? p : p + k.len - 1);
              p += d
            ) {
              const n = [...s]
              n[i] = p
              out.push([n, [i, p - s[i]]])
            }
        })
        return out
      },
      (s) => s[0] === 4
    )!
    for (const [i, d] of plan as number[][]) {
      const k = r.g.cars[i]
      const s = r.g.spots()
      const a = s[k.r * 6 + k.c]
      const step = s[1].x - s[0].x
      r.drag([
        a,
        {
          x: a.x + (k.across ? d * step : 0),
          y: a.y + (k.across ? 0 : d * step),
        },
      ])
    }
  },
  'box-push'(r) {
    const { S } = r.g
    const D: Record<Dir, number> = { up: -S.w, down: S.w, left: -1, right: 1 }
    const walk = (bs: number[], me: number) => {
      const from = new Map<number, [number, Dir] | null>([[me, null]])
      for (const [i] of from)
        for (const d of ALL)
          if (
            !S.wall[i + D[d]] &&
            !bs.includes(i + D[d]) &&
            !from.has(i + D[d])
          )
            from.set(i + D[d], [i, d])
      return from
    }
    const plan = search(
      { b: [...S.boxes].sort((a: number, b: number) => a - b), me: S.me },
      (s) => s.b.join() + '|' + Math.min(...walk(s.b, s.me).keys()),
      (s) => {
        const reg = walk(s.b, s.me)
        const out: [{ b: number[]; me: number }, unknown][] = []
        s.b.forEach((b, k) =>
          ALL.forEach((d) => {
            const to = b + D[d]
            if (!reg.has(b - D[d]) || S.wall[to] || s.b.includes(to)) return
            const n = [...s.b]
            n[k] = to
            out.push([{ b: n.sort((x, y) => x - y), me: b }, [b, d]])
          })
        )
        return out
      },
      (s) => s.b.every((b) => S.mark[b])
    )!
    for (const [b, d] of plan as [number, Dir][]) {
      const reg = walk(r.g.S.boxes, r.g.S.me)
      const steps: Dir[] = [d]
      for (let p = reg.get(b - D[d]); p; p = reg.get(p[0])) steps.unshift(p[1])
      steps.forEach((x) => r.g.dir(x))
    }
  },
  pipes(r) {
    r.g.want.forEach((w: number, i: number) => {
      for (let k = 0; k < 4 && r.g.now[i] !== w; k++) r.tap(r.g.spots()[i])
    })
  },
  'join-up'(r) {
    const s = r.g.spots()
    r.g.answer.forEach((p: number[]) => r.drag(p.map((i) => s[i])))
  },
  'one-line'(r, level) {
    const { answer: a, w } = r.g
    if (level % 2)
      return a
        .slice(1)
        .forEach((c: number, i: number) =>
          r.g.dir(
            c - a[i] === 1
              ? 'right'
              : c - a[i] === -1
                ? 'left'
                : c - a[i] === w
                  ? 'down'
                  : 'up'
          )
        )
    a.slice(1).forEach((c: number) => r.g.go(c))
  },
  async slippy(r) {
    const { slideFrom } = await import('../../src/games/play/slippy.ts')
    const { S } = r.g
    const plan = search(
      { me: S.me, left: S.fish },
      (s) => `${s.me}|${s.left}`,
      (s) =>
        ALL.map((d) => {
          const { to, got } = slideFrom(S, s.me, d, s.left)
          return [
            { me: to, left: s.left.filter((f: number) => !got.includes(f)) },
            d,
          ]
        }),
      (s) => s.me === S.home && !s.left.length
    )!
    if (plan.length !== S.best)
      throw new Error(`par is ${S.best} but ${plan.length} works`)
    for (const d of plan) {
      r.g.dir(d)
      r.step(0.6)
    }
  },
  'lights-off'(r) {
    r.g.answer.forEach((i: number) => r.tap(r.g.spots()[i]))
  },
  'picture-grid'(r) {
    r.g.want.forEach((v: boolean, i: number) => v && r.tap(r.g.spots()[i]))
  },
  mines(r) {
    const order = solveMines(r.g.M)
    if (!order) throw new Error('needs a guess')
    for (const i of order) if (!r.g.open[i]) r.tap(r.g.spots()[i])
  },
  sudoku(r) {
    r.g.answer.forEach((v: number, i: number) => {
      if (r.g.val[i]) return
      r.g.select(i)
      r.g.digit(v)
    })
  },
  pairs(r) {
    // Perfect memory, but no peeking at cards it hasn't turned over.
    let c = r.g.cards
    const seen = new Map<number, number>()
    const fresh = c.map((_: unknown, i: number) => i)
    while (!r.won && !r.lost) {
      c = r.g.cards
      const known = [...seen].find(
        ([i, f]) =>
          !c[i].gone &&
          [...seen].some(([j, q]) => j !== i && q === f && !c[j].gone)
      )
      const look = () => {
        const i = fresh.shift()!
        seen.set(i, c[i].face)
        return i
      }
      let a: number
      let b: number | undefined
      if (known) {
        a = known[0]
        b = [...seen].find(([j, f]) => j !== a && f === known[1])![0]
      } else {
        a = look()
        b =
          [...seen].find(
            ([j, f]) => j !== a && f === c[a].face && !c[j].gone
          )?.[0] ?? look()
      }
      r.g.flip(a)
      r.step(0.3)
      r.g.flip(b)
      r.step(1)
    }
  },
  'word-hunt'(r) {
    for (const w of [...r.g.words]) {
      const s = r.g.spots()
      r.drag([s[w.cells[0]], s[w.cells[w.cells.length - 1]]])
    }
  },
  'add-up'(r, level) {
    // Two and a bit seconds of thinking per number, which is a fair pace.
    while (!r.won && !r.lost)
      for (const i of [...r.g.solution()]) {
        r.step(1.2 + level / 99)
        r.g.tap(i)
      }
  },
  'pin-wheel'(r) {
    for (let t = 0; t < 200 * 120 && !r.won && !r.lost; t++) {
      if (r.g.ready() && r.g.look() > 0.035) {
        r.g.fire()
        r.step(0.25)
      }
      r.step()
    }
  },
  snake(r) {
    for (let t = 0; t < 600 * 120 && !r.won && !r.lost; t++) {
      const { body, apple, next } = r.g
      const room = (from: number, block: Set<number>) => {
        const s = new Set([from])
        for (const i of s)
          for (const d of ALL) {
            const n = next(i, d)
            if (n >= 0 && !block.has(n)) s.add(n)
          }
        return s.size
      }
      const block = new Set<number>(body.slice(0, -1))
      let go: Dir | undefined
      const path = search(
        body[0] as number,
        (i) => i,
        (i) =>
          ALL.flatMap((d) => {
            const n = next(i, d)
            return n < 0 || block.has(n)
              ? []
              : ([[n, d]] as [number, unknown][])
          }),
        (i) => i === apple
      )
      if (path && room(next(body[0], path[0]), block) > body.length)
        go = path[0] as Dir
      else {
        const opts = ALL.map((d) => ({ d, n: next(body[0], d) })).filter(
          (o) => o.n >= 0 && !block.has(o.n)
        )
        go = opts.sort((a, b) => room(b.n, block) - room(a.n, block))[0]?.d
      }
      // Boxed in. It only moves again after coming back if it's given a direction.
      r.g.dir(go ?? r.g.save().way)
      const head = body[0]
      for (
        let k = 0;
        k < 60 && r.g.body[0] === head && r.g.going && !r.won && !r.lost;
        k++
      )
        r.step()
    }
  },
  'brick-breaker'(r, level) {
    for (let t = 0; t < 900 * 120 && !r.won && !r.lost; t++) {
      const s = r.g.state()
      if (s.held) r.g.fire()
      const b = s.balls
        .filter((x: any) => x.vy > 0)
        .sort((a: any, c: any) => c.y - a.y)[0]
      // Aims off centre, by a different amount each time, like a person would.
      if (b) r.g.aimAt(b.x + Math.sin(t * 0.013 + level) * 24)
      r.step()
    }
  },
  'bubble-pop'(r) {
    for (let n = 0; n < 400 && !r.won && !r.lost; n++) {
      const g = r.g
      const score = (col: number) => {
        let best = { s: -1e9, a: -1.5 }
        for (let a = -2.95; a <= -0.19; a += 0.02) {
          const hit = g.trace(a)
          if (!hit) continue
          while (g.grid.length <= hit.q) g.grid.push(new Array(11).fill(-1))
          g.grid[hit.q][hit.c] = col
          const k = g.group(hit.q, hit.c).length
          g.grid[hit.q][hit.c] = -1
          while (
            g.grid.length &&
            g.grid[g.grid.length - 1].every((v: number) => v < 0)
          )
            g.grid.pop()
          const s = k >= 3 ? 100 + k - hit.q * 5 : k * 10 - hit.q * 3
          if (s > best.s) best = { s, a }
        }
        return best
      }
      const a = score(g.now())
      const b = score(g.next())
      if (b.s > a.s) g.swap()
      g.setAngle(b.s > a.s ? b.a : a.a)
      g.fire()
      for (let k = 0; k < 900 && r.g.busy(); k++) r.step()
    }
  },
  'road-hop'(r) {
    // Looks ahead in time for a safe way over, hopping at a human pace.
    const beat = 0.15
    while (!r.won && !r.lost) {
      const d = r.g.duck()
      if (d.gone > 0) {
        r.step()
        continue
      }
      const { lanes, safe, ok } = r.g
      const plan = search(
        { x: d.x, row: d.row, t: 0 },
        (s) => `${Math.round(s.x * 6)},${s.row},${s.t}`,
        (s) => {
          const out: [typeof s, unknown][] = []
          for (const m of [null, ...ALL]) {
            let x = s.x
            let row = s.row
            if (m) {
              row += m === 'up' ? -1 : m === 'down' ? 1 : 0
              x += m === 'left' ? -1 : m === 'right' ? 1 : 0
              if (lanes[row] && lanes[row].kind !== 'river')
                x = Math.max(0, Math.min(8, Math.round(x)))
              if (!ok(row, x)) continue
            }
            let fine = true
            for (let k = 1; k <= 6 && fine && row > 0; k++) {
              if (lanes[row].kind === 'river') x += (lanes[row].v * beat) / 6
              if (
                x < -0.4 ||
                x > 8.4 ||
                !safe(row, x, d.time + (s.t + k / 6) * beat)
              )
                fine = false
            }
            if (fine && s.t < 200)
              out.push([{ x, row, t: s.t + 1 }, m ?? 'wait'])
          }
          return out
        },
        (s) => s.row === 0
      )
      if (!plan) throw new Error('no way across')
      for (const m of plan) {
        if (m !== 'wait') r.g.dir(m)
        r.step(beat)
      }
      if (r.g.duck().home === d.home && !r.won) r.step(1)
    }
  },
  'mini-golf'(r) {
    for (const [a, p] of r.g.hole.answer) {
      r.g.hit((a / 30) * Math.PI, p)
      for (let t = 0; t < 20 * 120 && !r.g.ready() && !r.won; t++) r.step()
    }
  },
}

const ask = process.argv.slice(2).filter((a) => a !== '--leave')
let bad = 0
for (const { slug } of GAMES.filter(
  (g) => !ask.length || ask.includes(g.slug)
)) {
  const t = Date.now()
  const stars = [0, 0, 0, 0]
  const fails: string[] = []
  for (let level = 1; level <= 99; level++) {
    try {
      const r = await start(slug, level)
      await bots[slug](r, level)
      r.g.draw(pen)
      stars[r.won]++
      if (!r.won) fails.push(`${level}${r.lost ? ` (${r.lost})` : ''}`)
    } catch (e) {
      fails.push(`${level} (${(e as Error).message})`)
    }
  }
  bad += fails.length
  console.log(
    `${fails.length ? 'FAIL' : 'ok  '} ${slug.padEnd(14)} won ${99 - fails.length} of 99, stars 3/2/1: ${stars[3]}/${stars[2]}/${stars[1]}, ${((Date.now() - t) / 1000).toFixed(1)}s${fails.length ? `\n     lost: ${fails.slice(0, 12).join(', ')}` : ''}`
  )
}
process.exit(bad ? 1 : 0)
