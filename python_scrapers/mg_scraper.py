import sys
sys.stdout.reconfigure(encoding='utf-8')

from scrapling.fetchers import Fetcher
import json
import re
from utils import parse_trim_data


def scrape_mg():
    print("=== MG Scraper Basliyor ===")

    url = 'https://www.mg-turkey.com/tr/fiyat-listesi.html'
    page = Fetcher.get(url, stealthy_headers=True)
    print(f"  Status: {page.status}, Body: {len(page.body)} chars")

    body_text = page.body.decode('utf-8', errors='replace')
    results = []

    # Data is in JavaScript variables: var data0 = [...] (multiline, single-quoted JS objects)
    # The HTML values contain double quotes, so we can't simply replace ' with " for JSON parsing.
    # Instead, extract individual field values with regex from each record block.
    data_blocks = re.findall(r'var\s+data(\d+)\s*=\s*(\[.*?\])\s*\n', body_text, re.DOTALL)
    print(f"  {len(data_blocks)} data blok bulundu")

    for block_idx, (idx, raw_js) in enumerate(data_blocks):
        # Find each object block { ... } within the array
        obj_blocks = re.findall(r'\{(.*?)\}', raw_js, re.DOTALL)

        for obj_block in obj_blocks:
            # Extract key-value pairs: 'tN': 'value with possible "quotes" inside'
            # Pattern: 'key': 'value' where value may contain anything except unescaped single quotes
            def get_field(key):
                # Match 'key': 'value' - value delimited by ', followed by comma/newline/end
                m = re.search(rf"'{key}'\s*:\s*'(.*?)'(?:\s*,|\s*$)", obj_block, re.DOTALL)
                if m:
                    return m.group(1).strip()
                return ''

            t1 = get_field('t1')
            t2 = get_field('t2')
            t5 = get_field('t5')
            t6 = get_field('t6')
            t7 = get_field('t7')

            # Strip HTML from fields
            model_name = re.sub(r'<[^>]+>', '', t1).strip()
            motor_type = re.sub(r'<[^>]+>', '', t2).strip()
            t5_text = re.sub(r'<[^>]+>', '', t5).strip()
            t6_text = re.sub(r'<[^>]+>', '', t6).strip()

            if not model_name:
                continue

            # Determine price: prefer campaign (t6) if it contains price, else list (t5)
            price_str = None
            if re.search(r'[\d.].*[₺TL]', t6_text) and 'Detay' not in t6_text:
                price_str = t6_text
            elif re.search(r'[\d.].*[₺TL]', t5_text):
                price_str = t5_text

            if not price_str:
                continue

            # Clean price
            clean_price = re.sub(r'[,.]00\D*$', '', price_str)
            digits = re.sub(r'[^\d]', '', clean_price)
            if len(digits) < 6:
                continue
            price_val = float(digits)

            # Extract model year from detail popup (t6 or t7)
            model_year = "2025"
            detail_text = t6 + ' ' + t7
            year_match = re.search(r'Model\s*Y[ıi]l[ıi].*?(\d{4})', detail_text, re.IGNORECASE)
            if year_match:
                model_year = year_match.group(1)

            # Fuel type
            fuel = 'Benzin'
            if re.search(r'hibrit|hybrid', motor_type, re.IGNORECASE):
                fuel = 'Hybrid'
            elif re.search(r'elektrik|ev\b', motor_type, re.IGNORECASE):
                fuel = 'Elektrik'
            elif re.search(r'dizel|diesel', motor_type, re.IGNORECASE):
                fuel = 'Dizel'

            # Parse model and trim from name like "MG ZS Hybrid+ Luxury" or "MG7 Excellence"
            clean_model_name = model_name
            # Remove "MG " prefix but keep "MG7", "MG4" etc intact
            if clean_model_name.upper().startswith('MG '):
                clean_model_name = clean_model_name[3:].strip()
            elif re.match(r'^MG\d', clean_model_name, re.IGNORECASE):
                # Keep MG7, MG4 etc as-is
                pass

            # Known MG models: ZS, HS, MG7, MG4, MG5, EHS
            parts = clean_model_name.split()
            mg_model = parts[0] if parts else 'MG'
            trim_part = ' '.join(parts[1:]) if len(parts) > 1 else ''

            # Remove fuel-type words from trim
            trim_part = re.sub(r'Hybrid\+?|Benzin|Dizel|Elektrik', '', trim_part, flags=re.IGNORECASE).strip()

            # Extract engine from detail popup
            engine = ''
            engine_match = re.search(r'Motor\s*G[üu]c[üu].*?(\d+\s*PS)', detail_text, re.IGNORECASE)
            if not engine_match:
                engine_match = re.search(r'Maksimum\s*G[üu]c.*?(\d+\s*PS)', detail_text, re.IGNORECASE)
            if engine_match:
                engine = engine_match.group(1)

            if not trim_part:
                trim_part = 'Standart'
            if not engine:
                engine = trim_part if trim_part != 'Standart' else 'Standart Motor'

            gear = 'Otomatik'

            print(f"  [{mg_model}] [{model_year}] {trim_part}: {price_str} ({fuel}, {gear})")

            results.append({
                "brand": "MG",
                "model": mg_model,
                "type": "trim",
                "model_year": model_year,
                "raw_name": model_name[:100],
                "trim_name": trim_part.title() if trim_part.upper() not in ['GT'] else trim_part,
                "engine": engine,
                "gear": gear,
                "fuel": fuel,
                "price": price_val,
                "currency": "TRY",
                "raw_price": price_str
            })

    print(f"\n[MG] Toplam {len(results)} fiyat kaydi bulundu.")
    with open('data/mg_data.json', 'w', encoding='utf-8') as f:
        json.dump(results, f, ensure_ascii=False, indent=2)


if __name__ == '__main__':
    scrape_mg()
