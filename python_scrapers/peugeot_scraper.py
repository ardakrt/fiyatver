import json
import re
import sys
from scrapling.fetchers import Fetcher
from utils import parse_trim_data, tr_lower

URL = "https://kampanya.peugeot.com.tr/fiyat-listesi/"
BRAND = "Peugeot"

# Hafif ticari arac modelleri
COMMERCIAL_KEYWORDS = [
    "RIFTER", "E-RIFTER", "PARTNER", "EXPERT", "TRAVELLER",
    "BOXER",
]

def extract_text(element):
    """Element icerisindeki tum metni cikar."""
    texts = element.xpath('.//text()').getall()
    return " ".join(t.strip() for t in texts if t.strip())

def clean_model_name(h2_text):
    """H2 basligindan model ismini temizle.
    'PEUGEOT E-208' -> 'E-208'
    'PEUGEOT 3008' -> '3008'
    'Yeni PEUGEOT BOXER Minibüs' -> 'Boxer Minibüs'
    """
    name = h2_text.strip()
    name = re.sub(r'\bPEUGEOT\b', '', name, flags=re.IGNORECASE).strip()
    name = re.sub(r'^Yeni\s+', '', name, flags=re.IGNORECASE).strip()
    return name

def detect_fuel(raw_name, model_name):
    """Yakit tipini tespit et (Hybrid oncelikli, ICE kw korumal)."""
    name_lower = tr_lower(f"{raw_name} {model_name}")
    if "hybrid" in name_lower or "hibrit" in name_lower or "edcs6" in name_lower or "mhev" in name_lower or "phev" in name_lower:
        return "Hybrid"
    if "elektrik" in name_lower or tr_lower(raw_name).startswith("e-") or tr_lower(model_name).startswith("e-"):
        return "Elektrik"
    if "kw" in name_lower and "puretech" not in name_lower and "bluehdi" not in name_lower:
        return "Elektrik"
    if "bluehdi" in name_lower or "hdi" in name_lower or "dizel" in name_lower:
        return "Dizel"
    return "Benzin"

def detect_gear(raw_name, fuel):
    """Vites tipini tespit et."""
    if fuel == "Elektrik":
        return "Otomatik"
    name_lower = raw_name.lower()
    if "eat8" in name_lower or "edcs6" in name_lower or "otomatik" in name_lower or "dct" in name_lower:
        return "Otomatik"
    return "Manuel"

def scrape_peugeot():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding='utf-8')
    print(f"=== {BRAND} Scraper Basliyor ===")
    results = []

    try:
        page = Fetcher.get(URL, stealthy_headers=True, follow_redirects=True, timeout=25)
        print(f"  Status: {page.status}, Body: {len(page.body)} bytes")

        tables = page.css('table')
        print(f"  {len(tables)} tablo bulundu")

        for table in tables:
            # Tablo basliklarini kontrol et
            headers = table.css('th')
            header_texts = [extract_text(h).strip() for h in headers]

            # Tablo turu: MODELLER veya OPSİYONLAR
            first_header_up = header_texts[0].upper() if header_texts else ""
            is_option_table = "OPSİYON" in first_header_up or "OPSIYON" in first_header_up
            is_model_table = "MODELLER" in first_header_up
            if not is_model_table and not is_option_table:
                continue

            # Model year: fiyat sutun basligindan cikar
            price_header = header_texts[1] if len(header_texts) > 1 else ""
            model_year = "2026"
            year_match = re.search(r'(202\d)\s*MY', price_header)
            if year_match:
                model_year = year_match.group(1)

            # Model ismi: preceding h2 veya h3
            preceding_h2 = table.xpath('preceding::h2[1]')
            model_h2 = ""
            if preceding_h2:
                model_h2 = extract_text(preceding_h2[0]).strip()

            is_commercial = any(kw in model_h2.upper() for kw in COMMERCIAL_KEYWORDS)
            vehicle_category = "Ticari" if is_commercial else "Binek"

            model_name = clean_model_name(model_h2)
            if not model_name:
                continue

            if is_option_table:
                for row in table.css('tr'):
                    cells = row.css('td')
                    if len(cells) < 2:
                        continue
                    opt_name = extract_text(cells[0]).strip()
                    opt_price_txt = extract_text(cells[-1]).strip()
                    if not opt_name or not opt_price_txt or ("TL" not in opt_price_txt and "₺" not in opt_price_txt):
                        continue
                    clean_opt = re.sub(r'[,.]00\D*$', '', opt_price_txt)
                    opt_digits = re.sub(r'[^\d]', '', clean_opt)
                    if not opt_digits:
                        continue
                    opt_val = float(opt_digits)
                    if 2500 <= opt_val <= 600000:
                        results.append({
                            "brand": BRAND,
                            "model": model_name,
                            "vehicle_category": vehicle_category,
                            "type": "option",
                            "name": opt_name[:90],
                            "price": opt_val,
                            "currency": "TRY",
                        })
                continue

            print(f"  Model: {model_name} ({model_year}) [{vehicle_category}]")

            # Satirlari isle
            rows = table.css('tr')
            for row in rows:
                cells = row.css('td')
                if len(cells) < 2:
                    continue

                # Ilk sutun: trim ismi, son sutun: fiyat
                trim_cell_text = extract_text(cells[0]).strip()
                price_cell_text = extract_text(cells[-1]).strip()

                # Bos fiyat veya sadece yakit tipi satiri (Benzin, Elektrik) -> atla
                if not price_cell_text or "TL" not in price_cell_text:
                    continue

                # Fiyat parse
                clean_price = re.sub(r'[,.]00\D*$', '', price_cell_text)
                digits = re.sub(r'[^\d]', '', clean_price)
                if not digits or int(digits) < 500000:
                    continue

                price_val = float(digits)
                raw_name = trim_cell_text

                # Yakit ve vites tespit
                fuel = detect_fuel(raw_name, model_name)
                gear = detect_gear(raw_name, fuel)

                # parse_trim_data ile ayristir
                parsed = parse_trim_data(raw_name, model_name)
                trim_name = parsed['trim_name']

                # Engine bilgisi
                engine = parsed['engine']
                if engine.lower() in ["benzin", "hibrit", "elektrikli", "standart motor", ""]:
                    engine = "Standart Motor"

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
                print(f"    {raw_name}: {price_formatted} ({fuel}, {gear})")

        if results:
            print(f"\n[{BRAND}] Toplam {len(results)} fiyat kaydi bulundu.")
            with open('data/peugeot_data.json', 'w', encoding='utf-8') as f:
                json.dump(results, f, ensure_ascii=False, indent=2)
        else:
            print(f"[{BRAND}] Hicbir fiyat kaydi bulunamadi!")

    except Exception as e:
        print(f"[{BRAND}] Genel hata: {e}")
        import traceback
        traceback.print_exc()

if __name__ == '__main__':
    scrape_peugeot()
