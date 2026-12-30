#!/usr/bin/env python3
"""Automated Stage 1: Inspect clothing photos in photos/ using a local vision-language model
(llama.cpp llama-server + Qwen2.5-VL-3B-Instruct GGUF) and produce validated records for
data/closet.json and scripts/cutout_manifest.json.

- Completely local & free (no API key, no cloud uploads).
- Deduplicates photos by MD5 hash and skips photos already cataloged in data/closet.json.
- Never modifies or deletes original files in photos/.
"""
import argparse
import base64
import hashlib
import io
import json
import os
import re
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
LLAMA_DIR = ROOT / ".tools" / "llama-cpp"
VLM_DIR = ROOT / ".cache" / "huggingface" / "vlm"
VLM_MODEL = VLM_DIR / "Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf"
VLM_MMPROJ = VLM_DIR / "mmproj-Qwen2.5-VL-3B-Instruct-Q8_0.gguf"

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}

VALID_TYPES = {
    "tee", "tank", "henley", "polo", "shirt", "blouse", "sweater", "sweatshirt",
    "quarter-zip", "hoodie", "dress", "cardigan", "blazer", "jacket", "vest",
    "coat", "jean", "chino", "trouser", "jogger", "legging", "short", "skirt",
    "sneaker", "boot", "loafer", "dress-shoe", "heel", "flat", "sandal",
}

SLOT_BY_TYPE = {
    "tee": "top", "tank": "top", "henley": "top", "polo": "top", "shirt": "top",
    "blouse": "top", "sweater": "top", "sweatshirt": "top", "quarter-zip": "top",
    "hoodie": "top",
    "dress": "dress",
    "cardigan": "layer", "blazer": "layer", "jacket": "layer", "vest": "layer", "coat": "layer",
    "jean": "bottom", "chino": "bottom", "trouser": "bottom", "jogger": "bottom",
    "legging": "bottom", "short": "bottom", "skirt": "bottom",
    "sneaker": "shoes", "boot": "shoes", "loafer": "shoes", "dress-shoe": "shoes",
    "heel": "shoes", "flat": "shoes", "sandal": "shoes",
}

VALID_COLORS = {
    "white", "cream", "beige", "tan", "brown", "burgundy", "red", "orange",
    "yellow", "pink", "purple", "olive", "green", "blue", "navy", "grey",
    "charcoal", "black",
}

VALID_PATTERNS = {"solid", "marled", "stripe", "check", "print"}

DEFAULT_HEX = {
    "white": "#f1efe8", "cream": "#ebe3cd", "beige": "#cbbda8", "tan": "#b98f5c",
    "brown": "#6b4a3f", "burgundy": "#6d2433", "red": "#9c2b2e", "orange": "#c96a34",
    "yellow": "#d8b44c", "pink": "#c08197", "purple": "#5e4873", "olive": "#6b6a4a",
    "green": "#2c473d", "blue": "#5f7fa3", "navy": "#1f2d47", "grey": "#8f8f92",
    "charcoal": "#46464a", "black": "#17171a",
}

SYSTEM_PROMPT = """You are a precise fashion cataloger. Inspect the clothing photo and return ONLY a single valid JSON object (no markdown fences, no extra text) with these exact keys:
- "name": plain specific 3-5 word name (e.g. "Dark Green Crewneck Tee", "Cream Five-Pocket Jeans")
- "type": one of tee, tank, henley, polo, shirt, blouse, sweater, sweatshirt, quarter-zip, hoodie, dress, cardigan, blazer, jacket, vest, coat, jean, chino, trouser, jogger, legging, short, skirt, sneaker, boot, loafer, dress-shoe, heel, flat, sandal
- "colorFamily": one of white, cream, beige, tan, brown, burgundy, red, orange, yellow, pink, purple, olive, green, blue, navy, grey, charcoal, black
- "pattern": one of solid, marled, stripe, check, print
- "fabric": short material name such as "cotton", "denim", "cotton twill", "cotton fleece", "wool", "nylon", "leather", "suede", or "athletic polyester"
- "warmth": integer 1 (summer tee/shorts) to 5 (winter coat); sweater is 3, jeans/chinos are 2
- "formality": integer 1 (gym/athletic) to 5 (suit); tee or jeans is 2, polo/chino/oxford shirt is 3
- "collarSide": look at the four edges of the image frame (top, right, bottom, left); which edge is the collar, hood, or waistband closest to? Return strictly one of: "top", "right", "bottom", "left"
- "press": one exact factual sentence describing ONLY the garment itself (do not mention any floor or background): color, fabric, collar/neckline, buttons/zip, pockets, stripes/print, and any visible logo with which side it is on. Never invent details.
"""


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def find_llama_server() -> Path:
    for cand in [LLAMA_DIR / "llama-server", LLAMA_DIR / "build" / "bin" / "llama-server"]:
        if cand.exists():
            return cand
    found = list(LLAMA_DIR.rglob("llama-server"))
    if found:
        return found[0]
    raise FileNotFoundError(f"llama-server not found under {LLAMA_DIR}. Run ./setup.sh first.")


def start_vlm_server(port: int) -> subprocess.Popen:
    server_bin = find_llama_server()
    env = os.environ.copy()
    lib_dir = str(server_bin.parent)
    env["LD_LIBRARY_PATH"] = f"{lib_dir}:{env.get('LD_LIBRARY_PATH', '')}"
    env["DYLD_LIBRARY_PATH"] = f"{lib_dir}:{env.get('DYLD_LIBRARY_PATH', '')}"
    env["GGML_VK_DISABLE_COOPMAT"] = "1"
    env["GGML_VK_DISABLE_COOPMAT2"] = "1"

    cmd = [
        str(server_bin),
        "-m", str(VLM_MODEL),
        "--mmproj", str(VLM_MMPROJ),
        "--host", "127.0.0.1",
        "--port", str(port),
        "-c", "4096",
        "-ngl", "99",
        "--log-disable",
    ]
    proc = subprocess.Popen(cmd, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

    health_url = f"http://127.0.0.1:{port}/health"
    for _ in range(180):
        if proc.poll() is not None:
            err = proc.stderr.read().decode("utf-8", errors="ignore")
            raise RuntimeError(f"llama-server exited early:\n{err[-1500:]}")
        try:
            with urllib.request.urlopen(health_url, timeout=2) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8"))
                    if data.get("status") == "ok":
                        return proc
        except Exception:
            pass
        time.sleep(0.5)
    proc.terminate()
    raise TimeoutError("Timed out waiting for llama-server to load Qwen2.5-VL-3B")


def encode_photo_b64(photo_path: Path, max_dim: int = 512) -> str:
    im = Image.open(photo_path)
    im = ImageOps.exif_transpose(im).convert("RGB")
    im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, format="JPEG", quality=84)
    return base64.b64encode(buf.getvalue()).decode("ascii")


def extract_json_obj(text: str) -> dict:
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    m = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if not m:
        raise ValueError(f"No JSON object found in model output: {text[:200]}")
    return json.loads(m.group(0))


def infer_wear_for(item_type: str, fabric: str, pattern: str, formality: int) -> list[str]:
    fab = fabric.lower()
    is_dryfit = any(k in fab for k in ("dry-fit", "dryfit", "athletic", "mesh", "performance", "poly"))
    if item_type == "short":
        return ["home", "gym"] if is_dryfit or formality <= 1 else ["home"]
    if item_type == "tank":
        return ["home", "gym"]
    if item_type == "jogger":
        return ["gym"] if (is_dryfit or formality <= 1) else ["college", "weekend"]
    if item_type in ("tee",) and (is_dryfit or formality <= 1):
        return ["gym"]
    if item_type in ("polo", "shirt", "blouse", "dress"):
        if pattern == "print":
            return ["out", "weekend"]
        if is_dryfit:
            return ["gym", "college"]
        return ["college", "out"]
    if item_type in ("blazer", "trouser", "coat", "loafer", "dress-shoe", "boot", "heel", "flat"):
        return ["college", "out"]
    if item_type in ("jacket", "hoodie", "cardigan", "vest", "sweater", "quarter-zip", "sweatshirt"):
        return ["college", "gym", "weekend"] if formality <= 2 else ["college", "weekend", "out"]
    if item_type in ("jean", "chino", "skirt"):
        return ["college", "weekend", "out"]
    if item_type == "tee" and pattern == "print":
        return ["weekend", "college"]
    return ["college", "weekend"]


def collar_side_to_rotation(side: str) -> int:
    s = (side or "top").strip().lower()
    if s == "right":
        return 90   # PIL rotate(90) moves RIGHT -> TOP
    if s == "left":
        return 270  # PIL rotate(270) moves LEFT -> TOP
    if s == "bottom":
        return 180
    return 0


def query_vlm(port: int, photo_path: Path) -> dict:
    b64 = encode_photo_b64(photo_path, max_dim=512)
    payload = {
        "model": "qwen2.5-vl",
        "temperature": 0.1,
        "max_tokens": 400,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": [
                    {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{b64}"}},
                    {"type": "text", "text": "Catalog this garment as JSON."},
                ],
            },
        ],
    }
    req = urllib.request.Request(
        f"http://127.0.0.1:{port}/v1/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=180) as resp:
        res = json.loads(resp.read().decode("utf-8"))
    content = res["choices"][0]["message"]["content"]
    return extract_json_obj(content)


def normalize_record(raw: dict, pid: str, filename: str, existing_names: set[str]) -> tuple[dict, int]:
    t = str(raw.get("type", "tee")).strip().lower()
    if t not in VALID_TYPES:
        t = "tee"
    slot = SLOT_BY_TYPE[t]

    cf = str(raw.get("colorFamily", "grey")).strip().lower()
    if cf not in VALID_COLORS:
        cf = "grey"

    pat = str(raw.get("pattern", "solid")).strip().lower()
    if pat not in VALID_PATTERNS:
        pat = "solid"

    fab = str(raw.get("fabric", "cotton")).strip() or "cotton"
    try:
        warmth = max(1, min(5, int(round(float(raw.get("warmth", 1))))))
    except Exception:
        warmth = 1
    try:
        formality = max(1, min(5, int(round(float(raw.get("formality", 2))))))
    except Exception:
        formality = 2

    base_name = str(raw.get("name") or f"{cf.title()} {t.title()}").strip()
    name = base_name
    n = 2
    while name.lower() in existing_names:
        name = f"{base_name} #{n}"
        n += 1
    existing_names.add(name.lower())

    press = str(raw.get("press") or f"{cf.title()} {fab} {t}.").strip()
    rot = collar_side_to_rotation(raw.get("collarSide", "top"))

    rec = {
        "id": pid,
        "name": name,
        "photo": filename,
        "picture": f"/pictures/{pid}.png",
        "thumb": f"/thumbs/{pid}.webp",
        "type": t,
        "slot": slot,
        "color": DEFAULT_HEX.get(cf, "#808080"),
        "colorFamily": cf,
        "pattern": pat,
        "fabric": fab,
        "warmth": warmth,
        "formality": formality,
        "press": press,
        "wearFor": infer_wear_for(t, fab, pat, formality),
        "inLaundry": False,
    }
    return rec, rot


def md5_file(p: Path) -> str:
    h = hashlib.md5()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def next_id_num(closet: list[dict]) -> int:
    best = 0
    for it in closet:
        m = re.match(r"^p(\d+)$", str(it.get("id", "")))
        if m:
            best = max(best, int(m.group(1)))
    return best + 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", nargs="*", help="Test VLM on specific filenames in photos/ without saving")
    args = ap.parse_args()

    photos_dir = ROOT / "photos"
    closet_path = ROOT / "data" / "closet.json"
    manifest_path = ROOT / "scripts" / "cutout_manifest.json"

    closet = json.loads(closet_path.read_text()) if closet_path.exists() else []
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else []

    if args.dry_run:
        to_process = [photos_dir / fn for fn in args.dry_run if (photos_dir / fn).exists()]
    else:
        existing_photos = {it.get("photo") for it in closet}
        seen_hashes = set()
        for fn in existing_photos:
            fp = photos_dir / fn
            if fp.exists():
                seen_hashes.add(md5_file(fp))

        all_files = sorted(
            p for p in photos_dir.iterdir()
            if p.is_file() and p.suffix.lower() in IMAGE_EXTS
        )
        # Prefer canonical filenames without "(1)" when deduplicating
        all_files.sort(key=lambda p: ("(" in p.stem, p.name))
        to_process = []
        for fp in all_files:
            if fp.name in existing_photos:
                continue
            h = md5_file(fp)
            if h in seen_hashes:
                print(f"Skipping duplicate photo: {fp.name}", flush=True)
                continue
            seen_hashes.add(h)
            to_process.append(fp)

    if not to_process:
        print("All unique photos in photos/ are already cataloged!", flush=True)
        return

    print(f"Starting local Qwen2.5-VL-3B server to catalog {len(to_process)} photo(s)...", flush=True)
    port = find_free_port()
    proc = start_vlm_server(port)
    existing_names = {str(it.get("name", "")).lower() for it in closet}
    next_n = next_id_num(closet)
    new_ids = []

    try:
        for idx, fp in enumerate(to_process, 1):
            t0 = time.time()
            raw = query_vlm(port, fp)
            pid = f"p{next_n:02d}"
            rec, rot = normalize_record(raw, pid, fp.name, existing_names)
            dt = time.time() - t0
            print(f"[{idx:02d}/{len(to_process)}] {pid} {fp.name} -> {rec['name']} ({rec['type']}, {rec['colorFamily']}, rot={rot}) [{dt:.1f}s]", flush=True)
            if args.dry_run:
                print(json.dumps(rec, indent=2), flush=True)
            else:
                closet.append(rec)
                manifest.append({"id": pid, "photo": fp.name, "rotation": rot, "slot": rec["slot"]})
                new_ids.append(pid)
                next_n += 1
                # Save incrementally after each photo so progress is never lost
                closet_path.parent.mkdir(parents=True, exist_ok=True)
                closet_path.write_text(json.dumps(closet, indent=2) + "\n")
                manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()

    if not args.dry_run:
        print(f"Cataloged {len(new_ids)} new piece(s): {' '.join(new_ids)}", flush=True)


if __name__ == "__main__":
    main()
