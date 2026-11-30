// The talk, in order: every scene with its section, its speaker notes and its picture.
// `node decks/carrel/gen.mjs` writes deck.json and the cp/<id>.html files from this list.
// `loop` marks a scene whose picture keeps moving while it holds.
import { RX, RW, breathe, clamp, ease, lerp, runner } from "./kit.js"

export const TITLE = "Carrel：實驗室叢集上，每個人的角落"

// A content page: a title and lines of text on the left. The picture is drawn after it.
const page = (S, title, lines, opts) => {
  S.title(title)
  S.lines(lines, opts)
}
// The first page of a section: its number, its name and what it covers.
const opener = (n, title, items) => (S) => {
  S.reveal(S.el("secn", n, [140, 250]), 0.2)
  S.reveal(S.el("sect", title, [140, 380]), 0.3)
  S.reveal(S.el("rule", "", [140, 540, 1640]), 0.4, { dy: 0 })
  items.forEach((text, i) => S.reveal(S.el("p quiet", text, [140 + Math.floor(i / 4) * 820, 590 + (i % 4) * 78, 780]), 0.5 + i * 0.06))
}
// Numbered rows across the page: the outline and the recaps.
const rows = (S, title, texts, { y = 300, dy = 118 } = {}) => {
  S.title(title)
  texts.forEach((text, i) => {
    const top = y + i * dy, at = 0.4 + i * 0.1
    S.reveal(S.el("num", `0${i + 1}`, [140, top]), at)
    S.reveal(S.el("big", text, [260, top]), at)
    S.reveal(S.el("rule", "", [140, top + dy - 28, 1640]), at, { dy: 0 })
  })
}

export const TALK = [
  {
    id: "cover",
    section: "",
    loop: true,
    notes: ["大家好，今天介紹 Carrel。", "它把實驗室的叢集，變成每個人自己的角落。", "這場會從為什麼需要它，一路講到怎麼部署服務。"],
    build(S) {
      const desk = S.reveal(S.desk(960, 250, 1.7, true), 0.15)
      breathe(S, desk)
      S.reveal(S.el("center", "Carrel", [0, 440]), 0.35).style.cssText += "font-size:150px;line-height:180px;font-weight:500"
      S.reveal(S.el("center", "實驗室叢集上，每個人自己的角落", [0, 650]), 0.55).style.cssText += "font-size:44px;line-height:64px"
      S.reveal(S.el("center quiet", "NYCU WinLab", [0, 930]), 0.75).style.cssText += "font-size:28px;line-height:40px"
    },
  },
  {
    id: "outline",
    section: "大綱",
    notes: ["今天分 7 段。", "前 3 段是觀念：為什麼需要、核心概念、架構。", "後 4 段是實際怎麼用：開機器、日常管理、網路，最後是部署。"],
    build: (S) =>
      rows(S, "大綱", ["為什麼需要 Carrel", "核心概念：tenant 與配額", "架構：1 個端點，背後一座叢集", "開機器：從連線到 SSH", "日常管理：電源、快照、救援", "網路與對外：隔離、網域、port", "部署與自動化：app 與 service"], { y: 290, dy: 98 }),
  },

  // 01
  {
    id: "s1",
    section: "",
    notes: ["第 1 段，先講問題。", "沒有平台的時候，共用一座叢集會遇到什麼事。"],
    build: opener("01", "為什麼需要 Carrel", ["共用叢集的 3 個問題", "成員真正要的東西", "Carrel 不做的事"]),
  },
  {
    id: "why",
    section: "01 為什麼",
    notes: ["沒有平台的時候，大家共用一座 Proxmox 叢集。", "開機器要找管理員，資源誰用多少說不清楚。", "要對外服務，網域、憑證、port 都得自己來。"],
    build(S) {
      page(S, "共用一座叢集，會卡在 3 件事", ["開機器要找管理員，或自己學 Proxmox。", "誰用了多少資源，說不清楚。", "要對外服務，網域、憑證、port 都得自己處理。"])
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
  },
  {
    id: "goal",
    section: "01 為什麼",
    notes: ["成員其實不想管叢集。", "他要的只有 2 樣：一行 SSH 指令，和一個服務網址。", "所以 Carrel 的定位就是一句話：跟 agent 要機器，拿回 SSH 指令。"],
    build(S) {
      page(S, "成員要的只有 2 樣東西", ["成員不想管叢集，只想要一台連得上的機器。", "Carrel 的定位是一句話：跟 agent 要機器，拿回 SSH 指令，不用碰 Proxmox。", "介面就是你的 agent：Claude Code、Codex，或任何 MCP 用戶端。"])
      const pairs = [["幫我開一台 VM 做作業", "ssh sdn-hw.你"], ["把它放上網", "https://demo.你.winlab.tw"]]
      pairs.forEach(([say, get], i) => {
        const y = 320 + i * 280, at = 0.5 + i * 0.25
        S.reveal(S.el("panel", "", [RX, y, RW, 240]), at)
        S.reveal(S.el("label", "你說", [RX + 44, y + 40]), at + 0.1)
        S.reveal(S.el("cell", say, [RX + 200, y + 36]), at + 0.1)
        S.reveal(S.el("rule", "", [RX + 44, y + 120, RW - 88]), at + 0.1, { dy: 0 })
        S.reveal(S.el("label", "你拿到", [RX + 44, y + 150]), at + 0.2)
        S.reveal(S.el("mono", get, [RX + 200, y + 146]), at + 0.2)
      })
    },
  },
  {
    id: "notfor",
    section: "01 為什麼",
    notes: ["先講清楚它不做什麼。", "它不是公有雲，也不是 container 編排平台。", "範圍收得小，核心才做得穩。"],
    build(S) {
      page(S, "Carrel 不做的事", ["範圍收得小，核心才做得穩。", "宣告式的 container 編排，不在這裡做。", "成員的機器是成員的：管理員不進去看。"])
      S.table([["它不是", "而是"], ["公有雲", "1 套安裝服務 1 個組織"], ["container 編排平台", "能 SSH 進去手改的機器"], ["給人按的網頁後台", "入口只有 MCP"], ["綁硬體或房間的服務", "那些留在平台外"]], [0, 390], { y: 320, dy: 110, cls: ["cell s", "cell s"] })
    },
  },

  // 02
  {
    id: "s2",
    section: "",
    notes: ["第 2 段是核心概念。", "名字的由來，還有 tenant 和配額這 2 個詞。"],
    build: opener("02", "核心概念", ["書桌的比喻", "tenant 裡有什麼", "個人與專案", "預設配額", "配額與實體容量", "申請流程"]),
  },
  {
    id: "concept",
    section: "02 核心概念",
    loop: true,
    notes: ["Carrel 這個字，是圖書館留給一位研究生的書桌。", "我們把這個想法搬到叢集上。", "每位成員有自己的空間，不用排隊，也不互相干擾。"],
    build(S) {
      page(S, "Carrel：圖書館留給研究生的那張書桌", ["圖書館的 carrel 是一張有隔板的書桌，分給一位研究生專用。", "這個平台把同樣的想法搬到叢集上。", "每位成員有自己的空間：不用排隊，也不互相干擾。"])
      for (let i = 0; i < 12; i++) {
        const mine = i === 5
        const d = S.reveal(S.desk(1100 + (i % 4) * 200, 420 + Math.floor(i / 4) * 170, 0.82, mine), mine ? 0.45 : 0.6 + Math.abs(i - 5) * 0.04, { dy: 0 })
        if (mine) breathe(S, d)
      }
    },
  },
  {
    id: "tenant",
    section: "02 核心概念",
    notes: ["這個角落在平台裡叫 tenant。", "裡面有 4 樣東西：配額、私有網路、公開 port 和網域。", "平台上所有資源，都屬於某一個 tenant。"],
    build(S) {
      page(S, "一個角落裡有 4 樣東西", ["角落在平台裡叫 tenant（租戶）。", "機器、網路、port 和網域，都屬於某一個 tenant。", "所以用量算得清楚，彼此也隔得開。"])
      const tiles = [["配額", "CPU、記憶體、硬碟"], ["私有網路", "自己的網段"], ["公開 port", "TCP 與 UDP 對外"], ["網域", "*.你.winlab.tw"]]
      tiles.forEach(([a, b], i) => {
        const el = S.reveal(S.el("tile", "", [RX + (i % 2) * 390, 310 + Math.floor(i / 2) * 280, 370, 250]), 0.55 + i * 0.12)
        el.innerHTML = `<b>${a}</b><span>${b}</span>`
      })
    },
  },
  {
    id: "tenants2",
    section: "02 核心概念",
    notes: ["tenant 有 2 種。", "個人的在第 1 次使用時自動建立，不用申請。", "專案的由專案成員共用，配額分開算。"],
    build(S) {
      page(S, "個人 tenant 和專案 tenant", ["登入就代表同意使用規範；第 1 次使用時，個人 tenant 自動建立。", "專案的成員共用一個專案 tenant，配額和個人的分開算。", "動個人的資源不用指定 tenant，動專案的才要。"])
      const groups = [["個人 tenant", 1, ["sdn-hw", "sandbox"]], ["專案 tenant", 3, ["app", "db", "ci"]]]
      groups.forEach(([name, people, machines], i) => {
        const x = RX + i * 390, at = 0.5 + i * 0.2
        S.reveal(S.el("panel", "", [x, 320, 370, 540]), at)
        S.reveal(S.el("th", name, [x + 36, 350]), at + 0.1)
        S.reveal(S.el("label", "成員", [x + 36, 420]), at + 0.15)
        for (let p = 0; p < people; p++) S.pt(x + 56 + p * 56, 492, at + 0.15 + p * 0.04)
        S.reveal(S.el("label", "機器", [x + 36, 546]), at + 0.25)
        machines.forEach((m, j) => S.chip(x + 36, 600 + j * 76, 298, m, at + 0.25 + j * 0.05))
      })
    },
  },
  {
    id: "quota",
    section: "02 核心概念",
    notes: ["每個 tenant 有一份預設配額。", "8 台機器、16 個 vCPU、32 GiB 記憶體、200 GiB 硬碟。", "想知道自己用了多少，叫 agent 跑 whoami。"],
    build(S) {
      page(S, "每個 tenant 的預設配額", ["個人和專案 tenant 的預設值一樣。", "8 台 tiny 只用掉 8 vCPU、8 GiB 記憶體和 80 GiB 硬碟。", "whoami 會列出每一項的已用、上限和剩餘。", "不夠用時，用 quota_request 申請。"])
      S.table([["項目", "上限"], ["機器", "8 台"], ["vCPU", "16"], ["記憶體", "32 GiB"], ["硬碟", "200 GiB"], ["公開 port", "10 個"], ["網域", "10 個"], ["私有網路", "4 個"], ["快照", "4 個，共 200 GiB"]], [0, 380], { y: 296, dy: 68, step: 0.06 })
    },
  },
  {
    id: "admission",
    section: "02 核心概念",
    notes: ["配額是上限，不是保留。", "所有人的配額加起來，可以超過實體容量。", "所以建立的時候，平台還會看節點實際放不放得下。"],
    build(S) {
      page(S, "配額是上限，不是保留", ["所有 tenant 的配額加起來可以超過實體容量，因為多數時候大家沒在用。", "所以建立和加大時，平台還會檢查節點的實際容量。", "關機或暫停的機器，仍然佔著 CPU 和記憶體的保留量。", "要釋放，就刪除機器，或在關機時縮小。"])
      S.reveal(S.el("label", "所有 tenant 的配額總和", [RX, 330]), 0.5)
      S.reveal(S.el("bar dash", "", [RX, 376, 760, 84]), 0.5)
      S.reveal(S.el("label", "節點的實體容量", [RX, 510]), 0.7)
      S.reveal(S.el("bar", "", [RX, 556, 540, 84]), 0.7)
      S.reveal(S.el("bar fill", "", [RX, 556, 300, 84]), 0.9)
      S.reveal(S.el("label", "已分配的機器", [RX, 652]), 0.9)
      S.line(RX + 540, 350, RX + 540, 700, 1.05, { arrow: false, dim: true })
      S.reveal(S.el("label", "超過這條線的配額：帳面上有，不保證開得出來", [RX, 760]), 1.05)
    },
  },
  {
    id: "requests",
    section: "02 核心概念",
    notes: ["預設不夠，就申請。", "配額、特殊網域、固定 port、公開 IP，4 種走同一個流程。", "管理員核准後，結果會出現在你下一次的工具回應裡。"],
    build(S) {
      page(S, "超出預設的，用申請", ["4 種申請走同一個流程：配額、特殊網域、固定 port、公開 IP。", "申請要寫理由；配額可以附上到期日。", "到期後上限回到原值：現有的機器繼續跑，只擋住再加大。"])
      S.flow([["你的 agent 提出申請", "quota_request 等 4 種"], ["管理員收到通知", "email"], ["核准或退回", "一次工具呼叫"], ["結果回到你這裡", "下一次工具回應"]], { run: 1.2 })
    },
    loop: true,
  },

  // 03
  {
    id: "s3",
    section: "",
    notes: ["第 3 段講架構。", "你說一句話之後，背後發生了什麼。"],
    build: opener("03", "架構", ["1 個端點", "控制層與資料層", "唯一的事實來源", "登入與續期", "operation", "什麼叫完成"]),
  },
  {
    id: "arch",
    section: "03 架構",
    loop: true,
    notes: ["成員不直接碰 Proxmox。", "Agent 連到 1 個 MCP 端點，用 WinLab 帳號登入。", "Carrel 檢查配額，再去叢集上建立和設定。"],
    build(S) {
      page(S, "你只跟 1 個端點說話", ["Agent 連到 carrel.winlab.tw/mcp。", "用 WinLab 帳號登入（Keycloak）。", "Carrel 先檢查配額，再去操作 Proxmox。", "你不需要 Proxmox 的帳號。"])
      S.flow([["你的 agent", "Claude Code、Codex"], ["MCP 端點", "carrel.winlab.tw/mcp"], ["Carrel", "配額、網路、網域"], ["Proxmox VE 叢集", "VM 與 container"]], { y: 290, labels: ["WinLab 帳號登入", "檢查配額", "建立與設定"], run: 1.3 })
    },
  },
  {
    id: "planes",
    section: "03 架構",
    notes: ["Carrel 分成 2 層。", "控制層管資料庫和決策，資料層是真的在跑機器的節點。", "B09 這個站點有 4 個節點。"],
    build(S) {
      page(S, "控制層和資料層", ["控制層保存資料庫、提供 MCP，決定配額和機器放在哪個節點。", "資料層是站點裡的節點：跑機器，也送流量。", "B09 站點是 4 個節點組成的 Proxmox VE 叢集。", "對外的流量經過 gateway，它負責 TLS 和 tenant 的 DNS。"])
      S.box(RX + 130, 300, 500, 110, "控制層", "資料庫、MCP、配額與放置", 0.5)
      for (let i = 0; i < 4; i++) {
        const x = RX + i * 195
        S.line(RX + 380, 418, x + 87, 512, 0.7 + i * 0.05)
        S.box(x, 520, 175, 120, `節點 ${i + 1}`, "VM、CT", 0.7 + i * 0.05)
        S.line(RX + 380, 742, x + 87, 648, 0.95 + i * 0.05)
      }
      S.box(RX + 130, 750, 500, 110, "Gateway", "TLS、tenant 的 DNS", 0.95)
    },
  },
  {
    id: "truth",
    section: "03 架構",
    loop: true,
    notes: ["平台的資料庫是唯一的事實來源。", "防火牆、NAT、DNS 這些，全部從資料庫推導。", "有一支對帳程式，會把實際狀態修回資料庫描述的樣子。"],
    build(S) {
      page(S, "資料庫是唯一的事實來源", ["Proxmox 狀態、防火牆、NAT、DNS 紀錄和 proxy 路由，全部從資料庫推導出來。", "Reconciler（對帳程式）會把實際狀態修回資料庫描述的樣子。", "沒有人手改這些衍生的規則。", "這是舊主機的教訓：手改的 NAT 規則，曾在開機時整批失效。"])
      S.box(RX + 230, 310, 300, 110, "資料庫", "", 0.5)
      const names = ["Proxmox", "防火牆", "NAT", "DNS", "路由"]
      names.forEach((name, i) => {
        const x = RX + i * 153
        S.line(RX + 380, 428, x + 74, 592, 0.7 + i * 0.05)
        S.box(x, 600, 148, 90, name, "", 0.7 + i * 0.05)
      })
      S.reveal(S.el("label", "Reconciler 定期對帳，把下面這些修回資料庫的樣子", [RX, 740, RW]), 1.0).style.textAlign = "center"
      runner(S, [[RX + 380, 428], [RX + 380, 592]], 1.1)
    },
  },
  {
    id: "login",
    section: "03 架構",
    notes: ["登入只要做一次。", "Access token 只有 5 分鐘，但用戶端會自動續期。", "要收回權限，到帳號後台撤銷就好。"],
    build(S) {
      page(S, "登入一次，之後自動續期", ["登入走 OAuth，帳號就是實驗室的 Keycloak 帳號。", "Access token 只有 5 分鐘，用戶端會自動換新的。", "到帳號後台撤銷 Carrel，就不能再續期。", "離開實驗室後，續期也會被擋下。"])
      S.steps([["在瀏覽器登入 1 次", "用 WinLab 帳號"], ["拿到 access token", "效期 5 分鐘"], ["用戶端自動續期", "不用再開瀏覽器"], ["撤銷，或離開實驗室", "續期停止，舊 token 5 分鐘後失效"]], { dy: 140 })
    },
  },
  {
    id: "operation",
    section: "03 架構",
    notes: ["每個會改動狀態的呼叫，都是一個 operation。", "它最多等 55 秒，快的操作一次就回結果。", "慢的會給你一個 ID，之後再查。"],
    build(S) {
      page(S, "每個變更都是一個 operation", ["會改動狀態的呼叫最多等 55 秒，快的操作一次就結束。", "還沒好就回傳 operation ID，用 operation_get 接著等。", "排隊不等於成功，也不代表容量已經保留。", "連線斷了，已接受的工作不會取消；用同一個 idempotency_key 重送，拿回的是原本那個工作。"])
      S.box(RX, 340, 200, 90, "queued", "", 0.5)
      S.line(RX + 208, 385, RX + 272, 385, 0.6)
      S.box(RX + 280, 340, 200, 90, "running", "", 0.65)
      S.line(RX + 488, 385, RX + 552, 385, 0.75)
      S.box(RX + 560, 340, 200, 90, "succeeded", "", 0.8)
      S.line(RX + 380, 438, RX + 552, 545, 0.9)
      S.box(RX + 560, 510, 200, 90, "failed", "", 0.95)
      S.reveal(S.el("label", "失敗後用 operation_retry 接著做", [RX, 535]), 0.95)
      S.table([["等待時間", "你拿到"], ["55 秒內完成", "直接是結果"], ["超過 55 秒", "operation ID"]], [0, 380], { y: 660, dy: 76, at: 1.05, cls: ["cell s", "cell s"] })
    },
  },
  {
    id: "ready",
    section: "03 架構",
    notes: ["Carrel 說完成，是驗證過的完成。", "VM 要 SSH 連得上，初始化也跑完，才算 ready。", "但它不會假裝知道你的應用好不好：沒檢查就明講沒檢查。"],
    build(S) {
      page(S, "「完成」是驗證過的完成", ["VM 要 SSH 連得上，而且 cloud-init 跑完，才算 ready。", "有私有網卡時，還要等網卡拿到位址。", "health_checks 可以檢查 systemd service、本機的 HTTP 或 TCP。", "沒加應用檢查時，結果會明講 not_checked：機器好了，不代表應用好了。"])
      const items = [["SSH 連得上", ""], ["cloud-init 跑完", "初始化完成"], ["私有網卡就緒", "有掛才檢查"], ["health_checks 通過", "有設才檢查"]]
      items.forEach(([a, b], i) => {
        const y = 330 + i * 140, at = 0.5 + i * 0.15
        S.check(RX + 8, y + 2, at + 0.1)
        S.reveal(S.el("cell", a, [RX + 90, y]), at)
        if (b) S.reveal(S.el("label", b, [RX + 90, y + 52]), at)
        S.reveal(S.el("rule", "", [RX, y + 110, RW]), at, { dy: 0 })
      })
    },
  },

  // 04
  {
    id: "s4",
    section: "",
    notes: ["第 4 段開始動手。", "從把 Carrel 接上 agent，到 SSH 進第 1 台機器。"],
    build: opener("04", "開機器", ["接上 agent", "一句話開機器", "VM 與 CT", "映像檔", "大小", "SSH 金鑰", "連線設定"]),
  },
  {
    id: "connect",
    section: "04 開機器",
    notes: ["第 1 步是把 Carrel 加進 agent。", "在終端機跑這 2 行，瀏覽器會跳出登入頁。", "登入後開一個新的 session 就能用。"],
    build(S) {
      page(S, "第 1 步：把 Carrel 加進 agent", ["在終端機跑下面 2 行（Claude Code）。", "瀏覽器跳出登入頁，用 WinLab 帳號登入。", "開一個新的 session，工具就在了。"], { w: 1640 })
      S.term(["claude mcp add --scope user --transport http carrel https://carrel.winlab.tw/mcp", "claude mcp login carrel"], { x: 140, y: 660, w: 1640, at: 0.85 })
    },
  },
  {
    id: "clients",
    section: "04 開機器",
    notes: ["不只 Claude Code。", "Codex 也是 2 行，其他 MCP 用戶端用同一個網址。", "連 MCP 都沒有的 script，可以直接打 HTTP。"],
    build(S) {
      page(S, "Codex 和其他用戶端也能接", ["Codex 用下面前 2 行，流程一樣：登入一次，再開新的 session。", "其他 MCP 用戶端用同一個網址，靠 OAuth discovery 自動設定。", "沒有 MCP 的 script 也行：每個工具同時是一條 HTTP 路由。"], { w: 1640, y: 300 })
      S.term(
        [
          "codex mcp add carrel --url https://carrel.winlab.tw/mcp --oauth-client-registration dcr",
          "codex mcp login carrel --oauth-client-registration dcr",
          ["curl -s -X POST https://carrel.winlab.tw/v1/tools/machine_get \\", "quiet"],
          ['  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \\', "quiet"],
          ["  -d '{\"machine\":\"web\"}'", "quiet"],
        ],
        { x: 140, y: 580, w: 1640, at: 0.85 },
      )
    },
  },
  {
    id: "create",
    section: "04 開機器",
    loop: true,
    notes: ["第 2 步，用一句話開機器。", "Agent 會呼叫 machine_create。", "平台確認 SSH 連得上，才回報完成。"],
    build(S) {
      page(S, "第 2 步：用一句話開機器", ["說出你要什麼，agent 會呼叫 machine_create。", "最少只要一個名字和一把公鑰。", "平台確認 SSH 連得上、初始化跑完，才回報完成。"])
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
      S.until(1.4)
      S.fx((t) => {
        const n = Math.round(clamp((t - 0.8) / 0.6) * chars.length)
        chars.forEach((c, i) => (c.style.visibility = i < n ? "inherit" : "hidden"))
      })
      const rest = ["machine_create {", '  name: "sdn-hw",', '  image: "ubuntu-24.04" }', "✓ Ready: 2 vCPU, 2 GiB, 20 GiB", "> ssh sdn-hw.你"]
      rest.forEach((text, i) => S.reveal(S.el(i < 3 ? "mono quiet" : "mono", text, [RX + 48, 350 + (i + 1) * 64 + (i > 2 ? 24 : 0)]), [1.5, 1.5, 1.5, 1.85, 2.1][i], { dy: 0, dur: 0.2 }))
      const cur = S.reveal(S.el("cur", "", [RX + 48 + 266, 350 + 5 * 64 + 24 + 7]), 2.1, { dy: 0, dur: 0.2 })
      S.fx((t, phase) => phase >= 0.5 && (cur.style.opacity = 0))
    },
  },
  {
    id: "kinds",
    section: "04 開機器",
    notes: ["機器有 2 種：VM 和 CT。", "要跑 Docker，或要開機時自動裝好東西，選 VM。", "CT 比較輕，適合小服務。"],
    build(S) {
      page(S, "VM 還是 CT", ["VM 是完整的虛擬機；CT 是比較輕的 container。", "要跑 Docker，或要開機時自動裝好應用，選 VM。", "CT 適合輕量的服務，建立後再用 SSH 設定。"])
      S.table([["", "VM", "CT"], ["登入帳號", "user", "root"], ["Docker", "可以", "請改用 VM"], ["自動安裝套件", "支援", "不支援"], ["暫停", "支援", "不支援"], ["預設 swap", "1 GiB", "沒有"]], [0, 330, 540], { y: 310, dy: 96, cls: ["cell s", "cell s", "cell s"] })
    },
  },
  {
    id: "images",
    section: "04 開機器",
    notes: ["映像檔決定機器裡有什麼。", "預設是精簡版，只有 SSH 和基本工具。", "要寫程式就選開發環境，Docker 和 Node 都裝好了。"],
    build(S) {
      page(S, "映像檔決定機器裡有什麼", ["debian-13-minimal 是預設：只有 SSH、自動安全更新和基本工具。", "debian-13 和 ubuntu-24.04 是準備好的開發環境。", "環境和大小是 2 件事：把 minimal 開大，裡面還是 minimal。", "catalog_get 會列出每個映像檔的環境和預設大小。"])
      const cards = [["debian-13-minimal", "預設大小 tiny", ["SSH、cloud-init", "curl、rsync"]], ["debian-13、ubuntu-24.04", "預設大小 small", ["GCC、make、CMake、Python", "Node.js 24、Docker、Git"]]]
      cards.forEach(([name, size, inside], i) => {
        const y = 310 + i * 290, at = 0.5 + i * 0.2
        S.reveal(S.el("panel", "", [RX, y, RW, 262]), at)
        S.reveal(S.el("th", name, [RX + 44, y + 32]), at + 0.1)
        S.reveal(S.el("label", size, [RX + 44, y + 84]), at + 0.1)
        inside.forEach((text, j) => S.reveal(S.el("cell s", text, [RX + 44, y + 136 + j * 52]), at + 0.2))
      })
    },
  },
  {
    id: "sizes",
    section: "04 開機器",
    notes: ["大小有 4 種預設。", "從 1 核 1 GiB 的 tiny，到 8 核 16 GiB 的 large。", "需要的話，CPU、記憶體、硬碟可以個別指定。"],
    build(S) {
      page(S, "機器有 4 種大小", ["每個映像檔有自己的預設大小。", "明確指定 size，就會取代映像檔的預設。", "cpu、memory_mb、disk_gb 可以再個別覆寫。", "VM 預設有 1 GiB swap，算在硬碟裡。"])
      S.table([["大小", "vCPU", "RAM", "硬碟"], ["tiny", "1", "1 GiB", "10 GiB"], ["small", "2", "2 GiB", "20 GiB"], ["medium", "4", "8 GiB", "40 GiB"], ["large", "8", "16 GiB", "80 GiB"]], [0, 250, 430, 600], { y: 320, dy: 100, step: 0.12 })
    },
  },
  {
    id: "keys",
    section: "04 開機器",
    notes: ["金鑰從哪裡來？平台依序找 3 個地方。", "最省事的是把公鑰放在實驗室 portal，之後什麼都不用傳。", "記得只傳公鑰。"],
    build(S) {
      page(S, "SSH 金鑰從哪裡來", ["建立機器時，平台依序找 3 個地方，用第 1 個有金鑰的。", "金鑰在建立當下複製進機器；之後在 portal 刪掉，不影響已經存在的機器。", "只傳公鑰。私鑰和 token 永遠不放進工具參數。"])
      S.steps([["請求裡的 ssh_keys", "只用在這一次建立"], ["tenant 存好的金鑰", "ssh_key_add 存一次，之後不用再傳"], ["實驗室 portal 的 Keys 頁", "portal.winlab.tw/keys"]], { y: 340, dy: 170 })
    },
  },
  {
    id: "alias",
    section: "04 開機器",
    notes: ["連線設定只要裝一次。", "Agent 會把回傳的設定併進你的 SSH config。", "之後打機器名字加 tenant 名字，就進得去。"],
    build(S) {
      page(S, "連線：裝一次設定，之後打短名字", ["建立完成會回傳 ssh_config 和 ssh_short。", "Agent 把這段設定併進 ~/.ssh/config，原有的項目不動。", "每台機器的 SSH 用掉 tenant 的 1 個公開 port。", "public_ssh=false 的機器不佔 port，改走平台的 jump host。"])
      S.term([["Host sdn-hw.你", "quiet"], ["  HostName carrel.winlab.tw", "quiet"], ["  User user", "quiet"], ["  Port （分配到的公開 port）", "quiet"], "", "> ssh sdn-hw.你"], { y: 330 })
    },
  },

  // 05
  {
    id: "s5",
    section: "",
    notes: ["第 5 段是機器開好之後的日常。", "開關機、調大小、快照，還有出事時怎麼救。"],
    build: opener("05", "日常管理", ["日常操作", "電源", "調整大小", "快照", "冰起來", "救援", "共用機器"]),
  },
  {
    id: "everyday",
    section: "05 日常管理",
    notes: ["日常操作也都是一句話。", "你不用記工具名稱，agent 會選。", "刪除要明確說出口，關機不會動到硬碟。"],
    build(S) {
      page(S, "日常操作都是一句話", ["不用記工具名稱，agent 會選。", "直接講機器的名字就好，不用先列清單。", "刪除要明確說出口，平台才會執行。"])
      const list = [["你說", "agent 呼叫"], ["看狀態、怎麼連", "machine_get"], ["開機、關機、重開", "machine_power"], ["加記憶體", "machine_resize"], ["存一份硬碟", "snapshot_create"], ["還原硬碟", "snapshot_rollback"], ["永久刪除", "machine_delete"]]
      S.table(list, [0, 400], { y: 300, dy: 84, cls: ["cell", "mono"] })
    },
  },
  {
    id: "power",
    section: "05 日常管理",
    notes: ["電源有 5 個動作，差別要分清楚。", "shutdown 是正常關機，stop 是強制斷電。", "pause 把 VM 凍在記憶體裡，主機斷電就沒了。"],
    build(S) {
      page(S, "關機、強制關機、暫停，差在哪裡", ["正常關機絕不會自己退成強制關機。", "關機和暫停都保留硬碟，也繼續佔著配額。", "重複送同一個動作是安全的：已經在那個狀態，就什麼都不做。", "CT 不支援暫停。"])
      S.table([["action", "發生什麼"], ["start", "開機，也能喚醒暫停的 VM"], ["shutdown", "正常關機，硬碟保留"], ["stop", "強制斷電，明說才用"], ["pause", "凍在記憶體，斷電就沒了"], ["reboot", "重開，等 SSH 就緒才回報"]], [0, 230], { y: 310, dy: 96, cls: ["mono", "cell s"] })
    },
  },
  {
    id: "resize",
    section: "05 日常管理",
    notes: ["調整大小：加大容易，縮小有條件。", "CPU 和記憶體要縮小，得先關機。", "硬碟只能加大。"],
    build(S) {
      page(S, "加大容易，縮小要先關機", ["machine_resize 只送要改的欄位。", "調降 CPU 或記憶體，機器要先關機；平台不會擅自停掉你的工作。", "硬碟只能加大，不能縮小。", "硬碟加大後，要確認分割區和檔案系統也跟著長大。"])
      S.table([["資源", "加大", "縮小"], ["vCPU", "可以", "先關機"], ["記憶體", "可以", "先關機"], ["硬碟", "可以", "不支援"]], [0, 300, 530], { y: 330, dy: 110 })
      S.reveal(S.el("label", "執行中的機器改 CPU 或記憶體，可能要重開才生效", [RX, 790]), 1.0)
    },
  },
  {
    id: "snapshot",
    section: "05 日常管理",
    notes: ["快照是存一份硬碟當下的內容。", "還原只還原硬碟，不含記憶體。", "空間只算快照獨佔的部分，所以通常很省。"],
    build(S) {
      page(S, "快照：存一份硬碟的當下", ["snapshot_create 存下硬碟現在的內容，snapshot_rollback 還原回去。", "還原的只有硬碟，不含記憶體和執行中的程式。", "每個 tenant 預設最多 4 個快照。", "空間只算快照獨佔的部分：40 GiB 的機器有 2 個快照、和硬碟差 3 GiB，就只算 3 GiB。"])
      S.reveal(S.el("label", "硬碟的內容，隨時間改變", [RX, 400]), 0.5)
      S.line(RX, 560, RX + 750, 560, 0.5)
      const marks = [[200, "快照 1"], [450, "快照 2"], [700, "現在"]]
      marks.forEach(([x, name], i) => {
        S.pt(RX + x, 560, 0.65 + i * 0.12)
        S.reveal(S.el("label", name, [RX + x - 60, 590, 120]), 0.65 + i * 0.12).style.textAlign = "center"
      })
      S.line(RX + 700, 500, RX + 462, 500, 1.1)
      S.reveal(S.el("mono s", "snapshot_rollback", [RX + 458, 440]), 1.1)
      S.reveal(S.el("label", "還原後，硬碟回到快照 2 的內容", [RX, 700]), 1.2)
    },
  },
  {
    id: "freeze",
    section: "05 日常管理",
    notes: ["暫時不用的機器，可以冰起來。", "它會被備份，然後從叢集移除，配額就還給你。", "要用的時候 thaw 回來，名字和位址都一樣。"],
    build(S) {
      page(S, "暫時不用的機器，先冰起來", ["machine_freeze 把關機的機器備份起來，確認備份完好，才從叢集移除。", "冰起來後，釋放 CPU、記憶體、硬碟和機器數的配額。", "名字、內部位址、網域和 port 都留著。", "machine_thaw 還原成同名、同位址的機器，回來時是關機狀態。"])
      S.box(RX, 400, 300, 220, "叢集", "佔一般的配額", 0.5)
      S.box(RX + 460, 400, 300, 220, "備份儲存", "只佔 frozen_gb", 0.7)
      S.line(RX + 310, 470, RX + 450, 470, 0.9)
      S.reveal(S.el("label", "freeze", [RX + 300, 420, 160]), 0.9).style.textAlign = "center"
      S.line(RX + 450, 560, RX + 310, 560, 1.05)
      S.reveal(S.el("label", "thaw", [RX + 300, 570, 160]), 1.05).style.textAlign = "center"
      S.reveal(S.el("label", "frozen_gb 預設 200 GiB，算的是機器設定的硬碟大小", [RX, 690]), 1.15)
    },
  },
  {
    id: "rescue",
    section: "05 日常管理",
    notes: ["金鑰全丟了，也救得回來。", "machine_reset_access 會把新的金鑰加回 VM。", "原有的金鑰和 host key 都不變。"],
    build(S) {
      page(S, "金鑰全丟了，也救得回來", ["所有金鑰都登不進 VM 時，用 machine_reset_access 重新加金鑰。", "要在 confirm 寫出機器的名字，表示你確定。", "機器上原有的金鑰留著，host key 也不變，用戶端不會跳警告。", "每次重設都記在稽核紀錄裡。"])
      S.steps([["把金鑰寫進 cloud-init", "用傳入的金鑰，或 tenant 存好的"], ["關機，再開機", "關不掉的 VM 不會被強制斷電"], ["新金鑰生效", "只適用 Carrel 設定的 VM，CT 不行"]], { y: 340, dy: 170 })
    },
  },
  {
    id: "shared",
    section: "05 日常管理",
    loop: true,
    notes: ["專案的機器，通常要讓整組人進得去。", "擁有者裝一次 carrel-keys，機器就會自己同步金鑰。", "有人離開專案，把他的金鑰移除，1 分鐘內失效。"],
    build(S) {
      page(S, "專案的機器，讓整組人進得去", ["機器一開始只信任建立者的金鑰。", "擁有者在機器上裝一次 carrel-keys。", "之後機器每分鐘拉一次 tenant 裡存好的金鑰。", "用 ssh_key_remove 移除的金鑰，1 分鐘內失效。"])
      S.box(RX, 420, 310, 180, "tenant 的金鑰", "ssh_key_add 存的", 0.5)
      S.box(RX + 470, 420, 290, 180, "機器", "carrel-keys", 0.7)
      S.line(RX + 460, 510, RX + 322, 510, 0.9)
      S.reveal(S.el("label", "每分鐘拉", [RX + 310, 450, 160]), 0.9).style.textAlign = "center"
      S.reveal(S.el("label", "建立時放進機器的金鑰，只有擁有者能移除", [RX, 680]), 1.0)
      runner(S, [[RX + 322, 510], [RX + 460, 510]], 1.1, 1)
    },
  },

  // 06
  {
    id: "s6",
    section: "",
    notes: ["第 6 段講網路。", "機器之間怎麼隔離，又怎麼讓外面連進來。"],
    build: opener("06", "網路與對外", ["tenant 之間的隔離", "restricted 模式", "一次部署一組機器", "網域", "port", "私有網路"]),
  },
  {
    id: "isolation",
    section: "06 網路與對外",
    notes: ["預設是隔離的。", "你的機器只收自己 tenant 的流量，別人連不進來。", "對外上網不受影響。"],
    build(S) {
      page(S, "tenant 之間，預設互不相通", ["每個 tenant 有自己的網段，機器只收同一個 tenant 的流量。", "其他 tenant、內部網段和節點本身，全部擋掉。", "對外上網不受影響。", "要讓另一個 tenant 連進來，用 peer_allow 明確開放。"])
      const names = ["tenant A", "tenant B"]
      names.forEach((name, i) => {
        const x = RX + i * 440, at = 0.5 + i * 0.2
        S.reveal(S.el("frame", "", [x, 380, 320, 320]), at)
        S.reveal(S.el("label", name, [x + 28, 396]), at)
        S.line(x + 110, 500, x + 210, 620, at + 0.15, { arrow: false })
        S.chip(x + 40, 472, 140, "機器", at + 0.1)
        S.chip(x + 140, 592, 140, "機器", at + 0.1)
        S.reveal(S.el("label", "可以上網", [x, 716, 320]), at + 0.2).style.textAlign = "center"
      })
      S.line(RX + 328, 540, RX + 432, 540, 1.0, { arrow: false, dim: true })
      S.cross(RX + 380, 540, 1.1)
      S.reveal(S.el("label", "擋掉", [RX + 320, 572, 120]), 1.1).style.textAlign = "center"
    },
  },
  {
    id: "restricted",
    section: "06 網路與對外",
    loop: true,
    notes: ["同一個 tenant 裡面，也可以再收緊。", "restricted 模式只收宣告過的連線。", "最常見的例子：資料庫只讓 app 連。"],
    build(S) {
      page(S, "只讓指定的機器連進來", ["預設是 tenant 模式：同一個 tenant 的機器互相連得到。", "restricted 模式只收 3 種流量：宣告過的連線、公開的 port 和網域、平台本身。", "例子：資料庫只讓 app 連 TCP 5432。", "它只過濾主要網卡；私有網路的網卡不受影響。"])
      S.box(RX, 350, 230, 100, "app", "", 0.5)
      S.box(RX, 650, 230, 100, "其他機器", "", 0.6)
      S.box(RX + 500, 490, 260, 120, "db", "restricted", 0.7)
      S.line(RX + 240, 410, RX + 490, 520, 0.9)
      S.reveal(S.el("label", "TCP 5432", [RX + 330, 400]), 0.9)
      S.line(RX + 240, 690, RX + 490, 580, 1.0, { dim: true })
      S.cross(RX + 365, 635, 1.1)
      runner(S, [[RX + 240, 410], [RX + 490, 520]], 1.2, 1)
    },
  },
  {
    id: "plan",
    section: "06 網路與對外",
    notes: ["一組機器可以一次描述完。", "先用 deployment_plan 預覽，再用 deployment_apply 建立。", "你只講意圖：哪些機器、誰能連誰、哪個要對外。"],
    build(S) {
      page(S, "一次描述一整組機器", ["deployment_plan 是預覽：算出配額前後的差異，不建立任何東西。", "deployment_apply 用同一份規格真的建立。", "失敗時預設 rollback，只清掉這次新建的資源。", "你不用選節點、bridge、VLAN 或 proxy。"])
      S.term([["machines:", "quiet"], "  app  ubuntu-24.04  restricted", "  db   debian-13     restricted", ["connections:", "quiet"], "  app → db  tcp 5432", ["publications:", "quiet"], "  app  https  sub: web"], { y: 310 })
      S.reveal(S.el("label", "這是規格的簡寫，實際是一份 JSON", [RX, 800]), 1.4)
    },
  },
  {
    id: "publish",
    section: "06 網路與對外",
    loop: true,
    notes: ["要讓外面連得到網頁，用 domain_add。", "DNS 和憑證平台會處理。", "它設定的是路由，你的應用本身通不通，要再測一次。"],
    build(S) {
      page(S, "讓外面連得到：網域", ["domain_add 發一個 https://名字.你.winlab.tw。", "DNS 紀錄和 TLS 憑證都由平台處理。", "Gateway 終結 TLS，再用 HTTP 轉給你的機器；WebSocket 也通。", "它只設定路由：應用本身通不通，要自己再測一次。"])
      S.reveal(S.el("mono", "https://demo.你.winlab.tw", [RX, 360, RW]), 0.5).style.textAlign = "center"
      S.reveal(S.el("label", "訪客", [RX + 4, 596]), 0.6)
      const c = S.dot(22)
      c.setAttribute("cx", 1048)
      c.setAttribute("cy", 540)
      S.reveal(c, 0.6, { dy: 0 })
      S.line(1082, 540, 1182, 540, 0.75)
      S.box(1190, 480, 270, 120, "Gateway", "HTTPS 與憑證", 0.75)
      S.line(1468, 540, 1532, 540, 0.9)
      S.box(1540, 480, 240, 120, "你的機器", "HTTP", 0.9)
      S.reveal(S.el("label", "一張萬用憑證，涵蓋 *.你.winlab.tw", [RX, 700, RW]), 1.1).style.textAlign = "center"
      runner(S, [[1082, 540], [1182, 540]], 1.2, 1)
    },
  },
  {
    id: "ports",
    section: "06 網路與對外",
    notes: ["不是網頁的服務，就開 port。", "每個 tenant 有 10 個公開 port，機器的 SSH 各佔 1 個。", "要固定的 port 號，得另外申請。"],
    build(S) {
      page(S, "不是網頁的服務，就開 port", ["port_open 開 TCP 或 UDP，平台分配一個公開 port。", "每個 tenant 有 10 個公開 port，每台機器的 SSH 用掉 1 個。", "開滿 8 台機器會剩 2 個；HTTPS 網域不佔 port。", "想要固定的 port（例如 25565），用 port_request 申請。"])
      S.reveal(S.el("label", "1 個 tenant 的 10 個公開 port（開滿 8 台機器時）", [RX, 340]), 0.5)
      for (let i = 0; i < 10; i++) S.box(RX + (i % 5) * 156, 400 + Math.floor(i / 5) * 156, 136, 136, i < 8 ? "SSH" : "可用", "", 0.55 + i * 0.05, i < 8 ? "box soft" : "box")
      S.reveal(S.el("label", "剩下的 2 個，可以開給 TCP 或 UDP 服務", [RX, 740]), 1.1)
    },
  },
  {
    id: "nets",
    section: "06 網路與對外",
    notes: ["最後是 2 個進階的網路功能。", "私有網路給網路實驗用，機器可以掛多張網卡。", "虛擬位址給高可用的服務用。"],
    build(S) {
      page(S, "進階：私有網路和虛擬位址", ["network_create 建一段私有的 L2 網路，機器可以掛多張網卡。", "預設是 managed 模式：平台發固定位址。", "raw_l2 模式自己管位址，給 Mininet 這類實驗用。", "vip_add 保留一個能在機器間移動的位址，給 keepalived 或 kube-vip。"])
      S.chip(RX + 280, 330, 200, "虛擬位址", 1.0)
      S.line(RX + 380, 394, RX + 380, 432, 1.0, { arrow: false })
      const names = ["cp1", "cp2", "cp3"]
      names.forEach((name, i) => {
        const x = RX + 30 + i * 250
        S.box(x, 440, 200, 100, name, "", 0.5 + i * 0.1)
        S.line(x + 100, 548, x + 100, 660, 0.6 + i * 0.1, { arrow: false })
      })
      S.line(RX, 660, RX + 760, 660, 0.8, { arrow: false })
      S.reveal(S.el("label", "私有網路：tenant 自己的 L2 網段", [RX, 680, RW]), 0.8).style.textAlign = "center"
    },
  },

  // 07
  {
    id: "s7",
    section: "",
    notes: ["最後一段：部署和自動化。", "讓機器跟著 repo 更新，還有不用開機器的 service。"],
    build: opener("07", "部署與自動化", ["push 就部署", "失敗自動退回", "環境變數組", "service", "service 的規格", "模式與觸發", "事件通知"]),
  },
  {
    id: "deploy",
    section: "07 部署與自動化",
    loop: true,
    notes: ["app_link 把一個 repo 綁到一台機器。", "之後每次 push，GitHub Actions 建置，新版自動上線。", "Repo 裡不用放任何 Carrel 的密鑰。"],
    build(S) {
      page(S, "push 就部署", ["app_link 把一個 repo 的分支綁到一台機器。", "每次 push，GitHub Actions 建置，產物成為一個新的 release。", "Repo 裡不放 Carrel 的密鑰：上傳靠 GitHub 簽發的短期 OIDC token。", "機器還是你的：照樣能 SSH 進去改。"])
      S.flow([["git push", ""], ["GitHub Actions", "建置並上傳"], ["Carrel", "存成 release"], ["你的機器", "新版上線"]], { y: 300, run: 1.2 })
    },
  },
  {
    id: "release",
    section: "07 部署與自動化",
    notes: ["新版壞了怎麼辦？它會自己退回。", "換版後平台會檢查 port 有沒有回應。", "沒過就切回上一版，還會把 log 給你。"],
    build(S) {
      page(S, "新版壞了，會自己退回", ["機器上的 carrel-deployd 主動向外拉新版；Carrel 不進你的機器。", "換版後檢查 port：60 秒內要有低於 500 的 HTTP 回應。", "檢查失敗就切回上一版，並回報最後 50 行 log。", "也可以用 app_rollback 手動退回。"])
      S.flow([["下載 release", ""], ["切到新版，重啟", ""], ["檢查 port", "60 秒內要有回應"], ["live", "沒過就退回上一版"]], { y: 300 })
    },
  },
  {
    id: "env",
    section: "07 部署與自動化",
    notes: ["密鑰可以存成一組，分給多個 app。", "值是加密的，Carrel 自己也讀不回來。", "之後換密鑰，上傳一次，每個 app 都會拿到。"],
    build(S) {
      page(S, "密鑰存一次，分給多個 app", ["env_upload 建一組環境變數，回傳一行上傳指令。", "env_access 指定哪些 app 可以讀這一組。", "值用各 app 在機器上產生的金鑰加密，Carrel 自己讀不回來。", "工具只顯示名稱和版本，不顯示值。"])
      S.box(RX, 480, 190, 120, ".env", "你的電腦", 0.5)
      S.line(RX + 198, 540, RX + 262, 540, 0.65)
      S.box(RX + 270, 480, 250, 120, "環境變數組", "加密保存", 0.7)
      const apps = ["app A", "app B"]
      apps.forEach((name, i) => {
        S.line(RX + 528, 540, RX + 592, 430 + i * 220, 0.9 + i * 0.1)
        S.box(RX + 600, 385 + i * 220, 160, 90, name, "", 0.9 + i * 0.1)
      })
    },
  },
  {
    id: "service",
    section: "07 部署與自動化",
    loop: true,
    notes: ["Service 是另一種算力。", "只給一個 image，不用開機器。", "沒請求時睡著不佔記憶體，請求來了約 100 ms 醒來。", "這份簡報就跑在上面。"],
    build(S) {
      page(S, "Service：有請求才醒", ["給一個 container image 就好，不用開機器。", "沒有請求時睡著，不佔記憶體。", "請求一來，約 100 ms 從快照醒來。", "這份簡報就跑在一個 service 上。"])
      S.reveal(S.el("label", "請求", [RX, 520]), 0.5)
      S.line(1100, 540, 1470, 540, 0.5, { arrow: false, dim: true })
      const box = S.box(1490, 450, 290, 180, "service", "", 0.5)
      const asleep = S.el("label", "睡著：不佔記憶體", [1490, 650, 290])
      const awake = S.el("label", "醒著：約 100 ms 醒來", [1490, 650, 290])
      asleep.style.textAlign = awake.style.textAlign = "center"
      S.until(1.45)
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
  },
  {
    id: "contract",
    section: "07 部署與自動化",
    notes: ["Service 的規格很小。", "一個會講 HTTP 的 image，不存狀態。", "部署時平台把它開起來、拍一張快照，然後讓它睡。"],
    build(S) {
      page(S, "Service 的規格很小", ["一個 linux/amd64 的 container image，在 $PORT（預設 8080）提供 HTTP。", "不存狀態：每個 instance 都從部署時的快照啟動。", "每個 instance 是一台 microVM，有自己的 kernel，隔離夠強。", "這和 Cloud Run 的規格相同，所以 image 搬得走。"])
      S.flow([["service_deploy", "給名字和 image"], ["拉 image，開機等就緒", ""], ["暫停，寫下快照", ""], ["asleep", "等第 1 個請求"]], { y: 300 })
    },
  },
  {
    id: "svcmodes",
    section: "07 部署與自動化",
    notes: ["Service 有 2 種模式。", "reuse 給一般網站，fresh 給不信任的程式。", "除了 HTTP，也能用 cron 排程來叫醒它。"],
    build(S) {
      page(S, "2 種模式，2 種觸發", ["reuse（預設）：1 個 instance 接多個請求，閒置 300 秒後停止。", "fresh：每個請求一台新的 instance，回應後銷毀。", "觸發可以是 HTTP（domain_add 指到 service），或 cron 排程。", "平台留最近 3 個版本，service_rollback 不用重建就能退回。"])
      S.table([["", "reuse", "fresh"], ["instance", "共用 1 個", "每個請求 1 個"], ["適合", "網站、API", "不信任的程式"], ["結束", "閒置後停止", "回應後銷毀"]], [0, 220, 480], { y: 330, dy: 110, cls: ["cell s", "cell s", "cell s"] })
    },
  },
  {
    id: "events",
    section: "07 部署與自動化",
    notes: ["部署好了，Carrel 會主動通知。", "加一個 webhook，事件就 POST 過來。", "不想開網址的話，也可以用串流讀。"],
    build(S) {
      page(S, "部署好了，Carrel 會通知你", ["不用反覆查 app_get 或 service_get。", "webhook_add 給一個 https 網址，事件就會 POST 過來。", "每個 POST 都有簽章，照 Standard Webhooks 驗證。", "送失敗會重試大約 8 小時；也能用 /v1/events 串流讀。"])
      S.table([["事件", "什麼時候"], ["app.release.live", "新版開始服務"], ["app.release.failed", "新版沒過檢查"], ["service.version.ready", "service 版本建好"], ["machine.operation.succeeded", "機器操作完成"], ["quota.warning", "配額用到 90%"]], [0, 430], { y: 310, dy: 96, cls: ["mono s", "cell s"] })
    },
  },

  // The end
  {
    id: "limits",
    section: "回顧",
    notes: ["用之前，有 5 件事要記得。", "這些都是設計上的取捨，不是 bug。", "記住了，就不會在半夜被嚇到。"],
    build: (S) => rows(S, "用之前，記得 5 件事", ["快照只存硬碟，不含記憶體。", "硬碟只能加大，不能縮小。", "關機的機器照樣佔配額；要釋放，就冰起來或刪除。", "冰起來的備份是唯一的一份，不是異地備份。", "Service 不存狀態；要留資料，就用機器。"]),
  },
  {
    id: "summary",
    section: "回顧",
    notes: ["回顧 5 件事。", "每個人一個 tenant，用說的操作。", "完成都驗證過，隔離是預設，部署不用碰 Proxmox。"],
    build: (S) => rows(S, "重點回顧", ["每個人一個 tenant：配額、網路、port、網域", "用說的操作：agent 走 1 個 MCP 端點", "「完成」都驗證過：SSH 連得上才回報", "隔離是預設：要互通或對外，都明確宣告", "從 push 部署到 service，都不用碰 Proxmox"]),
  },
  {
    id: "more",
    section: "回顧",
    notes: ["想知道更多，repo 裡有 4 份文件。", "成員看成員手冊就夠了。", "數字和工具清單會變，以文件和 agent 實際看到的為準。"],
    build(S) {
      page(S, "接下來讀什麼", ["這份簡報只講成員會用到的部分。", "細節和最新的數字，以 repo 裡的文件為準。", "工具清單以 agent 實際看到的為準。", "Repo：github.com/nycu-winlab/carrel"])
      S.table([["文件", "給誰"], ["docs/member-guide.md", "成員和他們的 agent"], ["docs/operator-handbook.md", "管理站點的人"], ["docs/developer-guide.md", "要改 Carrel 的人"], ["PLAN.md", "想看設計和決策的人"]], [0, 410], { y: 330, dy: 110, cls: ["mono s", "cell s"] })
    },
  },
  {
    id: "end",
    section: "",
    notes: ["想試的話，加這個端點就可以開始。", "謝謝大家。"],
    build(S) {
      S.reveal(S.el("center quiet", "現在就能開始", [0, 230]), 0.2).style.cssText += "font-size:40px;line-height:56px"
      S.reveal(S.el("center", "carrel.winlab.tw/mcp", [0, 310]), 0.35).style.cssText += "font-size:110px;line-height:140px;font-weight:500"
      S.reveal(S.el("center mono quiet", "claude mcp add --scope user --transport http carrel https://carrel.winlab.tw/mcp", [0, 500]), 0.55)
      S.reveal(S.el("center mono quiet", "claude mcp login carrel", [0, 556]), 0.65)
      S.reveal(S.el("center", "謝謝", [0, 760]), 0.85).style.cssText += "font-size:64px;line-height:80px;font-weight:500"
    },
  },
]
