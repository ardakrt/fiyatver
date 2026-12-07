import json
import re
import sys
from scrapling.fetchers import Fetcher

BRAND = "DS Automobiles"
BASE_URL = "https://talep.dsautomobiles.com.tr"

# Model route -> display name
MODELS = {
    'ds7': 'DS 7',
    'ds4': 'DS 4',
    'ds9': 'DS 9',
}


def detect_fuel(raw_name):
    """Yakit tipini model isminden tespit et."""
    lower = raw_name.lower()
    if 'e-tense' in lower or 'plug-in' in lower or 'hybrid' in lower:
        return "Hybrid"
    if 'elektrik' in lower:
        return "Elektrik"
    if 'bluehdi' in lower or 'hdi' in lower:
        return "Dizel"
    if 'puretech' in lower:
        return "Benzin"
    return "Benzin"


def detect_gear(raw_name):
    """Vites tipini tespit et."""
    lower = raw_name.lower()
    if 'otomatik' in lower or 'eat8' in lower or 'eat6' in lower or 'e-tense' in lower:
        return "Otomatik"
    if 'manuel' in lower:
        return "Manuel"
    return "Otomatik"


def extract_engine(raw_name, model_name):
    """Motor bilgisini model isminden cikar."""
    # Model ismini cikar
    engine = raw_name.replace(model_name, '').strip()
    # Trim isimlerini cikar (case-insensitive)
    for trim in ['ÉTOILE', 'Étoile', 'RIVOLI', 'Rivoli', 'PALLAS', 'Pallas',
                 'OPÉRA', 'Opéra', 'PERFORMANCE LINE', 'Performance Line',
                 'BASTILLE', 'Bastille', 'LA PREMIÈRE', 'La Première']:
        engine = engine.replace(trim, '').strip()
    engine = re.sub(r'\s+', ' ', engine).strip()
    if not engine:
        engine = "Standart Motor"
    return engine


def extract_trim(raw_name, model_name):
    """Trim ismini model isminden cikar."""
    rest = raw_name.replace(model_name, '').strip()
    # Bilinen trim isimleri
    trims = ['ÉTOILE', 'RIVOLI', 'PALLAS', 'OPÉRA', 'PERFORMANCE LINE',
             'BASTILLE', 'LA PREMIÈRE']
    for t in trims:
        if t in rest.upper() or t in rest:
            return t.title()
    # Ilk kelime trim olabilir
    parts = rest.split()
    if parts:
        return parts[0]
    return "Standart"


def parse_price(text):
    """Fiyat metninden numerik deger cikar. '₺4.089.850' -> 4089850.0"""
    if not text or text.strip() == '-':
        return None
    # Kirik HTML attribute'lari temizle: '2025 İMAL YILI">₺4.505.000' -> '₺4.505.000'
    if '₺' in text:
        text = text[text.index('₺'):]
    elif 'TL' in text.upper():
        pass  # tamam
    else:
        return None
    digits = re.sub(r'[^\d]', '', text)
    if len(digits) >= 6:
        try:
            val = float(digits)
            if val > 100000:
                return val
        except ValueError:
            pass
    return None


def format_price(val):
    """Fiyat degerini formatla."""
    return f"{int(val):,}".replace(",", ".") + " TL"


def infer_ds_model(raw_name, fallback_display):
    m = re.search(r"\bDS\s*(3|4|7|9|N[°o]?\s*8)\b", raw_name or "", re.IGNORECASE)
    if m:
        num = m.group(1).upper().replace(" ", "")
        return f"DS {num}"
    return fallback_display


def add_result(results, model_display, raw_name, year, price_val, fuel_label):
    """Sonuc listesine yeni kayit ekle."""
    resolved_model = infer_ds_model(raw_name, model_display)
    # Fuel: fuel label'dan veya model isminden
    fuel = ""
    fl = fuel_label.upper()
    if 'DİZEL' in fl or 'DIZEL' in fl:
        fuel = "Dizel"
    elif 'HİBRİT' in fl or 'HIBRIT' in fl or 'HYBRID' in fl:
        fuel = "Hybrid"
    elif 'ELEKTRİK' in fl or 'ELEKTRIK' in fl:
        fuel = "Elektrik"
    elif 'BENZİN' in fl or 'BENZIN' in fl:
        fuel = "Benzin"
    else:
        fuel = detect_fuel(raw_name)

    gear = detect_gear(raw_name)
    trim = extract_trim(raw_name, resolved_model)
    engine = extract_engine(raw_name, resolved_model)

    results.append({
        "brand": BRAND,
        "model": resolved_model,
        "type": "trim",
        "model_year": year,
        "raw_name": raw_name[:100],
        "trim_name": trim,
        "engine": engine[:50],
        "gear": gear,
        "fuel": fuel,
        "price": price_val,
        "currency": "TRY",
        "raw_price": format_price(price_val)
    })
    print(f"      [{year}] {resolved_model} {trim}: {format_price(price_val)} ({fuel})")


def scrape_ds_automobiles():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding='utf-8')
    print(f"=== {BRAND} Scraper Basliyor ===")
    results = []

    for route, model_display in MODELS.items():
        url = f"{BASE_URL}/fiyat-listesi-{route}.html"
        print(f"\n  [{model_display}] {url}")

        try:
            page = Fetcher.get(url, stealthy_headers=True, timeout=30)
            if page.status != 200:
                print(f"    Status: {page.status}, atlaniyor")
                continue

            html = page.body.decode('utf-8')
            print(f"    Body: {len(html)} chars")

            # price-grid icindeki verileri parse et
            grid_match = re.search(
                r'<ul class="price-grid[^"]*">(.*?)</ul>', html, re.DOTALL
            )
            if not grid_match:
                print(f"    price-grid bulunamadi!")
                continue

            grid = grid_match.group(1)

            # Header'dan yil kolonlarini tespit et
            # <li class="first"><strong>MODEL</strong><strong>2025 İMAL YILI</strong>...
            year_columns = []
            header_match = re.findall(
                r'<li class="first">(.*?)</li>', grid, re.DOTALL
            )
            for h in header_match:
                strongs = re.findall(r'<strong[^>]*>(.*?)</strong>', h, re.DOTALL)
                strongs = [s.strip() for s in strongs if s.strip()]
                # Yil iceren kolonlari bul
                for si, s in enumerate(strongs):
                    year_match = re.search(r'(202[4-9])\s*İMAL YILI', s)
                    if year_match:
                        year_columns.append({
                            'index': si,
                            'year': year_match.group(1)
                        })
                    # Leasing kolonu - atla
                    if 'LEASING' in s.upper():
                        pass  # skip

            print(f"    Year columns: {year_columns}")

            # Yakit tipi takibi
            current_fuel_label = ""

            # Tum li'leri sirali isle
            all_lis = re.findall(r'<li[^>]*>(.*?)</li>', grid, re.DOTALL)

            for li_content in all_lis:
                # Yakit tipi header'i mi?
                if 'class="short"' not in li_content:
                    fuel_in_strong = re.findall(
                        r'<strong[^>]*>(.*?)</strong>', li_content, re.DOTALL
                    )
                    # short li icinde strong = fuel label
                else:
                    pass

                # Bu li bir <li class="short"> mi kontrol et - regex ile bulamiyoruz
                # cunku li_content sadece icerigi aliyor. Orijinal metinden bakalim
                pass

            # Daha iyi yaklasim: tum li tag'lerini pozisyonlariyla bul
            current_fuel = ""
            li_pattern = re.compile(
                r'<li\b([^>]*)>(.*?)</li>', re.DOTALL
            )
            for li_match in li_pattern.finditer(grid):
                li_attrs = li_match.group(1)
                li_body = li_match.group(2)

                # Fuel label satiri: <li class="short"><strong>DİZEL</strong></li>
                if 'short' in li_attrs:
                    strong_match = re.search(
                        r'<strong[^>]*>(.*?)</strong>', li_body, re.DOTALL
                    )
                    if strong_match:
                        current_fuel = strong_match.group(1).strip()
                        print(f"    Fuel section: {current_fuel}")
                    continue

                # Header satiri: class="first" iceriyorsa atla
                if 'first' in li_attrs:
                    continue

                # Data satiri: em icermeli
                ems = re.findall(r'<em[^>]*>(.*?)</em>', li_body, re.DOTALL)
                ems = [e.strip() for e in ems]

                if not ems or not ems[0]:
                    continue

                raw_name = ems[0]
                if not raw_name or len(raw_name) < 3:
                    continue

                print(f"    Row: {raw_name}")

                # Her yil kolonu icin fiyat cikar
                # Yaklasim: yil kolonlarina gore em index'i esle
                # AYRICA: kirik HTML'lerde fiyat baska index'te olabilir
                # Tum em'lerdeki fiyatlari bul ve yil kolonlariyla esle
                prices_found = []
                for ei, em_text in enumerate(ems[1:], 1):
                    pval = parse_price(em_text)
                    if pval:
                        prices_found.append({'index': ei, 'value': pval, 'text': em_text})

                # Year column mapping: eslestirilmis fiyatlari yil ile iliskilendir
                if year_columns and prices_found:
                    if len(year_columns) == 1 and len(prices_found) == 1:
                        # Tek yil, tek fiyat - direkt esle
                        yc = year_columns[0]
                        pf = prices_found[0]
                        add_result(results, model_display, raw_name,
                                        yc['year'], pf['value'], current_fuel)
                    elif len(year_columns) >= 2:
                        # Birden fazla yil kolonu
                        for yi, yc in enumerate(year_columns):
                            col_idx = yc['index']
                            year = yc['year']
                            if col_idx < len(ems):
                                price_val = parse_price(ems[col_idx])
                                if price_val:
                                    add_result(results, model_display, raw_name,
                                                    year, price_val, current_fuel)
                    elif len(prices_found) > 0:
                        # Fallback: her bulunan fiyati ilk yil ile esle
                        for pf in prices_found:
                            add_result(results, model_display, raw_name,
                                            year_columns[0]['year'], pf['value'],
                                            current_fuel)
                elif prices_found and not year_columns:
                    # Year column bulunamadi, default 2026
                    for pf in prices_found:
                        add_result(results, model_display, raw_name,
                                        "2026", pf['value'], current_fuel)

        except Exception as e:
            print(f"    Hata: {e}")
            import traceback
            traceback.print_exc()

    if results:
        seen = set()
        unique = []
        for r in results:
            key = (r["model"], r["raw_name"], r["model_year"], r["price"])
            if key not in seen:
                seen.add(key)
                unique.append(r)
        print(f"\n[{BRAND}] Toplam {len(unique)} benzersiz fiyat kaydi bulundu.")
        with open('data/ds_automobiles_data.json', 'w', encoding='utf-8') as f:
            json.dump(unique, f, ensure_ascii=False, indent=2)
    else:
        print(f"\n[{BRAND}] Hicbir fiyat kaydi bulunamadi!")


if __name__ == '__main__':
    scrape_ds_automobiles()
