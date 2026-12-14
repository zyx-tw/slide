// accept: the acceptance matrix. Each row prints pass or fail with the numbers behind it.
import { execFileSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { diff, open, shot } from "./lib.mjs"

const here = path.dirname(fileURLToPath(import.meta.url))
const rows = []
const row = (name, pass, detail) => {
  rows.push({ name, pass, detail })
  console.log(`${pass ? "pass" : "FAIL"}  ${name}  ${JSON.stringify(detail)}`)
}
const state = (s) => s.page.evaluate(() => slide.state())
const steps = (s, n) => s.page.evaluate((n) => { for (let k = 0; k < n; k++) slide.step() }, n)
const waitNext = (s) => s.page.waitForFunction(() => slide.nextReady(), null, { timeout: 60000 })

const s = await open()
const cps = s.deck.checkpoints
try {
  // 1. Determinism: the same frame twice, a fresh mount each time.
  for (const [i, cp] of cps.entries()) {
    for (const f of [0, Math.round(cp.enter / 2), cp.enter, cp.enter + 37]) {
      const d = await diff(s, await shot(s, i, f), await shot(s, i, f))
      row(`determinism ${cp.id} ${f}`, d.worst === 0, d)
    }
  }

  // 2. Keys, read from the player state.
  await s.page.evaluate(([f]) => slide.seek(0, f), [cps[0].enter + 37])
  await waitNext(s)
  await s.page.evaluate(() => slide.next())
  let st = await state(s)
  row("next in hold waits", st.cp === 0 && st.pending && st.countdown === cps[0].hold - 37, st)
  await steps(s, cps[0].hold - 37 - 1)
  st = await state(s)
  row("still waiting 1 frame before the exit", st.cp === 0 && st.pending && st.countdown === 1, st)
  await steps(s, 1)
  st = await state(s)
  const swap = await s.page.evaluate(() => slide.lastSwap())
  row("leaves on the exit frame", st.cp === 1 && st.frame === 0 && !st.pending && (swap.frame - cps[0].enter) % cps[0].hold === 0, { ...st, swap })
  await steps(s, 10)
  await s.page.evaluate(() => slide.next())
  st = await state(s)
  row("next during entry jumps to hold", st.cp === 1 && st.segment === "hold" && st.frame === cps[1].enter && !st.pending, st)
  // Previous: the entry runs backward, then lands on the hold of the checkpoint before.
  await steps(s, 9)
  await s.page.evaluate(() => slide.prev())
  st = await state(s)
  row("prev starts a reverse from the hold start", st.cp === 1 && st.mode === "reverse" && st.frame === cps[1].enter + 9, st)
  await steps(s, 9 + 30)
  st = await state(s)
  const mid = await diff(s, await s.page.screenshot({ type: "png" }), await shot(s, 1, cps[1].enter - 30))
  row(`reversed frame ${st.frame} = render`, st.frame === cps[1].enter - 30 && mid.share <= 0.0002 && mid.worst <= 2, mid)
  await s.page.evaluate(([f]) => slide.seek(0, f), [cps[0].enter])
  await waitNext(s)
  await s.page.evaluate(() => slide.next())
  await steps(s, 20)
  await s.page.evaluate(() => slide.prev())
  await steps(s, 20 + 1)
  st = await state(s)
  const land = await diff(s, await s.page.screenshot({ type: "png" }), await shot(s, 0, cps[0].enter))
  row("reverse lands on the previous hold, same picture", st.cp === 0 && st.segment === "hold" && st.loop === 0 && st.mode === "play" && land.share <= 0.0002 && land.worst <= 2, { ...st, ...land })
  // Reused checkpoints: after a reverse, going forward again must still match render.
  await waitNext(s)
  await s.page.evaluate(() => slide.next())
  await steps(s, cps[0].hold + 25)
  st = await state(s)
  const again = await diff(s, await s.page.screenshot({ type: "png" }), await shot(s, 1, st.frame))
  row(`forward again after a reverse: ${st.id} ${st.frame} = render`, st.cp === 1 && again.share <= 0.0002 && again.worst <= 2, { frame: st.frame, ...again })

  await s.page.evaluate(([f]) => slide.seek(1, f), [cps[1].enter])
  await s.page.evaluate(() => slide.prev())
  await s.page.evaluate(() => slide.prev())
  await s.page.waitForFunction(() => !slide.state().busy && slide.state().cp === 0)
  st = await state(s)
  row("second prev cuts to the previous hold", st.cp === 0 && st.frame === cps[0].enter && st.mode === "play", st)

  // A cut whose page fails to load (an aborted request) keeps the old page playing, and the
  // next press tries again.
  await s.page.evaluate(([f]) => slide.seek(1, f), [cps[1].enter])
  await s.page.route(`**/${cps[0].file}`, (r) => r.abort(), { times: 1 })
  await s.page.evaluate(() => void slide.prev())
  await s.page.evaluate(() => void slide.prev())
  await s.page.waitForFunction(() => !slide.state().busy, null, { timeout: 10000 }).catch(() => {})
  const kept = await state(s)
  await steps(s, 3)
  const moved = await state(s)
  await s.page.waitForFunction(() => slide.prevReady())
  await s.page.evaluate(() => slide.prev())
  await s.page.evaluate(() => slide.prev())
  await s.page.waitForFunction(() => !slide.state().busy && slide.state().cp === 0)
  st = await state(s)
  row("failed cut keeps the page, next press retries", kept.cp === 1 && moved.frame !== kept.frame && st.cp === 0 && st.frame === cps[0].enter, { kept, moved, st })

  // 3. Isolation: checkpoint 3 reached by playing through equals a direct jump.
  await s.page.evaluate(() => slide.seek(0, 0))
  for (let i = 0; i < cps.length - 1; i++) {
    await steps(s, cps[i].enter + 5)
    await waitNext(s)
    await s.page.evaluate(() => slide.next())
    await steps(s, cps[i].hold)
  }
  st = await state(s)
  await steps(s, cps.at(-1).enter + 20 - st.frame)
  st = await state(s)
  const played = await s.page.screenshot({ type: "png" })
  const jumped = await shot(s, cps.length - 1, st.frame)
  const iso = await diff(s, played, jumped)
  row(`isolation ${st.id} ${st.frame}: played through = direct jump`, st.cp === cps.length - 1 && iso.worst === 0, iso)

  // 4. Live vs offline: the running player, paused, equals render of the same frame.
  const live = await open({ query: "" })
  try {
    const grab = async () => {
      await live.page.evaluate(() => slide.pause())
      const at = await live.page.evaluate(() => slide.state())
      const png = await live.page.screenshot({ type: "png" })
      const d = await diff(s, png, await shot(s, at.cp, at.frame))
      // Paint history moves a channel by 1 of 255 (measured), so "equal" here means 2 or less.
      row(`live = render at ${at.id} ${at.frame}`, d.worst <= 2, d)
      await live.page.evaluate(() => slide.play())
    }
    await live.page.waitForTimeout(900)
    await grab()
    await live.page.waitForFunction(() => slide.state().segment === "hold" && slide.nextReady(), null, { timeout: 120000 })
    await live.page.keyboard.press("ArrowRight")
    await live.page.waitForFunction(() => slide.state().cp === 1 && slide.state().frame > 30, null, { timeout: 120000 })
    await grab()
    await live.page.waitForFunction(() => slide.state().segment === "hold" && slide.nextReady(), null, { timeout: 120000 })
    await live.page.keyboard.press("ArrowRight")
    await live.page.waitForFunction(() => slide.state().cp === 2 && slide.state().frame > 50, null, { timeout: 120000 })
    await grab()
    await live.page.waitForFunction(() => slide.state().segment === "hold" && slide.prevReady(), null, { timeout: 120000 })
    await live.page.keyboard.press("ArrowLeft")
    await live.page.waitForFunction(() => slide.state()?.cp === 1 && slide.state().mode === "play", null, { timeout: 120000 })
    const back = await live.page.evaluate(() => slide.state())
    row("live prev reverses into film hold", back.segment === "hold", back)
    row("live console", live.logs.length === 0, live.logs)
  } finally {
    await live.close()
  }
} finally {
  await s.close()
}

// 5. A neighbour that failed to mount, for example during a deck upload, mounts again on the next
// press and the page turns. Presses while it loads add no mounts. Its own session: the blocked
// requests log errors on purpose.
{
  const r = await open()
  const rc = r.deck.checkpoints
  const file = "/" + rc[1].file.split("/").pop()
  let fail = null, delay = 0
  await r.page.route((u) => u.pathname.endsWith(file), async (req) => {
    const how = fail
    fail = null
    if (how === "abort") return req.abort()
    if (how === 404) return req.fulfill({ status: 404, contentType: "text/plain", body: "Not found" })
    if (delay) await new Promise((ok) => setTimeout(ok, delay))
    return req.continue()
  })
  try {
    const intoHold = async () => {
      await r.page.evaluate(() => slide.seek(0, 0))
      await steps(r, rc[0].enter + 5)
      await r.page.waitForFunction(() => !slide.state().busy)
    }
    for (const how of ["abort", 404]) {
      fail = how
      await intoHold()
      const before = await r.page.evaluate(() => slide.nextReady())
      await r.page.evaluate(() => slide.next())
      // Without a second mount the neighbour never comes: fail the row instead of the run.
      const ready = await r.page.waitForFunction(() => slide.nextReady(), null, { timeout: 15000 }).then(() => true, () => false)
      await steps(r, rc[0].hold)
      const st = await state(r)
      // A 404 answer must not become a page that reads "Not found".
      const text = await r.page.evaluate(() => slide.doc().body.innerText.trim().slice(0, 40))
      row(`next after a failed mount (${how}) mounts again and turns`, !before && ready && st.cp === 1 && !st.pending && text !== "Not found", { before, ready, text, ...st })
    }
    delay = 1500
    await intoHold()
    await r.page.evaluate(() => slide.perf(true))
    for (let k = 0; k < 3; k++) await r.page.evaluate(() => slide.next())
    await waitNext(r)
    const mounts = (await r.page.evaluate(() => slide.perf().mounts)).filter((m) => m.id === rc[1].id).length
    row("presses while the neighbour loads mount it once", mounts === 1, { mounts })
  } finally {
    await r.close()
  }
}

// 6. Seams: check passes on the deck and fails on a deck with a broken seam and a broken loop.
const run = (args) => {
  try {
    return { code: 0, out: Object.values(JSON.parse(execFileSync("node", [path.join(here, "check.mjs"), ...args], { encoding: "utf8" })))[0] }
  } catch (e) {
    return { code: e.status, out: Object.values(JSON.parse(e.stdout))[0] }
  }
}
const engine = `${process.env.SLIDE_ENGINE || "chromium"} dpr ${process.env.SLIDE_DPR || 1}`
const good = run(["demo"])
row("check passes on the demo deck", good.code === 0 && good.out.ok, good.out.problems)
const bad = run(["broken"])
row("check fails on the broken deck: seam, loop, contrast, reverse", bad.code === 1 && bad.out.problems.some((p) => p.includes("paper -> rules")) && bad.out.problems.some((p) => p.startsWith("rules: hold frame")) && bad.out.problems.some((p) => p.startsWith("bad:") && p.includes("contrast")) && bad.out.problems.some((p) => p.startsWith("bad:") && p.includes("reached backward")), bad.out.problems)

const failed = rows.filter((r) => !r.pass)
console.log(`\n${engine}: ${rows.length - failed.length} of ${rows.length} passed`)
process.exit(failed.length ? 1 : 0)
