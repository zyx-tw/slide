// pair <deck> <checkpoint> <frame> <checkpoint> <frame>: how far two frames are apart.
import { diff, frameOf, open, shot } from "./lib.mjs"
const [deck, a, fa, b, fb] = process.argv.slice(2)
if (!fb) throw new Error("Usage: pair <deck> <checkpoint> <frame> <checkpoint> <frame>")
const s = await open({ deck })
try {
  const [i, j] = [s.index(a), s.index(b)]
  const [x, y] = [frameOf(s.deck.checkpoints[i], fa), frameOf(s.deck.checkpoints[j], fb)]
  console.log(JSON.stringify({ a: `${a} ${x}`, b: `${b} ${y}`, ...(await diff(s, await shot(s, i, x), await shot(s, j, y))) }))
} finally {
  await s.close()
}
