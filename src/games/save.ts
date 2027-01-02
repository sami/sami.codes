// Progress lives in this browser only.
export interface Save {
  at: number
  stars: Record<number, number>
  seen?: boolean
}
const key = (slug: string) => `games:${slug}`

export function load(slug: string): Save {
  try {
    const s = JSON.parse(localStorage.getItem(key(slug)) ?? '')
    if (s && typeof s.at === 'number' && s.stars) return s
  } catch {}
  return { at: 1, stars: {} }
}
export function store(slug: string, s: Save) {
  try {
    localStorage.setItem(key(slug), JSON.stringify(s))
  } catch {}
}
export const finished = (s: Save) => Object.keys(s.stars).length
/** You can always skip a few levels past the furthest one you've finished. */
export const AHEAD = 3
export const unlocked = (s: Save) =>
  Math.min(99, Math.max(0, ...Object.keys(s.stars).map(Number)) + AHEAD)

export const sound = {
  get on() {
    try {
      return localStorage.getItem('games:sound') !== 'off'
    } catch {
      return true
    }
  },
  set on(v: boolean) {
    try {
      localStorage.setItem('games:sound', v ? 'on' : 'off')
    } catch {}
  },
}
