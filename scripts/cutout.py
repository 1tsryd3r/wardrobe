#!/usr/bin/env python3
"""Stage 2 Step A: Cut out garments with rembg (isnet-general-use), turn upright,
drop loose specks (keep both shoes & fill internal holes for shoes), keep solid
opaque interiors so light fabrics/prints never turn translucent, center at 87%
on 1024x1024 transparent PNG + 256x256 WebP thumbnail, and sample garment hex color.
"""
import argparse
import json
import os
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps, ImageDraw, ImageFilter
from rembg import new_session, remove
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
os.environ.setdefault("U2NET_HOME", str(ROOT / ".cache" / "u2net"))


def clean_mask(mask_arr: np.ndarray, is_shoes: bool = False, low_thresh: int = 35) -> np.ndarray:
    """Keep garment component(s), fill enclosed fabric holes, force solid opaque
    interior, and preserve smooth 2px anti-aliased silhouette edge.
    """
    binary = mask_arr > low_thresh
    # Close tiny gaps along printed/light borders (3px disk)
    struct = ndimage.generate_binary_structure(2, 2)
    closed = ndimage.binary_closing(binary, structure=struct, iterations=2)

    labeled, num = ndimage.label(closed)
    if num == 0:
        return mask_arr

    sizes = ndimage.sum(closed, labeled, range(1, num + 1))
    order = np.argsort(sizes)[::-1]

    keep = np.zeros_like(closed, dtype=bool)
    if is_shoes:
        keep |= labeled == (order[0] + 1)
        if len(order) > 1 and sizes[order[1]] >= 0.15 * sizes[order[0]]:
            keep |= labeled == (order[1] + 1)
        keep = ndimage.binary_fill_holes(keep)
    else:
        keep |= labeled == (order[0] + 1)
        if len(order) > 1 and sizes[order[1]] > 0.45 * sizes[order[0]]:
            keep |= labeled == (order[1] + 1)
        # Fill ALL enclosed holes inside the garment silhouette (e.g. prints, white stripes,
        # reflective bars, light fabric centers). Open gaps like between pant legs or around
        # sleeves touch the image border, so binary_fill_holes leaves them untouched!
        keep = ndimage.binary_fill_holes(keep)

    # Interior (eroded by 2px) must be 100% solid opaque (255) — real fabric is not see-through!
    interior = ndimage.binary_erosion(keep, iterations=2)
    # Create smooth anti-aliased 2px boundary
    hard = (keep.astype(np.uint8) * 255)
    soft_edge = np.array(Image.fromarray(hard, mode="L").filter(ImageFilter.GaussianBlur(radius=1.0)))
    out_alpha = np.where(interior, 255, np.where(keep, np.maximum(soft_edge, mask_arr), 0)).astype(np.uint8)
    # Keep 1px outer anti-aliasing from Gaussian blur
    outer_ring = ndimage.binary_dilation(keep, iterations=1) & (~keep)
    out_alpha = np.where(outer_ring, np.minimum(soft_edge, 140), out_alpha).astype(np.uint8)
    return out_alpha


def sample_median_hex(rgb_arr: np.ndarray, alpha_arr: np.ndarray) -> str:
    core = ndimage.binary_erosion(alpha_arr > 220, iterations=5)
    if core.sum() < 100:
        core = alpha_arr > 180
    pixels = rgb_arr[core]
    if len(pixels) == 0:
        return "#808080"
    lum = 0.2126 * pixels[:, 0] + 0.7152 * pixels[:, 1] + 0.0722 * pixels[:, 2]
    lo, hi = np.percentile(lum, [20, 80])
    mid = pixels[(lum >= lo) & (lum <= hi)]
    if len(mid) < 20:
        mid = pixels
    med = np.median(mid, axis=0).astype(int)
    return "#{:02x}{:02x}{:02x}".format(int(med[0]), int(med[1]), int(med[2]))


def process_one(
    src_path: Path,
    out_png: Path,
    out_thumb: Path,
    rotation: int,
    is_shoes: bool,
    session,
    fallback_session=None,
    compare_dir: Path | None = None,
    item_id: str = "",
    use_union: bool = False,
) -> dict:
    im = Image.open(src_path)
    im = ImageOps.exif_transpose(im).convert("RGB")
    if rotation:
        im = im.rotate(rotation, expand=True)

    work = im.copy()
    work.thumbnail((2048, 2048), Image.Resampling.LANCZOS)

    mask_img = remove(work, session=session, only_mask=True)
    mask_arr = np.array(mask_img.convert("L"))

    if use_union and fallback_session is not None:
        m2 = np.array(remove(work, session=fallback_session, only_mask=True).convert("L"))
        mask_arr = np.maximum(mask_arr, m2)

    alpha_arr = clean_mask(mask_arr, is_shoes=is_shoes, low_thresh=25 if use_union else 35)

    rgb_arr = np.array(work)
    hex_color = sample_median_hex(rgb_arr, alpha_arr)

    rgba = np.dstack([rgb_arr, alpha_arr])
    cutout = Image.fromarray(rgba, mode="RGBA")

    ys, xs = np.where(alpha_arr > 20)
    if len(xs) == 0:
        bbox = (0, 0, cutout.width, cutout.height)
    else:
        bbox = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
    cropped = cutout.crop(bbox)

    target_dim = round(1024 * 0.87)
    cw, ch = cropped.size
    scale = target_dim / max(cw, ch)
    nw, nh = max(1, round(cw * scale)), max(1, round(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    ox = (1024 - nw) // 2
    oy = (1024 - nh) // 2
    canvas.paste(resized, (ox, oy), resized)

    out_png.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_png, format="PNG", optimize=True)

    thumb = canvas.resize((256, 256), Image.Resampling.LANCZOS)
    out_thumb.parent.mkdir(parents=True, exist_ok=True)
    thumb.save(out_thumb, format="WEBP", quality=85, method=4)

    if compare_dir is not None:
        compare_dir.mkdir(parents=True, exist_ok=True)
        orig_s = ImageOps.contain(work, (256, 256), Image.Resampling.LANCZOS)
        orig_box = Image.new("RGB", (256, 256), (235, 230, 220))
        orig_box.paste(orig_s, ((256 - orig_s.width) // 2, (256 - orig_s.height) // 2))

        cut_bg = Image.new("RGB", (256, 256), (226, 178, 111))
        cut_bg.paste(thumb, (0, 0), thumb)

        pair = Image.new("RGB", (516, 280), (244, 240, 232))
        pair.paste(orig_box, (0, 24))
        pair.paste(cut_bg, (260, 24))
        draw = ImageDraw.Draw(pair)
        draw.text((6, 5), f"{item_id} | {src_path.name} | rot={rotation} | {hex_color}", fill=(25, 25, 25))
        pair.save(compare_dir / f"{item_id}.jpg", quality=82)

    return {
        "id": item_id,
        "photo": src_path.name,
        "hex": hex_color,
        "bbox": bbox,
        "size": [nw, nh],
    }


def make_sheets(compare_dir: Path, out_prefix: str, ids: list[str] | None = None):
    if ids:
        pairs = [compare_dir / f"{i}.jpg" for i in ids if (compare_dir / f"{i}.jpg").exists()]
    else:
        pairs = sorted(p for p in compare_dir.glob("p*.jpg"))
    if not pairs:
        return
    cols, rows = 3, min(5, max(1, (len(pairs) + 2) // 3))
    per_sheet = cols * rows
    for si in range(0, len(pairs), per_sheet):
        chunk = pairs[si : si + per_sheet]
        r_count = (len(chunk) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * 524, r_count * 288), (244, 240, 232))
        for idx, p in enumerate(chunk):
            r, c = divmod(idx, cols)
            im = Image.open(p)
            sheet.paste(im, (c * 524 + 4, r * 288 + 4))
        out_path = compare_dir / f"{out_prefix}_sheet_{si // per_sheet + 1}.jpg"
        sheet.save(out_path, quality=85)
        print(f"Saved sheet: {out_path}", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", required=True)
    ap.add_argument("--compare-dir", default="")
    ap.add_argument("--only", nargs="*")
    ap.add_argument("--union", action="store_true", help="Also union with u2net_cloth_seg / u2net for stubborn low-contrast pieces")
    args = ap.parse_args()

    items = json.loads(Path(args.manifest).read_text())
    if args.only:
        only_set = set(args.only)
        items = [it for it in items if it["id"] in only_set]

    session = new_session("isnet-general-use")
    fallback_session = new_session("u2net") if args.union else None
    compare_dir = Path(args.compare_dir) if args.compare_dir else None
    results = []
    for i, it in enumerate(items, 1):
        src = ROOT / "photos" / it["photo"]
        out_png = ROOT / "public" / "pictures" / f"{it['id']}.png"
        out_thumb = ROOT / "public" / "thumbs" / f"{it['id']}.webp"
        res = process_one(
            src,
            out_png,
            out_thumb,
            rotation=int(it.get("rotation", 0)),
            is_shoes=(it.get("slot") == "shoes"),
            session=session,
            fallback_session=fallback_session,
            compare_dir=compare_dir,
            item_id=it["id"],
            use_union=args.union,
        )
        results.append(res)
        print(f"[{i:02d}/{len(items)}] {it['id']} ({it['photo']}) -> {res['hex']}", flush=True)

    if compare_dir is not None:
        make_sheets(compare_dir, "qa_fixed" if args.only else "qa", args.only or None)

    out_summary = ROOT / ".cache" / "cutout_colors.json"
    out_summary.parent.mkdir(parents=True, exist_ok=True)
    out_summary.write_text(json.dumps(results, indent=2))
    print(f"Done! Processed {len(results)} items.", flush=True)


if __name__ == "__main__":
    main()
