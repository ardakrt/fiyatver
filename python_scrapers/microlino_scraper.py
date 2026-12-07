import json
import re
import sys
from pathlib import Path
import requests
from bs4 import BeautifulSoup

BRAND = "Microlino"
URL = "https://microlino-car.com/tr-tr/fiyat-listesi"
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
        if 300000 <= val <= 20000000:
            return val
    return None


def scrape_microlino():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"=== {BRAND} Scraper Başlıyor ===")

    results = []
    seen = set()

    try:
        resp = requests.get(URL, headers=HEADERS, timeout=25)
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "lxml")

        for tr in soup.find_all("tr"):
            cells = [c.get_text(" ", strip=True) for c in tr.find_all(["td", "th"])]
            if len(cells) < 2:
                continue

            price_val = None
            for c in reversed(cells[1:]):
                p = _parse_price(c)
                if p:
                    price_val = p
                    break
            if not price_val:
                continue

            model_raw = cells[0].strip()
            trim_raw = cells[1].strip() if len(cells) > 2 else "Standart"
            kw = cells[3].strip() if len(cells) > 4 else ""
            range_km = cells[4].strip() if len(cells) > 5 else ""

            model_name = model_raw if model_raw else "Microlino"
            engine_parts = ["Elektrikli"]
            if kw and re.search(r"\d", kw):
                engine_parts.append(f"{kw} kW")
            if range_km and re.search(r"\d", range_km):
                engine_parts.append(f"({range_km} km)")
            engine = " ".join(engine_parts)

            key = (model_name, trim_raw, int(price_val))
            if key in seen:
                continue
            seen.add(key)

            raw_price = f"{int(price_val):,}".replace(",", ".") + " TL"
            item = {
                "brand": BRAND,
                "model": model_name,
                "type": "trim",
                "model_year": "2026",
                "raw_name": f"{model_name} {trim_raw} {engine}"[:120],
                "trim_name": trim_raw or "Standart",
                "engine": engine,
                "gear": "Otomatik",
                "fuel": "Elektrik",
                "price": price_val,
                "currency": "TRY",
                "raw_price": raw_price,
            }
            results.append(item)
            print(f"  [{model_name}] {trim_raw} | {engine} | {raw_price}")

        out_path = Path(__file__).resolve().parent / "data" / "microlino_data.json"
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
    scrape_microlino()
