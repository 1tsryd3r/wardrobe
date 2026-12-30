# Wardrobe

A private, 100% local wardrobe website that turns raw photos of your clothes into steam-pressed store-style flat-lays and builds daily weather-aware outfits from your real closet — accessible from both your computer and your phone over your home Wi-Fi.

- **100% local & free**: No API keys, no subscriptions, no cloud photo uploads. Every AI model, cache, and runtime installs inside this folder.
- **Originals stay untouched**: Photos in `photos/` are never modified, moved, or deleted.
- **Only weather goes online**: Only your city name (or coordinates rounded to 2 decimals) is sent to the free [Open-Meteo](https://open-meteo.com/) API.

---

## Quickstart

### 1. Clone and add your photos
```bash
git clone <your-repo-url> wardrobe
cd wardrobe
```
Drop your clothing photos (one garment per photo, laid flat on a plain floor or bed, `.jpg`/`.png`/`.webp`) into the empty `photos/` folder.

### 2. Run setup (builds everything end-to-end)
```bash
chmod +x setup.sh start.sh
./setup.sh
```
`./setup.sh` automatically installs all local runtimes into `.tools/` and `.cache/` and runs the full incremental pipeline:
1. **Stage 1 — Local Vision Catalog (`llama.cpp` + `Qwen2.5-VL-3B-Instruct`)**: Deduplicates photos, detects upright orientation, and catalogs garment type, color, pattern, fabric, warmth, dressiness, and usage tags (`College`, `Gym`, `Weekend`, `Going out`, `Home`) into `data/closet.json`.
2. **Stage 2A — Cutouts (`rembg`)**: Cuts each garment out cleanly (`isnet-general-use` + `u2net` union), turns it upright, samples its real median hex color, and centers it at 87% on a transparent 1024×1024 PNG (+ 256×256 WebP thumbnail).
3. **Stage 2B — Steam-Press Redraw (`stable-diffusion.cpp` + `FLUX.2-klein-4B`)**: Smooths wrinkles and shadows into crisp studio product photos, restores the original garment's median CIELAB color/brightness, and automatically falls back to the clean Step A cutout if a redraw distorts the silhouette.
4. **Frontend Build**: Installs dependencies and builds the React + Vite app into `dist/`.

> **Faster / lighter option (skips ~5 GB FLUX.2 download):**
> Run `./setup.sh --skip-iron` to use the clean `rembg` cutouts directly without AI steam-pressing.
>
> **Adding more clothes later:**
> Drop new photos into `photos/` and re-run `./setup.sh` — it skips already-cataloged items and processes only the new photos.

### 3. Start it on your computer & home Wi-Fi
```bash
./start.sh
```
- Opens `http://localhost:4173` on your computer.
- Prints your home Wi-Fi address (e.g. `http://192.168.1.14:4173`) so you can open it on your **phone** on the same Wi-Fi (tip: tap **Add to Home Screen** on your phone for a full-screen mobile tab bar).
- Keep the terminal window open while using it; press `Ctrl+C` to stop.
- *Ubuntu firewall note*: If your phone cannot reach the LAN URL, allow port 4173 once: `sudo ufw allow 4173/tcp`.

---

## Features
- **Location & 12-Outfit Swipe Onboarding**: Learns your taste across pieces and color pairings (with drag-to-tilt, arrow keys, Undo, Skip, and uncertainty probing after the first 6).
- **Today**: Weather-aware flat-lay outfit on a flattering editorial ground color, **College / Gym day / Weekend / Going out** switcher, per-piece **Lock** and 1-tap **In laundry** buttons, Wear this, Show another, Save heart, Thumbs up/down (with instant swap + Undo), and the week ahead.
- **Calendar**: 5-week Sunday-first planner that persists each day's plan so it doesn't shift overnight, with Swap, Pin, Mark worn, and Play.
- **Closet**: Filterable grid by slot, usage tag (`College`, `Gym`, `Weekend`, `Going out`, `Home`), and **In laundry**, 1-click **Wash day (clear laundry)**, rarely-picked flagging, and inline editing saved directly to `data/closet.json`.
- **Looks**: Up to 20 strong combinations per occasion plus Saved favorites.
- **Missing & What if**: 14-color closet spectrum with red `0` gaps, top 5 highest-impact pieces to buy, and interactive What-If simulator computed in a background Web Worker.

---

## Requirements
- **OS**: Linux (`x86_64` with Vulkan, NVIDIA CUDA, or CPU) or macOS (**Apple Silicon** M1/M2/M3/M4 with Metal GPU acceleration). Older Intel Macs are not covered by prebuilt `llama.cpp` / `sd.cpp` binaries.
- **Disk space**: ~8 GB free for full setup with FLUX.2 ironing (~3.5 GB with `--skip-iron`).
- **RAM**: 16 GB+ recommended for full setup with FLUX.2 ironing (8 GB+ with `--skip-iron`).
- **Tests**: Run `npm test` to verify the shared outfit scoring, rotation, taste learning, and classification rules.
