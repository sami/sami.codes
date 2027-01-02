// Runs one game on its page: levels, input, saving, and the panels over the board.
import {
  type Api,
  type Create,
  type Dir,
  type Game,
  type Pt,
  H,
  W,
} from './lib.ts'
import { AHEAD, load, midway, sound, stamp, store, unlocked } from './save.ts'
import { play } from './sound.ts'
import { onTheme, readTheme } from './theme.ts'

const STEP = 1 / 120
/** These keep moving on their own. The rest only draw while something changes. */
const LIVE = [
  'mini-golf',
  'brick-breaker',
  'road-hop',
  'pin-wheel',
  'snake',
  'add-up',
]
const KEYS: Record<string, Dir> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
}

export async function startGame(slug: string, create: Create) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(id) as T
  const canvas = $<HTMLCanvasElement>('board')
  const g = canvas.getContext('2d')!
  const panel = $('panel')
  const picker = $<HTMLDialogElement>('picker')
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const save = load(slug)
  const live = LIVE.includes(slug)

  let level = 1
  let game: Game
  let state: 'play' | 'paused' | 'ending' = 'play'
  let ending = 0
  let after: (() => void) | null = null
  let awake = 0
  let clock = 0
  let run = 0
  let cursor: Pt | null = null
  let holding = false
  /** What the level looks like before anyone has played it. */
  let from = ''
  let touched = false
  let over = false
  let kept = 0
  let bits: {
    x: number
    y: number
    vx: number
    vy: number
    c: string
    t: number
  }[] = []
  const T = readTheme()
  // The score has to be readable even on the themes that are a joke.
  const paintHud = () =>
    document.documentElement.style.setProperty('--hud', T.ink)
  paintHud()

  // ---------- level ----------
  function open(n: number) {
    level = Math.max(1, Math.min(99, n))
    const mine = ++run
    const alive = () => mine === run
    save.at = level
    store(slug, save)
    bits = []
    holding = false
    state = 'play'
    touched = over = false
    after = null
    const end = (show: () => void, wait: number) => {
      over = true
      forget()
      state = 'ending'
      ending = wait
      after = show
    }
    const api: Api = {
      T,
      hud(left, right = '') {
        if (!alive()) return
        $('hud-left').textContent = left
        $('hud-right').textContent = right
      },
      say: (t) => alive() && ($('say').textContent = t),
      sfx: (n) => alive() && play(n),
      burst(x, y, c, n = 12) {
        if (calm.matches || !alive()) return
        for (let i = 0; i < n && bits.length < 220; i++) {
          const a = Math.random() * Math.PI * 2
          const v = 40 + Math.random() * 150
          bits.push({
            x,
            y,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v - 60,
            c,
            t: 1,
          })
        }
      },
      win(stars) {
        if (!alive() || state === 'ending') return
        const first = !save.stars[level]
        save.stars[level] = Math.max(stars, save.stars[level] ?? 0)
        save.at = Math.min(99, level + 1)
        store(slug, save)
        play('win')
        end(() => showWin(stars, first), 0.9)
      },
      lose(why) {
        if (!alive() || state === 'ending') return
        end(() => showLose(why), 0.7)
      },
    }
    game = create(level, api)
    from = stamp(game.save())
    const left = midway.get(slug)
    let back = false
    if (left?.level === level && left.from === from) {
      try {
        game.load(left.state)
        back = touched = true
      } catch {
        midway.clear(slug)
        game = create(level, api)
      }
    }
    $('level').textContent = `Level ${level}`
    $('undo').hidden = !game.undo
    hidePanel()
    history.replaceState(null, '', `#${level}`)
    if (cursor) cursor = game.spots?.()[0] ?? null
    wake()
    // A game that keeps moving waits until they're ready.
    if (back && live) showBack()
  }

  // ---------- half-finished levels ----------
  /** Keeps one half-finished level for each game, so it can be picked up later. */
  function keep() {
    kept = performance.now()
    // Part way through a drag isn't a real position yet, except where a finger steers.
    if (!touched || over || (!live && (finger >= 0 || holding))) return
    const now = game.save()
    if (stamp(now) === from) forget()
    else midway.set(slug, { level, from, state: now })
  }
  function forget() {
    if (midway.get(slug)?.level === level) midway.clear(slug)
  }
  function again() {
    over = true
    forget()
    open(level)
  }

  // ---------- panels ----------
  const starRow = (n: number) =>
    `<div class="stars" role="img" aria-label="${n} of 3 stars">${[1, 2, 3]
      .map(
        (i) =>
          `<svg viewBox="0 0 24 24" class="${i <= n ? 'on' : ''}" style="--i:${i}"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z"/></svg>`
      )
      .join('')}</div>`
  function showPanel(
    title: string,
    body: string,
    buttons: [string, () => void][],
    extra = '',
    quick = false
  ) {
    state = 'paused'
    panel.innerHTML = `<div class="sheet">${extra}<h2></h2><div class="body"></div><div class="acts"></div></div>`
    panel.querySelector('h2')!.textContent = title
    panel.querySelector('.body')!.innerHTML = body
    buttons.forEach(([label, act], i) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = i ? 'quiet' : 'main'
      b.textContent = label
      // Someone tapping fast shouldn't press a button that has only just appeared.
      const from = performance.now() + (quick ? 0 : 400)
      b.onclick = () => performance.now() >= from && act()
      panel.querySelector('.acts')!.append(b)
    })
    panel.hidden = false
    panel.querySelector<HTMLElement>('.main')?.focus({ preventScroll: true })
  }
  function hidePanel() {
    if (panel.hidden) return
    panel.hidden = true
    canvas.focus({ preventScroll: true })
  }
  function showWin(stars: number, first: boolean) {
    const total = Object.keys(save.stars).length
    if (total === 99 && first)
      return showPanel(
        'All 99 levels done',
        '<p>That’s the whole game finished. Well played.</p>',
        [
          ['Pick another game', () => (location.href = '/games/')],
          ['Play this one again', () => open(level)],
        ],
        starRow(stars)
      )
    const next: [string, () => void] =
      level < 99
        ? [`Play level ${level + 1}`, () => open(level + 1)]
        : ['Choose a level', () => openPicker()]
    showPanel(
      `Level ${level} done`,
      '',
      [next, ['Play again', () => open(level)]],
      starRow(stars)
    )
  }
  function showLose(why: string) {
    const acts: [string, () => void][] = [['Try again', () => open(level)]]
    if (level < unlocked(save))
      acts.push([`Skip to level ${level + 1}`, () => open(level + 1)])
    showPanel('Not this time', `<p>${why}</p>`, acts)
  }
  const how = JSON.parse($('how-text').textContent!) as {
    how: string[]
    keys: string
    name: string
  }
  function showHow(first: boolean) {
    const was = state
    if (was === 'ending') return
    const lines = how.how.map((l) => `<p>${l}</p>`).join('')
    showPanel(
      first ? how.name : 'How to play',
      `${lines}<p class="keys">${how.keys}</p>`,
      [
        [
          first ? 'Play' : 'Carry on',
          () => {
            save.seen = true
            store(slug, save)
            state = 'play'
            hidePanel()
            wake()
          },
        ],
      ],
      '',
      true
    )
  }

  function showBack() {
    showPanel(
      'You were part way through',
      `<p>Level ${level} is just as you left it.</p>`,
      [
        [
          'Carry on',
          () => {
            state = 'play'
            hidePanel()
            wake()
          },
        ],
        ['Start again', again],
      ],
      '',
      true
    )
  }

  function openPicker() {
    keep()
    const half = midway.get(slug)?.level
    const max = unlocked(save)
    $('picker-grid').innerHTML = Array.from({ length: 99 }, (_, i) => {
      const n = i + 1
      const s = save.stars[n] ?? 0
      const shut = n > max && !s
      return `<button type="button" data-n="${n}" ${shut ? 'disabled' : ''} ${n === level ? 'aria-current="true"' : ''} class="${s ? 'done' : ''}" aria-label="Level ${n}${s ? `, ${s} stars` : shut ? ', locked' : ''}"><b>${n}</b><span aria-hidden="true">${'★'.repeat(s)}</span></button>`
    }).join('')
    $('picker-note').textContent =
      `${Object.keys(save.stars).length} of 99 done. You can skip up to ${AHEAD} levels ahead.${half ? ` Level ${half} is half finished.` : ''}`
    picker.showModal()
    picker.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' })
  }
  $('picker-grid').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button')
    if (!b || b.disabled) return
    picker.close()
    open(Number(b.dataset.n))
  })
  picker.addEventListener('click', (e) => e.target === picker && picker.close())
  $('picker-close').onclick = () => picker.close()
  $('level').onclick = openPicker
  $('undo').onclick = () => {
    if (state === 'play') {
      touched = true
      game.undo?.()
      keep()
    }
    wake()
  }
  $('restart').onclick = again
  $('how').onclick = () => panel.hidden && showHow(false)
  const showSound = () => {
    $('sound').setAttribute('aria-pressed', String(sound.on))
    $('sound').querySelector('span')!.textContent = sound.on
      ? 'Sound on'
      : 'Sound off'
  }
  $('sound').onclick = () => {
    sound.on = !sound.on
    showSound()
    play('good')
  }
  showSound()

  // ---------- drawing ----------
  function size() {
    const r = canvas.getBoundingClientRect()
    const d = Math.min(3, devicePixelRatio || 1)
    canvas.width = Math.round(r.width * d)
    canvas.height = Math.round(r.height * d)
    wake()
  }
  let frame = 0
  function wake() {
    awake = performance.now() + 2500
    if (!frame) {
      clock = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }
  let spare = 0
  function tick(now: number) {
    frame = 0
    const dt = Math.min(0.05, (now - clock) / 1000)
    clock = now
    spare += dt
    while (spare >= STEP) {
      spare -= STEP
      if (state === 'paused') continue
      game.update?.(STEP)
    }
    if (state === 'ending' && (ending -= dt) <= 0 && after) {
      const show = after
      after = null
      show()
    }
    for (const b of bits) {
      b.t -= dt * 1.6
      b.vy += 420 * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
    }
    bits = bits.filter((b) => b.t > 0)
    if (now - kept > 1000) keep()
    const k = canvas.width / W
    g.setTransform(k, 0, 0, k, 0, 0)
    g.globalAlpha = 1
    g.fillStyle = T.bg
    g.fillRect(0, 0, W, H)
    g.save()
    game.draw(g)
    g.restore()
    for (const b of bits) {
      g.globalAlpha = Math.max(0, b.t)
      g.fillStyle = b.c
      g.beginPath()
      g.arc(b.x, b.y, 2 + b.t * 3, 0, Math.PI * 2)
      g.fill()
    }
    g.globalAlpha = 1
    if (cursor && state === 'play') {
      g.strokeStyle = T.ink
      g.lineWidth = 3
      g.setLineDash(holding ? [] : [5, 5])
      g.beginPath()
      g.arc(cursor.x, cursor.y, holding ? 14 : 18, 0, Math.PI * 2)
      g.stroke()
      g.setLineDash([])
    }
    if (
      !document.hidden &&
      ((live && state !== 'paused') ||
        state === 'ending' ||
        bits.length ||
        now < awake)
    )
      frame = requestAnimationFrame(tick)
  }
  document.addEventListener('visibilitychange', () =>
    document.hidden ? keep() : wake()
  )
  addEventListener('pagehide', keep)
  new ResizeObserver(size).observe(canvas)
  onTheme(() => {
    Object.assign(T, readTheme())
    paintHud()
    wake()
  })

  // ---------- touch and mouse ----------
  const at = (e: PointerEvent | MouseEvent): Pt => {
    const r = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - r.left) / r.width) * W,
      y: ((e.clientY - r.top) / r.height) * H,
    }
  }
  let finger = -1
  let swipe: { x: number; y: number; last: Dir | null } | null = null
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || finger >= 0 || state !== 'play') return
    finger = e.pointerId
    touched = true
    cursor = null
    holding = false
    canvas.setPointerCapture(e.pointerId)
    if (game.down) game.down(at(e))
    else swipe = { x: e.clientX, y: e.clientY, last: null }
    wake()
  })
  canvas.addEventListener('pointermove', (e) => {
    if (state !== 'play') return
    if (
      e.pointerId === finger ||
      (finger < 0 && game.hover && e.pointerType === 'mouse')
    ) {
      game.move?.(at(e))
      wake()
    }
    if (!swipe || e.pointerId !== finger) return
    const dx = e.clientX - swipe.x
    const dy = e.clientY - swipe.y
    const d: Dir =
      Math.abs(dx) > Math.abs(dy)
        ? dx > 0
          ? 'right'
          : 'left'
        : dy > 0
          ? 'down'
          : 'up'
    const need = swipe.last === d ? 38 : 20
    if (Math.max(Math.abs(dx), Math.abs(dy)) < need) return
    swipe.x = e.clientX
    swipe.y = e.clientY
    if (swipe.last === d && !game.repeatSwipe) return
    swipe.last = d
    game.dir?.(d)
  })
  const lift = (e: PointerEvent) => {
    if (e.pointerId !== finger) return
    finger = -1
    const s = swipe
    swipe = null
    if (state !== 'play') return
    if (s && !s.last && e.type === 'pointerup') game.tapped?.()
    game.up?.(at(e))
    keep()
    wake()
  }
  canvas.addEventListener('pointerup', lift)
  canvas.addEventListener('pointercancel', lift)
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault()
    if (state !== 'play') return
    // A long press on a phone also lands here, and the game handles that itself.
    if (finger < 0) {
      touched = true
      game.altTap?.(at(e))
      keep()
    }
    wake()
  })

  // ---------- keyboard ----------
  const held = new Set<Dir>()
  const hold = () =>
    game.hold?.(
      Number(held.has('right')) - Number(held.has('left')),
      Number(held.has('down')) - Number(held.has('up'))
    )
  function walk(d: Dir) {
    const all = game.spots!()
    if (!all.length) return
    if (!cursor) {
      cursor = all[0]
      return
    }
    const c = cursor
    const [dx, dy] = {
      up: [0, -1],
      down: [0, 1],
      left: [-1, 0],
      right: [1, 0],
    }[d]
    let best = Infinity
    for (const p of all) {
      const along = (p.x - c.x) * dx + (p.y - c.y) * dy
      const off = Math.abs((p.x - c.x) * dy) + Math.abs((p.y - c.y) * dx)
      if (along > 2 && along + off * 2.5 < best) {
        best = along + off * 2.5
        cursor = p
      }
    }
    if (holding) game.move?.(cursor)
  }
  addEventListener('keydown', (e) => {
    if (picker.open || state !== 'play' || e.ctrlKey || e.metaKey || e.altKey)
      return
    const onButton = (e.target as HTMLElement).closest?.('button, a')
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
    const d = KEYS[key]
    touched = true
    if (d) {
      e.preventDefault()
      wake()
      if (!held.has(d)) {
        held.add(d)
        hold()
      }
      if (game.dir)
        return e.repeat && !game.repeatSwipe && !game.noSwipe
          ? undefined
          : game.dir(d)
      if (game.spots) walk(d)
      return
    }
    if (key === ' ' || key === 'Enter') {
      if (onButton) return
      e.preventDefault()
      if (e.repeat) return
      wake()
      if (game.spots) {
        const spots = game.spots()
        if (!cursor) cursor = spots[0] ?? null
        else if (game.grab) {
          holding = !holding
          if (holding) game.down?.(cursor)
          else game.up?.(cursor)
        } else {
          game.down?.(cursor)
          game.up?.(cursor)
        }
      } else if (game.fire) game.fire()
      else game.tapped?.()
      return
    }
    if (/^[0-9]$/.test(key)) game.digit?.(Number(key))
    else if (key === 'Backspace' || key === 'Delete') game.digit?.(0)
    else if (key === 'x') game.alt?.()
    else if (key === 'z' || key === 'u') game.undo?.()
    else return
    wake()
  })
  addEventListener('keyup', (e) => {
    const d = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]
    if (d && held.delete(d)) hold()
  })
  addEventListener('blur', () => {
    held.clear()
    hold()
  })

  // A link such as /games/pour/#12 opens that level if you've got that far.
  const asked = Number(location.hash.slice(1))
  size()
  open(asked >= 1 && asked <= unlocked(save) ? asked : save.at)
  if (!save.seen) showHow(true)
  addEventListener('hashchange', () => {
    const n = Number(location.hash.slice(1))
    if (n >= 1 && n <= unlocked(save) && n !== level) open(n)
  })
}
