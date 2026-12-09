"""
Studio görsellerinde son rötuş + Oracle DB senkronizasyonu:
1. Şeffaf maskede araçtan kopuk küçük UI ikonlarını (ör. pil/priz rozetleri)
   `scipy.ndimage.label` ile otomatik temizler (yalnızca ana araç gövdesi korunur).
2. Görselleri 960x540 şeffaf tuvale dengeli ölçekle (dikey ortalı / hizalı) yerleştirir
   ve Oracle sunucusundaki yerel medya alanına (`/opt/fiyatver/media/models/{brandSlug}/{modelSlug}.webp`) günceller.
3. Oracle PostgreSQL `public."Model"."imageUrl"` alanını tüm yüklü modeller için günceller.
"""

import io
import json
import re
import subprocess
import sys
from pathlib import Path

UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
MEDIA_URL_RE = re.compile(r"^/media/models/[a-z0-9-]+/[a-z0-9-]+\.webp(?:\?v=[a-z0-9_-]{1,32})?$")

import numpy as np
import requests
from PIL import Image
from scipy import ndimage

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent
OUT_DIR = ROOT / "studio_images"
MANIFEST_FILE = OUT_DIR / "manifest.json"
WEB_ENV_FILE = ROOT.parent / "fiyatver-web" / ".env"

CANVAS_W = 960
CANVAS_H = 540
MAX_CAR_W = 860
MAX_CAR_H = 440


def load_env(path: Path) -> dict[str, str]:
    env = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def strip_floating_badges(rgba: Image.Image) -> tuple[Image.Image, bool]:
    """Ana araç gövdesinden tamamen kopuk küçük rozet/ikon bileşenlerini (ör. EV pil/priz ikonu) temizler."""
    arr = np.array(rgba.convert("RGBA"), dtype=np.uint8)
    alpha = arr[:, :, 3]
    mask = alpha >= 20
    labeled, num_features = ndimage.label(mask)
    if num_features <= 1:
        return rgba, False

    sizes = ndimage.sum(mask, labeled, range(1, num_features + 1))
    max_size = float(np.max(sizes))
    if max_size <= 0:
        return rgba, False

    # Ana bileşenin (aracın) dikey sınırlarını bul — aracın ALTINDAKİ gölgeyi koru,
    # aracın ÜSTÜNDE / KÖŞELERİNDE süzülen küçük ikonları (< %18 alan) sil.
    main_idx = int(np.argmax(sizes)) + 1
    main_ys, _ = np.where(labeled == main_idx)
    main_y_bottom = int(main_ys.max())

    removed_any = False
    keep_mask = np.zeros_like(mask, dtype=bool)
    for comp_id, comp_size in enumerate(sizes, start=1):
        if comp_size == max_size:
            keep_mask |= (labeled == comp_id)
            continue
        # Çok küçük kopuk parça veya üst/köşe rozeti ise sil
        ys, _ = np.where(labeled == comp_id)
        is_ground_shadow = int(ys.min()) >= main_y_bottom - 18 and comp_size >= max_size * 0.02
        is_major_body = comp_size >= max_size * 0.22
        if is_major_body or is_ground_shadow:
            keep_mask |= (labeled == comp_id)
        else:
            removed_any = True

    if not removed_any:
        return rgba, False

    # Küçük 1px kenar yumuşatması için keep_mask'ı 2px genişlet (anti-aliased araç kenarları bozulmasın)
    dilated = ndimage.binary_dilation(keep_mask, iterations=2)
    arr[~dilated, 3] = 0
    return Image.fromarray(arr, mode="RGBA"), True


def reframe_centered(rgba: Image.Image) -> Image.Image:
    """Şeffaf kenar boşluklarını kırpar ve aracı 960x540 tuvalde dengeli boyutta ortalar."""
    arr = np.asarray(rgba.convert("RGBA"))
    alpha = arr[:, :, 3]
    ys, xs = np.where(alpha >= 20)
    if len(xs) < 100:
        return rgba

    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    cropped = rgba.crop((x0, y0, x1, y1))
    cw, ch = cropped.size

    # Küçük tuvallerde de araç kartı dengeli doldursun (max 2.8x, orantılı)
    scale = min(MAX_CAR_W / cw, MAX_CAR_H / ch, 2.8)
    new_w = max(1, int(round(cw * scale)))
    new_h = max(1, int(round(ch * scale)))

    resized = cropped.resize((new_w, new_h), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
    paste_x = (CANVAS_W - new_w) // 2
    # Yatay ortala, dikeyde hafif alt ağırlıklı (%54) konumlandır -> kartta çok dengeli görünür
    paste_y = int(round((CANVAS_H - new_h) * 0.56))
    canvas.paste(resized, (paste_x, paste_y), resized)
    return canvas


def main():
    env = load_env(WEB_ENV_FILE)
    storage_base = env.get("ORACLE_MEDIA_INTERNAL_URL", "http://127.0.0.1:8000").rstrip("/")
    media_secret = env.get("MEDIA_API_SECRET", "")

    manifest = json.loads(MANIFEST_FILE.read_text(encoding="utf-8"))
    items = manifest.get("items", [])
    print(f"Manifestte {len(items)} stüdyo görsel bulundu.", flush=True)

    cleaned_badges = 0
    reframed = 0

    out_root = OUT_DIR.resolve()
    for item in items:
        b_slug = str(item.get("brand_slug") or "")
        m_slug = str(item.get("model_slug") or "")
        if not SLUG_RE.fullmatch(b_slug) or not SLUG_RE.fullmatch(m_slug):
            print(f"  [ATLANDI - GEÇERSİZ SLUG] {b_slug!r}/{m_slug!r}", flush=True)
            continue
        local_path = (OUT_DIR / b_slug / f"{m_slug}.webp").resolve()
        if not local_path.is_relative_to(out_root) or not local_path.exists():
            continue

        img = Image.open(local_path).convert("RGBA")
        cleaned, badge_removed = strip_floating_badges(img)
        if badge_removed:
            cleaned_badges += 1
            print(f"  [Rozet Temizlendi] {b_slug}/{m_slug}", flush=True)

        # Eğer rozet temizlendiyse veya araç tuvalin %58'inden küçük kalıyorsa yeniden kadrajla
        arr = np.asarray(cleaned)
        ys, xs = np.where(arr[:, :, 3] >= 20)
        span_w = (int(xs.max()) - int(xs.min())) if len(xs) else 0
        span_h = (int(ys.max()) - int(ys.min())) if len(ys) else 0
        needs_reframe = badge_removed or (span_w < 680 and span_h < 330)

        if needs_reframe:
            final_img = reframe_centered(cleaned)
            buf = io.BytesIO()
            final_img.save(buf, format="WEBP", quality=90, method=6)
            webp_bytes = buf.getvalue()
            local_path.write_bytes(webp_bytes)

            obj_path = f"models/{b_slug}/{m_slug}.webp"
            r = requests.put(
                f"{storage_base}/media-api/{obj_path}",
                headers={
                    "X-Media-Secret": media_secret,
                    "Content-Type": "image/webp",
                },
                data=webp_bytes,
                timeout=25,
            )
            item["uploaded"] = r.status_code in (200, 201)
            item["image_url"] = f"/media/{obj_path}"
            item["webp_kb"] = round(len(webp_bytes) / 1024, 1)
            reframed += 1

    MANIFEST_FILE.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Rötuş tamamlandı: {cleaned_badges} rozet temizlendi, {reframed} görsel yeniden kadrajlanıp yüklendi.", flush=True)

    # Oracle PostgreSQL Model.imageUrl güncellemesi (güvenli JSONB + sıkı doğrulama)
    validated_rows = []
    for item in items:
        if not item.get("uploaded"):
            continue
        mid = str(item.get("model_id") or "")
        url = str(item.get("image_url") or "")
        if not UUID_RE.fullmatch(mid) or not MEDIA_URL_RE.fullmatch(url):
            print(f"  [ATLANDI - GEÇERSİZ DB KAYDI] id={mid!r} url={url!r}", flush=True)
            continue
        validated_rows.append({"id": mid, "url": url})

    synced = len(validated_rows)
    if synced == 0:
        print("Güncellenecek doğrulanmış kayıt bulunamadı.", flush=True)
        return

    payload_json = json.dumps(validated_rows, ensure_ascii=True).replace("'", "''")
    sql_text = (
        "BEGIN;\n"
        "UPDATE public.\"Model\" m\n"
        "SET \"imageUrl\" = v.url, \"updatedAt\" = NOW()\n"
        f"FROM jsonb_to_recordset('{payload_json}'::jsonb) AS v(id text, url text)\n"
        "WHERE m.id = v.id;\n"
        "COMMIT;\n"
        "SELECT COUNT(*) AS total_models, COUNT(\"imageUrl\") AS with_image FROM public.\"Model\";\n"
    )

    print(f"\n>> Oracle PostgreSQL'de {synced} modelin imageUrl alanı güncelleniyor...", flush=True)
    proc = subprocess.run(
        [
            "ssh",
            "-o",
            "BatchMode=yes",
            "oracle-sunucu",
            "sudo podman exec -i fiyatver-postgres psql -v ON_ERROR_STOP=1 -U fiyatver -d fiyatver",
        ],
        input=sql_text,
        text=True,
        encoding="utf-8",
        capture_output=True,
        timeout=60,
    )
    print(proc.stdout.splitlines()[-8:] if proc.stdout else "")
    if proc.returncode != 0:
        print("SQL HATA:", proc.stderr)
        sys.exit(1)
    print("✅ Oracle DB imageUrl senkronizasyonu tamamlandı!", flush=True)


if __name__ == "__main__":
    main()
