// render <deck> <checkpoint> [frame] [out.png]: one frame as a PNG.
import fs from "node:fs"
import { frameOf, open, shot } from "./lib.mjs"

const [deck, id, spec = "hold", out = "render.png"] = process.argv.slice(2)
if (!id) throw new Error("Usage: render <deck> <checkpoint> [frame|hold|exit|hold+N] [out.png]")
const s = await open({ deck })
try {
  const i = s.index(id)
  const frame = frameOf(s.deck.checkpoints[i], spec)
  fs.writeFileSync(out, await shot(s, i, frame))
  console.log(JSON.stringify({ checkpoint: s.deck.checkpoints[i].id, frame, out, errors: s.logs }))
} finally {
  await s.close()
}
