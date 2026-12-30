# My Closet — Developer & Agent Guide

This repository builds a local-only wardrobe website from a folder of clothing photos (`photos/`).

## Rules
- Never modify, move, share, or delete original photos in `photos/`.
- Keep all free tools, runtimes, and AI weights strictly inside this repository folder (`.tools/`, `.cache/`, `.venv/`, `node_modules/`).
- Never publish or upload user photos to external services. Only city names or 2-decimal rounded coordinates go to Open-Meteo for weather.
- Never invent logos, pockets, stripes, or collars when cataloging clothes.

## Architecture
- `setup.sh` — Cross-platform bootstrapper: installs local `uv`, Python 3.12 + `rembg`, Node.js (if missing), `llama.cpp` + `Qwen2.5-VL-3B-Instruct`, `stable-diffusion.cpp` + `FLUX.2-klein-4B` (unless `--skip-iron`), builds `dist/`, and runs `scripts/pipeline.py`.
- `start.sh` — Launches `server/index.js --prod` bound to `0.0.0.0:4173` (accessible on localhost and home Wi-Fi LAN) and opens the browser.
- `scripts/catalog.py` — Stage 1: Deduplicates `photos/` and catalogs new garments via local `llama-server` + `Qwen2.5-VL-3B-Instruct`.
- `scripts/cutout.py` — Stage 2A: Upright rotation + `rembg` (`isnet-general-use` + `u2net` union) + true median hex color sampling -> 1024×1024 PNGs & 256×256 WebP thumbs.
- `scripts/press_step_b.py` — Stage 2B: Local `stable-diffusion.cpp` + `FLUX.2-klein-4B` steam-pressing + `rembg` + CIELAB median color restoration + silhouette sanity retry/fallback.
- `scripts/pipeline.py` — Incremental orchestrator connecting Stage 1 → Stage 2A → Stage 2B.
- `src/lib/picker.js` — Shared scoring, rotation, taste learning, Missing, and What-If engine (Vitest suite in `src/lib/picker.test.js`).
- `src/worker/closetWorker.js` — Background Web Worker for heavy outfit counting.
- `server/index.js` — Local Node HTTP server persisting `data/*.json` and serving `public/` + `dist/`.

## Common Workflows
- **Import new clothes**: Drop photos into `photos/` and run `./setup.sh` (or `./setup.sh --skip-iron`). Only uncataloged, non-duplicate photos are processed.
- **Run tests**: `npm test`
- **Build frontend**: `npm run build`
- **Start server**: `./start.sh`
- **Back up closet**: Archive `data/`, `public/pictures/`, and `public/thumbs/` into `backups/`.
