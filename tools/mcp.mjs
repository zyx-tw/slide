// MCP server over stdio: read, write, render, strip, check.
// Run: node tools/mcp.mjs. Decks live in decks/<deck>/. Nothing but protocol messages goes to stdout.
import fs from "node:fs"
import path from "node:path"
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"
import { checkDeck } from "./checks.mjs"
import { DECKS, InputError, frameOf, open, shot, start, stripImage } from "./lib.mjs"

const INSTRUCTIONS = `Slide plays a deck like a film with stops. You write the content; the framework owns time and paging.

A deck is a list of checkpoints. A checkpoint is one HTML file on a fixed 1920x1080 canvas. Use anything the web offers: CSS, SVG, canvas, WebGL, any library.
Each checkpoint has two parts, counted in frames at 60 per second:
- entry: frames 0 to enter. Plays once.
- hold: the next "hold" frames, looping until the presenter presses next. A still picture is a hold of 1.

Rules the framework enforces. check reports each break with its cause and fix:
1. Time comes from the framework. performance.now, Date.now, requestAnimationFrame, timers, CSS animations and GSAP (as window.gsap) all follow the frame clock. Write animation as usual. Time since load in seconds = frame / 60.
2. Seam: frame 0 of a checkpoint must be the same picture as the exit frame of the one before it. The exit frame is enter + exits[0], by default the first hold frame. Start each file from the previous end picture, then move on.
3. Loop: hold frame enter + hold must equal frame enter.
4. Reverse: "previous" runs the entry backward. This works when the picture is a function of time. If yours keeps state, set reverse to false and previous will cut.
5. Text stays inside the canvas, is 24 px or larger, and has enough contrast.

Shared files: /theme.css (the house colours as CSS variables: --background, --foreground, --muted, --muted-foreground, --border, --dim; soft white paper and warm ink, use them unless the user asks for another look), /vendor/three.min.js (ES module) and /vendor/gsap.min.js (classic script) from a checkpoint file. If content loads something async, set window.slideReady to a promise; frame 0 waits for it.

A talk, unless the user asks for something else: a cover, an outline, sections that go from the overview to the details, a recap and an ending. A content page is about half text and half picture, shows its section and page number, and uses complete sentences. Do not make a deck of a few slogans.

Work loop: list the decks, read the deck, write a checkpoint (the result is its check), look with render or strip, fix, repeat. render and strip accept frame numbers or the words hold, exit, loop, and hold+N.`

const browser = await start()
const root = (deck) => {
  if (!/^[a-z0-9-]+$/.test(deck)) throw new InputError(`deck must be lowercase letters, digits and dashes, got "${deck}". Example: {"deck": "my-talk"}`)
  return path.join(DECKS, deck)
}
const load = (deck) => {
  const file = path.join(root(deck), "deck.json")
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { fps: 60, size: [1920, 1080], checkpoints: [] }
}
const session = (deck, size = {}) => open({ browser, deck, ...size })
const text = (v) => ({ content: [{ type: "text", text: typeof v === "string" ? v : JSON.stringify(v, null, 1) }] })
const picture = (buf, mimeType, note) => ({ content: [{ type: "text", text: JSON.stringify(note) }, { type: "image", data: buf.toString("base64"), mimeType }] })
const safe = (fn) => async (args) => {
  try {
    return await fn(args)
  } catch (e) {
    // Only an InputError is the caller's to fix. Anything else is a fault of the tool, and says so.
    const message = e instanceof InputError
      ? e.message
      : `The tool failed, not your input (${String(e?.message || e).slice(0, 300)}). Call it again with the same arguments. If it fails again, call check with {"deck": "${args?.deck ?? "demo"}"} to see the state of the deck.`
    return { isError: true, content: [{ type: "text", text: message }] }
  }
}

const server = new McpServer({ name: "slide", version: "0.1.0" }, { instructions: INSTRUCTIONS })

server.registerTool("list", {
  description: "List every deck: its name, title and number of checkpoints.",
  inputSchema: {},
  annotations: { readOnlyHint: true },
}, safe(async () => text(
  fs.existsSync(DECKS)
    ? fs.readdirSync(DECKS).filter((n) => fs.existsSync(path.join(DECKS, n, "deck.json"))).map((n) => {
        const d = load(n)
        return { deck: n, title: d.title || n, checkpoints: d.checkpoints.length }
      })
    : [],
)))

server.registerTool("read", {
  description: "Read a deck: its checkpoints in order, and the source of one checkpoint when id is given.",
  inputSchema: { deck: z.string(), id: z.string().optional() },
  annotations: { readOnlyHint: true },
}, safe(async ({ deck, id }) => {
  const d = load(deck)
  if (!id) return text(d)
  const cp = d.checkpoints.find((c) => c.id === id)
  if (!cp) throw new InputError(`id must be a checkpoint of this deck, got "${id}". Use one of: ${d.checkpoints.map((c) => c.id).join(", ") || "(none yet, leave id out)"}`)
  return text({ ...cp, html: fs.readFileSync(path.join(root(deck), cp.file), "utf8") })
}))

server.registerTool("write", {
  description: "Create or replace one checkpoint, then check it and its two seams. The result lists every problem with its fix. A new id is added after `after`, or at the end.",
  inputSchema: {
    deck: z.string(),
    id: z.string().regex(/^[a-z0-9-]+$/),
    html: z.string().describe("The whole HTML file of the checkpoint"),
    enter: z.number().int().min(0).describe("Entry length in frames"),
    hold: z.number().int().min(1).max(120).describe("Hold loop length in frames, 120 at most"),
    exits: z.array(z.number().int().min(0)).optional().describe("Hold frames where next may leave. Default [0]"),
    notes: z.string().optional().describe("Speaker notes"),
    reverse: z.boolean().optional().describe("false when the entry cannot run backward"),
    after: z.string().optional(),
    files: z.array(z.object({ path: z.string(), content: z.string() })).optional().describe("Extra text files beside the checkpoint, e.g. cp/shared.css"),
  },
}, safe(async ({ deck, id, html, enter, hold, exits, notes, reverse, after, files = [] }) => {
  const dir = root(deck)
  const d = load(deck)
  if (exits?.some((x) => x >= hold)) throw new InputError(`exits must each be below hold (${hold}), got [${exits.join(", ")}]. Example: {"exits": [0]}`)
  fs.mkdirSync(path.join(dir, "cp"), { recursive: true })
  for (const f of files) {
    const to = path.resolve(dir, f.path)
    if (!to.startsWith(dir + path.sep)) throw new InputError(`files[].path must stay inside the deck, got "${f.path}". Example: {"path": "cp/shared.css"}`)
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.writeFileSync(to, f.content)
  }
  fs.writeFileSync(path.join(dir, "cp", `${id}.html`), html)
  const cp = { id, file: `cp/${id}.html`, enter, hold, ...(exits && { exits }), ...(reverse === false && { reverse }), ...(notes && { notes }) }
  const at = d.checkpoints.findIndex((c) => c.id === id)
  if (at >= 0) d.checkpoints[at] = cp
  else {
    const k = after ? d.checkpoints.findIndex((c) => c.id === after) : -1
    if (after && k < 0) throw new InputError(`after must be an existing checkpoint id, got "${after}". Use one of: ${d.checkpoints.map((c) => c.id).join(", ") || "(none yet, leave after out)"}`)
    d.checkpoints.splice(after ? k + 1 : d.checkpoints.length, 0, cp)
  }
  fs.writeFileSync(path.join(dir, "deck.json"), JSON.stringify(d, null, 2))
  const s = await session(deck)
  try {
    const out = await checkDeck(s, { only: s.index(id) })
    return text({ written: id, position: s.index(id) + 1, of: d.checkpoints.length, ok: out.ok, problems: out.problems })
  } finally {
    await s.close()
  }
}))

server.registerTool("render", {
  description: "One frame of one checkpoint as an image. The same call always returns the same picture.",
  inputSchema: { deck: z.string(), id: z.string(), frame: z.string().default("hold").describe("A number, hold, exit, loop, or hold+N"), full: z.boolean().optional().describe("true for 1920x1080 PNG instead of 960x540 JPEG") },
  annotations: { readOnlyHint: true },
}, safe(async ({ deck, id, frame, full }) => {
  const s = await session(deck, full ? {} : { width: 960, height: 540 })
  try {
    const i = s.index(id)
    const f = frameOf(s.deck.checkpoints[i], frame)
    await s.page.evaluate(([i, f]) => slide.seek(i, f), [i, f])
    const buf = await s.page.screenshot(full ? { type: "png" } : { type: "jpeg", quality: 85 })
    return picture(buf, full ? "image/png" : "image/jpeg", { checkpoint: id, frame: f, errors: s.logs })
  } finally {
    await s.close()
  }
}))

server.registerTool("strip", {
  description: "A stretch of one checkpoint as a row of frames in one image. Use it to see motion: an entry, or a hold loop.",
  inputSchema: { deck: z.string(), id: z.string(), from: z.string().default("0"), to: z.string().default("hold"), count: z.number().int().min(2).max(12).default(8) },
  annotations: { readOnlyHint: true },
}, safe(async ({ deck, id, from, to, count }) => {
  const s = await session(deck, { width: 480, height: 270 })
  try {
    const i = s.index(id)
    const cp = s.deck.checkpoints[i]
    const { frames, image } = await stripImage(s, i, frameOf(cp, from), frameOf(cp, to), count, "jpeg")
    return picture(image, "image/jpeg", { checkpoint: id, frames, errors: s.logs })
  } finally {
    await s.close()
  }
}))

server.registerTool("check", {
  description: "Check the whole deck, or one checkpoint and its seams: console errors, seams, loop, reverse, text outside the canvas, small text, contrast.",
  inputSchema: { deck: z.string(), id: z.string().optional() },
  annotations: { readOnlyHint: true },
}, safe(async ({ deck, id }) => {
  const s = await session(deck)
  try {
    const out = await checkDeck(s, id ? { only: s.index(id) } : {})
    return text({ ok: out.ok, problems: out.problems, report: out.report })
  } finally {
    await s.close()
  }
}))

await server.connect(new StdioServerTransport())
