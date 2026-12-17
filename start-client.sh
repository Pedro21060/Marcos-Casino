#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
ip="${1:-localhost}"
port="${2:-${PORT:-}}"
if [ -z "$port" ]; then
 port=$(sed -nE 's/.*"port"[[:space:]]*:[[:space:]]*([0-9]+).*/\1/p' config.json | head -1)
fi
url="http://$ip:${port:-3000}/"
echo "Abre $url"
if command -v xdg-open >/dev/null; then exec xdg-open "$url"; fi
