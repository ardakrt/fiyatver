import json
import re
import sys
from pathlib import Path
import requests
from bs4 import BeautifulSoup

BRAND = "Maxus"
URL = "https://www.maxus-turkiye.com/tr/fiyat-listesi.html"
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
}


def _parse_price(text: str) -> float | None:
    if not text:
        return None
    clean = re.sub(r"[,.]00\s*(?:TL|₺)?$", "", text.strip())
    digits = re.sub(r"[^\d]", "", clean)
    if len(digits) >= 6:
        val = float(digits)
        if 300000 <= val <= 50000000:
            return val
    return None


def _normalize_fuel(text: str) -> str:
    t = (text or "").lower()
    if "elektrik" in t or "ev" in t:
        return "Elektrik"
    if "hibrit" in t or "hybrid" in t:
        return "Hybrid"
    if "dizel" in t or "diesel" in t:
        return "Dizel"
    return "Benzin"


def scrape_maxus():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"=== {BRAND} Scraper Başlıyor ===")

    results = []
    seen = set()

    try:
        resp = requests.get(URL, headers=HEADERS, timeout=25)
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "lxml")

        for table in soup.find_all("table"):
            for tr in table.find_all("tr"):
                cells = [c.get_text(" ", strip=True) for c in tr.find_all("td")]
                if len(cells) < 3:
                    continue

                # Sütunlar: [Model, İmal Yılı, Araç Tipi, Araç Tipi Detay, Yakıt Tipi, Fiyat]
                model_raw = cells[0].strip()
                if not model_raw or model_raw.lower() == "model":
                    continue

                price_val = None
                for c in reversed(cells[1:]):
                    p = _parse_price(c)
                    if p:
                        price_val = p
                        break
                if not price_val:
                    continue

                year = cells[1].strip() if len(cells) > 1 and re.fullmatch(r"202[4-9]", cells[1].strip()) else "2026"
                body_code = cells[2].strip() if len(cells) > 2 else ""
                body_detail = cells[3].strip() if len(cells) > 3 else ""
                fuel_raw = cells[4].strip() if len(cells) > 4 else ""

                model_name = model_raw.title()
                model_name = re.sub(r"\bE-?Deliver\b", "eDeliver", model_name, flags=re.IGNORECASE)
                model_name = re.sub(r"\bT90\s*Ev\b", "T90 EV", model_name, flags=re.IGNORECASE)

                fuel = _normalize_fuel(fuel_raw or model_name)
                gear = "Otomatik" if fuel == "Elektrik" else "Manuel"
                if "otomatik" in f"{body_code} {body_detail}".lower() or "at" in body_code.lower().split():
                    gear = "Otomatik"

                trim_parts = [p for p in [body_code, body_detail] if p]
                trim_name = " ".join(trim_parts) if trim_parts else "Standart"
                engine = "Elektrikli" if fuel == "Elektrik" else "2.0 Dizel"

                key = (model_name, year, trim_name, int(price_val))
                if key in seen:
                    continue
                seen.add(key)

                is_mpv_passenger = "mifa" in model_name.lower()
                vehicle_category = "Binek" if is_mpv_passenger else "Ticari"
                raw_price = f"{int(price_val):,}".replace(",", ".") + " TL"
                item = {
                    "brand": BRAND,
                    "model": model_name,
                    "vehicle_category": vehicle_category,
                    "type": "trim",
                    "model_year": year,
                    "raw_name": f"Maxus {model_name} {trim_name} {fuel}"[:120],
                    "trim_name": trim_name[:80],
                    "engine": engine,
                    "gear": gear,
                    "fuel": fuel,
                    "price": price_val,
                    "currency": "TRY",
                    "raw_price": raw_price,
                }
                results.append(item)
                print(f"  [{model_name}] ({year}) {trim_name} | {fuel} | {gear} | {raw_price}")

        out_path = Path(__file__).resolve().parent / "data" / "maxus_data.json"
        out_path.parent.mkdir(parents=True, exist_ok=True)
        if results:
            with open(out_path, "w", encoding="utf-8") as f:
                json.dump(results, f, ensure_ascii=False, indent=2)
            print(f"\n[{BRAND}] Toplam {len(results)} fiyat kaydı bulundu.")
        else:
            print(f"[{BRAND}] Hiçbir fiyat kaydı bulunamadı!")

    except Exception as e:
        print(f"[{BRAND}] Hata: {e}")


if __name__ == "__main__":
    scrape_maxus()
