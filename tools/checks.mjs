// The checks behind `check` and the MCP `write` and `check` tools.
// Every problem is one sentence with the cause and the fix.
import { H, SEAM_LIMIT, W, diff, shot } from "./lib.mjs"

const same = (d) => d.share <= SEAM_LIMIT
const lum = ([r, g, b]) => {
  const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
// The most common colour inside a text box is its background.
const background = (s, png) =>
  s.pad.evaluate(async (b64) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob())
    const c = new OffscreenCanvas(img.width, img.height)
    const x = c.getContext("2d")
    x.drawImage(img, 0, 0)
    const d = x.getImageData(0, 0, img.width, img.height).data
    const count = new Map()
    for (let i = 0; i < d.length; i += 4) {
      const k = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3)
      count.set(k, (count.get(k) || 0) + 1)
    }
    const k = [...count].sort((a, b) => b[1] - a[1])[0][0]
    return [((k >> 10) & 31) << 3, ((k >> 5) & 31) << 3, (k & 31) << 3]
  }, png.toString("base64"))

export async function checkDeck(s, { only } = {}) {
  const cps = s.deck.checkpoints
  const problems = []
  const report = []
  const want = (i) => only === undefined || i === only
  for (const [i, cp] of cps.entries()) {
    if (!want(i) && !want(i + 1)) continue
    const row = { checkpoint: cp.id }
    const before = s.logs.length
    if (want(i)) {
      // Loop seam: the hold must come back to its first frame.
      const hold = await shot(s, i, cp.enter)
      row.loop = await diff(s, hold, await shot(s, i, cp.enter + cp.hold))
      if (!same(row.loop))
        problems.push(`${cp.id}: hold frame ${cp.enter} and frame ${cp.enter + cp.hold} differ in ${row.loop.pixels} pixels inside box ${row.loop.box}. Make the hold repeat every ${cp.hold} frames, or change "hold" in deck.json.`)

      // Reverse: frames reached by running backward must equal frames reached forward.
      if (cp.reverse !== false) {
        row.reverse = []
        for (const k of [Math.round(cp.enter * 0.66), Math.round(cp.enter * 0.33), 0]) {
          const forward = await shot(s, i, k)
          await s.page.evaluate(([i, f]) => slide.seek(i, f), [i, cp.enter + 7])
          await s.page.evaluate((k) => { while (slide.state().frame > k) slide.back() }, k)
          const d = await diff(s, forward, await s.page.screenshot({ type: "png" }))
          row.reverse.push({ frame: k, ...d })
          if (!same(d)) {
            problems.push(`${cp.id}: frame ${k} reached backward differs from frame ${k} reached forward in ${d.pixels} pixels inside box ${d.box}. Make the picture a function of time, or set "reverse": false in deck.json so "previous" cuts.`)
            break
          }
        }
      }

      // Layout and contrast on the first hold frame.
      await s.page.evaluate(([i, f]) => slide.seek(i, f), [i, cp.enter])
      const texts = await s.page.evaluate(([W, H]) => {
        const doc = slide.doc()
        const win = doc.defaultView
        const found = []
        for (const el of doc.body.querySelectorAll("*")) {
          if (/^(SCRIPT|STYLE)$/.test(el.tagName)) continue
          const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join("")
          if (!text) continue
          let seen = 1
          for (let p = el; p && p.nodeType === 1; p = p.parentElement) seen *= Number(win.getComputedStyle(p).opacity)
          if (seen < 0.05) continue
          const r = el.getBoundingClientRect()
          const cs = win.getComputedStyle(el)
          const color = cs.color.match(/[\d.]+/g).map(Number)
          found.push({ text: text.slice(0, 20), size: parseFloat(cs.fontSize), color, alpha: (color[3] ?? 1) * seen, box: [r.left, r.top, r.right, r.bottom].map(Math.round), out: r.left < 0 || r.top < 0 || r.right > W || r.bottom > H })
        }
        return found
      }, [W, H])
      row.layout = []
      for (const t of texts) {
        if (t.out) row.layout.push(`"${t.text}" leaves the ${W}x${H} canvas (box ${t.box}). Move or shrink it.`)
        if (t.size < 24) row.layout.push(`"${t.text}" is ${t.size} px. Use 24 px or more.`)
        const [x0, y0, x1, y1] = [Math.max(0, t.box[0]), Math.max(0, t.box[1]), Math.min(W, t.box[2]), Math.min(H, t.box[3])]
        if (x1 - x0 < 2 || y1 - y0 < 2) continue
        const bg = await background(s, await s.page.screenshot({ type: "png", clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } }))
        const ink = t.color.slice(0, 3).map((v, k) => v * t.alpha + bg[k] * (1 - t.alpha))
        const got = ratio(ink, bg)
        const need = t.size >= 32 ? 3 : 4.5
        if (got < need) row.layout.push(`"${t.text}" has contrast ${got.toFixed(1)} against its background. Reach ${need} or more: change the text colour or what is behind it.`)
      }
      for (const p of row.layout) problems.push(`${cp.id}: ${p}`)
    }

    // Checkpoint seam: each exit frame must match frame 0 of the next checkpoint.
    if (cps[i + 1]) {
      row.seams = []
      const first = await shot(s, i + 1, 0)
      for (const x of cp.exits ?? [0]) {
        const d = await diff(s, await shot(s, i, cp.enter + x), first)
        row.seams.push({ exit: cp.enter + x, to: cps[i + 1].id, ...d })
        if (!same(d))
          problems.push(`${cp.id} -> ${cps[i + 1].id}: exit frame ${cp.enter + x} and frame 0 of ${cps[i + 1].id} differ in ${d.pixels} pixels inside box ${d.box}. Start ${cps[i + 1].id} from the same picture. Compare: render ${cp.id} ${cp.enter + x} and render ${cps[i + 1].id} 0.`)
      }
    }

    row.errors = s.logs.slice(before)
    for (const e of new Set(row.errors)) problems.push(`${cp.id}: console error: ${e}`)
    report.push(row)
  }
  return { ok: problems.length === 0, problems, report }
}
