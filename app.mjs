// The service: the web server, and the MCP tools at /mcp for whoever holds SLIDE_TOKEN.
// Decks live in SLIDE_DECKS, a directory that outlives the image, so a new deck needs no build.
import crypto from "node:crypto"
import fs from "node:fs"
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js"
import { serve } from "./server.mjs"
import { makeServer } from "./tools/mcp.mjs"

const TOKEN = process.env.SLIDE_TOKEN || ""
if (!process.env.SLIDE_DECKS) throw new Error("SLIDE_DECKS must name the deck directory, e.g. SLIDE_DECKS=/data/decks")
// With MCP on, fail at start, not at the first upload, when the deck directory cannot be written.
if (TOKEN) {
  fs.mkdirSync(process.env.SLIDE_DECKS, { recursive: true })
  fs.accessSync(process.env.SLIDE_DECKS, fs.constants.W_OK)
}
const digest = (v) => crypto.createHash("sha256").update(v).digest()
const allowed = (req) => {
  const got = /^Bearer (.+)$/.exec(req.headers.authorization || "")?.[1]
  return Boolean(TOKEN && got && crypto.timingSafeEqual(digest(got), digest(TOKEN)))
}
const json = (res, code, body) => res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(body))

// Each request gets its own server and transport: no session lives between two calls.
async function mcp(req, res) {
  if (!TOKEN) return json(res, 503, { error: "MCP is off: SLIDE_TOKEN is not set on the server." })
  if (!allowed(req)) return json(res, 401, { error: "Send Authorization: Bearer <token>." })
  if (req.method !== "POST") return json(res, 405, { error: "POST JSON-RPC to /mcp." })
  const chunks = []
  let size = 0
  for await (const c of req) {
    size += c.length
    if (size > 32 * 1024 * 1024) return json(res, 413, { error: "A request is 32 MiB at most. Split the files over more put calls." })
    chunks.push(c)
  }
  let body
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"))
  } catch {
    return json(res, 400, { error: "The body must be JSON-RPC." })
  }
  const server = makeServer()
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  res.on("close", () => {
    transport.close()
    server.close()
  })
  await server.connect(transport)
  await transport.handleRequest(req, res, body)
}

const port = Number(process.env.PORT || 8080)
await serve({
  port,
  host: "0.0.0.0",
  cache: true,
  handle: async (req, res, name) => {
    if (name !== "/mcp") return false
    try {
      await mcp(req, res)
    } catch (e) {
      console.error(e)
      if (!res.headersSent) json(res, 500, { error: "The MCP call failed on the server." })
    }
    return true
  },
})
console.log(`slide listens on ${port}, MCP ${TOKEN ? "on" : "off"}`)
// Chromium keeps the process alive: leave at once when asked to stop. Uploads are swapped in whole.
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => process.exit(0))
