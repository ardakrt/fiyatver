import json
import re
import sys
from pathlib import Path
import requests
from bs4 import BeautifulSoup

BRAND = "Alpine"
URL = "https://www.alpinecars.com.tr/bireysel-musteri-tekliflerimiz/alpine-a290-finansman-secenekleri.html"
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
        if 500000 <= val <= 50000000:
            return val
    return None


def scrape_alpine():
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
            rows = table.find_all("tr")
            if not rows:
                continue

            header_cells = [c.get_text(" ", strip=True) for c in rows[0].find_all(["th", "td"])]
            header_joined = " ".join(header_cells)
            if "opsiyon" in header_joined.lower():
                continue

            ym = re.search(r"\b(202[4-9])\b", header_joined)
            model_year = ym.group(1) if ym else "2026"

            for tr in rows[1:]:
                cells = [c.get_text(" ", strip=True) for c in tr.find_all(["th", "td"])]
                if len(cells) < 2:
                    continue

                trim_raw = cells[0].strip()
                price_val = _parse_price(cells[1])
                if not trim_raw or not price_val:
                    continue

                trim_name = trim_raw.title()
                trim_name = re.sub(r"\bGt\b", "GT", trim_name)
                trim_name = re.sub(r"\bGts\b", "GTS", trim_name)

                model_name = "A290"
                key = (model_name, model_year, trim_name, int(price_val))
                if key in seen:
                    continue
                seen.add(key)

                raw_price = f"{int(price_val):,}".replace(",", ".") + " TL"
                item = {
                    "brand": BRAND,
                    "model": model_name,
                    "type": "trim",
                    "model_year": model_year,
                    "raw_name": f"Alpine {model_name} {trim_name}",
                    "trim_name": trim_name,
                    "engine": "Elektrikli 220 bg",
                    "gear": "Otomatik",
                    "fuel": "Elektrik",
                    "price": price_val,
                    "currency": "TRY",
                    "raw_price": raw_price,
                }
                results.append(item)
                print(f"  [{model_name}] ({model_year}) {trim_name} | Elektrik | {raw_price}")

        out_path = Path(__file__).resolve().parent / "data" / "alpine_data.json"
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
    scrape_alpine()
