import json
import re
import sys
import requests
from bs4 import BeautifulSoup

BRAND = "Jaecoo"
URL = "https://www.omodajaecoo.com.tr/fiyat-listesi/"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
}


def parse_price(text):
    if not text:
        return None
    clean = re.sub(r"[,.]00\s*(?:TL|₺)?$", "", text.strip())
    digits = re.sub(r"[^\d]", "", clean)
    if len(digits) >= 6:
        try:
            val = float(digits)
            if 500000 <= val <= 50000000:
                return val
        except ValueError:
            pass
    return None


def detect_model_from_row(row_el, version_text=""):
    blob_parts = [version_text]
    if row_el:
        for img in row_el.select("img"):
            for attr in ("nitro-lazy-src", "data-src", "src", "alt", "title"):
                val = img.get(attr) or ""
                if val and not val.startswith("data:"):
                    blob_parts.append(val)
        for h in row_el.select("h1, h2, h3, h4"):
            blob_parts.append(h.get_text(" ", strip=True))
    blob = " ".join(blob_parts).lower()

    if "jaecoo-7" in blob or "jaecoo 7" in blob or "jaecoo7" in blob:
        return "JAECOO 7"
    if "jaecoo-8" in blob or "jaecoo 8" in blob or "jaecoo8" in blob:
        return "JAECOO 8"
    if "jaecoo-5" in blob or "jaecoo 5" in blob or "jaecoo5" in blob:
        return "JAECOO 5"
    if "omoda-7" in blob or "omoda 7" in blob or "omoda7" in blob:
        return "OMODA 7"
    if "omoda-5" in blob or "omoda 5" in blob or "omoda5" in blob:
        return "OMODA 5"
    return "JAECOO 7"


def detect_fuel(text):
    t = (text or "").lower()
    if "hibrit" in t or "hybrid" in t or "phev" in t:
        return "Hybrid"
    if "elektrik" in t or "electric" in t:
        return "Elektrik"
    if "dizel" in t or "diesel" in t:
        return "Dizel"
    return "Benzin"


def detect_gear(text):
    t = (text or "").lower()
    if "manuel" in t or "manual" in t:
        return "Manuel"
    return "Otomatik"


def scrape_jaecoo():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"=== {BRAND} Scraper Basliyor ===")
    results = []

    try:
        resp = requests.get(URL, headers=HEADERS, timeout=25)
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "lxml")

        tables = soup.select("div.dvmd_tm_table")
        print(f"  {len(tables)} Divi fiyat tablosu bulundu")

        for table in tables:
            row_container = table.find_parent(class_="et_pb_row")
            model_year = "2026"

            for tr in table.select("div.dvmd_tm_trow"):
                cells = [c.get_text(" ", strip=True) for c in tr.select("div.dvmd_tm_tcell")]
                if len(cells) < 2:
                    continue

                if "versiyon" in cells[0].lower():
                    header_join = " ".join(cells)
                    ym = re.search(r"(202[4-9])", header_join)
                    if ym:
                        model_year = ym.group(1)
                    continue

                # Columns: [Versiyon, Çekiş, Şanzıman, Yakıt Tipi, Motor Hacmi ve Gücü, Fiyat]
                version = cells[0].strip()
                drivetrain = cells[1].strip() if len(cells) > 1 else ""
                gear_text = cells[2].strip() if len(cells) > 2 else ""
                fuel_text = cells[3].strip() if len(cells) > 3 else ""
                engine_text = cells[4].strip() if len(cells) > 4 else ""
                price_text = cells[-1].strip()

                price_val = parse_price(price_text)
                if not price_val or not version:
                    continue

                model_name = detect_model_from_row(row_container, version)
                if not model_name.upper().startswith("JAECOO"):
                    continue
                drive_short = re.search(r"\b(4x2|4x4)\b", drivetrain, re.IGNORECASE)
                trim_name = f"{version} {drive_short.group(1).lower()}" if drive_short else version

                raw_name = f"{model_name} {trim_name} {engine_text}".strip()
                item = {
                    "brand": BRAND,
                    "model": model_name,
                    "type": "trim",
                    "model_year": model_year,
                    "raw_name": raw_name[:120],
                    "trim_name": trim_name,
                    "engine": engine_text or "Standart Motor",
                    "gear": detect_gear(gear_text),
                    "fuel": detect_fuel(fuel_text),
                    "price": price_val,
                    "currency": "TRY",
                    "raw_price": f"{int(price_val):,}".replace(",", ".") + " TL",
                }
                results.append(item)
                print(f"    {model_name} | {trim_name} ({engine_text}): {item['raw_price']}")

        if results:
            with open("data/jaecoo_data.json", "w", encoding="utf-8") as f:
                json.dump(results, f, ensure_ascii=False, indent=2)
            print(f"\n[{BRAND}] Toplam {len(results)} fiyat kaydi bulundu.")
        else:
            print(f"[{BRAND}] Hicbir fiyat kaydi bulunamadi!")

    except Exception as e:
        print(f"  [HATA] {e}")


if __name__ == "__main__":
    scrape_jaecoo()
