#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
if [ -x "$HOME/.local/node-casino/bin/node" ]; then export PATH="$HOME/.local/node-casino/bin:$PATH"; fi
node -e 'if(process.versions.node.split(".")[0]!=="24"){console.error("Usa Node.js 24");process.exit(1)}'
if [ ! -f node_modules/three/build/three.module.js ] || [ ! -f node_modules/express/index.js ] || [ ! -f node_modules/ws/index.js ]; then
 npm ci --omit=dev --ignore-scripts --no-fund --no-audit
fi
exec node server.js
