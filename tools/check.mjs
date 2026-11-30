// check [deck ...]: errors, seams, loop, reverse, layout and contrast for every checkpoint.
// With no name it checks every deck in decks/. Exit code 1 when a problem is found.
import fs from "node:fs"
import { checkDeck } from "./checks.mjs"
import { DECKS, open, start } from "./lib.mjs"

const names = process.argv.slice(2)
const decks = names.length ? names : fs.readdirSync(DECKS).filter((n) => fs.existsSync(`${DECKS}/${n}/deck.json`))
const browser = await start()
const out = {}
try {
  for (const deck of decks) {
    const s = await open({ browser, deck })
    try {
      out[deck] = await checkDeck(s)
    } finally {
      await s.close()
    }
  }
} finally {
  await browser.close()
}
console.log(JSON.stringify(out, null, 1))
process.exit(Object.values(out).every((d) => d.ok) ? 0 : 1)
