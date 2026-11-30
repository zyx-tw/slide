// gen: writes deck.json and cp/<id>.html from cp/talk.js. `gen --check` writes nothing and
// exits 1 when a file on disk differs, so the list and the files cannot drift apart.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

// The scenes only need a page to draw on. Here they draw on nothing: every call is swallowed,
// and what stays is the timing they asked for.
const nothing = new Proxy(function () {}, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => "" : key === "then" ? undefined : nothing),
  set: () => true,
  apply: () => nothing,
  construct: () => nothing,
})
globalThis.document = nothing

const here = path.dirname(fileURLToPath(import.meta.url))
const { scene } = await import("./cp/kit.js")
const { TALK, TITLE } = await import("./cp/talk.js")

const page = (id) => `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="scene.css">
</head>
<body>
<script type="module">
  // Scene "${id}" of the talk in talk.js.
  import { play } from "./scene.js"
  play("${id}")
</script>
</body>
</html>
`
const files = new Map(TALK.map((s) => [`cp/${s.id}.html`, page(s.id)]))
files.set(
  "deck.json",
  JSON.stringify(
    {
      title: TITLE,
      fps: 60,
      size: [1920, 1080],
      checkpoints: TALK.map((s) => ({ id: s.id, file: `cp/${s.id}.html`, enter: scene(s.build).enter(), hold: s.loop ? 60 : 1, exits: [0], notes: s.notes.join("\n") })),
    },
    null,
    2,
  ) + "\n",
)
const stale = fs.readdirSync(path.join(here, "cp")).filter((f) => f.endsWith(".html") && !files.has(`cp/${f}`)).map((f) => `cp/${f}`)
const changed = [...files].filter(([name, text]) => !fs.existsSync(path.join(here, name)) || fs.readFileSync(path.join(here, name), "utf8") !== text).map(([name]) => name)

if (process.argv.includes("--check")) {
  const ok = !stale.length && !changed.length
  console.log(JSON.stringify({ ok, scenes: TALK.length, changed, stale, fix: ok ? undefined : "Run `node decks/carrel/gen.mjs` and commit the result." }))
  process.exit(ok ? 0 : 1)
}
for (const name of stale) fs.rmSync(path.join(here, name))
for (const name of changed) fs.writeFileSync(path.join(here, name), files.get(name))
console.log(JSON.stringify({ ok: true, scenes: TALK.length, changed, stale }))
