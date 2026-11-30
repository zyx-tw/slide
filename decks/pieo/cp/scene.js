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

// A cell of a list or a memory block, with its text centred.
const cell = (S, x, y, w, h, text, cls = "") => {
  const el = S.el(`cb ${cls}`, text, [x, y, w, h])
  el.style.lineHeight = `${h - 4}px`
  return el
}
// A muted label that may wrap.
const note = (S, text, box) => S.el("label wrap", text, box)
// A bar of a time or a count, with its label above.
const bar = (S, y, label, w, at, budget = false) => {
  S.reveal(S.el("label", label, [RX, y]), at)
  S.reveal(S.el(budget ? "bar budget" : "bar", "", [RX, y + 48, Math.max(8, Math.round(w))]), at, { dy: 0 })
}
// A box that breathes while the scene holds: full at the seam, faint in the middle of the loop.
const pulse = (S, el) => S.fx((t, phase) => (el.style.opacity = Number(el.style.opacity) * (1 - 0.65 * Math.sin(Math.PI * phase) ** 2)))

const BUILD = {
  cover(S) {
    const flags = ["0", "0", "1", "0", "1", "0"]
    flags.forEach((f, i) => {
      const el = S.reveal(cell(S, 600 + i * 124, 150, 104, 72, f, i === 2 ? "on" : ""), 0.15 + i * 0.04, { dy: 0 })
      if (i === 2) pulse(S, el)
    })
    S.reveal(S.el("center", "PIEO", [0, 330]), 0.35).style.cssText += "font-size:150px;line-height:180px;font-weight:500"
    S.reveal(S.el("center", "快、可擴充、可程式的硬體封包排程器", [0, 540]), 0.55).style.cssText += "font-size:48px;line-height:64px"
    S.reveal(S.el("center quiet", "Vishal Shrivastav，SIGCOMM 2019", [0, 650]), 0.7).style.cssText += "font-size:32px;line-height:48px"
    S.reveal(S.el("center quiet", "WinLab Lab Meeting　2026-11-30", [0, 930]), 0.85).style.cssText += "font-size:28px;line-height:40px"
  },
  outline(S) {
    S.title("大綱")
    const rows = ["背景：為什麼要硬體排程器，PIFO 哪裡不夠", "PIEO：在合格的元素裡挑 rank 最小的", "硬體設計：2 層結構與雙 port SRAM", "實驗：規模與速度", "討論：為什麼不能管線化"]
    rows.forEach((text, i) => {
      const y = 300 + i * 118, at = 0.4 + i * 0.12
      S.reveal(S.el("num", `0${i + 1}`, [140, y]), at)
      S.reveal(S.el("big", text, [260, y]), at)
      S.reveal(S.el("rule", "", [140, y + 90, 1640]), at, { dy: 0 })
    })
  },
  why(S) {
    S.title("排程要快，軟體跟不上")
    S.lines(["100G 下送 1 個 MTU 封包，只有 120 ns。", "1 次 DRAM 存取就要大約 100 ns。", "軟體排程吃 CPU，送出時間也抓不準。", "放到網卡上，要能程式化，也要撐住上萬條 flow。"], { y: 320 })
    const k = 700 / 120
    bar(S, 330, "MTU 封包間隔（100G）：120 ns", 120 * k, 0.5, true)
    bar(S, 470, "1 次 DRAM 存取：約 100 ns", 100 * k, 0.65)
    S.reveal(note(S, "每個排程決定，都要在 1 個封包的時間內做完（p.367）。", [RX, 640, RW]), 0.85)
  },
  pifo(S) {
    S.title("PIFO：依 rank 排好，只從頭拿")
    S.lines(["PIFO（Push-In-First-Out）是 SIGCOMM'16 的可程式排程器。", "元素依 rank 插進排好的 list，每次從頭拿最小的。", "每格配 1 個比較器，整條 list 放在 flip-flop。", "所以要 O(N) 個比較器，FPGA 上放不到 2K 個。"], { y: 320 })
    const ranks = [2, 5, 7, 9, 12, 15]
    ranks.forEach((r, i) => S.reveal(cell(S, RX + i * 130, 500, 110, 72, `${r}`, i === 0 ? "on" : ""), 0.5 + i * 0.05, { dy: 0 }))
    S.reveal(S.el("label", "enqueue：6 依 rank 插進 5 和 7 之間", [RX, 290]), 0.85)
    S.reveal(cell(S, RX + 2 * 130 - 65, 350, 110, 72, "6", "ghost"), 0.85)
    S.line(RX + 2 * 130 - 10, 428, RX + 2 * 130 - 10, 490, 0.95)
    S.line(RX + 55, 580, RX + 55, 660, 1.05)
    S.reveal(S.el("label", "dequeue：永遠拿最前面的", [RX, 670]), 1.05)
  },
  wf2q(S) {
    S.title("PIFO 做不出 WF2Q+")
    S.lines(["WF2Q+ 是很準的公平排程演算法。", "它只在可以送的 flow 裡，挑 finish time 最小的。", "同一時間，可能有任意多個 flow 一起變成可以送。", "用 2 個 PIFO 搬來搬去，順序最壞會錯 O(N) 個位置（p.370）。"], { y: 320 })
    const cols = [0, 220, 440]
    const rows = [["flow", "start", "finish"], ["D", "3", "40"], ["C", "5", "20"], ["E", "5", "45"], ["F", "5", "55"]]
    rows.forEach((row, i) => {
      const y = 300 + i * 72, at = 0.5 + i * 0.08
      row.forEach((text, j) => S.reveal(S.el(i ? "cell" : "label", text, [RX + 40 + cols[j], y + (i ? 0 : 6)]), at))
      S.reveal(S.el("rule", "", [RX, y + 60, RW]), at, { dy: 0 })
    })
    S.reveal(S.el("ring", "", [RX, 434, RW, 64]), 1.1, { dy: 0 })
    S.reveal(S.el("cell", "時間 5：4 個 flow 都可以送", [RX, 680]), 1.2)
    S.reveal(S.el("cell", "理想：C，finish 最小", [RX, 740]), 1.3)
    S.reveal(S.el("cell", "依 start 排的 PIFO：先放出 D", [RX, 800]), 1.4)
    S.reveal(S.el("label", "示意數字", [RX, 870]), 1.4)
  },
  pieo(S) {
    S.title("PIEO：在合格的元素裡，挑 rank 最小的")
    S.lines(["每個元素有 2 個值：rank 和合格條件（predicate）。", "list 一樣依 rank 排好，這是 Push-In。", "取出時先篩出合格的，再拿最前面的，這是 Extract-Out。", "合格條件多半是 t_now ≥ t_eligible，enqueue 時就算好。"], { y: 320 })
    const flows = ["f6", "f9", "f3", "f5", "f4", "f7"], ok = [0, 0, 1, 0, 1, 0]
    S.reveal(S.el("label", "依 rank 排好：小 → 大", [RX, 290]), 0.5)
    flows.forEach((f, i) => {
      S.reveal(cell(S, RX + i * 130, 340, 110, 72, f), 0.5 + i * 0.05, { dy: 0 })
      S.reveal(cell(S, RX + i * 130, 432, 110, 56, `${ok[i]}`, "empty"), 0.8 + i * 0.05, { dy: 0 })
    })
    S.reveal(S.el("label", "下排是合格條件：1 = 現在可以送", [RX, 500]), 0.9)
    const pick = S.reveal(S.el("ring", "", [RX + 2 * 130 - 10, 330, 130, 168]), 1.3, { dy: 0 })
    pulse(S, pick)
    S.line(RX + 2 * 130 + 55, 560, RX + 2 * 130 + 55, 640, 1.4)
    S.reveal(S.el("cell", "dequeue() → f3", [RX + 2 * 130 - 60, 660]), 1.5)
  },
  tradeoff(S) {
    S.title("關鍵取捨：list 放 flip-flop，還是 SRAM")
    S.lines(["flip-flop 每格都能同時比較，但很佔邏輯資源。", "SRAM 密度高，但每個 cycle 只能存取幾次。", "PIFO 全放 flip-flop：快，但放不大。", "PIEO 把 list 放進 SRAM，flip-flop 只放 √N 級的指標。"], { y: 320 })
    const tiles = [["PIFO", ["list：flip-flop", "比較器：O(N)", "FPGA 上限：約 1K", "可以完全管線化"]], ["PIEO", ["list：SRAM", "比較器：O(√N)", "FPGA 上限：30K", "每個操作 4 cycle"]]]
    tiles.forEach(([name, rows], i) => {
      const el = S.reveal(S.el("tile", "", [RX + i * 390, 310, 370, 480]), 0.55 + i * 0.15)
      el.innerHTML = `<b>${name}</b>` + rows.map((r, j) => `<span style="top:${140 + j * 76}px">${r}</span>`).join("")
    })
  },
  layout(S) {
    S.title("2 層結構：指標在 flip-flop，資料在 SRAM")
    S.lines(["SRAM 裡有 2√N 個 sublist，每個放 √N 個元素。", "flip-flop 放一排指標，依每個 sublist 的最小 rank 排序。", "照指標順序讀下去，就是整條排好的 list。", "每個 sublist 另有一份依 send_time 排的副本，用來找合格的。"], { y: 320 })
    const order = [2, 5, 0, 7, 4, 1, 3, 6]
    const data = { 2: [1, 3, 4, 6], 5: [8, 9, 11, 12], 0: [14, 15], 7: [17, 18, 20, 21], 4: [23, 25] }
    S.reveal(S.el("label", "flip-flop：指標陣列（空的在右邊）", [RX, 280]), 0.5)
    order.forEach((id, i) => S.reveal(cell(S, RX + i * 95, 330, 80, 56, `s${id}`, data[id] ? "" : "empty"), 0.5 + i * 0.04, { dy: 0 }))
    for (let id = 0; id < 8; id++) S.reveal(S.el("label", `${id}`, [RX + id * 95, 472, 80]), 0.8).style.textAlign = "center"
    for (let id = 0; id < 8; id++) {
      for (let j = 0; j < 4; j++) {
        const v = data[id]?.[j]
        S.reveal(cell(S, RX + id * 95, 520 + j * 52, 80, 44, v === undefined ? "" : `${v}`, v === undefined ? "empty" : ""), 0.85 + id * 0.03, { dy: 0 })
      }
    }
    order.slice(0, 5).forEach((id, i) => S.line(RX + i * 95 + 40, 392, RX + id * 95 + 40, 466, 1.2 + i * 0.06, { dim: true }))
    S.reveal(S.el("label", "SRAM：sublist 0 到 7，每個 4 格", [RX, 740]), 0.9)
    S.reveal(note(S, "照指標讀 s2、s5、s0、s7、s4：1, 3, 4, 6, 8 … 25，依 rank 排好。", [RX, 800, RW]), 1.5)
  },
  dualport(S) {
    S.title("雙 port SRAM：1 個 cycle 讀 2 個 sublist")
    S.lines(["雙 port SRAM 有 2 組獨立的位址線和資料線。", "同一個 cycle，可以存取 2 個不同的位址。", "1 個 sublist 的 4 個元素，存在 4 塊 SRAM 的同一個位址。", "port A 讀 S，port B 讀 S'，1 個 cycle 拿到 2 整個 sublist。"], { y: 320 })
    const X = 1120
    for (let b = 0; b < 4; b++) S.reveal(S.el("label", `block ${b}`, [X + b * 160, 290, 140]), 0.5).style.textAlign = "center"
    for (let a = 0; a < 8; a++) {
      const y = 340 + a * 56
      S.reveal(S.el("label", `${a}`, [RX + 50, y + 4]), 0.55 + a * 0.03)
      for (let b = 0; b < 4; b++) S.reveal(cell(S, X + b * 160, y, 140, 48, `s${a}[${b}]`), 0.55 + a * 0.03, { dy: 0 })
    }
    ;[[2, "A", 1.3], [5, "B", 1.5]].forEach(([a, port, at]) => {
      const y = 340 + a * 56
      S.reveal(S.el("cell", port, [RX, y]), at)
      S.reveal(S.el("ring", "", [X - 10, y - 6, 4 * 160 - 20 + 20, 60]), at, { dy: 0 })
    })
    S.reveal(note(S, "Stratix V 有約 2500 塊 20 Kbit 的雙 port SRAM，存取 1 cycle（p.374）。", [RX, 810, RW]), 1.7)
  },
  ops(S) {
    S.title("每個操作固定 4 個 cycle")
    S.lines(["Cycle 1：在指標陣列上平行比較，選出 sublist S。", "Cycle 2：從 SRAM 讀 S，需要時再讀鄰居 S'。", "Cycle 3：在 sublist 內比較，找出插入或取出的位置。", "Cycle 4：把 S 和 S' 寫回 SRAM，更新指標。"], { y: 320 })
    const rows = [["C1", "flip-flop：選 sublist", ""], ["C2", "SRAM 讀：A 讀 S，B 讀 S'", "on"], ["C3", "比較器：找位置", ""], ["C4", "SRAM 寫：A 寫 S，B 寫 S'", "on"]]
    rows.forEach(([c, text, cls], i) => {
      const y = 310 + i * 104, at = 0.5 + i * 0.15
      S.reveal(cell(S, RX, y, 110, 80, c, cls), at, { dy: 0 })
      S.reveal(cell(S, RX + 130, y, 630, 80, text, cls), at, { dy: 0 })
    })
    S.reveal(note(S, "讀 S' 是為了守住 Invariant 1：不能有 2 個相鄰的半滿 sublist。代價是 SRAM 最多用 2 倍（p.375）。", [RX, 750, RW]), 1.2)
  },
  eval(S) {
    S.title("實驗：大 30 倍，每個操作 50 ns")
    S.lines(["Stratix V FPGA，SystemVerilog 約 1300 行。", "PIFO 放 1K 個元素就用掉 64% 的邏輯；PIEO 放得下 30K。", "4 cycle、80 MHz：每個操作 50 ns，夠 100G 送 MTU。", "2 層階層、100 條 flow、40G：限速和公平都很準。"], { y: 320 })
    bar(S, 330, "PIFO：1K 個元素", 700 / 30, 0.5)
    bar(S, 470, "PIEO：30K 個元素", 700, 0.65)
    S.reveal(note(S, "同一塊 FPGA 放得下的元素數（p.377）。", [RX, 620, RW]), 0.85)
    S.reveal(note(S, "端到端實驗只跑了 100 條 flow（p.378）。", [RX, 680, RW]), 1.0)
  },
  pipeline(S) {
    S.title("問題：為什麼不能管線化？")
    S.lines(["Cycle 2 讀、Cycle 4 寫，2 個 port 都被佔滿。", "下一個操作如果提早開始，它的讀會撞上前一個的寫。", "所以操作只能一個接一個，每個 4 cycle。", "作者自己承認這點；PIFO 每個 cycle 都能接新操作（p.377）。"], { y: 320 })
    const X = 1160, W = 76, cx = (c) => X + (c - 1) * W
    for (let c = 1; c <= 8; c++) S.reveal(S.el("label", `${c}`, [cx(c), 280, 70]), 0.5).style.textAlign = "center"
    const steps = ["選", "讀", "比", "寫"], hot = [false, true, false, true]
    const row = (y, label, start, at, cls = "") => {
      S.reveal(S.el("label", label, [RX, y + 8]), at)
      steps.forEach((s, i) => S.reveal(cell(S, cx(start + i), y, 70, 56, s, cls || (hot[i] ? "on" : "")), at + i * 0.05, { dy: 0 }))
    }
    row(330, "op 1", 1, 0.6)
    row(410, "op 2", 5, 0.8)
    ;[["port A", 530, ""], ["port B", 600, "'"]].forEach(([label, y, mark], k) => {
      S.reveal(S.el("label", label, [RX, y + 8]), 1.0 + k * 0.05)
      ;[[2, 1], [4, 1], [6, 2], [8, 2]].forEach(([c, n]) => S.reveal(cell(S, cx(c), y, 70, 56, `S${n}${mark}`, "on"), 1.0 + k * 0.05, { dy: 0 }))
    })
    row(710, "op 2 提早", 3, 1.4, "ghost")
    const ring = S.reveal(S.el("ring", "", [cx(4) - 6, 318, 82, 462]), 1.7, { dy: 0 })
    pulse(S, ring)
    S.reveal(S.el("label", "cycle 4 衝突", [cx(4) - 40, 790]), 1.8)
  },
  math(S) {
    S.title("算一下：小封包差多少")
    S.lines(["100G 送 1500B 的 MTU，間隔 120 ns。", "送 1 個封包要 dequeue 再 enqueue，2 個操作共 100 ns。", "64B 小封包加上前導碼和間隔是 84B，間隔只有 6.7 ns。", "就算換成 1 GHz 的 ASIC，2 個操作也要 8 ns。"], { y: 320 })
    const k = 700 / 120
    bar(S, 290, "MTU 封包間隔：120 ns", 120 * k, 0.5, true)
    bar(S, 410, "PIEO 80 MHz，2 個操作：100 ns", 100 * k, 0.65)
    bar(S, 550, "64B 封包間隔：6.7 ns", 6.72 * k, 0.85, true)
    bar(S, 670, "ASIC 1 GHz，2 個操作：8 ns", 8 * k, 1.0)
    S.reveal(note(S, "框線是時間預算，實心是 PIEO 要花的時間。", [RX, 810, RW]), 1.2)
  },
  ask(S) {
    S.title("可以這樣問")
    S.reveal(S.el("panel", "", [140, 270, 1640, 250]), 0.4)
    S.reveal(S.el("p wrap", "論文說每個操作 50 ns，夠 100G 送 MTU。但送 1 個封包要 dequeue 再 enqueue。換成 64B 小封包，每 6.7 ns 就要排 1 個，PIEO 要怎麼跟上？是不是用吞吐量換了規模？", [196, 300, 1530]), 0.5)
    S.reveal(S.el("label", "對方可能回答", [140, 570]), 0.8)
    S.reveal(S.el("label", "追問", [800, 570]), 0.8)
    const rows = [["可以 batch，一次送多個", "精準度變成一批，WF2Q+ 的公平性還在嗎？"], ["換成 ASIC 會更快", "ASIC 一樣是雙 port SRAM，port 不夠沒變。"], ["實務上多是大封包", "資料中心的 RPC 和 ACK 很多是小封包。"]]
    rows.forEach(([a, b], i) => {
      const y = 630 + i * 96, at = 0.9 + i * 0.12
      S.reveal(S.el("cell", a, [140, y]), at)
      S.reveal(S.el("cell", b, [800, y]), at)
      S.reveal(S.el("rule", "", [140, y + 70, 1640]), at, { dy: 0 })
    })
  },
  summary(S) {
    S.title("重點回顧")
    const rows = ["PIEO 只挑合格元素裡 rank 最小的，做得出 WF2Q+", "2 層結構：指標在 flip-flop，list 在 SRAM，大 30 倍", "代價：雙 port 被佔滿，不能管線化，小封包跟不上"]
    rows.forEach((text, i) => {
      const y = 330 + i * 160, at = 0.45 + i * 0.15
      S.reveal(S.el("num", `${i + 1}`, [140, y]), at)
      S.reveal(S.el("big", text, [230, y]), at)
      S.reveal(S.el("rule", "", [140, y + 110, 1640]), at, { dy: 0 })
    })
  },
  end(S) {
    S.reveal(S.el("center", "謝謝", [0, 300]), 0.2).style.cssText += "font-size:110px;line-height:140px;font-weight:500"
    S.reveal(S.el("center quiet", "Fast, Scalable, and Programmable Packet Scheduler in Hardware", [0, 560]), 0.4).style.cssText += "font-size:32px;line-height:48px"
    S.reveal(S.el("center quiet", "SIGCOMM 2019，doi 10.1145/3341302.3342090", [0, 620]), 0.5).style.cssText += "font-size:28px;line-height:40px"
    S.reveal(S.el("center mono quiet", "github.com/vishal1303/PIEO-Scheduler", [0, 700]), 0.6)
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
  const name = (i) => (i >= 0 && SCENES[i].section ? `PIEO　${SCENES[i].section}` : "")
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
