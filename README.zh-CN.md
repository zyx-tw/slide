<div align="center">

<h1>slide</h1>

<p><strong>演示是一段有 checkpoint 的影片。Agent 写影片，框架守住底线。</strong></p>

[![CI](https://img.shields.io/github/actions/workflow/status/zyx-tw/slide/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/zyx-tw/slide/actions)
[![License](https://img.shields.io/github/license/zyx-tw/slide?style=flat-square)](LICENSE)

[English](README.md) | [繁體中文](README.zh-TW.md) | **简体中文**

</div>

![strip 工具输出的 6 格：一个 checkpoint 的进场](docs/strip.png)

给让 agent 做演示的人。一个 checkpoint（可以停下来的地方）就是一个网页，agent 可以用 CSS、three.js、GSAP 或任何技术，讲者拿到的按键永远相同。

## 功能

- **把任何网页当幻灯片播**：每个 checkpoint 是一个 HTML 文件，有进场段和循环段。
- **换页不切画面**：上一个 checkpoint 的最后一格，和下一个的第 0 格逐像素相同。
- **原路倒回去**：“上一页”把进场倒着播。
- **时间由播放器决定**：时钟、计时器、随机数都由播放器给，第 57 格每次都是同一张图。
- **上台前抓出坏掉的 deck**：`check` 报告接缝不合、循环跳动、字太小、对比不足。

## 快速开始

```sh
git clone https://github.com/zyx-tw/slide && cd slide
node server.mjs
```

打开 http://localhost:8080，选一份 deck，按右方向键。

## 用法

播放器按键：

| 按键或触控 | 动作 |
|-----|------|
| 右、空白 | 下一个 checkpoint，在循环的下一个出口格离开 |
| 左 | 上一个 checkpoint，进场倒着播 |
| Enter | 从第 0 格重播这一页的进场，播完停在 hold；2 个窗口一起重播 |
| F | 讲者模式：第 1 次打开讲者窗口，在幻灯片窗口再按 1 次就全屏幕 |
| H | 画笔 |
| 点右半边、往左滑 | 下一个 checkpoint，同右键 |
| 点左半边、往右滑 | 上一个 checkpoint，同左键 |
| 全屏幕时或在小幻灯片上拖动鼠标 | 荧光笔：笔迹 3 秒后淡出；单纯点一下照样翻页 |

讲者模式有 2 个窗口。幻灯片窗口给观众看：共享它，或放到投影机。讲者窗口左边是同步的小幻灯片，右边是讲稿，上方是页码与第 1 次翻页后的时间。在讲者窗口按键或点小幻灯片就翻页，鼠标在小幻灯片上移动，两边都会出现激光红点。打开窗口会用掉那次按键，Chrome 也会在同一个屏幕打开新窗口时离开全屏幕，所以全屏幕要在幻灯片窗口再按 1 次 F；讲者窗口会提示到完成为止。讲者窗口开着时由它计时，点幻灯片窗口只会把它带到前面。

做一份 deck：把 `<name>/deck.json` 和它的 checkpoint 文件放进 deck 目录（`SLIDE_DECKS`，默认 `decks/`）。`/` 的列表会列出它，`/<name>` 播放它。在运行中的服务上，agent 用 MCP 写 deck，写完马上能播，不用 build。

```json
{
  "title": "列表上的名字",
  "fps": 60,
  "size": [1920, 1080],
  "checkpoints": [
    { "id": "paper", "file": "cp/paper.html", "enter": 72, "hold": 60, "exits": [0], "notes": "这里要讲的话。" }
  ]
}
```

`enter` 是进场的格数。`hold` 是循环的格数。`exits` 是循环里“下一页”可以离开的格。

不开屏幕看 deck：

```sh
npm ci && npx playwright install chromium
node tools/check.mjs demo                         # 所有问题，JSON 格式
node tools/render.mjs demo film hold film.png      # 一格
node tools/strip.mjs demo film 0 hold strip.png 6  # 一段画面排成一张图
```

用 MCP 把同一组工具交给 agent：

```sh
claude mcp add slide -- node /path/to/slide/tools/mcp.mjs
claude mcp add --transport http slide https://slide.zyx.tw/mcp --header "Authorization: Bearer $SLIDE_TOKEN"
```

运行服务：`SLIDE_DECKS=/data/decks SLIDE_TOKEN=<token> node app.mjs`。它提供播放器，并在 `/mcp` 提供工具给带 token 的人。

## 设定

| 键 | 设定什么 | 默认 |
|-----|------|---------|
| `PORT` | 服务器的 port | `8080` |
| `SLIDE_DECKS` | deck 的目录，服务器、工具和服务都读它 | `decks` |
| `SLIDE_TOKEN` | `app.mjs` 的 `/mcp` bearer token，没设就关闭 `/mcp` | 无 |
| `SLIDE_CHROME` | 工具启动的 Chromium | Playwright 安装的那个 |

## 运作方式

```mermaid
flowchart LR
  A[deck.json 与 checkpoint 文件] --> B[播放器：每个 checkpoint 一个 iframe，共用一个格数时钟] --> C[画面 = f（checkpoint，格数）]
```

播放器把每个 checkpoint 载入自己的 iframe，并在它的程序前面放 `shim.js`。shim 换掉时钟、计时器、`requestAnimationFrame`、`Math.random`、CSS 动画和 GSAP ticker，所以每个 checkpoint 显示哪一格由播放器决定。deck 是一个目录里的文件，服务不存其他东西。

给 AI agent 的事实与开发方式見 [README.md](README.md#for-ai-agents)。

## 许可

[MIT](LICENSE)
