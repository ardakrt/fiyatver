import json
import re
import sys
from scrapling.fetchers import Fetcher
from utils import parse_trim_data

API_URL = "https://best.renault.com.tr/wp-json/service/v1/CatFiyatData?cat="

# Binek ve hafif ticari araclari birlikte cek
ONLY_BINEK = False

def map_fuel(api_fuel):
    """API yakit tipini standart formata cevir."""
    f = (api_fuel or "").replace("İ", "i").replace("I", "ı").lower().strip()
    if "hybrid" in f or "hibrit" in f or f == "benzin-elektrik":
        return "Hybrid"
    if "elektrik" in f or "electric" in f:
        return "Elektrik"
    if "dizel" in f or "diesel" in f:
        return "Dizel"
    if "lpg" in f:
        return "LPG"
    return "Benzin"

def map_gear(api_gear):
    """API vites tipini standart formata cevir."""
    g = api_gear.lower().strip()
    if g == "otomatik":
        return "Otomatik"
    return "Manuel"

def clean_model_name(model_adi):
    """Model ismini temizle. 'Yeni Clio' -> 'Clio', 'Megane E-Tech ELEKTRİKLİ' -> 'Megane E-Tech'"""
    name = model_adi.strip()
    if name.lower().startswith("yeni "):
        name = name[5:].strip()
    name = re.sub(r'\s*ELEKTRİKLİ\s*$', '', name, flags=re.IGNORECASE).strip()
    return name

def scrape_renault():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')

    print("=== Renault Scraper Basliyor ===")
    results = []

    # Scrapling Fetcher ile API'yi cagir
    page = Fetcher.get(API_URL, stealthy_headers=True, follow_redirects=True, timeout=25)
    
    # JSON response'u parse et (page.body raw bytes dondurur)
    data = json.loads(page.body).get('results', [])
    print(f"  API'den {len(data)} kayit geldi")

    for item in data:
        ticari_binek = (item.get('TicariBinek', '') or 'Binek').strip()
        if ONLY_BINEK and ticari_binek != 'Binek':
            continue
        vehicle_category = 'Ticari' if ticari_binek.lower() == 'ticari' else 'Binek'

        model_adi = item.get('ModelAdi', '')
        versiyon_adi = item.get('VersiyonAdi', '')
        ekipman_adi = item.get('EkipmanAdi', '')
        model_yili = item.get('ModelYili', '2026')
        antes_fiyati = item.get('AntesFiyati', '')
        yakit_tipi = item.get('YakitTipi', '')
        vites_tipi = item.get('VitesTipi', '')

        if not model_adi or not antes_fiyati:
            continue

        # Fiyat: float'tan int'e yuvarla (1799000.01 -> 1799000)
        try:
            price_val = float(antes_fiyati)
            price_val = round(price_val)
            if price_val < 100000:
                continue
        except (ValueError, TypeError):
            continue

        model_name = clean_model_name(model_adi)
        fuel = map_fuel(yakit_tipi)
        gear = map_gear(vites_tipi)
        if fuel == "Elektrik":
            gear = "Otomatik"

        raw_name = versiyon_adi.strip()
        if ekipman_adi and ekipman_adi.strip():
            trim_name = ekipman_adi.strip().title()
        else:
            parsed_fallback = parse_trim_data(raw_name, model_name)
            trim_name = parsed_fallback.get("trim_name") or raw_name or "Baz Donanım"

        # Engine: versiyon adindaki motor bilgisi (ekipman adini cikar)
        engine = raw_name
        if ekipman_adi:
            engine = re.sub(re.escape(ekipman_adi), '', engine, flags=re.IGNORECASE).strip()
        engine = re.sub(r'\s+', ' ', engine).strip(' -/().,')
        if not engine:
            engine = "Standart Motor"

        price_formatted = f"{int(price_val):,}".replace(",", ".") + " TL"

        results.append({
            "brand": "Renault",
            "model": model_name,
            "vehicle_category": vehicle_category,
            "type": "trim",
            "model_year": model_yili,
            "raw_name": raw_name[:100],
            "trim_name": trim_name,
            "engine": engine,
            "gear": gear,
            "fuel": fuel,
            "price": float(price_val),
            "currency": "TRY",
            "raw_price": price_formatted
        })
        print(f"  {model_name} - {raw_name} ({model_yili}): {price_formatted} [{fuel}/{gear}]")

    if results:
        print(f"\n[Renault] Toplam {len(results)} binek fiyat kaydi bulundu.")
        with open('data/renault_data.json', 'w', encoding='utf-8') as f:
            json.dump(results, f, ensure_ascii=False, indent=2)
    else:
        print("[Renault] Hicbir fiyat kaydi bulunamadi!")

if __name__ == '__main__':
    scrape_renault()
