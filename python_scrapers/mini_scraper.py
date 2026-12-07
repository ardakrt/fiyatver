import json
import re
import sys
import requests
from bs4 import BeautifulSoup

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
}

URLS = {
    "2026": "https://www.borusanotomotiv.com/mini/stage2/fiyatListesi/FiyatListesi.aspx",
    "2025": "https://www.borusanotomotiv.com/mini/stage2/fiyatListesi/FiyatListesi_2025_my.aspx",
}


def detect_fuel(fuel_text, model_name):
    """Yakit tipini tespit et."""
    ft = fuel_text.lower()
    mn = model_name.lower()
    if "elektrik" in ft or "electric" in ft:
        return "Elektrik"
    if "tamamen elektrikli" in mn:
        return "Elektrik"
    if "plug-in hybrid" in ft or "phev" in ft:
        return "Hybrid"
    if "mild hybrid" in ft:
        return "Hybrid"
    if "hybrid" in ft:
        return "Hybrid"
    if "dizel" in ft or "diesel" in ft:
        return "Dizel"
    return "Benzin"


def detect_gear(gear_text):
    """Vites tipini tespit et."""
    gt = gear_text.lower().strip()
    if "otomatik" in gt or "auto" in gt or "steptronic" in gt:
        return "Otomatik"
    if "manuel" in gt or "manual" in gt:
        return "Manuel"
    return "Otomatik"


def parse_price(price_text):
    """Fiyat metninden sayisal degeri cikar. '3.780.000 TL' -> 3780000.0"""
    if not price_text:
        return None
    clean = re.sub(r'[,.]00\D*$', '', price_text)
    digits = re.sub(r'[^\d]', '', clean)
    if len(digits) >= 6:
        try:
            val = float(digits)
            if val > 100000:
                return val
        except ValueError:
            pass
    return None


def clean_model_name(raw_model):
    """Model ismini temizle: 'MINI Countryman C' -> 'Countryman C'"""
    name = raw_model.strip()
    # "Tamamen Elektrikli MINI Countryman E" -> "Countryman E"
    name = re.sub(r'^Tamamen\s+Elektrikli\s+', '', name, flags=re.IGNORECASE)
    # "MINI John Cooper Works Countryman ALL4" -> "John Cooper Works Countryman ALL4"
    # "MINI Cooper 3 Kapi" -> "Cooper 3 Kapi"
    # "MINI Countryman C" -> "Countryman C"
    name = re.sub(r'^MINI\s+', '', name, flags=re.IGNORECASE)
    return name.strip()


def scrape_mini_page(url, model_year):
    """Tek bir Mini fiyat listesi sayfasini scrape et."""
    results = []

    resp = requests.get(url, headers=HEADERS, timeout=25, allow_redirects=True)
    resp.raise_for_status()
    soup = BeautifulSoup(resp.content, 'html.parser')

    # Her model detay blogu: div.model-detail
    model_details = soup.select('div.model-detail')
    print(f"  {model_year} model yili: {len(model_details)} model-detail blogu bulundu")

    for detail in model_details:
        # Her model-detail icerisinde bir veya daha fazla package-list olabilir
        package_lists = detail.select('div.package-list')

        for pkg in package_lists:
            # Model ismi: package-list icerisindeki h2
            h2 = pkg.select_one('h2')
            raw_model_name = h2.get_text(strip=True) if h2 else ""
            if not raw_model_name:
                continue

            model_name = clean_model_name(raw_model_name)

            # Trim ismi: .package-name b
            trim_b = pkg.select_one('.package-name b')
            trim_name = trim_b.get_text(strip=True) if trim_b else "Standart"

            # Fiyat: .packgage-price b (NOTE: typo in HTML "packgage")
            price_b = pkg.select_one('.packgage-price b')
            price_text = price_b.get_text(strip=True) if price_b else ""

            price_val = parse_price(price_text)
            if not price_val:
                continue

            # Specs: .package-spec ul li
            spec_items = pkg.select('.package-spec ul li')
            gear_text = ""
            fuel_text = ""
            motor_text = ""

            for li in spec_items:
                li_text = li.get_text(separator=" ", strip=True).lower()
                b_tag = li.select_one('b')
                b_text = b_tag.get_text(strip=True) if b_tag else ""

                if "anzıman" in li_text or "sanziman" in li_text.replace("ş", "s"):
                    gear_text = b_text
                elif "yakıt tipi" in li_text or "yakit tipi" in li_text:
                    fuel_text = b_text
                elif "motor hacmi" in li_text or "motor gücü" in li_text:
                    motor_text = b_text

            fuel = detect_fuel(fuel_text, raw_model_name)
            gear = detect_gear(gear_text)

            # Elektrikli araclarin vitesi her zaman otomatik
            if fuel == "Elektrik":
                gear = "Otomatik"

            # Motor bilgisi: "1499 / 156 + 20*" veya "150 / 204" (kW/BG)
            engine = motor_text if motor_text else "Standart Motor"
            # CC/BG formatinda ise duzenle
            if "/" in engine:
                parts = engine.split("/")
                if len(parts) == 2:
                    cc_part = parts[0].strip()
                    bg_part = parts[1].strip().rstrip("*")
                    if fuel == "Elektrik":
                        # kW/BG format
                        engine = f"{cc_part}kW {bg_part}bg"
                    else:
                        engine = f"{cc_part}cc {bg_part}bg"

            # Raw name olustur
            raw_name = f"{raw_model_name} {trim_name}"

            # Fiyat formatlama
            price_formatted = f"{int(price_val):,}".replace(",", ".") + " TL"

            results.append({
                "brand": "Mini",
                "model": model_name,
                "type": "trim",
                "model_year": model_year,
                "raw_name": raw_name[:100],
                "trim_name": trim_name,
                "engine": engine,
                "gear": gear,
                "fuel": fuel,
                "price": price_val,
                "currency": "TRY",
                "raw_price": price_formatted
            })
            print(f"    {model_name} {trim_name}: {price_formatted} ({fuel})")

    return results


def scrape_mini():
    sys.stdout.reconfigure(encoding='utf-8')
    print("=== Mini Scraper Basliyor ===")
    all_results = []

    for model_year, url in URLS.items():
        print(f"\n--- {model_year} Model Yili ---")
        try:
            results = scrape_mini_page(url, model_year)
            all_results.extend(results)
            print(f"  {model_year}: {len(results)} kayit")
        except Exception as e:
            print(f"  {model_year} hatasi: {e}")
            import traceback
            traceback.print_exc()

    # Duplikatlari kaldir (JCW section ayni araclari tekrar listeliyor)
    seen = set()
    unique_results = []
    for r in all_results:
        key = (r["model"], r["trim_name"], r["price"], r["model_year"])
        if key not in seen:
            seen.add(key)
            unique_results.append(r)

    removed = len(all_results) - len(unique_results)
    if removed > 0:
        print(f"\n  {removed} duplikat kayit kaldirildi")

    if unique_results:
        print(f"\n[Mini] Toplam {len(unique_results)} benzersiz fiyat kaydi bulundu.")
        with open('data/mini_data.json', 'w', encoding='utf-8') as f:
            json.dump(unique_results, f, ensure_ascii=False, indent=2)
    else:
        print("[Mini] Hicbir fiyat kaydi bulunamadi!")


if __name__ == '__main__':
    scrape_mini()
