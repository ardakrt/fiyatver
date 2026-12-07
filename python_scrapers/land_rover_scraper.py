import json
import re
import sys
from pathlib import Path
from bs4 import BeautifulSoup
from scrapling.fetchers import StealthySession

BRAND = "Land Rover"
INDEX_URL = "https://www.landrover.com.tr/build-and-price"

MODEL_PAGES = [
    ("Range Rover", "https://www.landrover.com.tr/build-and-price/range-rover-fiyat-listesi"),
    ("Range Rover Sport", "https://www.landrover.com.tr/build-and-price/range-rover-sport-fiyat-listesi"),
    ("Range Rover Velar", "https://www.landrover.com.tr/build-and-price/range-rover-velar-fiyat-listesi"),
    ("Range Rover Evoque", "https://www.landrover.com.tr/build-and-price/range-rover-evoque-fiyat-listesi"),
    ("Defender", "https://www.landrover.com.tr/build-and-price/defender-fiyat-listesi"),
    ("Discovery", "https://www.landrover.com.tr/build-and-price/discovery-fiyat-listesi"),
    ("Discovery Sport", "https://www.landrover.com.tr/build-and-price/discovery-sport-fiyat-listesi"),
]


def _parse_price(text: str) -> float | None:
    if not text:
        return None
    clean = re.sub(r"[,.]00\s*(?:TL|₺)?$", "", text.strip())
    digits = re.sub(r"[^\d]", "", clean)
    if len(digits) >= 7:
        val = float(digits)
        if 1000000 <= val <= 150000000:
            return val
    return None


def _tr_lower(text: str) -> str:
    return (text or "").replace("İ", "i").replace("I", "ı").lower()


def _detect_fuel(meta_text: str) -> str:
    low = _tr_lower(meta_text)
    if "elektrik" in low or "electric" in low or "bev" in low:
        return "Elektrik"
    if "plug-in" in low or "phev" in low or "hibrit" in low or "hybrid" in low or "mhev" in low:
        return "Hybrid"
    if "dizel" in low or "diesel" in low:
        return "Dizel"
    return "Benzin"


def _detect_subvariant(base_model: str, meta_text: str, current_variant: str) -> str:
    up = (meta_text or "").upper()
    if "LONG WHEELBASE" in up or "LWB" in up:
        return "LWB"
    if "STANDARD WHEELBASE" in up or "SWB" in up:
        return "SWB"
    m = re.search(r"DEFENDER\s+(90|110|130)\b", up)
    if m:
        return f"Defender {m.group(1)}"
    return current_variant


def _detect_powertrain_tag(meta_text: str) -> str:
    low = _tr_lower(meta_text)
    if "plug-in" in low or "phev" in low:
        return "PHEV"
    if "dizel" in low and ("mild" in low or "hibrit" in low or "hybrid" in low):
        return "Dizel MHEV"
    if "benzin" in low and ("mild" in low or "hibrit" in low or "hybrid" in low):
        return "Benzin MHEV"
    if "dizel" in low:
        return "Dizel"
    if "elektrik" in low:
        return "Elektrikli"
    return ""


def _extract_table_meta(table) -> str:
    parts = []
    for cap in table.find_all("caption"):
        txt = cap.get_text(" ", strip=True)
        if txt:
            parts.append(txt)
    prev = table.find_previous_sibling()
    if prev and prev.name != "table":
        pt = prev.get_text(" ", strip=True)
        if pt and len(pt) < 120:
            parts.append(pt)
    for tr in table.find_all("tr"):
        cells = [c.get_text(" ", strip=True) for c in tr.find_all(["th", "td"])]
        if any("donanım" in _tr_lower(c) for c in cells):
            break
        if cells:
            parts.append(" ".join(cells))
    return re.sub(r"\s+", " ", " ".join(parts)).strip()


def scrape_land_rover():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"=== {BRAND} Scraper Başlıyor ===")

    results = []
    seen = set()

    try:
        with StealthySession(headless=True, solve_cloudflare=False) as session:
            for base_model, url in MODEL_PAGES:
                try:
                    page = session.fetch(url, network_idle=True, timeout=40000)
                    html = page.body.decode("utf-8", errors="replace") if isinstance(page.body, bytes) else str(page.body)
                    soup = BeautifulSoup(html, "lxml")
                    tables = soup.find_all("table")
                    print(f"  [{base_model}] HTTP {page.status}, {len(tables)} tablo")

                    current_variant = ""
                    for table in tables:
                        meta = _extract_table_meta(table)
                        current_variant = _detect_subvariant(base_model, meta, current_variant)
                        fuel = _detect_fuel(meta)
                        pt_tag = _detect_powertrain_tag(meta)

                        # Model adı (Defender 110 / 130 varsa ayır; Range Rover için SWB/LWB'yi trim'e ekle)
                        if base_model == "Defender" and current_variant.startswith("Defender "):
                            model_name = current_variant
                            variant_prefix = ""
                        else:
                            model_name = base_model
                            variant_prefix = current_variant if current_variant in {"SWB", "LWB"} else ""

                        for tr in table.find_all("tr"):
                            cells = [re.sub(r"\s+", " ", c.get_text(" ", strip=True)) for c in tr.find_all(["td", "th"])]
                            if len(cells) < 2:
                                continue
                            if "donanım" in cells[0].lower() or "motor" in cells[0].lower():
                                continue

                            price_val = _parse_price(cells[-1])
                            if not price_val:
                                continue

                            trim_raw = cells[0].strip()
                            engine_raw = cells[1].strip() if len(cells) > 1 else ""
                            if not trim_raw:
                                continue

                            # Trim temizle (TITLE CASE koruyarak HSE/SE/SV/OCTA/LWB gibi kısaltmaları tut)
                            trim_parts = [p for p in [variant_prefix, trim_raw] if p]
                            trim_name = " ".join(trim_parts).strip()

                            engine = f"{engine_raw} ({pt_tag})".strip() if pt_tag and engine_raw else (engine_raw or pt_tag or "Standart Motor")

                            key = (model_name, trim_name, engine, int(price_val))
                            if key in seen:
                                continue
                            seen.add(key)

                            raw_price = f"{int(price_val):,}".replace(",", ".") + " TL"
                            item = {
                                "brand": BRAND,
                                "model": model_name,
                                "type": "trim",
                                "model_year": "2026",
                                "raw_name": f"{model_name} {trim_name} {engine}"[:120],
                                "trim_name": trim_name[:80],
                                "engine": engine[:80],
                                "gear": "Otomatik",
                                "fuel": fuel,
                                "price": price_val,
                                "currency": "TRY",
                                "raw_price": raw_price,
                            }
                            results.append(item)
                            print(f"    {model_name:20s} | {trim_name:24s} | {engine:32s} | {fuel:8s} | {raw_price}")
                except Exception as exc:
                    print(f"  [{base_model}] Hata: {exc}")

        out_path = Path(__file__).resolve().parent / "data" / "land_rover_data.json"
        out_path.parent.mkdir(parents=True, exist_ok=True)
        if results:
            with open(out_path, "w", encoding="utf-8") as f:
                json.dump(results, f, ensure_ascii=False, indent=2)
            print(f"\n[{BRAND}] Toplam {len(results)} fiyat kaydı bulundu.")
        else:
            print(f"[{BRAND}] Hiçbir fiyat kaydı bulunamadı!")

    except Exception as e:
        print(f"[{BRAND}] Genel Hata: {e}")


if __name__ == "__main__":
    scrape_land_rover()
