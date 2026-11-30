// The MCP tools: list, read, write, put, remove, render, strip, check.
// Over stdio: node tools/mcp.mjs. Over HTTP: app.mjs serves the same tools at /mcp.
// Decks live in DECKS/<deck>/. Nothing but protocol messages goes to stdout.
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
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

Work loop: list the decks, read the deck, write a checkpoint (the result is its check), look with render or strip, fix, repeat. render and strip accept frame numbers or the words hold, exit, loop, and hold+N.
A deck made elsewhere, as a tree of files, goes up with put: deck.json and every file it needs, in one or more calls. A deck is public at /<deck> as soon as its deck.json is written.`

// One browser for every call, started on the first call that needs it.
let browser
const shared = () => (browser ??= start().then((b) => {
  b.on("disconnected", () => (browser = undefined))
  return b
}, (e) => {
  browser = undefined
  throw e
}))
// Names the server answers itself, so a deck by that name could never play.
const RESERVED = new Set(["decks", "healthz", "mcp"])
const root = (deck) => {
  if (!/^[a-z0-9-]+$/.test(deck)) throw new InputError(`deck must be lowercase letters, digits and dashes, got "${deck}". Example: {"deck": "my-talk"}`)
  if (RESERVED.has(deck)) throw new InputError(`deck must not be a name the server uses, got "${deck}". Example: {"deck": "my-talk"}`)
  return path.join(DECKS, deck)
}
const load = (deck) => {
  const file = path.join(root(deck), "deck.json")
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { fps: 60, size: [1920, 1080], checkpoints: [] }
}
const session = async (deck, size = {}) => {
  root(deck)
  if (!fs.existsSync(path.join(DECKS, deck, "deck.json"))) throw new InputError(`deck must exist, got "${deck}". Call list to see the decks.`)
  return open({ browser: await shared(), deck, ...size })
}
// A path inside a deck: lowercase letters, digits, dots, dashes and underscores, in folders.
const inside = (deck, file) => {
  const dir = root(deck)
  const to = path.resolve(dir, file)
  if (!/^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(file) || file.split("/").some((p) => p.startsWith(".")) || !to.startsWith(dir + path.sep))
    throw new InputError(`path must be a relative path inside the deck, got "${file}". Example: {"path": "cp/shared.css"}`)
  // No link on the way, from the deck directory down: a link could lead out of the deck.
  for (let at = dir; ; ) {
    if (fs.existsSync(at) && fs.lstatSync(at).isSymbolicLink()) throw new InputError(`path must not pass through a link, got "${file}". Call read with {"deck": "${deck}"} to see the files.`)
    if (at === to) break
    at = path.join(at, path.relative(at, to).split(path.sep)[0])
  }
  return to
}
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

export function makeServer() {
const server = new McpServer({ name: "slide", version: "0.2.0" }, { instructions: INSTRUCTIONS })

server.registerTool("list", {
  description: "List every deck: its name, title and number of checkpoints.",
  inputSchema: {},
  annotations: { readOnlyHint: true },
}, safe(async () => text(
  fs.existsSync(DECKS)
    ? fs.readdirSync(DECKS).filter((n) => fs.existsSync(path.join(DECKS, n, "deck.json"))).map((n) => {
        // One broken deck does not hide the others.
        try {
          const d = load(n)
          return { deck: n, title: d.title || n, checkpoints: d.checkpoints.length }
        } catch (e) {
          return { deck: n, error: String(e.message).slice(0, 200) }
        }
      })
    : [],
)))

server.registerTool("read", {
  description: "Read a deck: its checkpoints in order and its files. With id, the source of one checkpoint. With path, one file of the deck.",
  inputSchema: { deck: z.string(), id: z.string().optional(), path: z.string().optional() },
  annotations: { readOnlyHint: true },
}, safe(async ({ deck, id, path: file }) => {
  if (file) {
    const at = inside(deck, file)
    if (!fs.existsSync(at) || !fs.statSync(at).isFile()) throw new InputError(`path must be a file of the deck, got "${file}". Call read with {"deck": "${deck}"} to see the files.`)
    return text(fs.readFileSync(at, "utf8"))
  }
  const d = load(deck)
  if (!id) {
    const dir = root(deck)
    const files = fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => fs.statSync(path.join(dir, f)).isFile()).sort() : []
    return text({ ...d, files })
  }
  if (!id) return text(d)
  const cp = d.checkpoints.find((c) => c.id === id)
  if (!cp) throw new InputError(`id must be a checkpoint of this deck, got "${id}". Use one of: ${d.checkpoints.map((c) => c.id).join(", ") || "(none yet, leave id out)"}`)
  return text({ ...cp, html: fs.readFileSync(inside(deck, String(cp.file).replace(/^\.\//, "")), "utf8") })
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
  // Every path is checked before the first write, the checkpoint and deck.json too.
  const extra = files.map((f) => [inside(deck, f.path), f.content])
  const page = inside(deck, `cp/${id}.html`), manifest = inside(deck, "deck.json")
  for (const [to, content] of [...extra, [page, html]]) {
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.writeFileSync(to, content)
  }
  const cp = { id, file: `cp/${id}.html`, enter, hold, ...(exits && { exits }), ...(reverse === false && { reverse }), ...(notes && { notes }) }
  const at = d.checkpoints.findIndex((c) => c.id === id)
  if (at >= 0) d.checkpoints[at] = cp
  else {
    const k = after ? d.checkpoints.findIndex((c) => c.id === after) : -1
    if (after && k < 0) throw new InputError(`after must be an existing checkpoint id, got "${after}". Use one of: ${d.checkpoints.map((c) => c.id).join(", ") || "(none yet, leave after out)"}`)
    d.checkpoints.splice(after ? k + 1 : d.checkpoints.length, 0, cp)
  }
  fs.writeFileSync(manifest, JSON.stringify(d, null, 2))
  const s = await session(deck)
  try {
    const out = await checkDeck(s, { only: s.index(id) })
    return text({ written: id, position: s.index(id) + 1, of: d.checkpoints.length, ok: out.ok, problems: out.problems })
  } finally {
    await s.close()
  }
}))

server.registerTool("put", {
  description: "Write files of a deck as they are: deck.json, checkpoints, scripts, styles, images. Use it to upload a deck made elsewhere. A file in base64 sets base64 true. Then call check.",
  inputSchema: {
    deck: z.string(),
    files: z.array(z.object({ path: z.string(), content: z.string(), base64: z.boolean().optional() })).min(1).max(200),
  },
}, safe(async ({ deck, files }) => {
  const dir = root(deck)
  const out = files.map((f) => {
    const body = f.base64 ? Buffer.from(f.content, "base64") : Buffer.from(f.content)
    if (f.path === "deck.json") {
      let d
      try {
        d = JSON.parse(body.toString("utf8"))
      } catch (e) {
        throw new InputError(`deck.json must be JSON, got an error: ${e.message}. Example: {"title": "Talk", "fps": 60, "size": [1920, 1080], "checkpoints": []}`)
      }
      if (!Array.isArray(d.checkpoints)) throw new InputError(`deck.json must have a checkpoints list. Example: {"title": "Talk", "fps": 60, "size": [1920, 1080], "checkpoints": []}`)
      for (const cp of d.checkpoints) inside(deck, String(cp?.file ?? "").replace(/^\.\//, ""))
    }
    const to = inside(deck, f.path)
    if (fs.existsSync(to) && !fs.lstatSync(to).isFile()) throw new InputError(`path must name a file, got "${f.path}", a folder of the deck. Example: {"path": "${f.path}/index.html"}`)
    return [to, body, f.path]
  })
  // Every file is checked before the first one is written. Each file is swapped in whole.
  for (const [to, body] of out) {
    fs.mkdirSync(path.dirname(to), { recursive: true })
    const tmp = path.join(path.dirname(to), `.put-${crypto.randomUUID()}`)
    try {
      fs.writeFileSync(tmp, body, { flag: "wx" })
      fs.renameSync(tmp, to)
    } finally {
      fs.rmSync(tmp, { force: true })
    }
  }
  return text({ deck, written: out.map(([, body, p]) => ({ path: p, bytes: body.length })), url: `/${deck}`, next: fs.existsSync(path.join(dir, "deck.json")) ? `check {"deck": "${deck}"}` : "put deck.json" })
}))

server.registerTool("remove", {
  description: "Remove one file of a deck, or the whole deck when path is left out. It cannot be undone.",
  inputSchema: { deck: z.string(), path: z.string().optional(), confirm: z.string().describe("The deck name again") },
  annotations: { destructiveHint: true },
}, safe(async ({ deck, path: file, confirm }) => {
  const dir = root(deck)
  if (confirm !== deck) throw new InputError(`confirm must repeat the deck name, got "${confirm}". Example: {"deck": "${deck}", "confirm": "${deck}"}`)
  if (!fs.existsSync(dir)) throw new InputError(`deck must exist, got "${deck}". Call list to see the decks.`)
  if (file !== undefined) {
    const at = inside(deck, file)
    if (!fs.existsSync(at) || !fs.lstatSync(at).isFile()) throw new InputError(`path must be a file of the deck, got "${file}". Call read with {"deck": "${deck}"} to see the files.`)
    fs.rmSync(at)
    return text({ deck, removed: file })
  }
  fs.rmSync(dir, { recursive: true })
  return text({ deck, removed: "the whole deck" })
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

return server
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await makeServer().connect(new StdioServerTransport())
