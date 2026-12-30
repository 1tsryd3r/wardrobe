#!/usr/bin/env bash
set -euo pipefail

# My Closet — Start the local wardrobe server on your home Wi-Fi network.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

export UV_CACHE_DIR="$ROOT/.cache/uv"
export UV_PYTHON_INSTALL_DIR="$ROOT/.tools/python"
export HF_HOME="$ROOT/.cache/huggingface"
export U2NET_HOME="$ROOT/.cache/u2net"
export npm_config_cache="$ROOT/.cache/npm"

if [ -x "$ROOT/.tools/node/bin/node" ]; then
  NODE_BIN="$ROOT/.tools/node/bin/node"
elif command -v node >/dev/null 2>&1; then
  NODE_BIN="$(command -v node)"
elif [ -x "$HOME/.nvm/versions/node/v24.14.0/bin/node" ]; then
  NODE_BIN="$HOME/.nvm/versions/node/v24.14.0/bin/node"
else
  echo "Node.js not found. Please run ./setup.sh first."
  exit 1
fi

if [ ! -f "$ROOT/dist/index.html" ]; then
  echo "Frontend build not found in dist/. Please run ./setup.sh first."
  exit 1
fi

PORT="${PORT:-4173}"
URL="http://localhost:${PORT}"

# Detect primary LAN IPv4 address (Linux or macOS)
if command -v hostname >/dev/null 2>&1 && hostname -I >/dev/null 2>&1; then
  LAN_IP="$(hostname -I | awk '{print $1}')"
elif command -v ipconfig >/dev/null 2>&1; then
  LAN_IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
else
  LAN_IP=""
fi

echo "=========================================="
echo "  My Closet is running!"
echo "  This computer : ${URL}"
if [ -n "${LAN_IP:-}" ]; then
  echo "  Phone (Wi-Fi) : http://${LAN_IP}:${PORT}"
fi
echo "  Keep this window open while using it."
echo "  Press Ctrl+C to stop."
echo "=========================================="

# If already running on this port, just open the browser
if curl -sf "${URL}/api/bootstrap" >/dev/null 2>&1; then
  echo "Server is already running at ${URL}."
  if command -v xdg-open >/dev/null 2>&1; then
    xdg-open "${URL}" >/dev/null 2>&1 || true
  elif command -v open >/dev/null 2>&1; then
    open "${URL}" >/dev/null 2>&1 || true
  fi
  exit 0
fi

# Auto-open desktop browser once server is ready (when running with a display)
if [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ] || [ "$(uname -s)" = "Darwin" ]; then
  (
    for _ in $(seq 1 30); do
      if curl -sf "${URL}/api/bootstrap" >/dev/null 2>&1; then
        if command -v xdg-open >/dev/null 2>&1; then
          xdg-open "${URL}" >/dev/null 2>&1 || true
        elif command -v open >/dev/null 2>&1; then
          open "${URL}" >/dev/null 2>&1 || true
        fi
        break
      fi
      sleep 0.3
    done
  ) &
fi

exec "$NODE_BIN" "$ROOT/server/index.js" --prod
