// Shared by render, strip, pair, check, accept and the MCP server.
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium, webkit } from "playwright"
import { serve } from "../server.mjs"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
// Where decks live. SLIDE_DECKS moves them out of the checkout.
export const DECKS = path.resolve(process.env.SLIDE_DECKS || path.join(repo, "decks"))
// Decks that exist only to make the checks fail.
export const FIXTURES = path.join(repo, "test")
// An error the caller can fix: the message names the field, the value it got and a valid one.
export class InputError extends Error {}
export const W = 1920
export const H = 1080

// One browser, one slide page. query "manual" stops the clock: only seek and step move frames.
// SLIDE_ENGINE=webkit and SLIDE_DPR=2 repeat a run on another engine or pixel density.
export async function open({ query = "manual", width = W, height = H, deck = "demo", browser: shared } = {}) {
  const site = await serve({ decks: [DECKS, FIXTURES] })
  let browser, context, page, pad, deckData
  const logs = []
  try {
    browser = shared || (await start())
    context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: Number(process.env.SLIDE_DPR || 1) })
    page = await context.newPage()
    page.on("console", (m) => m.type() === "error" && logs.push(m.text()))
    page.on("pageerror", (e) => logs.push(String(e)))
    await page.goto(`${site.url}/${deck}?${query}`)
    await page.waitForFunction(() => window.slide?.loaded, null, { timeout: 60000 })
    pad = await context.newPage()
    deckData = await page.evaluate(() => slide.deck)
  } catch (e) {
    // A session that did not open leaves nothing behind.
    await (shared ? context?.close() : browser?.close())?.catch(() => {})
    site.close()
    throw e
  }
  return {
    page, pad, logs, deck: deckData,
    index: (id) => {
      const i = /^\d+$/.test(id) ? Number(id) - 1 : deckData.checkpoints.findIndex((c) => c.id === id)
      if (!deckData.checkpoints[i]) throw new InputError(`id must be a checkpoint of this deck, got "${id}". Use one of: ${deckData.checkpoints.map((c) => c.id).join(", ")}`)
      return i
    },
    close: async () => {
      await (shared ? context.close() : browser.close())
      site.close()
    },
  }
}

// Software WebGL gives the same pixels on every machine. SLIDE_CHROME names another Chromium binary.
export async function start() {
  if (process.env.SLIDE_ENGINE === "webkit") return webkit.launch()
  return chromium.launch({ executablePath: process.env.SLIDE_CHROME || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] })
}

// "hold" is the first hold frame. "exit" is the first exit frame. "hold+30" adds frames.
export function frameOf(cp, spec = "hold") {
  const [name, plus] = String(spec).split("+")
  const add = Number(plus || 0)
  if (/^\d+$/.test(name)) return Number(name) + add
  if (name === "hold") return cp.enter + add
  if (name === "exit") return cp.enter + (cp.exits ?? [0])[0] + add
  if (name === "loop") return cp.enter + cp.hold + add
  throw new InputError(`frame must be a number, hold, exit, loop or hold+N, got "${spec}". Example: {"frame": "hold+10"}`)
}

export async function shot(s, i, frame) {
  await s.page.evaluate(([i, f]) => slide.seek(i, f), [i, frame])
  return s.page.screenshot({ type: "png" })
}

// Pixels whose strongest channel differs by more than 16, out of all pixels.
export async function diff(s, a, b) {
  return s.pad.evaluate(async ([a, b]) => {
    const px = async (b64) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob())
      const c = new OffscreenCanvas(img.width, img.height)
      const x = c.getContext("2d")
      x.drawImage(img, 0, 0)
      wide = img.width
      return x.getImageData(0, 0, img.width, img.height).data
    }
    let wide = 1920
    const [p, q] = [await px(a), await px(b)]
    let bad = 0, worst = 0
    const box = [1e9, 1e9, -1, -1]
    for (let i = 0; i < p.length; i += 4) {
      const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2]))
      if (d > worst) worst = d
      if (d <= 16) continue
      bad++
      const x = (i / 4) % wide, y = Math.floor(i / 4 / wide)
      if (x < box[0]) box[0] = x
      if (y < box[1]) box[1] = y
      if (x > box[2]) box[2] = x
      if (y > box[3]) box[3] = y
    }
    return { pixels: bad, share: bad / (p.length / 4), worst, box: bad ? box : null }
  }, [a.toString("base64"), b.toString("base64")])
}

// A seam holds when under 0.02 % of the pixels differ.
export const SEAM_LIMIT = 0.0002

// Equal steps of one stretch in one image. The session must be 480 x 270.
export async function stripImage(s, i, from, to, count = 8, type = "png") {
  const cp = s.deck.checkpoints[i]
  const frames = Array.from({ length: count }, (_, k) => Math.round(from + ((to - from) * k) / Math.max(1, count - 1)))
  // One mount, frames in order: the same path a viewer sees.
  await s.page.evaluate(([i, f]) => slide.seek(i, f), [i, frames[0]])
  const cells = []
  for (const f of frames) {
    await s.page.evaluate((f) => { while (slide.state().frame < f) slide.step() }, f)
    cells.push({ f, png: (await s.page.screenshot({ type: "png" })).toString("base64") })
  }
  const cols = Math.min(4, count)
  await s.pad.setViewportSize({ width: cols * 488 + 8, height: Math.ceil(count / cols) * 306 + 8 })
  await s.pad.setContent(`<body style="margin:8px 0 0 8px;background:#262626;font:16px monospace;color:#fafafa;display:grid;grid-template-columns:repeat(${cols},488px)">${cells
    .map((c) => `<div style="height:306px"><img width="480" height="270" src="data:image/png;base64,${c.png}"><div>${cp.id} ${c.f}${c.f >= cp.enter ? " hold" : ""}</div></div>`)
    .join("")}</body>`)
  return { frames, image: await s.pad.screenshot(type === "png" ? { type } : { type, quality: 80 }) }
}
