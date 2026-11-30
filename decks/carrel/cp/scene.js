// The whole talk is one film. A checkpoint is a stretch of it: scene k moves every value
// from where scene k-1 ended to where scene k ends, so a seam cannot differ.
// Every picture is a function of the time since load. Nothing keeps state.
const clamp = (v) => Math.min(1, Math.max(0, v))
const ease = (v) => 1 - (1 - v) ** 3
const lerp = (a, b, v) => a + (b - a) * v

// Where each value rests at the end of a scene. A value that is not named keeps 0.
const END = [
  { t0: 1, desk: 1, big: 1 },
  { t1: 1, desk: 1, grid: 1 },
  { t2: 1, term: 1, type: 1, l2: 1, l3: 1, l4: 1 },
  { t3: 1, tiles: 1 },
  { t4: 1, svc: 1, dots: 1, wake: 1 },
  { t5: 1, end: 1 },
]
// When a value moves inside a scene: [delay, duration] in seconds. The rest use IN or OUT.
const IN = [0.3, 0.4], OUT = [0, 0.3]
const WHEN = [
  { desk: [0, 0.5], t0: [0.35, 0.4] },
  { big: [0, 0.6], grid: [0.25, 0.6], t1: [0.5, 0.4] },
  { term: [0.25, 0.35], type: [0.55, 0.6], l2: [1.2, 0.2], l3: [1.5, 0.2], l4: [1.75, 0.2], t2: [0.4, 0.4] },
  { tiles: [0.25, 0.7], t3: [0.3, 0.4] },
  { svc: [0.25, 0.4], dots: [0.5, 0.3], wake: [0.95, 0.3], t4: [0.3, 0.4] },
  { end: [0.3, 0.5], t5: [0.5, 0.4] },
]
// Entry length of each scene in seconds. deck.json holds the same numbers in frames.
const ENTER = [1, 1.2, 2, 1.1, 1.3, 1.1]

const $ = (tag, cls, text, parent = document.body) => {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (text) el.textContent = text
  parent.append(el)
  return el
}
const show = (el, o) => {
  el.style.opacity = o
  el.style.visibility = o > 0.001 ? "visible" : "hidden"
}

export function play(k) {
  // 12 desks in 4 columns. Desk 5 is yours.
  const MINE = 5
  const desks = [...Array(12)].map((_, i) => {
    const el = $("div", i === MINE ? "desk mine" : "desk")
    for (const part of ["wall", "top", "lamp"]) $("i", part, "", el)
    return { el, x: 960 + (i % 4 - 1.5) * 300, y: 400 + (Math.floor(i / 4) - 1) * 210, i }
  })
  const term = $("div", "term")
  const TYPED = "> 幫我開一台 VM 做 SDN 作業"
  const line1 = $("div", "", "", term)
  const chars = [...TYPED].map((c) => $("span", "", c, line1))
  const l2 = $("div", "dim", '  machine_create { name: "sdn-hw", image: "ubuntu-24.04" }', term)
  const l3 = $("div", "", "✓ Ready: 2 vCPU, 2 GiB RAM, 20 GiB disk", term)
  const l4 = $("div", "", "> ssh sdn-hw", term)
  const cur = $("span", "cur", "", l4)
  const tiles = [["配額", "vCPU、記憶體、硬碟"], ["私有網路", "自己的網段"], ["公開 port", "TCP 與 UDP"], ["網域", "*.你.winlab.tw"]].map(([a, b], i) => {
    const el = $("div", "tile")
    $("b", "", a, el)
    $("span", "", b, el)
    return { el, x: 140 + i * 420 }
  })
  const wire = $("div", "wire")
  const who = $("div", "who", "請求")
  const dots = [0, 1, 2].map(() => $("div", "dot"))
  const svc = $("div", "svc", "service")
  const asleep = $("div", "state", "睡著：不佔記憶體")
  const awake = $("div", "state", "醒來：約 100 ms")
  const url = $("div", "url", "carrel.winlab.tw/mcp")
  const cmd = $("div", "cmd", "claude mcp add --transport http carrel https://carrel.winlab.tw/mcp")
  const titles = [
    "Carrel：圖書館留給研究生的書桌",
    "實驗室的版本：每人一個角落",
    "用說的，拿到一台能 SSH 的機器",
    "每個角落都有這 4 樣",
    "Service：有請求才醒",
    "你不碰 Proxmox，agent 連 1 個端點",
  ].map((s) => $("h1", "title", s))

  const from = END[k - 1] || {}, to = END[k]
  const draw = (t) => {
    const v = (name) => {
      const a = from[name] || 0, b = to[name] || 0
      if (a === b) return a
      const [delay, dur] = WHEN[k][name] || (b > a ? IN : OUT)
      return lerp(a, b, ease(clamp((t - delay) / dur)))
    }
    // The hold: one loop a second. At phase 0 it is the picture the entry ended on.
    const phase = t > ENTER[k] ? (t - ENTER[k]) % 1 : 0
    const swell = Math.sin(Math.PI * phase) ** 2

    const big = v("big"), grid = v("grid"), desk = v("desk")
    for (const d of desks) {
      const mine = d.i === MINE
      const o = mine ? desk : desk * clamp(grid * 2.2 - Math.abs(d.i - MINE) * 0.12)
      show(d.el, o)
      const x = mine ? lerp(d.x, 960, big) : d.x, y = mine ? lerp(d.y, 400, big) : d.y
      const s = mine ? lerp(1, 2.4, big) : 1
      d.el.style.transform = `translate(${x}px, ${y}px) scale(${s})`
      // Your lamp breathes while the desks hold.
      if (mine) d.el.lastChild.style.opacity = k < 2 ? 1 - 0.7 * swell : 1
    }

    const tm = v("term")
    show(term, tm)
    term.style.transform = `translateY(${(1 - tm) * 40}px)`
    const n = Math.round(v("type") * chars.length)
    chars.forEach((c, i) => (c.style.visibility = i < n ? "inherit" : "hidden"))
    l2.style.opacity = v("l2")
    l3.style.opacity = v("l3")
    l4.style.opacity = v("l4")
    cur.style.opacity = k === 2 && phase >= 0.5 ? 0 : 1

    const tl = v("tiles")
    tiles.forEach((tile, i) => {
      const o = clamp(tl * 1.9 - i * 0.3)
      show(tile.el, o)
      tile.el.style.transform = `translate(${tile.x}px, ${(1 - ease(o)) * 40}px)`
    })

    const sv = v("svc"), wake = v("wake"), dt = v("dots")
    show(wire, sv)
    show(who, sv)
    show(svc, sv)
    const g = Math.round(lerp(82, 250, wake))
    svc.style.borderColor = `rgb(${g}, ${g}, ${g})`
    svc.style.color = `rgb(${g}, ${g}, ${g})`
    show(asleep, sv * (1 - wake))
    show(awake, sv * wake)
    dots.forEach((dot, i) => {
      const u = (phase + i / 3) % 1
      show(dot, dt * Math.sin(Math.PI * u))
      dot.style.transform = `translateX(${lerp(440, 1160, u)}px)`
    })

    const en = v("end")
    show(url, en)
    show(cmd, en)
    url.style.transform = `translateY(${(1 - en) * 40}px)`

    titles.forEach((h, i) => show(h, v(`t${i}`)))
  }
  const frame = () => {
    requestAnimationFrame(frame)
    draw(performance.now() / 1000)
  }
  draw(0)
  requestAnimationFrame(frame)
}
