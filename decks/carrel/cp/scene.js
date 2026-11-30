// The whole talk is one film, and a checkpoint is one scene of it.
// A scene file draws two layers: the scene before it, resting where it ended and fading out,
// and its own scene, coming in. Frame 0 is therefore the picture the last scene ended on.
// Every picture is a function of the time since load. Nothing keeps state.
import { SCENES } from "./timing.js"

const clamp = (v) => Math.min(1, Math.max(0, v))
const ease = (v) => 1 - (1 - v) ** 3
const lerp = (a, b, v) => a + (b - a) * v
const SVG = "http://www.w3.org/2000/svg"

// The right half of a content page: x 1020 to 1780.
const RX = 1020, RW = 760

function scene(build) {
  const root = document.createElement("div")
  root.className = "scene"
  const svg = document.createElementNS(SVG, "svg")
  svg.setAttribute("viewBox", "0 0 1920 1080")
  root.append(svg)
  const reveals = [], effects = []
  const S = {
    root,
    el(cls, text, box, parent = root) {
      const el = document.createElement("div")
      el.className = cls
      if (text) el.textContent = text
      if (box) {
        const [x, y, w, h] = box
        el.style.left = `${x}px`
        el.style.top = `${y}px`
        if (w) el.style.width = `${w}px`
        if (h) el.style.height = `${h}px`
      }
      parent.append(el)
      return el
    },
    // Fade and rise in, starting `at` seconds into the scene.
    reveal(el, at, { dur = 0.4, dy = 24 } = {}) {
      reveals.push({ el, at, dur, dy })
      return el
    },
    fx: (fn) => effects.push(fn),
    title: (text) => S.reveal(S.el("h", text), 0.2),
    // Lines of text in the left half, one after another. They flow, so a long line may wrap.
    lines(texts, { x = 140, y = 300, w = 800, at = 0.4 } = {}) {
      const col = S.el("col", "", [x, y, w])
      texts.forEach((t, i) => S.reveal(S.el("p", t, null, col), at + i * 0.13))
    },
    box(x, y, w, h, label, sub, at) {
      const el = S.el("box", "", [x, y, w, h])
      el.innerHTML = `<b style="top:${sub ? h / 2 - 42 : h / 2 - 20}px">${label}</b>` + (sub ? `<span style="top:${h / 2 + 2}px">${sub}</span>` : "")
      return S.reveal(el, at)
    },
    line(x1, y1, x2, y2, at, { arrow = true, dim = false } = {}) {
      const g = document.createElementNS(SVG, "g")
      const color = dim ? "var(--dim)" : "var(--foreground)"
      const a = Math.atan2(y2 - y1, x2 - x1)
      const head = arrow
        ? `<path d="M ${x2 - 16 * Math.cos(a - 0.5)} ${y2 - 16 * Math.sin(a - 0.5)} L ${x2} ${y2} L ${x2 - 16 * Math.cos(a + 0.5)} ${y2 - 16 * Math.sin(a + 0.5)}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`
        : ""
      g.innerHTML = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>${head}`
      svg.append(g)
      return S.reveal(g, at, { dy: 0 })
    },
    dot(r = 12) {
      const c = document.createElementNS(SVG, "circle")
      c.setAttribute("r", r)
      c.setAttribute("fill", "var(--foreground)")
      svg.append(c)
      return c
    },
    desk(x, y, scale, mine) {
      const el = S.el(mine ? "desk mine" : "desk", "", [x, y])
      for (const part of ["wall", "top", "lamp"]) S.el(part, "", null, el)
      el.style.scale = scale
      return el
    },
  }
  build(S)
  return {
    root,
    render(t, phase) {
      for (const { el, at, dur, dy } of reveals) {
        const p = ease(clamp((t - at) / dur))
        el.style.opacity = p
        el.style.visibility = p > 0.001 ? "visible" : "hidden"
        // Whole pixels only: a layer moved by part of a pixel keeps the text it was first drawn with,
        // and the picture would then depend on where the scene came from.
        if (dy) el.style.translate = `0 ${Math.round((1 - p) * dy)}px`
      }
      for (const fn of effects) fn(t, phase)
    },
    last: () => Math.max(0, ...reveals.map((r) => r.at + r.dur)),
  }
}

// A dot that runs a path once a second, fading in and out at its ends.
const runner = (S, points, at, count = 2) => {
  const dots = [...Array(count)].map(() => S.dot())
  const total = points.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0)
  const place = (u) => {
    let left = u * total
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (left <= len || i === points.length - 1) return [lerp(a[0], b[0], left / len), lerp(a[1], b[1], left / len)]
      left -= len
    }
  }
  S.fx((t, phase) => {
    const on = ease(clamp((t - at) / 0.3))
    dots.forEach((dot, i) => {
      const u = (phase + i / count) % 1
      const [x, y] = place(u)
      dot.setAttribute("cx", x)
      dot.setAttribute("cy", y)
      dot.style.opacity = on * Math.sin(Math.PI * u)
    })
  })
}
// The lamp of your desk breathes while a scene holds.
const breathe = (S, desk) => S.fx((t, phase) => (desk.lastChild.style.opacity = 1 - 0.7 * Math.sin(Math.PI * phase) ** 2))

const BUILD = {
  cover(S) {
    const desk = S.reveal(S.desk(960, 250, 1.7, true), 0.15)
    breathe(S, desk)
    S.reveal(S.el("center", "Carrel", [0, 440]), 0.35).style.cssText += "font-size:150px;line-height:180px;font-weight:500"
    S.reveal(S.el("center", "實驗室叢集上，每個人自己的角落", [0, 650]), 0.55).style.cssText += "font-size:44px;line-height:64px"
    S.reveal(S.el("center quiet", "NYCU WinLab", [0, 930]), 0.75).style.cssText += "font-size:28px;line-height:40px"
  },
  outline(S) {
    S.title("大綱")
    const rows = ["為什麼需要 Carrel", "核心概念：每人一個角落", "架構：1 個端點，背後一座叢集", "使用：建立、管理、對外", "進階：自動部署與 service"]
    rows.forEach((text, i) => {
      const y = 300 + i * 118, at = 0.4 + i * 0.12
      S.reveal(S.el("num", `0${i + 1}`, [140, y]), at)
      S.reveal(S.el("big", text, [260, y]), at)
      S.reveal(S.el("rule", "", [140, y + 90, 1640]), at, { dy: 0 })
    })
  },
  why(S) {
    S.title("共用一座叢集，會卡在 3 件事")
    S.lines(["開機器要找管理員，或自己學 Proxmox。", "誰用了多少資源，說不清楚。", "要對外服務，網域、憑證、port 都得自己處理。"], { y: 320 })
    S.reveal(S.el("label", "成員", [1066, 262]), 0.5)
    const ys = [340, 440, 540, 640, 740]
    ys.forEach((y, i) => {
      const c = S.dot(18)
      c.setAttribute("cx", 1090)
      c.setAttribute("cy", y)
      S.reveal(c, 0.5 + i * 0.05, { dy: 0 })
      S.line(1118, y, 1262, 540 + (y - 540) * 0.12, 0.75 + i * 0.05, { arrow: false, dim: true })
    })
    S.box(1270, 495, 200, 90, "管理員", "", 0.75)
    S.line(1478, 540, 1552, 540, 1.0)
    S.box(1560, 420, 220, 240, "Proxmox VE", "叢集", 1.0)
  },
  concept(S) {
    S.title("Carrel：圖書館留給研究生的那張書桌")
    S.lines(["圖書館的 carrel 是一張有隔板的書桌，分給一位研究生專用。", "這個平台把同樣的想法搬到叢集上。", "每位成員有自己的空間：不用排隊，也不互相干擾。"], { y: 320 })
    for (let i = 0; i < 12; i++) {
      const mine = i === 5
      const d = S.reveal(S.desk(1100 + (i % 4) * 200, 420 + Math.floor(i / 4) * 170, 0.82, mine), mine ? 0.45 : 0.6 + Math.abs(i - 5) * 0.04, { dy: 0 })
      if (mine) breathe(S, d)
    }
  },
  tenant(S) {
    S.title("一個角落裡有 4 樣東西")
    S.lines(["角落在平台裡叫 tenant（租戶）。", "第 1 次登入就自動建立，不用另外申請。", "專案也能有一個大家共用的 tenant。"], { y: 320 })
    const tiles = [["配額", "CPU、記憶體、硬碟"], ["私有網路", "自己的網段"], ["公開 port", "TCP 與 UDP 對外"], ["網域", "*.你.winlab.tw"]]
    tiles.forEach(([a, b], i) => {
      const el = S.reveal(S.el("tile", "", [RX + (i % 2) * 390, 310 + Math.floor(i / 2) * 280, 370, 250]), 0.55 + i * 0.12)
      el.innerHTML = `<b>${a}</b><span>${b}</span>`
    })
  },
  arch(S) {
    S.title("你只跟 1 個端點說話")
    S.lines(["Agent 連到 carrel.winlab.tw/mcp。", "用 WinLab 帳號登入（Keycloak）。", "Carrel 先檢查配額，再去操作 Proxmox。", "你不需要 Proxmox 的帳號。"], { y: 320 })
    const boxes = [["你的 agent", "Claude Code、Codex"], ["MCP 端點", "carrel.winlab.tw/mcp"], ["Carrel", "配額、網路、網域"], ["Proxmox VE 叢集", "VM 與 container"]]
    const gaps = ["WinLab 帳號登入", "檢查配額", "建立與設定"]
    boxes.forEach(([a, b], i) => {
      const y = 290 + i * 160, at = 0.5 + i * 0.15
      S.box(1180, y, 440, 96, a, b, at)
      if (i < 3) {
        S.line(1400, y + 104, 1400, y + 152, at + 0.1)
        S.reveal(S.el("label", gaps[i], [1430, y + 108]), at + 0.1)
      }
    })
    S.line(1110, 338, 1110, 818, 0.5, { arrow: false, dim: true })
    runner(S, [[1110, 338], [1110, 818]], 1.3)
  },
  connect(S) {
    S.title("第 1 步：把 Carrel 加進 agent")
    S.lines(["在終端機跑下面 2 行。", "瀏覽器跳出登入頁，用 WinLab 帳號登入。", "開一個新的 session，工具就在了。"], { y: 320, w: 1640 })
    S.reveal(S.el("panel", "", [140, 660, 1640, 200]), 0.85)
    S.reveal(S.el("mono", "claude mcp add --scope user --transport http carrel https://carrel.winlab.tw/mcp", [196, 706]), 1.0)
    S.reveal(S.el("mono", "claude mcp login carrel", [196, 766]), 1.15)
  },
  create(S) {
    S.title("第 2 步：用一句話開機器")
    S.lines(["說出你要什麼，agent 會呼叫 machine_create。", "平台確認 SSH 連得上，才回報完成。", "回傳的 SSH 設定裝 1 次，之後打 ssh sdn-hw 就進得去。"], { y: 320 })
    S.reveal(S.el("panel", "", [RX, 310, RW, 520]), 0.5)
    const typed = S.el("mono", "", [RX + 48, 350])
    const chars = [..."> 幫我開一台 VM 做 SDN 作業"].map((c) => {
      const s = document.createElement("span")
      s.textContent = c
      s.style.position = "static"
      typed.append(s)
      return s
    })
    S.reveal(typed, 0.5, { dy: 0 })
    S.fx((t) => {
      const n = Math.round(clamp((t - 0.8) / 0.6) * chars.length)
      chars.forEach((c, i) => (c.style.visibility = i < n ? "inherit" : "hidden"))
    })
    const rest = ["machine_create {", '  name: "sdn-hw",', '  image: "ubuntu-24.04" }', "✓ Ready: 2 vCPU, 2 GiB, 20 GiB", "> ssh sdn-hw"]
    rest.forEach((text, i) => S.reveal(S.el(i < 3 ? "mono quiet" : "mono", text, [RX + 48, 350 + (i + 1) * 64 + (i > 2 ? 24 : 0)]), [1.5, 1.5, 1.5, 1.85, 2.1][i], { dy: 0, dur: 0.2 }))
    const cur = S.reveal(S.el("cur", "", [RX + 48 + 12 * 17 + 14, 350 + 5 * 64 + 24 + 7]), 2.1, { dy: 0, dur: 0.2 })
    S.fx((t, phase) => phase >= 0.5 && (cur.style.opacity = 0))
  },
  sizes(S) {
    S.title("機器有 4 種大小")
    S.lines(["預設是 tiny 的 Debian 13 精簡版。", "要開發環境就選 debian-13 或 ubuntu-24.04，預設 small。", "開發環境內建 Docker、Node.js 24、GCC 和 Python。"], { y: 320 })
    const cols = [0, 250, 430, 600], rows = [["大小", "vCPU", "RAM", "硬碟"], ["tiny", "1", "1 GiB", "10 GiB"], ["small", "2", "2 GiB", "20 GiB"], ["medium", "4", "8 GiB", "40 GiB"], ["large", "8", "16 GiB", "80 GiB"]]
    rows.forEach((row, i) => {
      const y = 320 + i * 100, at = 0.5 + i * 0.12
      row.forEach((text, j) => S.reveal(S.el(i ? "cell" : "label", text, [RX + cols[j], y + (i ? 0 : 8)]), at))
      S.reveal(S.el("rule", "", [RX, y + 74, RW]), at, { dy: 0 })
    })
  },
  everyday(S) {
    S.title("日常操作都是一句話")
    S.lines(["不用記工具名稱，agent 會選。", "刪除要明確說出口，平台才會執行。", "關機不會動到硬碟和配額。"], { y: 320 })
    const rows = [["你說", "agent 呼叫"], ["看狀態、怎麼連", "machine_get"], ["開機、關機、重開", "machine_power"], ["加記憶體", "machine_resize"], ["存一份硬碟", "snapshot_create"], ["還原硬碟", "snapshot_rollback"], ["永久刪除", "machine_delete"]]
    rows.forEach(([a, b], i) => {
      const y = 300 + i * 84, at = 0.5 + i * 0.09
      S.reveal(S.el(i ? "cell" : "label", a, [RX, y + (i ? 0 : 6)]), at)
      S.reveal(S.el(i ? "mono" : "label", b, [RX + 400, y + (i ? 0 : 6)]), at)
      S.reveal(S.el("rule", "", [RX, y + 64, RW]), at, { dy: 0 })
    })
  },
  publish(S) {
    S.title("讓外面連得到")
    S.lines(["domain_add 發一個 https://名字.你.winlab.tw。", "DNS 和 TLS 憑證由平台處理。", "不是網頁的服務，用 port_open 開 TCP 或 UDP。"], { y: 320 })
    S.reveal(S.el("mono", "https://demo.你.winlab.tw", [RX, 360, RW]), 0.5).style.textAlign = "center"
    S.reveal(S.el("label", "訪客", [RX + 4, 596]), 0.6)
    const c = S.dot(22)
    c.setAttribute("cx", 1048)
    c.setAttribute("cy", 540)
    S.reveal(c, 0.6, { dy: 0 })
    S.line(1082, 540, 1182, 540, 0.75)
    S.box(1190, 480, 270, 120, "Gateway", "HTTPS 與憑證", 0.75)
    S.line(1468, 540, 1532, 540, 0.9)
    S.box(1540, 480, 240, 120, "你的機器", "", 0.9)
    S.reveal(S.el("label", "port_open：TCP 或 UDP 走公開 port 進機器", [RX, 700, RW]), 1.1).style.textAlign = "center"
    runner(S, [[1082, 540], [1182, 540]], 1.2, 1)
  },
  deploy(S) {
    S.title("push 就部署")
    S.lines(["app_link 把機器連到一個 GitHub repo。", "之後每次 push，新版就自動上線。", "出問題時，app_rollback 退回上一版。"], { y: 320 })
    const boxes = [["git push", ""], ["GitHub Actions", "建置"], ["你的機器", "新版上線"]]
    boxes.forEach(([a, b], i) => {
      const y = 320 + i * 180, at = 0.5 + i * 0.15
      S.box(1180, y, 440, 110, a, b, at)
      if (i < 2) S.line(1400, y + 118, 1400, y + 172, at + 0.1)
    })
    S.line(1110, 375, 1110, 735, 0.5, { arrow: false, dim: true })
    runner(S, [[1110, 375], [1110, 735]], 1.1)
  },
  service(S) {
    S.title("Service：有請求才醒")
    S.lines(["給一個 container image 就好，不用開機器。", "沒有請求時睡著，不佔記憶體。", "請求一來，約 100 ms 從快照醒來。", "這份簡報就跑在一個 service 上。"], { y: 320 })
    S.reveal(S.el("label", "請求", [RX, 520]), 0.5)
    S.line(1100, 540, 1470, 540, 0.5, { arrow: false, dim: true })
    const box = S.box(1490, 450, 290, 180, "service", "", 0.5)
    const asleep = S.el("label", "睡著：不佔記憶體", [1490, 650, 290])
    const awake = S.el("label", "醒著：約 100 ms 醒來", [1490, 650, 290])
    asleep.style.textAlign = awake.style.textAlign = "center"
    S.fx((t) => {
      const on = ease(clamp((t - 0.5) / 0.4)), wake = ease(clamp((t - 1.15) / 0.3))
      box.style.opacity = on * lerp(0.35, 1, wake)
      for (const [el, o] of [[asleep, on * (1 - wake)], [awake, on * wake]]) {
        el.style.opacity = o
        el.style.visibility = o > 0.001 ? "visible" : "hidden"
      }
    })
    runner(S, [[1100, 540], [1470, 540]], 0.9, 3)
  },
  summary(S) {
    S.title("重點回顧")
    const rows = ["每位成員有自己的角落：配額、網路、port、網域", "用說的操作：agent 走 1 個 MCP 端點", "從開機器到對外上線，都不用碰 Proxmox"]
    rows.forEach((text, i) => {
      const y = 330 + i * 160, at = 0.45 + i * 0.15
      S.reveal(S.el("num", `${i + 1}`, [140, y]), at)
      S.reveal(S.el("big", text, [230, y]), at)
      S.reveal(S.el("rule", "", [140, y + 110, 1640]), at, { dy: 0 })
    })
  },
  end(S) {
    S.reveal(S.el("center quiet", "現在就能開始", [0, 230]), 0.2).style.cssText += "font-size:40px;line-height:56px"
    S.reveal(S.el("center", "carrel.winlab.tw/mcp", [0, 310]), 0.35).style.cssText += "font-size:110px;line-height:140px;font-weight:500"
    S.reveal(S.el("center mono quiet", "claude mcp add --scope user --transport http carrel https://carrel.winlab.tw/mcp", [0, 500]), 0.55)
    S.reveal(S.el("center mono quiet", "claude mcp login carrel", [0, 556]), 0.65)
    S.reveal(S.el("center", "謝謝", [0, 760]), 0.85).style.cssText += "font-size:64px;line-height:80px;font-weight:500"
  },
}

export function play(id) {
  const k = SCENES.findIndex((s) => s.id === id)
  const enter = SCENES[k].enter / 60
  const before = k > 0 ? scene(BUILD[SCENES[k - 1].id]) : null
  const now = scene(BUILD[id])
  if (before) document.body.append(before.root)
  document.body.append(now.root)
  if (now.last() > enter) console.error(`Scene "${id}" still moves at ${now.last()} s, after its entry of ${enter} s. Raise "enter" in deck.json and timing.js.`)

  // The frame around the scenes. A label that does not change stays still.
  const tag = (cls, text) => {
    const el = document.createElement("div")
    el.className = cls
    el.textContent = text
    document.body.append(el)
    return el
  }
  const name = (i) => (i >= 0 && SCENES[i].section ? `Carrel　${SCENES[i].section}` : "")
  const count = (i) => (i >= 0 && SCENES[i].section ? `${i + 1} / ${SCENES.length}` : "")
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
