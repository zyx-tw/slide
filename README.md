<div align="center">

<h1>slide</h1>

<p><strong>A talk is a film with checkpoints. Agents write the film, the frame holds the floor.</strong></p>

[![CI](https://img.shields.io/github/actions/workflow/status/zyx-tw/slide/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/zyx-tw/slide/actions)
[![License](https://img.shields.io/github/license/zyx-tw/slide?style=flat-square)](LICENSE)

**English** | [繁體中文](README.zh-TW.md) | [简体中文](README.zh-CN.md)

</div>

![Six frames of the entry of one checkpoint, made by the strip tool](docs/strip.png)

For people who let an agent make their talk. A checkpoint is a web page, so the agent can use CSS, three.js, GSAP or anything else, and the player still gives the speaker the same keys every time.

## Features

- **Play any web page as a slide**: each checkpoint is one HTML file with an entry and a loop that holds.
- **Move without a cut**: the last frame of a checkpoint equals frame 0 of the next one, pixel for pixel.
- **Go back the way you came**: "previous" plays the entry in reverse.
- **Own the clock**: the player sets time, timers and random numbers, so frame 57 is the same picture on every run.
- **Catch a bad deck before the talk**: `check` reports broken seams, loops that jump, small text and low contrast.

## Quick start

```sh
git clone https://github.com/zyx-tw/slide && cd slide
node server.mjs
```

Open http://localhost:8080, pick a deck and press the right arrow.

## Usage

Keys in the player:

| Key or touch | Does |
|-----|------|
| Right, Space | Next checkpoint, at the next exit frame of the loop |
| Left | Previous checkpoint, with the entry in reverse |
| Enter | Replay the entry of this checkpoint from frame 0, then hold; both windows replay together |
| F | Presenter mode: the first press opens the presenter view, the next press (in the slide window) goes full screen |
| H | Pen |
| Tap on the right half, swipe left | Next checkpoint, as Right |
| Tap on the left half, swipe right | Previous checkpoint, as Left |
| Drag the mouse in full screen or on the small slide | Highlighter: the stroke fades out after 3 s; a click still turns the page |

Presenter mode is 2 windows. The slide window is what the audience sees: share it, or put it on the projector. The presenter view shows the same slide small, live, with its notes on the right, the page number and the time since the first page turn. Keys and clicks in the presenter view turn the page, and the mouse over the small slide is a laser dot on both slides. Opening a window uses up the key press, and Chrome leaves full screen when a page opens a window on the same display, so full screen takes a second F in the slide window; the presenter view says so until it is done. While the presenter view is open, it runs the clock, and a click in the slide window only brings that window to the front.

Make a deck: put `<name>/deck.json` and its checkpoint files in the deck directory (`SLIDE_DECKS`, `decks/` by default). The menu at `/` lists it and `/<name>` plays it. On a running service, an agent writes decks over MCP and they play at once, with no build.

```json
{
  "title": "Name in the menu",
  "fps": 60,
  "size": [1920, 1080],
  "checkpoints": [
    { "id": "paper", "file": "cp/paper.html", "enter": 72, "hold": 60, "exits": [0], "notes": "What to say here." }
  ]
}
```

`enter` is the length of the entry in frames. `hold` is the length of the loop. `exits` are the loop frames where "next" may leave.

A window that is not 16:9 shows more than the 1920x1080 stage. The player grows each checkpoint to the window, moves its page back to the centre, and sets `--slide-edge-x` and `--slide-edge-y` on its root: the extra width and height on each side, in stage pixels. A page that ignores them looks the same. A header or a footer that should keep its distance to the window edge uses `top: calc(56px - var(--slide-edge-y, 0px))`.

Look at a deck without a screen:

```sh
npm ci && npx playwright install chromium
node tools/check.mjs demo                         # every problem, as JSON
node tools/render.mjs demo film hold film.png      # one frame
node tools/strip.mjs demo film 0 hold strip.png 6  # a stretch as one image
```

Give the same tools to an agent over MCP, on your machine or from the service:

```sh
claude mcp add slide -- node /path/to/slide/tools/mcp.mjs
claude mcp add --transport http slide https://slide.zyx.tw/mcp --header "Authorization: Bearer $SLIDE_TOKEN"
```

Run the service: `SLIDE_DECKS=/data/decks SLIDE_TOKEN=<token> node app.mjs`. It serves the player and the tools at `/mcp`, for whoever sends the token.

## Configuration

| Key | Sets | Default |
|-----|------|---------|
| `PORT` | Port of the server | `8080` |
| `SLIDE_DECKS` | Directory of the decks, for the server, the tools and the service | `decks` |
| `SLIDE_TOKEN` | Bearer token of `/mcp` in `app.mjs`. Without it `/mcp` is off | none |
| `SLIDE_CHROME` | Chromium binary the tools start | the one Playwright installed |

## How it works

```mermaid
flowchart LR
  A[deck.json and checkpoint files] --> B[player: one iframe per checkpoint, one frame clock] --> C[picture = f of checkpoint and frame]
```

The player loads each checkpoint in its own iframe and puts `shim.js` in front of its code. The shim replaces the clock, the timers, `requestAnimationFrame`, `Math.random`, CSS animations and the GSAP ticker, so the player decides which frame every checkpoint shows. The decks are files in one directory, and the service keeps nothing else.

## For AI agents

Facts for coding agents and LLM tools. The rules for changing the code are in [AGENTS.md](AGENTS.md).

- **Summary**: A web player for talks made of checkpoints (HTML files with an entry and a loop), with tools that render and check them.
- **Type**: web
- **Interfaces**: HTTP `https://slide.zyx.tw/<deck>` and `/decks.json`, MCP `slide` (HTTP `https://slide.zyx.tw/mcp` with a bearer token, or stdio `node tools/mcp.mjs`), CLI `node tools/{check,render,strip,pair}.mjs`
- **Install**: `npm ci && npx playwright install chromium`
- **Run**: `node server.mjs`, or `node app.mjs` for the player with MCP
- **Verify**: `npm run accept` prints `29 of 29 passed`
- **Config**: `PORT`, `SLIDE_DECKS`, `SLIDE_CHROME`
- **Secrets**: `SLIDE_TOKEN`, the bearer token of `/mcp`
- **Limits**: One token writes every deck. Safari is not tested. Neighbour checkpoints mount on the main thread and can drop 1 to 4 frames when a hold starts.

## Development

```sh
git clone https://github.com/zyx-tw/slide && cd slide
npm ci && npx playwright install chromium
npm run accept && npm run check
```

CI runs the acceptance matrix, checks every deck, builds the image and probes it.

## License

[MIT](LICENSE)
