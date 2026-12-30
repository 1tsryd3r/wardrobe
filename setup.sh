#!/usr/bin/env bash
set -euo pipefail

# Wardrobe — One-command local setup & closet builder.
# Installs all tools, Python, Node, and free local AI weights INSIDE this folder,
# catalogs & cuts out everything in photos/, irons them with FLUX.2-klein-4B, and builds the site.
#
# Usage:
#   ./setup.sh              # Full pipeline (catalog + rembg cutout + FLUX.2 ironing + build)
#   ./setup.sh --skip-iron  # Faster / lighter (catalog + clean rembg cutouts only, skips 5GB FLUX.2)
#   ./setup.sh --tools-only # Only install local tools & build frontend (skip photos/ processing)

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

SKIP_IRON=0
TOOLS_ONLY=0
for arg in "$@"; do
  case "$arg" in
    --skip-iron) SKIP_IRON=1 ;;
    --tools-only) TOOLS_ONLY=1 ;;
    -h|--help)
      echo "Usage: ./setup.sh [--skip-iron] [--tools-only]"
      exit 0
      ;;
  esac
done

export UV_CACHE_DIR="$ROOT/.cache/uv"
export UV_PYTHON_INSTALL_DIR="$ROOT/.tools/python"
export HF_HOME="$ROOT/.cache/huggingface"
export U2NET_HOME="$ROOT/.cache/u2net"
export npm_config_cache="$ROOT/.cache/npm"

mkdir -p "$ROOT/.tools/bin" "$UV_CACHE_DIR" "$UV_PYTHON_INSTALL_DIR" \
  "$HF_HOME/vlm" "$HF_HOME/flux2" "$U2NET_HOME" "$npm_config_cache" \
  "$ROOT/photos" "$ROOT/data" "$ROOT/public/pictures" "$ROOT/public/pictures_cutout" "$ROOT/public/thumbs"

OS="$(uname -s)"
ARCH="$(uname -m)"
echo "=== Wardrobe Setup ($OS $ARCH) ==="

# --- 1. Ensure uv is available (installed locally in .tools/bin if missing) ---
if command -v uv >/dev/null 2>&1; then
  UV_BIN="$(command -v uv)"
elif [ -x "$ROOT/.tools/bin/uv" ]; then
  UV_BIN="$ROOT/.tools/bin/uv"
else
  echo "[1/6] Installing uv locally into .tools/bin..."
  UV_INSTALL_DIR="$ROOT/.tools/bin" curl -LsSf https://astral.sh/uv/install.sh | env UV_UNMANAGED_INSTALL="$ROOT/.tools/bin" sh
  UV_BIN="$ROOT/.tools/bin/uv"
fi

# --- 2. Python 3.12 virtualenv + rembg ---
if [ ! -x "$ROOT/.venv/bin/python" ]; then
  echo "[2/6] Setting up Python 3.12 environment + rembg..."
  "$UV_BIN" venv --python 3.12 "$ROOT/.venv"
fi
if ! "$ROOT/.venv/bin/python" -c "import rembg, PIL, scipy, numpy" >/dev/null 2>&1; then
  echo "[2/6] Installing Python packages (rembg, pillow, numpy<2.3, scipy, onnxruntime)..."
  "$UV_BIN" pip install --python "$ROOT/.venv/bin/python" "rembg[cpu]" pillow "numpy<2.3" scipy onnxruntime
fi
PYTHON="$ROOT/.venv/bin/python"

# --- 3. Node.js (use system node >=18 or install portable Node 22 locally in .tools/node) ---
NODE_BIN=""
if [ -x "$ROOT/.tools/node/bin/node" ]; then
  NODE_BIN="$ROOT/.tools/node/bin/node"
  export PATH="$ROOT/.tools/node/bin:$PATH"
elif command -v node >/dev/null 2>&1; then
  NODE_MAJOR="$(node -v | sed 's/^v//' | cut -d. -f1)"
  if [ "${NODE_MAJOR:-0}" -ge 18 ]; then
    NODE_BIN="$(command -v node)"
  fi
fi

if [ -z "$NODE_BIN" ]; then
  echo "[3/6] Installing portable Node.js 22 LTS into .tools/node..."
  NODE_VER="v22.14.0"
  if [ "$OS" = "Darwin" ] && [ "$ARCH" = "arm64" ]; then
    NODE_DIST="node-${NODE_VER}-darwin-arm64"
  elif [ "$OS" = "Darwin" ]; then
    NODE_DIST="node-${NODE_VER}-darwin-x64"
  elif [ "$ARCH" = "aarch64" ]; then
    NODE_DIST="node-${NODE_VER}-linux-arm64"
  else
    NODE_DIST="node-${NODE_VER}-linux-x64"
  fi
  curl -fsSL "https://nodejs.org/dist/${NODE_VER}/${NODE_DIST}.tar.xz" -o "$ROOT/.tools/node.tar.xz"
  tar -xf "$ROOT/.tools/node.tar.xz" -C "$ROOT/.tools"
  mv "$ROOT/.tools/${NODE_DIST}" "$ROOT/.tools/node"
  rm -f "$ROOT/.tools/node.tar.xz"
  export PATH="$ROOT/.tools/node/bin:$PATH"
fi

echo "[3/6] Installing frontend packages and building production bundle..."
npm install --no-audit --no-fund
npm run build

# --- 4. Download llama.cpp + Qwen2.5-VL-3B-Instruct (local Stage 1 vision cataloger) ---
LLAMA_SERVER="$(find "$ROOT/.tools/llama-cpp" -name llama-server -type f 2>/dev/null | head -n 1 || true)"
if [ -z "$LLAMA_SERVER" ]; then
  echo "[4/6] Downloading prebuilt llama.cpp binary for $OS $ARCH..."
  mkdir -p "$ROOT/.tools/llama-cpp"
  LLAMA_URL="$("$PYTHON" - "$OS" "$ARCH" << 'PY'
import json, shutil, sys, urllib.request
os_name, arch = sys.argv[1], sys.argv[2]
req = urllib.request.Request("https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=10", headers={"User-Agent": "wardrobe"})
releases = json.loads(urllib.request.urlopen(req, timeout=20).read().decode())
has_vk = bool(shutil.which("vulkaninfo"))
for r in releases:
    assets = r.get("assets", [])
    def find(sub):
        for a in assets:
            if sub in a["name"].lower() and a["name"].endswith((".tar.gz", ".zip")):
                return a["browser_download_url"]
        return ""
    if os_name == "Darwin" and arch == "arm64":
        u = find("bin-macos-arm64")
    elif os_name == "Linux" and arch == "x86_64":
        u = find("bin-ubuntu-vulkan-x64") if has_vk else ""
        if not u:
            u = find("bin-ubuntu-x64")
    else:
        u = ""
    if u:
        print(u)
        sys.exit(0)
sys.exit(1)
PY
)"
  ARCHIVE="$ROOT/.tools/llama-cpp/llama_bin.tar.gz"
  curl -fL --retry 3 "$LLAMA_URL" -o "$ARCHIVE"
  if [[ "$LLAMA_URL" == *.zip ]]; then
    unzip -qo "$ARCHIVE" -d "$ROOT/.tools/llama-cpp"
  else
    tar -xf "$ARCHIVE" -C "$ROOT/.tools/llama-cpp"
  fi
  rm -f "$ARCHIVE"
  find "$ROOT/.tools/llama-cpp" -name "llama-server" -type f -exec chmod +x {} + 2>/dev/null || true
  if [ "$OS" = "Darwin" ]; then
    xattr -dr com.apple.quarantine "$ROOT/.tools/llama-cpp" 2>/dev/null || true
  fi
fi

VLM_MODEL="$HF_HOME/vlm/Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf"
VLM_MMPROJ="$HF_HOME/vlm/mmproj-Qwen2.5-VL-3B-Instruct-Q8_0.gguf"
if [ ! -f "$VLM_MODEL" ]; then
  echo "[4/6] Downloading Qwen2.5-VL-3B-Instruct GGUF (~1.9 GB) into .cache/huggingface/vlm/..."
  curl -fL -C - --retry 3 "https://huggingface.co/ggml-org/Qwen2.5-VL-3B-Instruct-GGUF/resolve/main/Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf" -o "$VLM_MODEL"
fi
if [ ! -f "$VLM_MMPROJ" ]; then
  echo "[4/6] Downloading Qwen2.5-VL-3B vision projector (~845 MB)..."
  curl -fL -C - --retry 3 "https://huggingface.co/ggml-org/Qwen2.5-VL-3B-Instruct-GGUF/resolve/main/mmproj-Qwen2.5-VL-3B-Instruct-Q8_0.gguf" -o "$VLM_MMPROJ"
fi

# --- 5. Download stable-diffusion.cpp + FLUX.2-klein-4B (Stage 2 Step B steam-pressing) ---
if [ "$SKIP_IRON" -eq 0 ]; then
  SD_BIN="$(find "$ROOT/.tools/sd-cpp" -name sd-cli -type f 2>/dev/null | head -n 1 || true)"
  if [ -z "$SD_BIN" ]; then
    echo "[5/6] Downloading prebuilt stable-diffusion.cpp binary for $OS $ARCH..."
    mkdir -p "$ROOT/.tools/sd-cpp"
    SD_URL="$("$PYTHON" - "$OS" "$ARCH" << 'PY'
import json, shutil, sys, urllib.request
os_name, arch = sys.argv[1], sys.argv[2]
req = urllib.request.Request("https://api.github.com/repos/leejet/stable-diffusion.cpp/releases/latest", headers={"User-Agent": "wardrobe"})
r = json.loads(urllib.request.urlopen(req, timeout=20).read().decode())
assets = r.get("assets", [])
has_cuda = bool(shutil.which("nvidia-smi"))
has_vk = bool(shutil.which("vulkaninfo"))
def find(sub):
    for a in assets:
        if sub in a["name"].lower() and a["name"].endswith(".zip"):
            return a["browser_download_url"]
    return ""
u = ""
if os_name == "Darwin" and arch == "arm64":
    u = find("darwin-macos") or find("arm64")
elif os_name == "Linux" and arch == "x86_64":
    if has_cuda:
        u = find("cuda12")
    if not u and has_vk:
        u = find("vulkan")
    if not u:
        u = find("x86_64.zip")
if u:
    print(u)
else:
    sys.exit(1)
PY
)"
    curl -fL --retry 3 "$SD_URL" -o "$ROOT/.tools/sd-cpp/sd.zip"
    unzip -qo "$ROOT/.tools/sd-cpp/sd.zip" -d "$ROOT/.tools/sd-cpp"
    rm -f "$ROOT/.tools/sd-cpp/sd.zip"
    find "$ROOT/.tools/sd-cpp" -name "sd-cli" -type f -exec chmod +x {} + 2>/dev/null || true
    if [ "$OS" = "Darwin" ]; then
      xattr -dr com.apple.quarantine "$ROOT/.tools/sd-cpp" 2>/dev/null || true
    fi
  fi

  FLUX_DIFF="$HF_HOME/flux2/flux-2-klein-4b-Q4_0.gguf"
  FLUX_LLM="$HF_HOME/flux2/Qwen3-4B-Q4_K_M.gguf"
  FLUX_VAE="$HF_HOME/flux2/flux2-vae.safetensors"
  if [ ! -f "$FLUX_VAE" ]; then
    echo "[5/6] Downloading FLUX.2 VAE (~320 MB)..."
    curl -fL -C - --retry 3 "https://huggingface.co/Comfy-Org/flux2-dev/resolve/main/split_files/vae/flux2-vae.safetensors" -o "$FLUX_VAE"
  fi
  if [ ! -f "$FLUX_DIFF" ]; then
    echo "[5/6] Downloading FLUX.2-klein-4B GGUF (~2.3 GB)..."
    curl -fL -C - --retry 3 "https://huggingface.co/leejet/FLUX.2-klein-4B-GGUF/resolve/main/flux-2-klein-4b-Q4_0.gguf" -o "$FLUX_DIFF"
  fi
  if [ ! -f "$FLUX_LLM" ]; then
    echo "[5/6] Downloading Qwen3-4B text encoder GGUF (~2.4 GB)..."
    curl -fL -C - --retry 3 "https://huggingface.co/unsloth/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf" -o "$FLUX_LLM"
  fi
else
  echo "[5/6] Skipping FLUX.2 download (--skip-iron)."
fi

# --- 6. Run end-to-end wardrobe pipeline on photos/ ---
if [ "$TOOLS_ONLY" -eq 0 ]; then
  echo "[6/6] Running closet pipeline on photos/..."
  if [ "$SKIP_IRON" -eq 1 ]; then
    "$PYTHON" "$ROOT/scripts/pipeline.py" --skip-iron
  else
    "$PYTHON" "$ROOT/scripts/pipeline.py"
  fi
else
  echo "[6/6] Skipping pipeline (--tools-only)."
fi

echo ""
echo "Setup complete! Run ./start.sh whenever you want to use Wardrobe."
