// Shared pieces every game uses. Nothing here touches the page, so the level
// checker in scripts/games can run the same game code in Node.

export const W = 400
export const H = 520

export interface Pt {
  x: number
  y: number
}
export type Dir = 'up' | 'down' | 'left' | 'right'
export type Sfx = 'tap' | 'good' | 'bad' | 'win' | 'pop' | 'bounce' | 'move'
export type G = CanvasRenderingContext2D

export interface Theme {
  bg: string
  ink: string
  dim: string
  brand: string
  onBrand: string
  tile: string
  line: string
}

export interface Api {
  T: Theme
  win(stars: number): void
  lose(why: string): void
  hud(left: string, right?: string): void
  say(text: string): void
  sfx(name: Sfx): void
  burst(x: number, y: number, colour: string, n?: number): void
}

export interface Game {
  /** Fixed step, in seconds. */
  update?(dt: number): void
  draw(g: G): void
  /** Everything needed to carry on later, as plain data. */
  save(): unknown
  /** Puts a fresh copy of the same level back to how it was saved. */
  load(s: any): void
  down?(p: Pt): void
  move?(p: Pt): void
  up?(p: Pt): void
  /** Arrow keys, WASD and swipes. */
  dir?(d: Dir): void
  /** Left and right held down. -1, 0 or 1. */
  hold?(x: number, y: number): void
  /** A tap anywhere, for games steered by swipes. */
  tapped?(): void
  /** One long swipe takes several steps. */
  repeatSwipe?: boolean
  /** The bat follows the mouse without a button held. */
  hover?: boolean
  /** Space or Enter, for games with one main action. */
  fire?(): void
  /** A digit typed on a keyboard, or 0 for delete. */
  digit?(n: number): void
  /** X on a keyboard: flips between two ways of marking. */
  alt?(): void
  /** Right click. */
  altTap?(p: Pt): void
  /** Set when arrow keys move but swipes shouldn't. */
  noSwipe?: boolean
  undo?(): void
  /** Places the keyboard cursor can visit. */
  spots?(): Pt[]
  /** Enter picks up, Enter again lets go. */
  grab?: boolean
}

export type Create = (level: number, api: Api) => Game

/** Small seeded random numbers, so level 12 is the same for everyone. */
export function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  r()
  /** Where the sequence has got to, so a saved level carries on with the same one. */
  return Object.assign(r, { at: () => a, go: (to: number) => void (a = to) })
}
export const int = (r: () => number, a: number, b: number) =>
  a + Math.floor(r() * (b - a + 1))
export const pick = <T>(r: () => number, a: readonly T[]) =>
  a[Math.floor(r() * a.length)]
export function shuffle<T>(r: () => number, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
/** Goes from a at level 1 to b at level 99. */
export const ramp = (level: number, a: number, b: number, curve = 1) =>
  a + (b - a) * Math.pow((level - 1) / 98, curve)
export const rampInt = (level: number, a: number, b: number, curve = 1) =>
  Math.round(ramp(level, a, b, curve))
export const clamp = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(b, v))

export const DIRS: Record<Dir, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
}

export const COLOURS = [
  '#E5484D',
  '#2F7DF6',
  '#F2B600',
  '#23A566',
  '#9B4DF0',
  '#F4761B',
  '#EC4899',
  '#12A9B8',
  '#8A5A3B',
  '#64748B',
]

export const many = (n: number, one: string) =>
  `${n} ${one}${n === 1 ? '' : 's'}`
export const HEART = '\u2665\uFE0E'
export const hearts = (n: number, of = 3) =>
  HEART.repeat(Math.max(0, n)) + '\u2661'.repeat(Math.max(0, of - n))

/** Biggest square grid that fits a box, centred. */
export function fit(
  cols: number,
  rows: number,
  bx = 10,
  by = 10,
  bw = W - 20,
  bh = H - 20,
  max = 72
) {
  const s = Math.min(bw / cols, bh / rows, max)
  const x = bx + (bw - s * cols) / 2
  const y = by + (bh - s * rows) / 2
  return {
    s,
    x,
    y,
    cx: (c: number) => x + (c + 0.5) * s,
    cy: (r: number) => y + (r + 0.5) * s,
    /** Cell index under a point, or -1. */
    at(p: Pt) {
      const c = Math.floor((p.x - x) / s)
      const r = Math.floor((p.y - y) / s)
      return c < 0 || r < 0 || c >= cols || r >= rows ? -1 : r * cols + c
    },
    spots() {
      const out: Pt[] = []
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++)
          out.push({ x: x + (c + 0.5) * s, y: y + (r + 0.5) * s })
      return out
    },
  }
}

// ---------- drawing ----------

export function rr(
  g: G,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill?: string | null,
  stroke?: string | null,
  lw = 2
) {
  g.beginPath()
  g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)))
  if (fill) {
    g.fillStyle = fill
    g.fill()
  }
  if (stroke) {
    g.strokeStyle = stroke
    g.lineWidth = lw
    g.stroke()
  }
}
export function disc(
  g: G,
  x: number,
  y: number,
  r: number,
  fill?: string | null,
  stroke?: string | null,
  lw = 2
) {
  g.beginPath()
  g.arc(x, y, Math.max(0, r), 0, Math.PI * 2)
  if (fill) {
    g.fillStyle = fill
    g.fill()
  }
  if (stroke) {
    g.strokeStyle = stroke
    g.lineWidth = lw
    g.stroke()
  }
}
export function txt(
  g: G,
  s: string | number,
  x: number,
  y: number,
  size: number,
  colour: string,
  weight = 700,
  align: CanvasTextAlign = 'center'
) {
  g.fillStyle = colour
  g.font = `${weight} ${size}px Inter, system-ui, sans-serif`
  g.textAlign = align
  g.textBaseline = 'alphabetic'
  g.fillText(String(s), x, y + size * 0.36)
}
export function poly(g: G, pts: number[][], fill: string) {
  g.beginPath()
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.closePath()
  g.fillStyle = fill
  g.fill()
}
export function path(g: G, pts: Pt[], colour: string, lw: number) {
  if (!pts.length) return
  g.beginPath()
  pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)))
  if (pts.length === 1) g.lineTo(pts[0].x + 0.01, pts[0].y)
  g.strokeStyle = colour
  g.lineWidth = lw
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.stroke()
}

/** One shape per colour, so nobody has to rely on colour alone. */
export function mark(
  g: G,
  i: number,
  x: number,
  y: number,
  r: number,
  fill = '#fff'
) {
  const ring = (n: number, rad: number, rot = -Math.PI / 2, inner = 0) => {
    const pts: number[][] = []
    const m = inner ? n * 2 : n
    for (let k = 0; k < m; k++) {
      const a = rot + (k / m) * Math.PI * 2
      const q = inner && k % 2 ? inner : rad
      pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q])
    }
    poly(g, pts, fill)
  }
  switch (i % 10) {
    case 0:
      return disc(g, x, y, r * 0.8, fill)
    case 1:
      return rr(
        g,
        x - r * 0.72,
        y - r * 0.72,
        r * 1.44,
        r * 1.44,
        r * 0.15,
        fill
      )
    case 2:
      return ring(5, r * 1.08, -Math.PI / 2, r * 0.48)
    case 3:
      return ring(3, r)
    case 4:
      return ring(4, r)
    case 5: {
      const a = r * 0.3
      rr(g, x - a, y - r * 0.9, a * 2, r * 1.8, 1, fill)
      return rr(g, x - r * 0.9, y - a, r * 1.8, a * 2, 1, fill)
    }
    case 6: {
      const k = r * 0.95
      g.beginPath()
      g.moveTo(x, y + k * 0.9)
      g.bezierCurveTo(
        x - k * 1.7,
        y - k * 0.2,
        x - k * 0.8,
        y - k * 1.3,
        x,
        y - k * 0.4
      )
      g.bezierCurveTo(
        x + k * 0.8,
        y - k * 1.3,
        x + k * 1.7,
        y - k * 0.2,
        x,
        y + k * 0.9
      )
      g.fillStyle = fill
      return g.fill()
    }
    case 7:
      return disc(g, x, y, r * 0.66, null, fill, r * 0.34)
    case 8:
      return ring(6, r * 0.95, 0)
    default:
      rr(g, x - r * 0.9, y - r * 0.65, r * 1.8, r * 0.45, r * 0.1, fill)
      return rr(g, x - r * 0.9, y + r * 0.2, r * 1.8, r * 0.45, r * 0.1, fill)
  }
}

export const ease = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3)

/** 3 stars at or under par, 2 up to half as many again, otherwise 1. */
export const starsFor = (used: number, par: number) =>
  used <= par ? 3 : used <= Math.ceil(par * 1.5) + 1 ? 2 : 1
