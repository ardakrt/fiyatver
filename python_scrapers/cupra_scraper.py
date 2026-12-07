import json
import re
import sys
from scrapling.fetchers import Fetcher
from bs4 import BeautifulSoup
from utils import parse_trim_data

URL = "https://www.cupraofficial.com.tr/cupra-sahipleri/fiyat-listesi"

def detect_fuel(fuel_text):
    """Yakit tipini model-details metninden tespit et."""
    ft = fuel_text.lower()
    if "elektrikli" in ft or "bev" in ft:
        return "Elektrik"
    if "şarj edilebilir hibrit" in ft or "phev" in ft:
        return "Hybrid"
    if "hafif hibrit" in ft or "mhev" in ft:
        return "Hybrid"
    if "hibrit" in ft or "hybrid" in ft:
        return "Hybrid"
    if "dizel" in ft or "diesel" in ft or "tdi" in ft:
        return "Dizel"
    return "Benzin"

def parse_price(price_text):
    """Fiyat metninden sayisal degeri cikar. '₺ 1.647.000' -> 1647000.0"""
    if not price_text:
        return None
    clean = re.sub(r'[,.]00\s*$', '', price_text)
    digits = re.sub(r'[^\d]', '', clean)
    if len(digits) >= 6:
        try:
            val = float(digits)
            if val > 100000:
                return val
        except ValueError:
            pass
    return None

def extract_model_name(h1_text):
    """Model isminden CUPRA prefix'ini cikar. 'CUPRA Formentor' -> 'Formentor'"""
    name = h1_text.strip()
    if name.upper().startswith("CUPRA "):
        name = name[6:].strip()
    if name.lower().startswith("yeni "):
        name = name[5:].strip()
    return name

def scrape_cupra():
    sys.stdout.reconfigure(encoding='utf-8')
    print("=== CUPRA Scraper Basliyor ===")
    results = []

    page = Fetcher.get(URL, stealthy_headers=True, follow_redirects=True)
    print(f"  Sayfa boyutu: {len(page.body)} byte")

    soup = BeautifulSoup(page.body, 'html.parser')

    # Her model icin: div.price-model-detail-wrapper-content[data-content="model-N"]
    model_blocks = soup.select('div.price-model-detail-wrapper-content')
    print(f"  {len(model_blocks)} model blogu bulundu")

    for block in model_blocks:
        # Model ismi h1'den
        h1 = block.select_one('h1')
        if not h1:
            continue
        model_name = extract_model_name(h1.get_text(strip=True))
        if not model_name:
            continue

        print(f"\n  Model: {model_name}")

        # Her model yili icin: div.model-year-content[data-model-year="YYYY"]
        year_blocks = block.select('div.model-year-content[data-model-year]')
        if not year_blocks:
            year_blocks = [block]

        for year_block in year_blocks:
            model_year = year_block.get('data-model-year', '2025')

            # Trim satirlari: div.table-row
            rows = year_block.select('div.table-row')
            for row in rows:
                # Trim ismi: .model-name
                name_el = row.select_one('.model-name')
                trim_text = name_el.get_text(strip=True) if name_el else ""

                # Yakit tipi: .model-details
                details_el = row.select_one('.model-details')
                fuel_text = details_el.get_text(strip=True) if details_el else ""

                # Fiyat: .price
                price_el = row.select_one('.price')
                price_text = price_el.get_text(strip=True) if price_el else ""

                if not trim_text or not price_text:
                    continue

                # Fiyat parse — ₺ veya TL icermeli
                if "₺" not in price_text and "TL" not in price_text.upper():
                    continue

                price_val = parse_price(price_text)
                if not price_val:
                    continue

                # Yakit tipi
                fuel = detect_fuel(fuel_text)

                # parse_trim_data ile trim/engine/gear analizi
                parsed = parse_trim_data(trim_text, model_name)

                # Fuel override: sayfa bilgisini kullan
                if fuel != "Benzin":
                    parsed['fuel'] = fuel
                if fuel == "Elektrik":
                    parsed['gear'] = "Otomatik"

                if parsed['engine'].lower() in ["benzin", "hibrit", "elektrikli", "standart motor", ""]:
                    parsed['engine'] = ""

                price_formatted = f"{int(price_val):,}".replace(",", ".") + " TL"

                results.append({
                    "brand": "Cupra",
                    "model": model_name,
                    "type": "trim",
                    "model_year": model_year,
                    "raw_name": trim_text[:100],
                    "trim_name": parsed['trim_name'],
                    "engine": parsed['engine'] if parsed['engine'] else "Standart Motor",
                    "gear": parsed['gear'],
                    "fuel": parsed['fuel'],
                    "price": price_val,
                    "currency": "TRY",
                    "raw_price": price_formatted
                })
                print(f"    [{model_year}] {trim_text}: {price_formatted} ({fuel})")

    # Duplikatlari kaldir
    seen = set()
    unique_results = []
    for r in results:
        key = (r["model"], r["trim_name"], r["price"], r["model_year"])
        if key not in seen:
            seen.add(key)
            unique_results.append(r)

    removed = len(results) - len(unique_results)
    if removed > 0:
        print(f"\n  {removed} duplikat kayit kaldirildi")

    if unique_results:
        print(f"\n[CUPRA] Toplam {len(unique_results)} benzersiz fiyat kaydi bulundu.")
        with open('data/cupra_data.json', 'w', encoding='utf-8') as f:
            json.dump(unique_results, f, ensure_ascii=False, indent=2)
    else:
        print("[CUPRA] Hicbir fiyat kaydi bulunamadi!")

if __name__ == '__main__':
    scrape_cupra()
