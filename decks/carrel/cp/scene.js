// The whole talk is one film, and a checkpoint is one scene of it.
// A scene file draws two layers: the scene before it, resting where it ended and fading out,
// and its own scene, coming in. Frame 0 is therefore the picture the last scene ended on.
// Every picture is a function of the time since load. Nothing keeps state.
import { clamp, ease, scene } from "./kit.js"
import { TALK } from "./talk.js"

export function play(id) {
  const k = TALK.findIndex((s) => s.id === id)
  const before = k > 0 ? scene(TALK[k - 1].build) : null
  const now = scene(TALK[k].build)
  const enter = now.enter() / 60
  if (before) document.body.append(before.root)
  document.body.append(now.root)

  // The frame around the scenes. A label that does not change stays still.
  const tag = (cls, text) => {
    const el = document.createElement("div")
    el.className = cls
    el.textContent = text
    document.body.append(el)
    return el
  }
  const name = (i) => (i >= 0 && TALK[i].section ? `Carrel　${TALK[i].section}` : "")
  const count = (i) => (i >= 0 && TALK[i].section ? `${i + 1} / ${TALK.length}` : "")
  const sameWhere = name(k - 1) === name(k)
  const where = [tag("where", name(k - 1)), tag("where", name(k))]
  const page = [tag("page", count(k - 1)), tag("page", count(k))]

  // The scene before rests on its last entry frame, at the start of its loop.
  before?.render(1e3, 0)
  const draw = (t) => {
    const out = 1 - ease(clamp(t / 0.3)), into = ease(clamp((t - 0.15) / 0.3))
    if (before) {
      before.root.style.opacity = out
      before.root.style.visibility = out > 0.001 ? "visible" : "hidden"
    }
    now.render(t, t > enter ? (t - enter) % 1 : 0)
    where[0].style.opacity = sameWhere ? 0 : out
    where[1].style.opacity = sameWhere ? 1 : into
    page[0].style.opacity = out
    page[1].style.opacity = into
  }
  const frame = () => {
    requestAnimationFrame(frame)
    draw(performance.now() / 1000)
  }
  draw(0)
  requestAnimationFrame(frame)
}
