#!/usr/bin/env python3
"""Stage 2 Step B: Redraw cutouts as freshly steam-pressed store photos using
stable-diffusion.cpp + Vulkan (FLUX.2-klein-4B GGUF + Qwen3-4B + FLUX.2 VAE).

For each garment:
1. Composites the clean Step A cutout (public/pictures_cutout/<id>.png) onto 1024x1024 plain white.
2. Calls sd-server (/v1/images/edits) or sd-cli (-r ref.png) with FLUX.2-klein-4B,
   width=1024, height=1024, steps=4, guidance=1.0, seed=7.
3. Cuts the result out of the light grey background with rembg (isnet-general-use).
4. Pulls brightness and color (median CIELAB L*, a*, b*) back toward the Step A cutout.
5. Centers at ~87% on 1024x1024 transparent PNG + 256x256 WebP thumbnail.
6. Saves side-by-side QA comparisons (Step A cutout vs Step B pressed) for visual review.
"""
import argparse
import base64
import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from rembg import new_session, remove
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
os.environ.setdefault("U2NET_HOME", str(ROOT / ".cache" / "u2net"))

SD_DIR = ROOT / ".tools" / "sd-cpp"
MODELS_DIR = ROOT / ".cache" / "huggingface" / "flux2"
DIFFUSION_MODEL = MODELS_DIR / "flux-2-klein-4b-Q4_0.gguf"
LLM_MODEL = MODELS_DIR / "Qwen3-4B-Q4_K_M.gguf"
VAE_MODEL = MODELS_DIR / "flux2-vae.safetensors"


def how_it_lies(piece: dict) -> str:
    t = piece.get("type", "tee")
    if t in ("jacket", "hoodie", "coat", "sweater", "quarter-zip", "sweatshirt", "cardigan", "blazer"):
        return "long sleeves straight and neatly at the sides, clean even hem"
    if t == "tank":
        return "sleeveless straps flat and symmetrical, armholes neat, clean even hem"
    if t == "vest":
        return "front zipped or fastened flat and symmetrical, armholes neat, clean even hem"
    if t in ("jean", "chino", "trouser", "jogger", "legging"):
        return "both legs straight and parallel, waistband level, fly closed, both leg hems complete and even"
    if t == "short":
        return "both short legs straight and symmetrical, waistband level, both leg hems flat and even"
    if t == "skirt":
        return "waistband level, fabric smoothed symmetrically, clean even hem"
    if t == "dress":
        return "shoulders and sleeves neat, bodice and skirt smoothed symmetrically, clean even hem"
    return "short sleeves flat and even, clean hem"


def build_prompt(piece: dict) -> str:
    press = (piece.get("press") or "").strip()
    if piece.get("slot") == "shoes":
        return (
            f"{press} Edit this into a professional online store product photo of only this pair of shoes, "
            "freshly cleaned, laces neat, no dirt and no scuffs. Same shoes, same viewing angle, same color, "
            "material, stitching and shape. Soft even studio lighting. Plain light grey background. No floor, no text."
        )
    lies = how_it_lies(piece)
    return (
        f"{press} Edit this into a professional online store product photo of only the garment. "
        "The garment is empty and freshly steam pressed: smooth, crisp, no wrinkles, no creases, no stains, no lint. "
        f"Laid flat, straight and symmetrical, seen from directly above, {lies}. "
        "The whole garment is visible with space around it. No person, no mannequin, no hanger. "
        "Keep exactly the same color, fabric texture, neckline, seams, details and proportions. "
        "Do not add text, pockets or logos. Soft even studio lighting. Plain light grey background."
    )


# --- Vectorized sRGB <-> CIELAB (D65) for median color/brightness restoration ---
def srgb_to_lab(rgb_u8: np.ndarray) -> np.ndarray:
    rgb = rgb_u8.astype(np.float32) / 255.0
    lin = np.where(rgb <= 0.04045, rgb / 12.92, np.power((rgb + 0.055) / 1.055, 2.4))
    x = (0.4124564 * lin[..., 0] + 0.3575761 * lin[..., 1] + 0.1804375 * lin[..., 2]) / 0.95047
    y = (0.2126729 * lin[..., 0] + 0.7151522 * lin[..., 1] + 0.0721750 * lin[..., 2]) / 1.00000
    z = (0.0193339 * lin[..., 0] + 0.1191920 * lin[..., 1] + 0.9503041 * lin[..., 2]) / 1.08883
    eps = 0.008856
    fx = np.where(x > eps, np.cbrt(np.maximum(x, 0)), 7.787 * x + 16.0 / 116.0)
    fy = np.where(y > eps, np.cbrt(np.maximum(y, 0)), 7.787 * y + 16.0 / 116.0)
    fz = np.where(z > eps, np.cbrt(np.maximum(z, 0)), 7.787 * z + 16.0 / 116.0)
    L = 116.0 * fy - 16.0
    a = 500.0 * (fx - fy)
    b = 200.0 * (fy - fz)
    return np.stack([L, a, b], axis=-1)


def lab_to_srgb(lab: np.ndarray) -> np.ndarray:
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    fy = (L + 16.0) / 116.0
    fx = a / 500.0 + fy
    fz = fy - b / 200.0
    x = np.where(fx ** 3 > 0.008856, fx ** 3, (fx - 16.0 / 116.0) / 7.787) * 0.95047
    y = np.where(L > 7.9996, ((L + 16.0) / 116.0) ** 3, L / 903.3) * 1.00000
    z = np.where(fz ** 3 > 0.008856, fz ** 3, (fz - 16.0 / 116.0) / 7.787) * 1.08883
    r = 3.2404542 * x - 1.5371385 * y - 0.4985314 * z
    g = -0.9692660 * x + 1.8760108 * y + 0.0415560 * z
    bl = 0.0556434 * x - 0.2040259 * y + 1.0572252 * z
    lin = np.clip(np.stack([r, g, bl], axis=-1), 0.0, 1.0)
    srgb = np.where(lin <= 0.0031308, 12.92 * lin, 1.055 * np.power(lin, 1.0 / 2.4) - 0.055)
    return np.clip(np.round(srgb * 255.0), 0, 255).astype(np.uint8)


def match_color_median(gen_rgb: np.ndarray, gen_alpha: np.ndarray, ref_rgba: np.ndarray) -> np.ndarray:
    """Shift generated garment CIELAB (L*, a*, b*) medians back toward the original Step A cutout."""
    ref_alpha = ref_rgba[..., 3]
    ref_mask = ndimage.binary_erosion(ref_alpha > 220, iterations=4)
    gen_mask = ndimage.binary_erosion(gen_alpha > 220, iterations=4)
    if ref_mask.sum() < 100 or gen_mask.sum() < 100:
        return gen_rgb

    ref_lab = srgb_to_lab(ref_rgba[..., :3][ref_mask])
    gen_lab_full = srgb_to_lab(gen_rgb)
    gen_lab_fg = gen_lab_full[gen_mask]

    ref_med = np.median(ref_lab, axis=0)
    gen_med = np.median(gen_lab_fg, axis=0)
    delta = ref_med - gen_med
    # Pull 85% of the median shift back (keeps smooth studio highlights without clipping)
    shift = np.array([
        np.clip(delta[0] * 0.85, -18.0, 18.0),
        np.clip(delta[1] * 0.85, -14.0, 14.0),
        np.clip(delta[2] * 0.85, -14.0, 14.0),
    ], dtype=np.float32)

    adjusted = gen_lab_full.copy()
    fg = gen_alpha > 10
    adjusted[fg, 0] = np.clip(adjusted[fg, 0] + shift[0], 0.0, 100.0)
    adjusted[fg, 1] = adjusted[fg, 1] + shift[1]
    adjusted[fg, 2] = adjusted[fg, 2] + shift[2]
    return lab_to_srgb(adjusted)


def clean_grey_mask(mask_arr: np.ndarray, is_shoes: bool = False) -> np.ndarray:
    binary = mask_arr > 40
    struct = ndimage.generate_binary_structure(2, 2)
    closed = ndimage.binary_closing(binary, structure=struct, iterations=2)
    labeled, num = ndimage.label(closed)
    if num == 0:
        return mask_arr
    sizes = ndimage.sum(closed, labeled, range(1, num + 1))
    order = np.argsort(sizes)[::-1]
    keep = np.zeros_like(closed, dtype=bool)
    keep |= labeled == (order[0] + 1)
    if is_shoes and len(order) > 1 and sizes[order[1]] >= 0.15 * sizes[order[0]]:
        keep |= labeled == (order[1] + 1)
    keep = ndimage.binary_fill_holes(keep)
    interior = ndimage.binary_erosion(keep, iterations=2)
    hard = keep.astype(np.uint8) * 255
    soft = np.array(Image.fromarray(hard, mode="L").filter(ImageFilter.GaussianBlur(radius=1.0)))
    out_alpha = np.where(interior, 255, np.where(keep, np.maximum(soft, mask_arr), 0)).astype(np.uint8)
    outer = ndimage.binary_dilation(keep, iterations=1) & (~keep)
    out_alpha = np.where(outer, np.minimum(soft, 140), out_alpha).astype(np.uint8)
    return out_alpha


def composite_on_white(cutout_path: Path, out_white: Path, size: int = 512):
    im = Image.open(cutout_path).convert("RGBA")
    if im.size != (size, size):
        im = im.resize((size, size), Image.Resampling.LANCZOS)
    bg = Image.new("RGB", (size, size), (255, 255, 255))
    bg.paste(im, (0, 0), im)
    out_white.parent.mkdir(parents=True, exist_ok=True)
    bg.save(out_white, format="PNG")


def find_sd_cli() -> Path:
    direct = SD_DIR / "sd-cli"
    if direct.exists():
        return direct
    found = list(SD_DIR.rglob("sd-cli"))
    if found:
        return found[0]
    raise FileNotFoundError(f"sd-cli not found under {SD_DIR}. Run ./setup.sh first.")


def run_sd_cli(ref_white: Path, prompt: str, out_raw: Path, size: int = 512, steps: int = 4, seed: int = 7):
    sd_bin = find_sd_cli()
    lib_dir = str(sd_bin.parent)
    cmd = [
        str(sd_bin),
        "--diffusion-model", str(DIFFUSION_MODEL),
        "--vae", str(VAE_MODEL),
        "--llm", str(LLM_MODEL),
        "-r", str(ref_white),
        "-p", prompt,
        "-W", str(size),
        "-H", str(size),
        "--steps", str(steps),
        "--cfg-scale", "1.0",
        "--sampling-method", "euler",
        "--seed", str(seed),
        "-o", str(out_raw),
    ]
    env = os.environ.copy()
    env["LD_LIBRARY_PATH"] = f"{lib_dir}:{env.get('LD_LIBRARY_PATH', '')}"
    env["DYLD_LIBRARY_PATH"] = f"{lib_dir}:{env.get('DYLD_LIBRARY_PATH', '')}"
    # Avoid Intel Mesa ANV KHR_coopmat hang and boost speed 2.7x on Arrow Lake UMA
    env["GGML_VK_DISABLE_COOPMAT"] = "1"
    env["GGML_VK_DISABLE_COOPMAT2"] = "1"
    subprocess.run(cmd, env=env, check=True)


def run_sd_server_edit(server_url: str, ref_white: Path, prompt: str, out_raw: Path, size: int = 1024, steps: int = 4, seed: int = 7):
    """Send multipart/form-data edit request to running sd-server (/v1/images/edits)."""
    boundary = "----WardrobeBoundary7MA4YWxkTrZu0gW"
    parts = []

    def add_field(name: str, val: str):
        parts.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{val}\r\n".encode())

    add_field("prompt", prompt)
    add_field("size", f"{size}x{size}")
    add_field("n", "1")
    add_field("response_format", "b64_json")
    # Pass extra sd.cpp parameters cleanly via extra_args JSON or standard fields
    add_field("extra_args", json.dumps({
        "sample_steps": steps,
        "cfg_scale": 1.0,
        "sampling_method": "euler",
        "seed": seed,
    }))

    img_bytes = ref_white.read_bytes()
    parts.append(
        (
            f"--{boundary}\r\n"
            f"Content-Disposition: form-data; name=\"image[]\"; filename=\"{ref_white.name}\"\r\n"
            "Content-Type: image/png\r\n\r\n"
        ).encode()
        + img_bytes
        + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode())
    body = b"".join(parts)

    req = urllib.request.Request(
        f"{server_url}/v1/images/edits",
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=600) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    b64 = data["data"][0]["b64_json"]
    out_raw.parent.mkdir(parents=True, exist_ok=True)
    out_raw.write_bytes(base64.b64decode(b64))


def check_aspect_sanity(ref_cutout_path: Path, new_png_path: Path) -> bool:
    """Verify Step B didn't collapse/distort the garment silhouette (e.g. aspect ratio glitch)."""
    def fg_box(p: Path):
        arr = np.array(Image.open(p).convert("RGBA"))[..., 3]
        ys, xs = np.where(arr > 40)
        if len(xs) < 100:
            return 0, 1, 1
        w = int(xs.max() - xs.min() + 1)
        h = int(ys.max() - ys.min() + 1)
        return int((arr > 40).sum()), w, h

    ref_area, rw, rh = fg_box(ref_cutout_path)
    new_area, nw, nh = fg_box(new_png_path)
    if ref_area == 0 or new_area == 0:
        return False
    ref_ratio = rw / max(1, rh)
    new_ratio = nw / max(1, nh)
    ratio_diff = max(ref_ratio / max(0.01, new_ratio), new_ratio / max(0.01, ref_ratio))
    area_ratio = new_area / ref_area
    # Flag collapsed slivers (like p37 seed 7) or tiny blobs
    return ratio_diff <= 1.65 and 0.45 <= area_ratio <= 2.2


def finalize_pressed(raw_path: Path, ref_cutout_path: Path, out_png: Path, out_thumb: Path, is_shoes: bool, session, union_session=None, qa_dir: Path | None = None, piece_id: str = "", label: str = ""):
    raw = Image.open(raw_path).convert("RGB")
    mask_arr = np.array(remove(raw, session=session, only_mask=True).convert("L"))
    if union_session is not None:
        m2 = np.array(remove(raw, session=union_session, only_mask=True).convert("L"))
        mask_arr = np.maximum(mask_arr, m2)
    alpha_arr = clean_grey_mask(mask_arr, is_shoes=is_shoes)
    raw_rgb = np.array(raw)

    ref_rgba = np.array(Image.open(ref_cutout_path).convert("RGBA"))
    matched_rgb = match_color_median(raw_rgb, alpha_arr, ref_rgba)

    rgba = Image.fromarray(np.dstack([matched_rgb, alpha_arr]), mode="RGBA")
    ys, xs = np.where(alpha_arr > 20)
    if len(xs) > 0:
        cropped = rgba.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))
    else:
        cropped = rgba

    target_dim = round(1024 * 0.87)
    cw, ch = cropped.size
    scale = target_dim / max(cw, ch)
    nw, nh = max(1, round(cw * scale)), max(1, round(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    canvas.paste(resized, ((1024 - nw) // 2, (1024 - nh) // 2), resized)
    canvas.save(out_png, format="PNG", optimize=True)

    thumb = canvas.resize((256, 256), Image.Resampling.LANCZOS)
    thumb.save(out_thumb, format="WEBP", quality=85, method=4)

    if qa_dir is not None:
        qa_dir.mkdir(parents=True, exist_ok=True)
        bg_ref = Image.new("RGB", (256, 256), (226, 178, 111))
        ref_t = Image.open(ref_cutout_path).convert("RGBA").resize((256, 256), Image.Resampling.LANCZOS)
        bg_ref.paste(ref_t, (0, 0), ref_t)

        bg_new = Image.new("RGB", (256, 256), (226, 178, 111))
        bg_new.paste(thumb, (0, 0), thumb)

        pair = Image.new("RGB", (516, 280), (244, 240, 232))
        pair.paste(bg_ref, (0, 24))
        pair.paste(bg_new, (260, 24))
        draw = ImageDraw.Draw(pair)
        draw.text((6, 5), f"{piece_id} | {label} (left: cutout, right: pressed)", fill=(25, 25, 25))
        pair.save(qa_dir / f"{piece_id}.jpg", quality=84)


def make_qa_sheets(qa_dir: Path):
    pairs = sorted(qa_dir.glob("p*.jpg"))
    if not pairs:
        return
    cols, rows = 3, 5
    per = cols * rows
    for si in range(0, len(pairs), per):
        chunk = pairs[si : si + per]
        r_count = (len(chunk) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * 524, r_count * 288), (244, 240, 232))
        for idx, p in enumerate(chunk):
            r, c = divmod(idx, cols)
            sheet.paste(Image.open(p), (c * 524 + 4, r * 288 + 4))
        out = qa_dir / f"stepb_sheet_{si // per + 1}.jpg"
        sheet.save(out, quality=85)
        print(f"Saved QA sheet: {out}", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", nargs="*", help="Subset of piece IDs")
    ap.add_argument("--size", type=int, default=512)
    ap.add_argument("--steps", type=int, default=4)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--server", default="", help="Optional running sd-server URL e.g. http://127.0.0.1:8188")
    ap.add_argument("--qa-dir", default="")
    ap.add_argument("--skip-existing", action="store_true")
    args = ap.parse_args()

    closet = json.loads((ROOT / "data" / "closet.json").read_text())
    if args.only:
        only_set = set(args.only)
        closet = [p for p in closet if p["id"] in only_set]

    work_dir = ROOT / ".cache" / "step_b_work"
    work_dir.mkdir(parents=True, exist_ok=True)
    qa_dir = Path(args.qa_dir) if args.qa_dir else None
    session = new_session("isnet-general-use")
    union_session = new_session("u2net")

    for i, piece in enumerate(closet, 1):
        pid = piece["id"]
        ref_cutout = ROOT / "public" / "pictures_cutout" / f"{pid}.png"
        out_png = ROOT / "public" / "pictures" / f"{pid}.png"
        out_thumb = ROOT / "public" / "thumbs" / f"{pid}.webp"
        raw_out = work_dir / f"{pid}_raw.png"
        white_in = work_dir / f"{pid}_white.png"

        if not ref_cutout.exists():
            continue
        if args.skip_existing and raw_out.exists() and out_png.exists():
            print(f"[{i:02d}/{len(closet)}] Skipping {pid} (already pressed)", flush=True)
            continue

        t0 = time.time()
        composite_on_white(ref_cutout, white_in, size=args.size)
        prompt = build_prompt(piece)
        print(f"[{i:02d}/{len(closet)}] {pid} ({piece['name']}) ironing...", flush=True)

        ok = False
        for attempt, seed in enumerate([args.seed, args.seed + 35], 1):
            try:
                if args.server:
                    run_sd_server_edit(args.server, white_in, prompt, raw_out, size=args.size, steps=args.steps, seed=seed)
                else:
                    run_sd_cli(white_in, prompt, raw_out, size=args.size, steps=args.steps, seed=seed)
                finalize_pressed(
                    raw_out, ref_cutout, out_png, out_thumb,
                    is_shoes=(piece.get("slot") == "shoes"),
                    session=session,
                    union_session=union_session,
                    qa_dir=qa_dir,
                    piece_id=pid,
                    label=piece["name"][:24],
                )
                if check_aspect_sanity(ref_cutout, out_png):
                    ok = True
                    break
                print(f"  [!] {pid} attempt {attempt} failed silhouette sanity check, retrying...", flush=True)
            except Exception as err:
                print(f"  [!] {pid} attempt {attempt} error: {err}", flush=True)

        if not ok:
            # Fall back cleanly to the crisp Step A cutout
            print(f"  [!] {pid} keeping clean Step A cutout.", flush=True)
            import shutil
            shutil.copy2(ref_cutout, out_png)
            thumb = Image.open(ref_cutout).convert("RGBA").resize((256, 256), Image.Resampling.LANCZOS)
            thumb.save(out_thumb, format="WEBP", quality=85, method=4)

        dt = time.time() - t0
        print(f"[{i:02d}/{len(closet)}] {pid} done in {dt:.1f}s", flush=True)

    if qa_dir is not None:
        make_qa_sheets(qa_dir)


if __name__ == "__main__":
    main()
