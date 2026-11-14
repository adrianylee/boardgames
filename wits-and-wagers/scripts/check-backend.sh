#!/usr/bin/env bash
# Run the multiplayer Worker before the browser UI or policy is finalized.
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
stage="$(mktemp -d -t wits-backend.XXXXXXXX)"
port="${PORT:-8792}"
cp -r "$repo/src" "$repo/data" "$stage/"
cp "$repo/wrangler.jsonc" "$repo/package.json" "$stage/"
ln -s "$repo/node_modules" "$stage/node_modules"
mkdir "$stage/dist"
printf '<!doctype html><title>Backend smoke fixture</title>\n' > "$stage/dist/index.html"
if [ ! -f "$stage/src/worker/game-data.mjs" ]; then
  cat > "$stage/src/worker/game-data.mjs" <<'FIXTURE'
import cards from '../../data/questions.json' with { type: 'json' };
import { createDeck } from '../game/deck.mjs';
export const dependencies = {
  ...createDeck(cards),
  policy: {
    odds: (d) => d + 2,
    firstRound: (room) => room.round + 1,
    winners: (players) => players.sort((a, b) => b.bank - a.bank).slice(0, 1).map((p) => p.id),
  },
};
FIXTURE
fi
cd "$stage"
export WRANGLER_SEND_METRICS=false
node node_modules/wrangler/bin/wrangler.js dev --ip 127.0.0.1 --port "$port" >wrangler.log 2>&1 &
worker=$!
trap 'kill "$worker" 2>/dev/null || true' EXIT
for _ in {1..40}; do
  if curl -fsS "http://127.0.0.1:$port/" >/dev/null 2>&1; then
    if node "$repo/scripts/smoke-room.mjs" "http://127.0.0.1:$port" &&
       node "$repo/scripts/smoke-capacity.mjs" "http://127.0.0.1:$port"; then
      exit 0
    fi
    cat wrangler.log
    exit 1
  fi
  if ! kill -0 "$worker" 2>/dev/null; then break; fi
  sleep 0.5
done
cat wrangler.log
exit 1
