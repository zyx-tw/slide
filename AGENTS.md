# AGENTS.md

Rules for changing this repository.

## Layout

- `server.mjs`: the whole web server. It keeps no state.
- `site/`: the menu (`menu.html`), the player (`index.html`), the clock takeover (`shim.js`) and shared libraries (`vendor/`).
- `decks/<name>/`: one deck. `deck.json` plus its checkpoint files. Every deck here ships in the image and is public at `/<name>`.
- `test/broken/`: a deck that must fail `check`. It never ships.
- `tools/`: `check`, `render`, `strip`, `pair`, `accept` and the MCP server. They share `lib.mjs` and `checks.mjs`.

## Rules

1. The picture is a function of the checkpoint and the frame. Do not add a code path where wall time, network order or history changes a frame.
2. A checkpoint reads time only through `performance.now`, `Date`, timers, `requestAnimationFrame`, CSS animations, WAAPI or GSAP. Add a new source of time to `site/shim.js` first.
3. A change to `site/` or `tools/` passes `npm run accept` (29 of 29). A change to a deck passes `npm run check`.
4. A new check gets a case in `test/broken/` that makes it fail.
5. A deck uses shared libraries from `/vendor/`. A library that only one deck needs goes into that deck.
6. A deck in this repository takes its colours from `/theme.css` (soft white paper, warm ink), unless its owner asks for another look. The framework does not enforce a theme.
7. A deck is a full talk, not a teaser: a cover, an outline, sections that go from the overview to the details, a recap and an ending. A content page is about half text and half picture, and shows its section and page number. Write complete sentences a reader can follow without the speaker.
8. Text in a checkpoint is 24 px or more at 1920 by 1080 and has a contrast of 3 or more.
9. Tools print JSON on stdout and exit 1 on a problem. An error names the cause and the fix.
10. Run the tools on Linux with software WebGL (the default flags in `tools/lib.mjs`), so pixels compare across machines.

## Deploy

A merge to `main` ships the image to the Carrel service `slide` in the tenant `zyx1121`, behind https://slide.zyx.tw. The workflows are in `.github/workflows/`.
