import json
import re
import sys
from scrapling.fetchers import Fetcher
from utils import parse_trim_data

URL = "https://arjfiyat.tofas.com.tr/pricelists?brand=alfa-romeo"
BRAND = "Alfa Romeo"

def extract_text(element):
    """Element icerisindeki tum metni cikar."""
    texts = element.xpath('.//text()').getall()
    return " ".join(t.strip() for t in texts if t.strip())

def normalize_fuel(fuel_raw):
    """Yakit tipini standart formata donustur."""
    f = (fuel_raw or "").replace("İ", "i").replace("I", "ı").lower().strip()
    if "hibrit" in f or "hybrid" in f:
        return "Hybrid"
    if "elektrik" in f or "electric" in f:
        return "Elektrik"
    if "dizel" in f or "diesel" in f:
        return "Dizel"
    return "Benzin"

def normalize_gear(gear_raw, fuel):
    """Vites tipini standart formata donustur."""
    if fuel == "Elektrik":
        return "Otomatik"
    g = gear_raw.lower().strip()
    if "otomatik" in g or "dct" in g or "dsg" in g or "cvt" in g or "kavramalı" in g:
        return "Otomatik"
    if g == "" and fuel == "Hybrid":
        return "Otomatik"
    return "Manuel"

def get_model_from_table(table):
    """Tablonun oncesindeki en yakin h1 basligindan model ismini al."""
    preceding_h1s = table.xpath('preceding::h1')
    if preceding_h1s:
        for h1 in reversed(preceding_h1s):
            txt = extract_text(h1).strip()
            if txt.lower() != "model" and len(txt) > 2:
                return txt.title()
    return BRAND

def scrape_alfa_romeo():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding='utf-8')
    print(f"=== {BRAND} Scraper Basliyor ===")
    results = []

    try:
        page = Fetcher.get(URL, stealthy_headers=True, follow_redirects=True, verify=True, timeout=25)
        print(f"  Status: {page.status}, Body: {len(page.body)} bytes")

        tables = page.css('table')
        print(f"  {len(tables)} tablo bulundu")

        for table in tables:
            # Tablo basliklarini kontrol et
            headers = table.css('th')
            header_texts = [extract_text(h).strip() for h in headers]

            # Data tablosu mu? (6+ sutun, "Model" baslikli)
            if len(header_texts) < 6 or "Model" not in header_texts[0]:
                continue

            # Model ismi: preceding h1'den
            current_model = get_model_from_table(table)

            # Satirlari isle
            rows = table.css('tr')
            for row in rows:
                cells = row.css('td')
                if len(cells) < 6:
                    continue

                # Sutunlar: Model, Cekis, Donanim, Sanziman Tipi, Yakit Tipi, Fiyat [, Lansman Fiyat]
                raw_model_name = extract_text(cells[0])
                cekis = extract_text(cells[1])
                donanim = extract_text(cells[2])
                sanziman = extract_text(cells[3])
                yakit = extract_text(cells[4])
                fiyat_text = extract_text(cells[5])

                # Lansman fiyati varsa (7. sutun), onu tercih et (indirimli fiyat)
                if len(cells) >= 7:
                    lansman_text = extract_text(cells[6])
                    if lansman_text and "TL" in lansman_text.upper():
                        lansman_digits = re.sub(r'[^\d]', '', re.sub(r'[,.]00\D*$', '', lansman_text))
                        if lansman_digits and int(lansman_digits) > 100000:
                            fiyat_text = lansman_text

                if not fiyat_text or "TL" not in fiyat_text.upper():
                    continue

                # Fiyat parse
                clean_price = re.sub(r'[,.]00\D*$', '', fiyat_text)
                digits = re.sub(r'[^\d]', '', clean_price)
                if not digits or int(digits) < 100000:
                    continue

                price_val = float(digits)

                # Yakit ve vites normalize et
                fuel = normalize_fuel(yakit)
                gear = normalize_gear(sanziman, fuel)

                # Trim ismi: Donanim sutunundan
                trim_name = donanim.strip() if donanim.strip() else "Standart"

                # raw_name: Model sutunundaki tam isim
                raw_name = raw_model_name.strip()

                # Engine: raw_name'den model ve trim cikarilinca kalan
                engine_text = raw_name
                # Model ismini cikar
                for remove_word in [current_model.upper(), BRAND.upper(), "ALFA", "ROMEO",
                                    "YENİ", "YENI", "%100"]:
                    engine_text = re.sub(r'\b' + re.escape(remove_word) + r'\b', '', engine_text,
                                        flags=re.IGNORECASE).strip()
                # Trim ismini cikar
                if trim_name and trim_name != "Standart":
                    engine_text = re.sub(r'\b' + re.escape(trim_name) + r'\b', '', engine_text,
                                        flags=re.IGNORECASE).strip()
                engine_text = re.sub(r'\s+', ' ', engine_text).strip(' -/().,')

                if not engine_text:
                    engine_text = "Standart Motor"

                # Fiyat formatla
                price_formatted = f"{int(price_val):,}".replace(",", ".") + " TL"

                results.append({
                    "brand": BRAND,
                    "model": current_model,
                    "type": "trim",
                    "model_year": "2026",
                    "raw_name": raw_name[:100],
                    "trim_name": trim_name.title() if trim_name.upper() == trim_name else trim_name,
                    "engine": engine_text[:50],
                    "gear": gear,
                    "fuel": fuel,
                    "price": price_val,
                    "currency": "TRY",
                    "raw_price": price_formatted
                })
                print(f"    [{current_model}] {raw_name}: {price_formatted} ({fuel}, {gear})")

        if results:
            print(f"\n[{BRAND}] Toplam {len(results)} fiyat kaydi bulundu.")
            with open('data/alfa_romeo_data.json', 'w', encoding='utf-8') as f:
                json.dump(results, f, ensure_ascii=False, indent=2)
        else:
            print(f"[{BRAND}] Hicbir fiyat kaydi bulunamadi!")

    except Exception as e:
        print(f"[{BRAND}] Genel hata: {e}")
        import traceback
        traceback.print_exc()

if __name__ == '__main__':
    scrape_alfa_romeo()
