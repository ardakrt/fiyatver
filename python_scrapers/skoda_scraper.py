import json
import re
import sys
from scrapling.fetchers import Fetcher
from bs4 import BeautifulSoup
from utils import parse_trim_data

URL = "https://www.skoda.com.tr/fiyat-listesi"

# Elektrikli bolum basligi
EV_SECTION_KEYWORDS = ["elektrikli", "electric", "%100"]

def detect_fuel(hardware_text, section_title, model_name):
    """Yakit tipini tespit et. Elektrikli bolum veya motor bilgisinden."""
    st = section_title.lower()
    # Bolum basliginda elektrikli varsa
    if any(kw in st for kw in EV_SECTION_KEYWORDS):
        return "Elektrik"
    # Model isminde elektrikli ipucu
    mn = model_name.lower()
    if "elroq" in mn or "enyaq" in mn:
        return "Elektrik"
    # Hardware'de PHEV/mHEV/hybrid
    hw = hardware_text.lower()
    if "phev" in hw:
        return "Hybrid"
    if "mhev" in hw:
        return "Hybrid"
    if "hybrid" in hw:
        return "Hybrid"
    if "tdi" in hw:
        return "Dizel"
    return "Benzin"

def detect_gear(hardware_text):
    """Vites tipini tespit et."""
    hw = hardware_text.lower()
    if "dsg" in hw or "otomatik" in hw or "auto" in hw:
        return "Otomatik"
    # Elektrikli araclarda vites yok -> otomatik sayilir
    if "ps" in hw and "tsi" not in hw and "tdi" not in hw:
        # Muhtemelen elektrikli motor (sadece PS, motor tipi yok)
        return "Otomatik"
    return "Manuel"

def parse_price(price_text):
    """'₺2.384.400' -> 2384400.0"""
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

def extract_model_name(title):
    """Model isminden Skoda prefix'ini cikar. 'Škoda Fabia' -> 'Fabia', 'Yeni Škoda Elroq' -> 'Elroq'"""
    name = title.strip()
    # "Yeni " prefix cikar
    if name.lower().startswith("yeni "):
        name = name[5:].strip()
    # "Škoda " veya "Skoda " prefix cikar
    for prefix in ["Škoda ", "Skoda ", "ŠKODA ", "SKODA "]:
        if name.startswith(prefix):
            name = name[len(prefix):].strip()
            break
    return name

def scrape_skoda():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    
    print("=== Skoda Scraper Basliyor ===")
    results = []

    page = Fetcher.get(URL, stealthy_headers=True, follow_redirects=True, timeout=25)
    print(f"  Sayfa boyutu: {len(page.body)} byte")

    soup = BeautifulSoup(page.body, 'html.parser')
    script = soup.find('script', id='__NEXT_DATA__')
    if not script or not script.string:
        print("[Skoda] __NEXT_DATA__ bulunamadi!")
        return

    data = json.loads(script.string)
    props = data.get('props', {}).get('pageProps', {})

    year_keys = sorted(k for k in props.keys() if re.match(r'^initialData202\d$', k)) or ['initialData2025', 'initialData2026']
    for year_key in year_keys:
        year_data = props.get(year_key, {})
        if not year_data:
            continue

        model_year = year_key.replace('initialData', '')
        price_list_data = year_data.get('priceListData', {})
        sections = price_list_data.get('priceListSections', [])

        print(f"\n--- {model_year} Model Yili ({len(sections)} bolum) ---")

        for section in sections:
            section_title = section.get('sectionTitle', '')
            items = section.get('items', [])
            print(f"  Bolum: {section_title} ({len(items)} model)")

            for item in items:
                vehicle_title = item.get('title', '')
                model_name = extract_model_name(vehicle_title)
                if not model_name:
                    continue

                table_data = item.get('modelPricesTable', {}).get('data', [])

                for td in table_data:
                    hardware = td.get('hardware', {}).get('value', '')
                    current_price_str = td.get('currentPrice', {}).get('value', '')
                    discount_price_str = td.get('discountPrice', {}).get('value', '')

                    if not hardware or not current_price_str:
                        continue

                    # Fiyat icinde ₺ veya TL olmali
                    if "₺" not in current_price_str and "TL" not in current_price_str.upper():
                        continue

                    price_val = parse_price(current_price_str)
                    if not price_val:
                        continue

                    # Indirimli fiyat varsa onu kullan
                    if discount_price_str:
                        discount_val = parse_price(discount_price_str)
                        if discount_val and discount_val > 100000:
                            price_val = discount_val

                    # Yakit, vites
                    fuel = detect_fuel(hardware, section_title, vehicle_title)
                    gear = detect_gear(hardware)
                    if fuel == "Elektrik":
                        gear = "Otomatik"

                    # parse_trim_data ile trim/engine analizi
                    parsed = parse_trim_data(hardware, model_name)

                    # Fuel override: bizim tespitimiz daha guvenilir
                    parsed['fuel'] = fuel
                    parsed['gear'] = gear

                    if parsed['engine'].lower() in ["benzin", "hibrit", "elektrikli", "standart motor", ""]:
                        parsed['engine'] = ""

                    price_formatted = f"{int(price_val):,}".replace(",", ".") + " TL"

                    # Enyaq Coupe ozel isim
                    display_model = model_name
                    if "coupé" in vehicle_title.lower() or "coupe" in vehicle_title.lower():
                        if "Coupé" not in display_model and "Coupe" not in display_model:
                            display_model = model_name + " Coupé"

                    results.append({
                        "brand": "Skoda",
                        "model": display_model,
                        "type": "trim",
                        "model_year": model_year,
                        "raw_name": hardware[:100],
                        "trim_name": parsed['trim_name'],
                        "engine": parsed['engine'] if parsed['engine'] else "Standart Motor",
                        "gear": gear,
                        "fuel": fuel,
                        "price": price_val,
                        "currency": "TRY",
                        "raw_price": price_formatted
                    })
                    print(f"    {display_model} {hardware}: {price_formatted} ({fuel})")

    # Duplikatlari kaldir
    seen = set()
    unique_results = []
    for r in results:
        key = (r["model"], r["raw_name"], r["price"], r["model_year"])
        if key not in seen:
            seen.add(key)
            unique_results.append(r)

    removed = len(results) - len(unique_results)
    if removed > 0:
        print(f"\n  {removed} duplikat kayit kaldirildi")

    if unique_results:
        print(f"\n[Skoda] Toplam {len(unique_results)} benzersiz fiyat kaydi bulundu.")
        with open('data/skoda_data.json', 'w', encoding='utf-8') as f:
            json.dump(unique_results, f, ensure_ascii=False, indent=2)
    else:
        print("[Skoda] Hicbir fiyat kaydi bulunamadi!")

if __name__ == '__main__':
    scrape_skoda()
