// The web server: the player and the decks. It keeps no state of its own: decks are files in a directory.
//   /                 the menu: every deck
//   /decks.json       the same list as JSON
//   /<deck>           the player with that deck
//   /decks/<deck>/... the files of a deck
//   /healthz          "ok"
// SLIDE_DECKS moves the decks out of the image, to a directory that outlives it.
import fs from "node:fs"
import http from "node:http"
import path from "node:path"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".mp4": "video/mp4",
  ".glb": "model/gltf-binary",
  ".wasm": "application/wasm",
}

// decks: one directory or several. The first one that has the file wins.
// handle(req, res, name) answers a request first, when it returns true.
export function serve({ port = 0, host = "127.0.0.1", site = path.join(here, "site"), decks = process.env.SLIDE_DECKS || path.join(here, "decks"), cache = false, handle } = {}) {
  const roots = [decks].flat().map((d) => path.resolve(d))
  // A file is served only when its real path, links followed, stays inside the root.
  const inside = (root, name) => {
    const file = path.join(root, name)
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return null
    let real, base
    try {
      real = fs.realpathSync(file)
      base = fs.realpathSync(root)
    } catch {
      return null
    }
    return real.startsWith(base + path.sep) && fs.statSync(real).isFile() ? file : null
  }
  const find = (name) => {
    if (name.startsWith("/decks/")) {
      for (const root of roots) {
        const file = inside(root, name.slice(7))
        if (file) return file
      }
      return null
    }
    if (name === "/") return path.join(site, "menu.html")
    const deck = name.match(/^\/([a-z0-9-]+)\/?$/)?.[1]
    if (deck && roots.some((root) => inside(root, `${deck}/deck.json`))) return path.join(site, "index.html")
    return inside(site, name)
  }
  // Only the first root is listed: the others hold decks that are not for an audience.
  const list = () =>
    (fs.existsSync(roots[0]) ? fs.readdirSync(roots[0], { withFileTypes: true }) : [])
      .filter((d) => d.isDirectory() && /^[a-z0-9-]+$/.test(d.name) && inside(roots[0], `${d.name}/deck.json`))
      .map((d) => {
        try {
          const deck = JSON.parse(fs.readFileSync(path.join(roots[0], d.name, "deck.json"), "utf8"))
          return { name: d.name, title: deck.title || d.name, checkpoints: deck.checkpoints?.length || 0, url: `/${d.name}` }
        } catch {
          return null
        }
      })
      .filter(Boolean)
      .sort((a, b) => a.name.localeCompare(b.name))
  const server = http.createServer(async (req, res) => {
    let name
    try {
      name = decodeURIComponent(new URL(req.url, "http://x").pathname)
    } catch {
      return res.writeHead(400).end()
    }
    if (handle && (await handle(req, res, name))) return
    if (name === "/healthz") return res.writeHead(200, { "content-type": "text/plain" }).end("ok")
    if (name === "/decks.json") return res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" }).end(JSON.stringify(list()))
    const file = find(name)
    if (!file) return res.writeHead(404, { "content-type": "text/plain" }).end("Not found")
    const head = {
      "content-type": TYPES[path.extname(file)] || "application/octet-stream",
      // Vendor files never change under one name. The rest is checked again on every load.
      "cache-control": !cache ? "no-store" : name.startsWith("/vendor/") ? "public, max-age=86400" : "no-cache",
    }
    if (req.method === "HEAD") return res.writeHead(200, head).end()
    // A file can go away between the check and the read: then the answer is 404, not a crash.
    const stream = fs.createReadStream(file)
    stream.on("error", () => (res.headersSent ? res.destroy() : res.writeHead(404, { "content-type": "text/plain" }).end("Not found")))
    stream.on("open", () => {
      res.writeHead(200, head)
      stream.pipe(res)
    })
  })
  return new Promise((ready) =>
    server.listen(port, host, () => ready({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })),
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8080)
  await serve({ port, host: "0.0.0.0", cache: true })
  console.log(`slide listens on ${port}`)
}
