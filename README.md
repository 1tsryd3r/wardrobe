# Wardrobe

A wardrobe website that turns photos of your clothes into store-style quality and builds daily weather-aware outfits.
It runs locally on your computer and is accessible from your phone over your home Wi-Fi.

Everything installs inside this folder and your original photos in `photos/` are never modified. Only your city name (or rounded coordinates) is sent to Open-Meteo for the forecast.

## Quickstart

1. Clone the repo and drop photos of your clothes into `photos/` (one piece per photo, laid flat on a plain surface):

```bash
git clone https://github.com/1tsryd3r/wardrobe.git
cd wardrobe
```

2. Run setup to install local tools, process your photos, and build the site:

```bash
chmod +x setup.sh start.sh
./setup.sh
```

`setup.sh` catalogs each photo, removes the background, smooths wrinkles into a flat product shot, and builds the web app.

If you want to skip the ironing step (faster, skips the ~5 GB FLUX.2 download and uses the plain cutouts):

```bash
./setup.sh --skip-iron
```

3. Start the site:

```bash
./start.sh
```

This opens `http://localhost:4173` on your computer and prints the address to open on your phone (same Wi-Fi). Press `Ctrl+C` in the terminal to stop it.

## Adding more clothes later

Drop the new photos into `photos/` and run `./setup.sh` again. Already-processed items and duplicate files are skipped automatically.

## OS notes

**Linux (x86_64)**
- Uses NVIDIA CUDA or Vulkan automatically when available (falls back to CPU).
- If your phone cannot connect over Wi-Fi, allow port 4173 through your firewall once:
  ```bash
  sudo ufw allow 4173/tcp
  ```

**macOS (Apple Silicon — M1/M2/M3/M4)**
- Uses Metal GPU acceleration automatically.
- Older Intel Macs do not have prebuilt `llama.cpp` / `stable-diffusion.cpp` binaries available.
- On iPhone/Android, tap **Share / Menu -> Add to Home Screen** on the Wi-Fi URL for a cleaner mobile experience.

## What's inside

- **Today**: Daily outfit picked for the weather, with College, Gym day, Weekend, and Going out modes, piece locks, 1-tap laundry toggle, save, and thumbs up/down.
- **Calendar**: 5-week planner that keeps each day's outfit saved in place.
- **Closet**: Full grid with category, usage, and laundry filters, plus inline editing for any piece.
- **Looks**: Top outfits grouped by occasion and saved favorites.
- **Missing & What if**: Color breakdown of your closet, top 5 pieces to add, and a simulator for how many new outfits a piece would unlock.

## Requirements

- ~8 GB free disk space and 16 GB RAM for the full setup (~3.5 GB disk / 8 GB RAM with `--skip-iron`).
- Run `npm test` to run the outfit picker unit tests.
