"""
FiyatVer İkinci El Stüdyo Görsel Kesim & Standartlaştırma Aracı
---------------------------------------------------------------
Ham beyaz-fon stüdyo görsellerini `isnet-general-use` ile arkaplansız hale getirir,
alt gölge ve beyaz kenar halolarını temizler, 1200x675 şeffaf RGBA WebP olarak
`python_scrapers/studio_images/ikinci-el/{brand}/{slug}.webp` altına kaydeder.

Kullanım:
  Tekli:  python used_studio_cutout.py raw.jpg hyundai accent-era --preview out.png
  Toplu:  python used_studio_cutout.py --batch jobs.json --contact contact_dark.png
"""

from __future__ import annotations

import argparse
import gc
import io
import json
import math
import os
import subprocess
import sys
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "2")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "2")

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

CANVAS = (1200, 675)
MAX_SUBJECT = (1040, 540)
OUT_ROOT = Path(__file__).resolve().parent / "studio_images" / "ikinci-el"


def _fit(size: tuple[int, int], limits: tuple[int, int]) -> tuple[int, int]:
    scale = min(limit / current for limit, current in zip(limits, size))
    return (round(size[0] * scale), round(size[1] * scale))


def cutout_to_webp(source: Path, session) -> bytes:
    from rembg import remove

    with Image.open(source) as img:
        original = img.convert("RGBA")

    white = Image.new("RGBA", original.size, (255, 255, 255, 255))
    white.alpha_composite(original)
    mask = np.asarray(remove(white.convert("RGB"), session=session, only_mask=True))

    data = np.array(original)
    alpha = data[:, :, 3]
    np.minimum(alpha, mask, out=alpha)

    opaque_y, _ = np.where(alpha >= 170)
    if opaque_y.size < 100:
        raise ValueError(f"{source.name}: araç maskesi boş")

    top, bottom = int(opaque_y.min()), int(opaque_y.max())
    cut_line = top + int((bottom - top) * 0.78)
    lower = alpha[cut_line:]
    lower[lower < 180] = 0

    labels, count = ndimage.label(alpha >= 28)
    if not count:
        raise ValueError(f"{source.name}: araç bileşeni bulunamadı")
    largest = int(np.argmax(np.bincount(labels.ravel())[1:]) + 1)
    keep = ndimage.binary_dilation(labels == largest, iterations=1)
    alpha[~keep] = 0

    luma = data[:, :, :3].astype(np.float32) @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    halo = (alpha > 0) & (alpha < 150) & (luma > 225)
    alpha[halo] = (alpha[halo] * 0.25).astype(np.uint8)

    copy = Image.fromarray(data)
    bbox = Image.fromarray(np.where(alpha >= 28, 255, 0).astype(np.uint8)).getbbox()
    if bbox is None:
        raise ValueError(f"{source.name}: görünür araç yok")

    subject = copy.crop(bbox)
    if subject.width < 180 or subject.height < 90:
        raise ValueError(f"{source.name}: araç kadrajı çok küçük")

    subject = subject.resize(_fit(subject.size, MAX_SUBJECT), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", CANVAS, (0, 0, 0, 0))
    px = (CANVAS[0] - subject.width) // 2
    py = round((CANVAS[1] - subject.height) * 0.56)
    canvas.paste(subject, (px, py))

    buf = io.BytesIO()
    canvas.save(buf, format="WEBP", quality=93, method=6)
    gc.collect()
    return buf.getvalue()


def save_dark_preview(webp_bytes: bytes, dest: Path) -> None:
    with Image.open(io.BytesIO(webp_bytes)) as fg:
        fg_rgba = fg.convert("RGBA")
    bg = Image.new("RGBA", CANVAS, (13, 17, 23, 255))
    bg.alpha_composite(fg_rgba)
    dest.parent.mkdir(parents=True, exist_ok=True)
    bg.convert("RGB").save(dest, format="PNG")


def build_dark_contact_sheet(items: list[tuple[str, Path]], dest: Path, columns: int = 3) -> None:
    if not items:
        return
    cell_w, cell_h = 460, 300
    rows = math.ceil(len(items) / columns)
    sheet = Image.new("RGB", (cell_w * columns, cell_h * rows), (10, 12, 16))
    draw = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype("arial.ttf", 16)
    except OSError:
        font = ImageFont.load_default()

    for idx, (label, path) in enumerate(items):
        cx = (idx % columns) * cell_w
        cy = (idx // columns) * cell_h
        draw.rounded_rectangle(
            (cx + 10, cy + 10, cx + cell_w - 10, cy + cell_h - 10),
            radius=12,
            fill=(17, 20, 27),
            outline=(36, 42, 54),
            width=1,
        )
        with Image.open(path) as img:
            rgba = img.convert("RGBA").resize((420, 236), Image.Resampling.LANCZOS)
        tile = Image.new("RGBA", (420, 236), (17, 20, 27, 255))
        tile.alpha_composite(rgba)
        sheet.paste(tile.convert("RGB"), (cx + 20, cy + 18))
        draw.text((cx + 22, cy + 260), label, font=font, fill=(235, 238, 244))

    dest.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(dest, format="PNG")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source", nargs="?", type=Path, help="Tekli mod: ham kaynak görsel")
    parser.add_argument("brand", nargs="?", type=str, help="Tekli mod: marka slug")
    parser.add_argument("slug", nargs="?", type=str, help="Tekli mod: model slug")
    parser.add_argument("--preview", type=Path, default=None, help="Tekli koyu önizleme PNG")
    parser.add_argument("--batch", type=Path, default=None, help="Toplu JSON dosyası ([{source, brand, slug, label?}])")
    parser.add_argument("--contact", type=Path, default=None, help="Toplu koyu kontak sayfası PNG")
    parser.add_argument("--columns", type=int, default=3, help="Kontak sayfası sütun sayısı")
    parser.add_argument("--skip-existing", action="store_true", help="Mevcut WebP varsa atla")
    args = parser.parse_args()

    if args.batch:
        jobs = json.loads(args.batch.read_text(encoding="utf-8-sig"))
        rendered: list[tuple[str, Path]] = []
        failed: list[str] = []
        script = Path(__file__).resolve()

        for job in jobs:
            src = Path(job["source"])
            brand = job["brand"].strip().lower()
            slug = job["slug"].strip().lower()
            label = job.get("label") or f"{brand}/{slug}"
            dest = OUT_ROOT / brand / f"{slug}.webp"

            if args.skip_existing and dest.exists() and dest.stat().st_size > 10_000:
                rendered.append((label, dest))
                print(f"SKIP {brand}/{slug}.webp | {dest.stat().st_size/1024:.1f} KB", flush=True)
                continue

            # Isolated child process frees ONNXRuntime arenas cleanly after each car
            proc = subprocess.run(
                [sys.executable, str(script), str(src), brand, slug],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
            )
            if proc.returncode == 0 and dest.exists():
                rendered.append((label, dest))
                print(proc.stdout.strip(), flush=True)
            else:
                err = (proc.stderr or proc.stdout).strip().splitlines()[-1:] or ["unknown error"]
                failed.append(f"{brand}/{slug}: {err[0]}")
                print(f"FAIL {brand}/{slug}: {err[0]}", flush=True)

        if args.contact and rendered:
            build_dark_contact_sheet(rendered, args.contact, columns=args.columns)
            print(f"CONTACT {args.contact} ({len(rendered)} cars)", flush=True)
        if failed:
            raise SystemExit("\n".join(failed))
        return

    if not (args.source and args.brand and args.slug):
        parser.error("Tekli modda source, brand ve slug veya --batch verilmelidir.")

    from rembg import new_session

    session = new_session("isnet-general-use", providers=["CPUExecutionProvider"])
    webp_bytes = cutout_to_webp(args.source, session)
    dest = OUT_ROOT / args.brand.strip().lower() / f"{args.slug.strip().lower()}.webp"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(webp_bytes)
    if args.preview:
        save_dark_preview(webp_bytes, args.preview)
    with Image.open(io.BytesIO(webp_bytes)) as check:
        print(f"OK {args.brand}/{args.slug}.webp | {check.size[0]}x{check.size[1]} {check.mode} | {len(webp_bytes)/1024:.1f} KB")


if __name__ == "__main__":
    main()
