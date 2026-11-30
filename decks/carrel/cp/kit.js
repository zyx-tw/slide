// What every scene of the talk is built from. A scene is a pure function of the time since it
// started: nothing here keeps state between two frames.
export const clamp = (v) => Math.min(1, Math.max(0, v))
export const ease = (v) => 1 - (1 - v) ** 3
export const lerp = (a, b, v) => a + (b - a) * v
const SVG = "http://www.w3.org/2000/svg"

// The right half of a content page: x 1020 to 1780.
export const RX = 1020, RW = 760

export function scene(build) {
  const root = document.createElement("div")
  root.className = "scene"
  const svg = document.createElementNS(SVG, "svg")
  svg.setAttribute("viewBox", "0 0 1920 1080")
  root.append(svg)
  const reveals = [], effects = []
  let until = 0
  const draw = (markup, at) => {
    const g = document.createElementNS(SVG, "g")
    g.innerHTML = markup
    svg.append(g)
    return S.reveal(g, at, { dy: 0 })
  }
  const S = {
    root,
    el(cls, text, box, parent = root) {
      const el = document.createElement("div")
      el.className = cls
      if (text) el.textContent = text
      if (box) {
        const [x, y, w, h] = box
        el.style.left = `${x}px`
        el.style.top = `${y}px`
        if (w) el.style.width = `${w}px`
        if (h) el.style.height = `${h}px`
      }
      parent.append(el)
      return el
    },
    // Fade and rise in, starting `at` seconds into the scene.
    reveal(el, at, { dur = 0.4, dy = 24 } = {}) {
      reveals.push({ el, at, dur, dy })
      return el
    },
    fx: (fn) => effects.push(fn),
    // An effect that is not a reveal says when its entry ends.
    until: (t) => (until = Math.max(until, t)),
    title: (text) => S.reveal(S.el("h", text), 0.2),
    // Lines of text in the left half, one after another. They flow, so a long line may wrap.
    lines(texts, { x = 140, y = 320, w = 800, at = 0.4 } = {}) {
      const col = S.el("col", "", [x, y, w])
      texts.forEach((t, i) => S.reveal(S.el("p", t, null, col), at + i * 0.13))
    },
    box(x, y, w, h, label, sub, at, cls = "box") {
      const el = S.el(cls, "", [x, y, w, h])
      el.innerHTML = `<b style="top:${sub ? h / 2 - 42 : h / 2 - 20}px">${label}</b>` + (sub ? `<span style="top:${h / 2 + 2}px">${sub}</span>` : "")
      return S.reveal(el, at)
    },
    line(x1, y1, x2, y2, at, { arrow = true, dim = false } = {}) {
      const color = dim ? "var(--dim)" : "var(--foreground)"
      const a = Math.atan2(y2 - y1, x2 - x1)
      const head = arrow
        ? `<path d="M ${x2 - 16 * Math.cos(a - 0.5)} ${y2 - 16 * Math.sin(a - 0.5)} L ${x2} ${y2} L ${x2 - 16 * Math.cos(a + 0.5)} ${y2 - 16 * Math.sin(a + 0.5)}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`
        : ""
      return draw(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>${head}`, at)
    },
    // A tick and a cross, drawn, so they do not depend on a font.
    check: (x, y, at) => draw(`<path d="M ${x} ${y + 18} l 13 13 l 25 -28" fill="none" stroke="var(--foreground)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`, at),
    cross: (x, y, at) => draw(`<path d="M ${x - 15} ${y - 15} l 30 30 M ${x + 15} ${y - 15} l -30 30" fill="none" stroke="var(--foreground)" stroke-width="5" stroke-linecap="round"/>`, at),
    dot(r = 12) {
      const c = document.createElementNS(SVG, "circle")
      c.setAttribute("r", r)
      c.setAttribute("fill", "var(--foreground)")
      svg.append(c)
      return c
    },
    // A round mark above the boxes, where a dot of the drawing below would be covered.
    pt: (x, y, at, r = 16) => S.reveal(S.el("pt", "", [x - r, y - r, 2 * r, 2 * r]), at, { dy: 0 }),
    chip: (x, y, w, text, at) => S.reveal(S.el("chip", text, [x, y, w]), at),
    desk(x, y, scale, mine) {
      const el = S.el(mine ? "desk mine" : "desk", "", [x, y])
      for (const part of ["wall", "top", "lamp"]) S.el(part, "", null, el)
      el.style.scale = scale
      return el
    },
    // rows[0] is the head. cols are the x of every column, cls the class of every column's cells.
    table(rows, cols, { x = RX, y = 300, dy = 84, w = RW, at = 0.5, step = 0.09, cls = [] } = {}) {
      rows.forEach((row, i) => {
        const t = at + i * step, top = y + i * dy
        row.forEach((text, j) => text && S.reveal(S.el(i ? cls[j] || "cell" : "label", text, [x + cols[j], top + (i ? 0 : 6)]), t))
        S.reveal(S.el("rule", "", [x, top + dy - 20, w]), t, { dy: 0 })
      })
    },
    // Boxes from top to bottom with an arrow between two of them. `run` starts a dot beside them.
    flow(items, { x = 1180, w = 440, y = 300, h = 96, gap = 64, at = 0.5, step = 0.15, labels = [], run = 0 } = {}) {
      items.forEach(([a, b], i) => {
        const top = y + i * (h + gap), t = at + i * step
        S.box(x, top, w, h, a, b, t)
        if (i < items.length - 1) {
          S.line(x + w / 2, top + h + 8, x + w / 2, top + h + gap - 8, t + 0.1)
          if (labels[i]) S.reveal(S.el("label", labels[i], [x + w / 2 + 30, top + h + gap / 2 - 20]), t + 0.1)
        }
      })
      if (run) {
        const [y1, y2] = [y + h / 2, y + (items.length - 1) * (h + gap) + h / 2]
        S.line(x - 70, y1, x - 70, y2, at, { arrow: false, dim: true })
        runner(S, [[x - 70, y1], [x - 70, y2]], run)
      }
    },
    // Numbered steps, each a line and a quieter line under it.
    steps(items, { x = RX, y = 320, dy = 150, w = RW, at = 0.5, step = 0.13 } = {}) {
      items.forEach(([a, b], i) => {
        const top = y + i * dy, t = at + i * step
        S.reveal(S.el("num", `${i + 1}`, [x, top - 8]), t)
        S.reveal(S.el("cell", a, [x + 80, top]), t)
        if (b) S.reveal(S.el("label", b, [x + 80, top + 52]), t)
        S.reveal(S.el("rule", "", [x, top + dy - 34, w]), t, { dy: 0 })
      })
    },
    // A terminal: a panel with lines of code. A line is a string, or [string, class].
    term(lines, { x = RX, y = 310, w = RW, at = 0.5, step = 0.1 } = {}) {
      S.reveal(S.el("panel", "", [x, y, w, lines.length * 56 + 72]), at)
      lines.forEach((line, i) => {
        const [text, cls] = [line].flat()
        if (text) S.reveal(S.el(cls ? `mono ${cls}` : "mono", text, [x + 48, y + 40 + i * 56]), at + 0.15 + i * step, { dy: 0, dur: 0.2 })
      })
    },
  }
  build(S)
  return {
    root,
    render(t, phase) {
      for (const { el, at, dur, dy } of reveals) {
        const p = ease(clamp((t - at) / dur))
        el.style.opacity = p
        el.style.visibility = p > 0.001 ? "visible" : "hidden"
        // Whole pixels only: a layer moved by part of a pixel keeps the text it was first drawn with,
        // and the picture would then depend on where the scene came from.
        if (dy) el.style.translate = `0 ${Math.round((1 - p) * dy)}px`
      }
      for (const fn of effects) fn(t, phase)
    },
    // The entry, in frames at 60 a second: the last movement, a short rest, rounded up to 0.1 s.
    enter: () => Math.ceil((Math.max(until, ...reveals.map((r) => r.at + r.dur)) + 0.1) * 10 - 1e-6) * 6,
  }
}

// A dot that runs a path once a second, fading in and out at its ends.
export const runner = (S, points, at, count = 2) => {
  const dots = [...Array(count)].map(() => S.dot())
  const total = points.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0)
  const place = (u) => {
    let left = u * total
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (left <= len || i === points.length - 1) return [lerp(a[0], b[0], left / len), lerp(a[1], b[1], left / len)]
      left -= len
    }
  }
  S.until(at + 0.3)
  S.fx((t, phase) => {
    const on = ease(clamp((t - at) / 0.3))
    dots.forEach((dot, i) => {
      const u = (phase + i / count) % 1
      const [x, y] = place(u)
      dot.setAttribute("cx", x)
      dot.setAttribute("cy", y)
      dot.style.opacity = on * Math.sin(Math.PI * u)
    })
  })
}
// The lamp of your desk breathes while a scene holds.
export const breathe = (S, desk) => S.fx((t, phase) => (desk.lastChild.style.opacity = 1 - 0.7 * Math.sin(Math.PI * phase) ** 2))
