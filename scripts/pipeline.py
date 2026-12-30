#!/usr/bin/env python3
"""End-to-end incremental wardrobe pipeline:
  1. Stage 1 (scripts/catalog.py): Deduplicate photos/ and catalog new pieces via local Qwen2.5-VL-3B.
  2. Stage 2A (scripts/cutout.py): Cut out new pieces with rembg (isnet + u2net union), sample true hex color,
     save 1024x1024 transparent PNGs to public/pictures/ & public/pictures_cutout/ + 256x256 WebP thumbs.
  3. Stage 2B (scripts/press_step_b.py): Steam-press new pieces with local stable-diffusion.cpp + FLUX.2-klein-4B,
     with automatic silhouette sanity check & fallback to clean Step A cutouts.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PYTHON = ROOT / ".venv" / "bin" / "python"


def run_step(cmd: list[str]):
    env = os.environ.copy()
    env["U2NET_HOME"] = str(ROOT / ".cache" / "u2net")
    env["HF_HOME"] = str(ROOT / ".cache" / "huggingface")
    subprocess.run(cmd, cwd=str(ROOT), env=env, check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-iron", action="store_true", help="Skip Stage 2 Step B (use clean rembg cutouts only)")
    ap.add_argument("--size", type=int, default=512, help="FLUX.2 generation size (default 512, upscaled cleanly to 1024)")
    args = ap.parse_args()

    photos_dir = ROOT / "photos"
    photos = [
        p for p in photos_dir.iterdir()
        if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
    ] if photos_dir.exists() else []

    if not photos:
        print("No photos found in photos/. Add your clothes photos there and run ./setup.sh again.")
        return

    # 1. Catalog any new photos
    print("Cataloging photos...", flush=True)
    run_step([str(PYTHON), str(ROOT / "scripts" / "catalog.py")])

    closet_path = ROOT / "data" / "closet.json"
    manifest_path = ROOT / "scripts" / "cutout_manifest.json"
    if not closet_path.exists() or not manifest_path.exists():
        print("Nothing cataloged yet.")
        return

    closet = json.loads(closet_path.read_text())
    manifest = json.loads(manifest_path.read_text())

    # 2. Stage 2A: Cut out any pieces missing a Step A cutout
    cutout_dir = ROOT / "public" / "pictures_cutout"
    cutout_dir.mkdir(parents=True, exist_ok=True)
    need_cutout = [m["id"] for m in manifest if not (cutout_dir / f"{m['id']}.png").exists()]

    if need_cutout:
        print(f"Cutting out {len(need_cutout)} item(s)...", flush=True)
        run_step([
            str(PYTHON), str(ROOT / "scripts" / "cutout.py"),
            "--manifest", str(manifest_path),
            "--only", *need_cutout,
            "--union",
        ])
        # Copy Step A cutouts to pictures_cutout/ backup and update true sampled hex colors in closet.json
        for pid in need_cutout:
            src = ROOT / "public" / "pictures" / f"{pid}.png"
            if src.exists():
                shutil.copy2(src, cutout_dir / f"{pid}.png")

        # Update hex colors from actual cutouts for newly added pieces
        colors_file = ROOT / ".cache" / "cutout_colors.json"
        if colors_file.exists():
            color_map = {r["id"]: r["hex"] for r in json.loads(colors_file.read_text())}
            changed = False
            for item in closet:
                if item["id"] in need_cutout and item["id"] in color_map:
                    item["color"] = color_map[item["id"]]
                    changed = True
            if changed:
                closet_path.write_text(json.dumps(closet, indent=2) + "\n")
    else:
        print("Cutouts up to date.", flush=True)

    # 3. Iron with FLUX.2 (unless --skip-iron)
    if args.skip_iron:
        print("Skipping ironing (--skip-iron).", flush=True)
    else:
        sd_bins = list((ROOT / ".tools" / "sd-cpp").rglob("sd-cli")) if (ROOT / ".tools" / "sd-cpp").exists() else []
        model_ok = (ROOT / ".cache" / "huggingface" / "flux2" / "flux-2-klein-4b-Q4_0.gguf").exists()
        if sd_bins and model_ok:
            print("Ironing photos with FLUX.2...", flush=True)
            run_step([
                str(PYTHON), str(ROOT / "scripts" / "press_step_b.py"),
                "--size", str(args.size),
                "--skip-existing",
            ])
        else:
            print("FLUX.2 not installed; keeping cutouts.", flush=True)

    ratings_path = ROOT / "data" / "ratings.json"
    if not ratings_path.exists():
        ratings_path.write_text("[]\n")
    weather_path = ROOT / "data" / "weather.json"
    if not weather_path.exists():
        weather_path.write_text("{}\n")


if __name__ == "__main__":
    main()
