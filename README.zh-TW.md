<div align="center">

<h1>slide</h1>

<p><strong>簡報是一段有 checkpoint 的影片。Agent 寫影片，框架守住底線。</strong></p>

[![CI](https://img.shields.io/github/actions/workflow/status/zyx-tw/slide/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/zyx-tw/slide/actions)
[![License](https://img.shields.io/github/license/zyx-tw/slide?style=flat-square)](LICENSE)

[English](README.md) | **繁體中文** | [简体中文](README.zh-CN.md)

</div>

![strip 工具輸出的 6 格：一個 checkpoint 的進場](docs/strip.png)

給讓 agent 做簡報的人。一個 checkpoint（可以停下來的地方）就是一個網頁，agent 可以用 CSS、three.js、GSAP 或任何技術，講者拿到的按鍵永遠相同。

## 功能

- **把任何網頁當投影片播**：每個 checkpoint 是一個 HTML 檔，有進場段和循環段。
- **換頁不切畫面**：上一個 checkpoint 的最後一格，和下一個的第 0 格逐像素相同。
- **原路倒回去**：「上一頁」把進場倒著播。
- **時間由播放器決定**：時鐘、計時器、亂數都由播放器給，第 57 格每次都是同一張圖。
- **上台前抓出壞掉的 deck**：`check` 回報接縫不合、循環跳動、字太小、對比不足。

## 快速開始

```sh
git clone https://github.com/zyx-tw/slide && cd slide
node server.mjs
```

打開 http://localhost:8080，選一份 deck，按右方向鍵。

## 用法

播放器按鍵：

| 按鍵或觸控 | 動作 |
|-----|------|
| 右、空白 | 下一個 checkpoint，在循環的下一個出口格離開 |
| 左 | 上一個 checkpoint，進場倒著播 |
| Enter | 從第 0 格重播這一頁的進場，播完停在 hold；2 個視窗一起重播 |
| F | 講者模式：第 1 次開講者視窗，在投影片視窗再按 1 次就全螢幕 |
| H | 畫筆 |
| 點右半邊、往左滑 | 下一個 checkpoint，同右鍵 |
| 點左半邊、往右滑 | 上一個 checkpoint，同左鍵 |
| 全螢幕時或在小投影片上拖曳滑鼠 | 螢光筆：筆跡 3 秒後淡出；單純點一下照樣翻頁 |

講者模式有 2 個視窗。投影片視窗給觀眾看：分享它，或放到投影機。講者視窗左邊是同步的小投影片，右邊是講稿，上方是頁碼與第 1 次翻頁後的時間。在講者視窗按鍵或點小投影片就翻頁，滑鼠在小投影片上移動，兩邊都會出現雷射紅點。開視窗會用掉那次按鍵，Chrome 也會在同一個螢幕開新視窗時離開全螢幕，所以全螢幕要在投影片視窗再按 1 次 F；講者視窗會提示到完成為止。講者視窗開著時由它計時，點投影片視窗只會把它帶到前面。

做一份 deck：把 `<name>/deck.json` 和它的 checkpoint 檔放進 deck 目錄（`SLIDE_DECKS`，預設 `decks/`）。`/` 的清單會列出它，`/<name>` 播放它。在執行中的服務上，agent 用 MCP 寫 deck，寫完馬上能播，不用 build。

```json
{
  "title": "清單上的名字",
  "fps": 60,
  "size": [1920, 1080],
  "checkpoints": [
    { "id": "paper", "file": "cp/paper.html", "enter": 72, "hold": 60, "exits": [0], "notes": "這裡要講的話。" }
  ]
}
```

`enter` 是進場的格數。`hold` 是循環的格數。`exits` 是循環裡「下一頁」可以離開的格。

不開螢幕看 deck：

```sh
npm ci && npx playwright install chromium
node tools/check.mjs demo                         # 所有問題，JSON 格式
node tools/render.mjs demo film hold film.png      # 一格
node tools/strip.mjs demo film 0 hold strip.png 6  # 一段畫面排成一張圖
```

用 MCP 把同一組工具交給 agent，可以在你的機器上跑，也可以連服務：

```sh
claude mcp add slide -- node /path/to/slide/tools/mcp.mjs
claude mcp add --transport http slide https://slide.zyx.tw/mcp --header "Authorization: Bearer $SLIDE_TOKEN"
```

跑服務：`SLIDE_DECKS=/data/decks SLIDE_TOKEN=<token> node app.mjs`。它提供播放器，並在 `/mcp` 提供工具給帶 token 的人。

## 設定

| 鍵 | 設定什麼 | 預設 |
|-----|------|---------|
| `PORT` | 伺服器的 port | `8080` |
| `SLIDE_DECKS` | deck 的目錄，伺服器、工具和服務都讀它 | `decks` |
| `SLIDE_TOKEN` | `app.mjs` 的 `/mcp` bearer token，沒設就關閉 `/mcp` | 無 |
| `SLIDE_CHROME` | 工具啟動的 Chromium | Playwright 安裝的那個 |

## 運作方式

```mermaid
flowchart LR
  A[deck.json 與 checkpoint 檔] --> B[播放器：每個 checkpoint 一個 iframe，共用一個格數時鐘] --> C[畫面 = f（checkpoint，格數）]
```

播放器把每個 checkpoint 載入自己的 iframe，並在它的程式前面放 `shim.js`。shim 換掉時鐘、計時器、`requestAnimationFrame`、`Math.random`、CSS 動畫和 GSAP ticker，所以每個 checkpoint 顯示哪一格由播放器決定。deck 是一個目錄裡的檔案，服務不存其他東西。

給 AI agent 的事實與開發方式見 [README.md](README.md#for-ai-agents)。

## 授權

[MIT](LICENSE)
