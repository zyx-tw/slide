// strip <deck> <checkpoint> [from] [to] [out.png] [count]: equal steps of one stretch, in one image.
import fs from "node:fs"
import { frameOf, open, stripImage } from "./lib.mjs"

const [deck, id, a = "0", b = "hold", out = "strip.png", n = "8"] = process.argv.slice(2)
if (!id) throw new Error("Usage: strip <deck> <checkpoint> [from] [to] [out.png] [count]")
const s = await open({ deck, width: 480, height: 270 })
try {
  const i = s.index(id)
  const cp = s.deck.checkpoints[i]
  const { frames, image } = await stripImage(s, i, frameOf(cp, a), frameOf(cp, b), Number(n))
  fs.writeFileSync(out, image)
  console.log(JSON.stringify({ checkpoint: cp.id, frames, out, errors: s.logs }))
} finally {
  await s.close()
}
