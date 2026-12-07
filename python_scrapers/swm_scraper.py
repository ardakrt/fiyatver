import sys
sys.stdout.reconfigure(encoding='utf-8')

from pathlib import Path
import json
import re
import requests
from bs4 import BeautifulSoup


HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
}

SOURCES = [
    ("SWM Türkiye", "https://swmtr.com/fiyat-listesi/"),
    ("SWM Ertuğrul (Yetkili Bayi)", "https://www.swmertugrul.com.tr/fiyat-listesi"),
]


def _extract_year(text: str) -> str:
    years = re.findall(r"\b(202[5-9])\b", text)
    return max(years) if years else "2026"


def _parse_swm_tables(html: str) -> list[dict]:
    soup = BeautifulSoup(html, "html.parser")
    page_text = soup.get_text(" ", strip=True)
    model_year = _extract_year(page_text)

    results = []
    seen = set()

    for table in soup.find_all("table"):
        rows = table.find_all("tr")
        for row in rows:
            cells = row.find_all("td")
            if len(cells) < 2:
                continue

            model_text = cells[0].get_text(" ", strip=True)
            if not model_text or len(model_text) < 3:
                continue
            if model_text.lower() in {"model", "araç", "versiyon"}:
                continue

            # Tercih: lansman/kampanya fiyatı (son sütun), yoksa liste fiyatı
            price_str = None
            price_val = None
            for cell in reversed(cells[1:]):
                cell_text = cell.get_text(" ", strip=True)
                if "₺" in cell_text or "TL" in cell_text.upper() or re.search(r"\d\.\d{3}\.\d{3}", cell_text):
                    clean = re.sub(r"[,.]00\D*$", "", cell_text)
                    digits = re.sub(r"[^\d]", "", clean)
                    if len(digits) >= 6 and int(digits) > 100000:
                        price_str = clean.strip()
                        price_val = float(digits)
                        break

            if not price_val:
                continue

            model_clean = re.sub(r"^SWM\s+", "", model_text, flags=re.IGNORECASE).strip()
            model_name = model_clean if model_clean else model_text

            gear = "Manuel" if "manuel" in model_text.lower() else "Otomatik"
            fuel = "Benzin"
            if "hibrit" in model_text.lower() or "hybrid" in model_text.lower():
                fuel = "Hybrid"
            elif "elektrik" in model_text.lower() or "ev" in model_text.lower().split():
                fuel = "Elektrik"

            key = (model_name.lower(), int(price_val))
            if key in seen:
                continue
            seen.add(key)

            results.append({
                "brand": "SWM",
                "model": model_name,
                "type": "trim",
                "model_year": model_year,
                "raw_name": model_text,
                "trim_name": "Standart",
                "engine": "1.5 Turbo",
                "gear": gear,
                "fuel": fuel,
                "price": price_val,
                "currency": "TRY",
                "raw_price": price_str,
            })

    return results


def scrape_swm():
    print("=== SWM Scraper Başlıyor ===")

    results = []
    used_source = None

    for source_name, url in SOURCES:
        try:
            print(f"[SWM] Deneniyor: {source_name} ({url})")
            resp = requests.get(url, headers=HEADERS, timeout=25, verify=True)
            print(f"[SWM] {source_name} HTTP {resp.status_code}")
            if resp.status_code != 200:
                continue
            parsed = _parse_swm_tables(resp.text)
            if parsed:
                results = parsed
                used_source = source_name
                break
        except Exception as e:
            print(f"[SWM] {source_name} erişilemedi: {e}")

    out_path = Path(__file__).resolve().parent / "data" / "swm_data.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    if results:
        print(f"[SWM] Kaynak: {used_source} — Toplam {len(results)} fiyat kaydı bulundu.")
        for r in results:
            print(f"  {r['model']} ({r['model_year']}) | {r['engine']} | {r['gear']} | {r['fuel']} | {r['price']:,.0f} TL")
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(results, f, ensure_ascii=False, indent=2)
    else:
        print("[SWM] Hiç fiyat kaydı bulunamadı!")


if __name__ == "__main__":
    scrape_swm()
