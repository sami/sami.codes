import type { Theme } from './lib.ts'

type RGB = [number, number, number]
const parse = (hex: string): RGB => {
  const h = hex.trim().replace('#', '')
  const f = h.length === 3 ? [...h].map((c) => c + c).join('') : h
  return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)) as RGB
}
const show = (c: RGB) =>
  '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
const mix = (a: RGB, b: RGB, t: number) =>
  a.map((v, i) => v + (b[i] - v) * t) as RGB
const light = (c: RGB) => {
  const [r, g, b] = c.map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: RGB, b: RGB) => {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const WHITE: RGB = [255, 255, 255]
const BLACK: RGB = [0, 0, 0]
const best = (on: RGB) =>
  contrast(WHITE, on) > contrast(BLACK, on) ? WHITE : BLACK
/** Nudges a colour towards black or white until it can be read. */
const legible = (c: RGB, on: RGB, need: number) => {
  for (let t = 0; t < 1; t += 0.08) {
    const m = mix(c, best(on), t)
    if (contrast(m, on) >= need) return m
  }
  return best(on)
}

/**
 * Board colours from the site's current theme. The joke themes are meant to be
 * hard to read, but a game still has to be playable, so contrast is topped up.
 */
export function readTheme(): Theme {
  const css = getComputedStyle(document.documentElement)
  const get = (n: string) => parse(css.getPropertyValue(`--color-${n}`))
  const bg = get('surface-alt')
  const tile = mix(bg, best(bg), 0.09)
  const ink = legible(get('text-primary'), tile, 7)
  const brand = legible(get('brand'), tile, 3)
  return {
    bg: show(bg),
    tile: show(tile),
    ink: show(ink),
    dim: show(legible(mix(ink, bg, 0.42), tile, 3.2)),
    line: show(mix(bg, ink, 0.26)),
    brand: show(brand),
    onBrand: show(best(brand)),
  }
}
export const onTheme = (run: () => void) =>
  new MutationObserver(run).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  })
