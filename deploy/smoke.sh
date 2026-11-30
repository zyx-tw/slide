#!/usr/bin/env bash
# The image as deployed: start it, then ask for the player, a deck and a file that is not there.
# ci runs it with the image loaded as ghcr.io/zyx-tw/slide:ci.
set -euo pipefail
name=slide-smoke
trap 'docker logs $name; docker rm -f $name >/dev/null' EXIT
docker run -d --name $name -p 127.0.0.1:3998:8080 ghcr.io/zyx-tw/slide:ci >/dev/null
base=http://127.0.0.1:3998
for i in $(seq 1 30); do curl -sf "$base/healthz" >/dev/null && break; sleep 0.2; done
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
echo smoke ok
