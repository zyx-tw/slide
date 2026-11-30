// Time takeover. The player injects this file first into every checkpoint.
// After tick(0) the checkpoint sees only the frame clock: time = frame / 60 s.
(() => {
  const FPS = 60
  const EPOCH = 1767225600000
  let frame = 0
  let started = false
  const now = () => (frame * 1000) / FPS
  const errors = []

  // Random numbers repeat on every mount.
  let seed = 0x2f6e2b1
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  const RealDate = Date
  window.Date = class extends RealDate {
    constructor(...a) {
      if (a.length) super(...a)
      else super(EPOCH + now())
    }
    static now() {
      return EPOCH + now()
    }
  }
  performance.now = now

  let seq = 0
  let raf = new Map()
  window.requestAnimationFrame = (cb) => (raf.set(++seq, cb), seq)
  window.cancelAnimationFrame = (id) => raf.delete(id)

  // Timers run on the real clock while the page loads, on the frame clock after.
  const real = { set: window.setTimeout.bind(window), clear: window.clearTimeout.bind(window) }
  const realEvery = { set: window.setInterval.bind(window), clear: window.clearInterval.bind(window) }
  const timers = new Map()
  const add = (cb, ms, args, every) => {
    timers.set(++seq, { cb, at: now() + Math.max(0, +ms || 0), args, every })
    return seq
  }
  window.setTimeout = (cb, ms, ...a) => (started ? add(cb, ms, a, 0) : real.set(cb, ms, ...a))
  window.setInterval = (cb, ms, ...a) =>
    started ? add(cb, ms, a, Math.max(1000 / FPS, +ms || 0)) : realEvery.set(cb, ms, ...a)
  window.clearTimeout = window.clearInterval = (id) => {
    if (!timers.delete(id)) real.clear(id)
  }

  const guard = (fn, ...a) => {
    try {
      fn(...a)
    } catch (e) {
      errors.push(String(e?.stack || e))
      reportError(e)
    }
  }

  // CSS animations, transitions and Web Animations: paused, then placed by the frame clock.
  const born = new Map()
  const placeAnimations = () => {
    for (const a of document.getAnimations()) if (!born.has(a)) born.set(a, now())
    for (const [a, t0] of born) {
      if (a.playState === "idle") {
        born.delete(a)
        continue
      }
      try {
        if (a.playState !== "paused") a.pause()
        a.currentTime = now() - t0
      } catch {}
    }
  }

  // GSAP: its own ticker is replaced by the frame clock, so frame 0 is drawn and time can run backward.
  let gsapOwned = null
  const driveGsap = () => {
    const g = window.gsap
    if (!g?.updateRoot) return
    if (gsapOwned !== g) {
      g.ticker.remove(g.updateRoot)
      g.globalTimeline.autoRemoveChildren = false
      gsapOwned = g
    }
    g.updateRoot(now() / 1000)
  }

  // tick(f) may go up or down. Going down only works for content that is a function of time.
  const tick = (f) => {
    started = true
    frame = f
    for (const [id, t] of [...timers]) {
      if (t.at > now()) continue
      if (t.every) t.at += t.every
      else timers.delete(id)
      guard(t.cb, ...t.args)
    }
    const queue = raf
    raf = new Map()
    guard(driveGsap)
    for (const cb of queue.values()) guard(cb, now())
    placeAnimations()
  }

  // Frame 0 waits for the page, every font the page uses, and window.slideReady.
  const ready = async () => {
    if (document.readyState !== "complete") await new Promise((r) => addEventListener("load", r, { once: true }))
    const text = document.body.textContent || ""
    const fonts = new Set()
    for (const el of document.body.querySelectorAll("*")) {
      const cs = getComputedStyle(el)
      fonts.add(`${cs.fontStyle} ${cs.fontWeight} 16px ${cs.fontFamily}`)
    }
    await Promise.all([...fonts].map((f) => document.fonts.load(f, text).catch(() => {})))
    await document.fonts.ready
    if (window.slideReady) await window.slideReady
    guard(driveGsap)
  }

  addEventListener("error", (e) => errors.push(String(e.message)))
  addEventListener("unhandledrejection", (e) => errors.push(String(e.reason?.stack || e.reason)))
  // Keys pressed inside a checkpoint still reach the player.
  addEventListener("keydown", (e) => {
    if (e.defaultPrevented || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return
    parent.slide?.key?.(e.key)
  })

  addEventListener("pointermove", () => parent.slide?.wake?.())

  window.__slide = {
    tick,
    ready,
    errors,
    get frame() {
      return frame
    },
  }
})()
