#!/usr/bin/env bash
set -euo pipefail

# Installs local tools/models inside this folder, processes photos/, and builds the site.
# Options:
#   --skip-iron   Skip FLUX.2 ironing (faster, uses rembg cutouts only)
#   --tools-only  Install tools and build frontend without processing photos/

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
echo "Setting up Wardrobe ($OS $ARCH)"

if [ "$OS" = "Darwin" ] && [ "$ARCH" != "arm64" ]; then
  echo "Note: prebuilt local AI binaries are only available for Apple Silicon Macs (arm64)."
  echo "You can still build the frontend on Intel Mac, or run on Linux / Apple Silicon."
  exit 1
fi

# 1. uv
if command -v uv >/dev/null 2>&1; then
  UV_BIN="$(command -v uv)"
elif [ -x "$ROOT/.tools/bin/uv" ]; then
  UV_BIN="$ROOT/.tools/bin/uv"
else
  echo "Installing uv..."
  UV_INSTALL_DIR="$ROOT/.tools/bin" curl -LsSf https://astral.sh/uv/install.sh | env UV_UNMANAGED_INSTALL="$ROOT/.tools/bin" sh
  UV_BIN="$ROOT/.tools/bin/uv"
fi

# 2. Python 3.12 + rembg
if [ ! -x "$ROOT/.venv/bin/python" ]; then
  echo "Creating Python 3.12 environment..."
  "$UV_BIN" venv --python 3.12 "$ROOT/.venv"
fi
if ! "$ROOT/.venv/bin/python" -c "import rembg, PIL, scipy, numpy" >/dev/null 2>&1; then
  echo "Installing Python dependencies (rembg, pillow, scipy, onnxruntime)..."
  "$UV_BIN" pip install --python "$ROOT/.venv/bin/python" "rembg[cpu]" pillow "numpy<2.3" scipy onnxruntime
fi
PYTHON="$ROOT/.venv/bin/python"

# 3. Node.js + frontend build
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
  echo "Downloading portable Node.js 22..."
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

echo "Building frontend..."
npm install --no-audit --no-fund --silent
npm run build --silent

# 4. llama.cpp + Qwen2.5-VL-3B (photo cataloging)
LLAMA_SERVER="$(find "$ROOT/.tools/llama-cpp" -name llama-server -type f 2>/dev/null | head -n 1 || true)"
if [ -z "$LLAMA_SERVER" ]; then
  echo "Downloading llama.cpp..."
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
  curl -fL --retry 3 --progress-bar "$LLAMA_URL" -o "$ARCHIVE"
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
  echo "Downloading vision model (Qwen2.5-VL-3B, ~1.9 GB)..."
  curl -fL -C - --retry 3 --progress-bar "https://huggingface.co/ggml-org/Qwen2.5-VL-3B-Instruct-GGUF/resolve/main/Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf" -o "$VLM_MODEL"
fi
if [ ! -f "$VLM_MMPROJ" ]; then
  echo "Downloading vision projector (~845 MB)..."
  curl -fL -C - --retry 3 --progress-bar "https://huggingface.co/ggml-org/Qwen2.5-VL-3B-Instruct-GGUF/resolve/main/mmproj-Qwen2.5-VL-3B-Instruct-Q8_0.gguf" -o "$VLM_MMPROJ"
fi

# 5. stable-diffusion.cpp + FLUX.2-klein-4B (ironing)
if [ "$SKIP_IRON" -eq 0 ]; then
  SD_BIN="$(find "$ROOT/.tools/sd-cpp" -name sd-cli -type f 2>/dev/null | head -n 1 || true)"
  if [ -z "$SD_BIN" ]; then
    echo "Downloading stable-diffusion.cpp..."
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
    curl -fL --retry 3 --progress-bar "$SD_URL" -o "$ROOT/.tools/sd-cpp/sd.zip"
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
    echo "Downloading FLUX.2 VAE (~320 MB)..."
    curl -fL -C - --retry 3 --progress-bar "https://huggingface.co/Comfy-Org/flux2-dev/resolve/main/split_files/vae/flux2-vae.safetensors" -o "$FLUX_VAE"
  fi
  if [ ! -f "$FLUX_DIFF" ]; then
    echo "Downloading FLUX.2-klein-4B (~2.3 GB)..."
    curl -fL -C - --retry 3 --progress-bar "https://huggingface.co/leejet/FLUX.2-klein-4B-GGUF/resolve/main/flux-2-klein-4b-Q4_0.gguf" -o "$FLUX_DIFF"
  fi
  if [ ! -f "$FLUX_LLM" ]; then
    echo "Downloading Qwen3-4B text encoder (~2.4 GB)..."
    curl -fL -C - --retry 3 --progress-bar "https://huggingface.co/unsloth/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf" -o "$FLUX_LLM"
  fi
else
  echo "Skipping FLUX.2 ironing (--skip-iron)."
fi

# 6. Process photos/
if [ "$TOOLS_ONLY" -eq 0 ]; then
  if [ "$SKIP_IRON" -eq 1 ]; then
    "$PYTHON" "$ROOT/scripts/pipeline.py" --skip-iron
  else
    "$PYTHON" "$ROOT/scripts/pipeline.py"
  fi
fi

echo "Done. Run ./start.sh to open Wardrobe."
