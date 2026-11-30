#!/usr/bin/env bash
# The image as deployed: start it, then ask for the player, a deck, a file that is not there, and the MCP.
# ci runs it with the image loaded as ghcr.io/zyx-tw/slide:ci.
set -euo pipefail
name=slide-smoke
token=smoke-$RANDOM$RANDOM
trap 'docker logs $name; docker rm -f $name >/dev/null' EXIT
docker run -d --name $name -p 127.0.0.1:3998:8080 -e SLIDE_DECKS=/app/decks -e SLIDE_TOKEN=$token ghcr.io/zyx-tw/slide:ci >/dev/null
base=http://127.0.0.1:3998
for i in $(seq 1 50); do curl -sf "$base/healthz" >/dev/null && break; sleep 0.2; done
probe() {
  code=$(curl -s -o /dev/null -w '%{http_code}' "$base$1")
  echo "$1 $code"
  test "$code" = "$2"
}
probe /healthz 200
probe / 200
probe /demo 200
probe /decks.json 200
probe /shim.js 200
probe /theme.css 200
probe /decks/demo/deck.json 200
probe /decks/demo/cp/paper.html 200
probe /no-such-deck 404
probe /decks/../server.mjs 404

rpc() {
  curl -s -X POST "$base/mcp" -H "content-type: application/json" -H "accept: application/json, text/event-stream" "$@"
}
call='{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list","arguments":{}}}'
code=$(rpc -o /dev/null -w '%{http_code}' -d "$call")
echo "/mcp without token $code"
test "$code" = 401
code=$(rpc -o /dev/null -w '%{http_code}' -H "authorization: Bearer wrong" -d "$call")
echo "/mcp with a wrong token $code"
test "$code" = 401
out=$(rpc -H "authorization: Bearer $token" -d "$call")
echo "/mcp list $out"
grep -qF '\"deck\": \"demo\"' <<<"$out"
# check runs Chromium inside the image: the deck must come out clean.
out=$(rpc -H "authorization: Bearer $token" -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"check","arguments":{"deck":"demo"}}}')
echo "/mcp check ${out:0:200}"
grep -qF '\"ok\": true' <<<"$out"
echo smoke ok
