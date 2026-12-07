import json
import re
import sys
import requests
from utils import parse_trim_data

URL = "https://talep.citroen.com.tr/fiyat-listesi"
BRAND = "Citroën"

def detect_fuel(motor_text, motor1_text, model_display, model_name):
    """Yakit tipini motor bilgisinden tespit et."""
    # Tum alanlari birlestir, Turkish I/İ sorununu casefold ile coz
    combined = (motor_text + " " + motor1_text + " " + model_display + " " + model_name).casefold()
    # ë- prefix = elektrik
    if model_name.startswith("ë-"):
        return "Elektrik"
    if "elektrik" in combined or "kw" in combined:
        return "Elektrik"
    if "hybrid" in combined or "hibrit" in combined or "hev" in combined:
        return "Hybrid"
    if "bluehdi" in combined or "hdi" in combined or "dizel" in combined:
        return "Dizel"
    # PureTech = Benzin
    return "Benzin"

def detect_gear(motor_text, fuel):
    """Vites tipini motor bilgisinden tespit et."""
    if fuel == "Elektrik":
        return "Otomatik"
    m = motor_text.lower()
    if "eat8" in m or "eat6" in m or "dcs6" in m or "otomatik" in m or "dcs" in m:
        return "Otomatik"
    if "manuel" in m:
        return "Manuel"
    return "Otomatik"  # Default for hybrids etc.

def clean_model_name(display_name):
    """Model ismini temizle.
    'Elektrikli ë-C3' -> 'ë-C3'
    'Yeni C5 Aircross Hybrid 145' -> 'C5 Aircross'
    'C3 Aircross Hybrid 145' -> 'C3 Aircross'
    'Ami' -> 'Ami'
    """
    name = display_name.strip()
    name = re.sub(r'^Elektrikli\s+', '', name, flags=re.IGNORECASE).strip()
    name = re.sub(r'^Yeni\s+', '', name, flags=re.IGNORECASE).strip()
    # "Hybrid 145" eki cikar
    name = re.sub(r'\s+Hybrid\s+\d+\*?$', '', name, flags=re.IGNORECASE).strip()
    return name

def clean_engine(motor_text, motor1_text, model_display):
    """Motor bilgisini temizle. motor1 genelde daha detayli."""
    # motor1 genellikle daha aciklayici, onu tercih et
    raw = motor1_text.strip() if motor1_text.strip() else motor_text.strip()
    engine = raw
    # Model ismini cikar
    for remove in ["ë-C4 X -", "ë-C4 -", "ë-C3 -", "ë-C5 Aircross -", "ë-C3 Aircross -"]:
        engine = engine.replace(remove, "").strip()
    # "Elektrikli Motor" -> kaldir, kW bilgisi yeterli
    engine = re.sub(r'\bElektrikli Motor\b', '', engine, flags=re.IGNORECASE).strip()
    engine = re.sub(r'\bElektrik Motor\b', '', engine, flags=re.IGNORECASE).strip()
    # "MAX", "Plus" gibi donanim isimlerini cikar
    engine = re.sub(r'\bMAX\b|\bPLUS\b|\bYOU\b', '', engine, flags=re.IGNORECASE).strip()
    # MY26 cikar
    engine = re.sub(r'\(MY\d+\)', '', engine).strip()
    # Bosluk temizle
    engine = re.sub(r'\s+', ' ', engine).strip(' -/().,')
    
    if not engine or engine.upper() in ["AMI", "BUGGY", "HİBRİT", "ELEKTRİKLİ"]:
        # motor1'den bilgi almayi dene
        if motor1_text.strip() and motor1_text.strip() != raw:
            engine = motor1_text.strip()
            engine = re.sub(r'\bElektrikli Motor\b', '', engine, flags=re.IGNORECASE).strip()
            engine = re.sub(r'\bElektrik Motor\b', '', engine, flags=re.IGNORECASE).strip()
            engine = re.sub(r'\s+', ' ', engine).strip(' -/().,')
        if not engine or engine.upper() in ["AMI", "BUGGY", "HİBRİT", "ELEKTRİKLİ"]:
            engine = "Standart Motor"
    return engine

def scrape_citroen():
    sys.stdout.reconfigure(encoding='utf-8')
    print(f"=== {BRAND} Scraper Basliyor ===")
    results = []

    try:
        # requests ile sayfayi getir (Fetcher curl_cffi HTTP/2 hatasi veriyor)
        resp = requests.get(URL, timeout=30, headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
        })
        print(f"  Status: {resp.status_code}, Body: {len(resp.text)} chars")

        # __NEXT_DATA__ JSON blob'unu cikar
        match = re.search(
            r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>',
            resp.text, re.DOTALL
        )
        if not match:
            print(f"[{BRAND}] __NEXT_DATA__ bulunamadi!")
            return

        next_data = json.loads(match.group(1))
        page_props = next_data['props']['pageProps']

        # Model map: code -> {display, type}
        model_map = {}
        for m in page_props.get('models', []):
            attrs = m['attributes']
            model_map[attrs['Name']] = {
                'display': attrs['DisplayName'],
                'type': attrs['ModelType'],
            }

        # Fiyat verilerini isle
        prices_all = page_props.get('pricesAll', [])
        print(f"  {len(prices_all)} fiyat seti bulundu")

        for price_set in prices_all:
            prices = price_set.get('attributes', {}).get('Data', {}).get('prices', [])
            print(f"  Fiyat seti (id={price_set['id']}): {len(prices)} kayit")

            for p in prices:
                model_code = p.get('model', '')
                model_info = model_map.get(model_code, {})
                model_display = model_info.get('display', model_code)
                model_type = model_info.get('type', 'binek')

                vehicle_category = 'Ticari' if str(model_type).lower() != 'binek' else 'Binek'

                # Fiyat: campaign_price > list_price
                campaign_price = p.get('campaign_price', '')
                list_price = p.get('list_price', '')
                price_str = campaign_price if campaign_price else list_price

                if not price_str:
                    continue

                try:
                    price_val = float(price_str)
                except ValueError:
                    continue

                if price_val < 100000:
                    continue

                model_year = p.get('model_yili', '2026')
                donanim = p.get('donanim', '').strip()
                motor = p.get('motor', '').strip()
                motor1 = p.get('motor1', '').strip()

                # Model ismi temizle
                model_name = clean_model_name(model_display)

                # Yakit ve vites
                motor_for_detect = motor or motor1
                fuel = detect_fuel(motor, motor1, model_display, model_name)
                gear = detect_gear(motor_for_detect, fuel)

                # Trim
                if donanim:
                    trim_name = donanim
                else:
                    parsed_fb = parse_trim_data(f"{model_display} {motor1} {motor}", model_name)
                    trim_name = parsed_fb.get("trim_name") or motor or "Baz Donanım"
                # Ami modeli icin: donanim = "Ami" ise "Standart" yap
                if model_name == "Ami" and trim_name == "Ami":
                    trim_name = "Standart"
                # "Yeni Ami Dark Side" -> "Dark Side"
                if model_name == "Ami":
                    trim_name = re.sub(r'^(Yeni\s+)?Ami\s*', '', trim_name, flags=re.IGNORECASE).strip()
                    if not trim_name:
                        trim_name = "Standart"

                # Engine
                engine = clean_engine(motor, motor1, model_display)

                # raw_name
                raw_name = f"{model_name} {donanim} {motor1}".strip()

                # Fiyat formatla
                price_formatted = f"{int(price_val):,}".replace(",", ".") + " TL"

                results.append({
                    "brand": BRAND,
                    "model": model_name,
                    "vehicle_category": vehicle_category,
                    "type": "trim",
                    "model_year": model_year,
                    "raw_name": raw_name[:100],
                    "trim_name": trim_name,
                    "engine": engine[:50],
                    "gear": gear,
                    "fuel": fuel,
                    "price": price_val,
                    "currency": "TRY",
                    "raw_price": price_formatted
                })
                print(f"    [{model_year}] {model_name} {donanim}: {price_formatted} ({fuel})")

        if results:
            print(f"\n[{BRAND}] Toplam {len(results)} fiyat kaydi bulundu.")
            with open('data/citroen_data.json', 'w', encoding='utf-8') as f:
                json.dump(results, f, ensure_ascii=False, indent=2)
        else:
            print(f"[{BRAND}] Hicbir fiyat kaydi bulunamadi!")

    except Exception as e:
        print(f"[{BRAND}] Genel hata: {e}")
        import traceback
        traceback.print_exc()

if __name__ == '__main__':
    scrape_citroen()
