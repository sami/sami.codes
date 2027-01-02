// Draws the real games, part way through a level, as the covers on /games.
import { type Api, type Create, H, W } from './lib.ts'
import { finished, load } from './save.ts'
import { onTheme, readTheme } from './theme.ts'

const plays = import.meta.glob<{ default: Create }>('./play/*.ts')
const spend = (g: any, s: number) => {
  for (let t = 0; t < s; t += 1 / 120) g.update?.(1 / 120)
}
/** Which level to show, and what to do first so the cover isn't a blank board. */
const SCENES: Record<string, [number, ((g: any) => void)?]> = {
  pour: [18],
  'mini-golf': [47],
  'brick-breaker': [
    19,
    (g) => {
      g.fire()
      for (let i = 0; i < 1100; i++) {
        const b = g.state().balls[0]
        if (b) g.aimAt(b.x + 12)
        g.update(1 / 120)
      }
    },
  ],
  'parking-jam': [60],
  'bubble-pop': [33],
  'road-hop': [40, (g) => spend(g, 1)],
  pipes: [
    24,
    (g) => {
      g.want.forEach((w: number, i: number) => {
        for (let k = 0; k < 4 && i % 7 && g.now[i] !== w; k++) g.tap(i)
      })
      spend(g, 1)
    },
  ],
  snake: [
    30,
    (g) => {
      // Chase a few apples so there's a snake worth looking at.
      for (let t = 0; t < 4000 && g.body.length < 15; t++) {
        const at = g.body[0]
        const dx = (g.apple % 16) - (at % 16)
        const dy = Math.floor(g.apple / 16) - Math.floor(at / 16)
        const want = [dx > 0 ? 'right' : 'left', dy > 0 ? 'down' : 'up']
        if (!dx || (dy && t % 50 > 24)) want.reverse()
        const safe = [...want, 'up', 'down', 'left', 'right'].find((d) => {
          const n = g.next(at, d)
          return n >= 0 && !g.body.includes(n)
        })
        if (safe) g.dir(safe)
        for (let k = 0; k < 40 && g.body[0] === at; k++) g.update(1 / 120)
      }
    },
  ],
  'join-up': [
    28,
    (g) => {
      const s = g.spots()
      g.answer.slice(0, -2).forEach((p: number[]) => {
        g.down(s[p[0]])
        p.forEach((i) => g.move(s[i]))
        g.up()
      })
    },
  ],
  'pin-wheel': [50],
  'box-push': [70],
  'word-hunt': [
    21,
    (g) => {
      const s = g.spots()
      g.words.slice(0, 3).forEach((w: { cells: number[] }) => {
        g.down(s[w.cells[0]])
        g.move(s[w.cells[w.cells.length - 1]])
        g.up()
      })
    },
  ],
  slippy: [45],
  'picture-grid': [
    30,
    (g) => {
      g.want.forEach((v: boolean, i: number) => v && i < 42 && g.set(i, 1))
    },
  ],
  mines: [30],
  'one-line': [
    50,
    (g) =>
      g.answer
        .slice(1, Math.round(g.answer.length * 0.68))
        .forEach((i: number) => g.go(i)),
  ],
  'add-up': [45, (g) => (g.tap(g.solution()[0]), spend(g, 7))],
  sudoku: [30],
  pairs: [8, (g) => spend(g, 0.5)],
  'lights-off': [40, (g) => spend(g, 1)],
}

export function drawCovers() {
  const T = readTheme()
  const quiet: Api = {
    T,
    win() {},
    lose() {},
    hud() {},
    say() {},
    sfx() {},
    burst() {},
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const paints: (() => void)[] = []

  const make = async (card: HTMLElement) => {
    const slug = card.dataset.game!
    const c = card.querySelector('canvas')!
    const g = c.getContext('2d')!
    const { default: create } = await plays[`./play/${slug}.ts`]()
    const [level, scene] = SCENES[slug]
    const game = create(level, quiet)
    scene?.(game)
    const paint = () => {
      const k = Math.min(2, devicePixelRatio || 1) * (c.clientWidth / W)
      c.width = Math.round(W * k)
      c.height = Math.round(H * k)
      g.setTransform(k, 0, 0, k, 0, 0)
      g.fillStyle = T.bg
      g.fillRect(0, 0, W, H)
      game.draw(g)
    }
    paint()
    paints.push(paint)
    // The moving ones wake up while you point at them.
    if (!['road-hop', 'pin-wheel', 'mini-golf'].includes(slug)) return
    let on = false
    let was = 0
    const loop = (now: number) => {
      if (!on) return
      spend(game, Math.min(0.05, (now - was) / 1000))
      was = now
      paint()
      requestAnimationFrame(loop)
    }
    card.addEventListener('pointerenter', (e) => {
      if (on || still.matches || e.pointerType !== 'mouse') return
      on = true
      was = performance.now()
      requestAnimationFrame(loop)
    })
    card.addEventListener('pointerleave', () => (on = false))
  }
  const cards = [...document.querySelectorAll<HTMLElement>('[data-game]')]
  for (const card of cards) {
    const s = load(card.dataset.game!)
    const n = finished(s)
    if (n)
      card.querySelector('[data-note]')!.textContent =
        n === 99 ? 'All 99 levels done' : `On level ${s.at}, ${n} of 99 done`
  }
  void document.fonts.ready.then(() => cards.forEach(make))
  const all = () => paints.forEach((p) => p())
  onTheme(() => {
    Object.assign(T, readTheme())
    all()
  })
  let wait = 0
  addEventListener('resize', () => {
    clearTimeout(wait)
    wait = window.setTimeout(all, 120)
  })
}
