import sys
sys.stdout.reconfigure(encoding='utf-8')

from scrapling.fetchers import Fetcher
import json
import re
from utils import parse_trim_data


def scrape_opel():
    print("=== Opel Scraper Basliyor ===")

    url = 'https://fiyatlisteleri.opel.com.tr/tum-araclar'
    page = Fetcher.get(url, stealthy_headers=True, timeout=25)
    print(f"  Status: {page.status}, Body: {len(page.body)} chars")

    results = []

    # Commercial vehicle keywords to skip
    commercial_keywords = ['CARGO', 'CITY VAN', 'MINIBUS', 'MİNİBÜS', 'MOVANO', 'KAMYONET']

    # Structure: .price-list-header[i] paired with .price-table[i]
    headers = page.css('.price-list-header')
    price_tables = page.css('.price-table')
    print(f"  {len(headers)} model header, {len(price_tables)} price table bulundu")

    for i, (header, pt) in enumerate(zip(headers, price_tables)):
        # Get model name from h1 in header
        h1_list = header.css('h1')
        if not h1_list:
            continue
        model_name = ' '.join(h1_list[0].xpath('.//text()').getall()).strip()
        if not model_name:
            continue

        # Skip commercial vehicles
        if any(kw in model_name.upper() for kw in commercial_keywords):
            print(f"  [{model_name}] - Ticari arac, atlaniyor")
            continue

        print(f"\n  [{model_name}]")

        # Find table.versions inside this price-table
        versions_tables = pt.css('table.versions')
        if not versions_tables:
            print(f"    table.versions bulunamadi")
            continue

        versions_table = versions_tables[0]
        rows = versions_table.css('tr')
        if len(rows) < 2:
            continue

        # Parse header row to understand columns
        header_row = rows[0]
        header_cells = header_row.xpath('.//td | .//th')
        col_headers = []
        for hc in header_cells:
            ht = ' '.join(hc.xpath('.//text()').getall()).strip()
            col_headers.append(ht)

        # Identify price columns: build list of (col_index, year, is_campaign)
        # Expected: Motor/Sanziman | Donanim | Tavsiye...MY25 | Kampanyali...MY25 | Tavsiye...MY26 | Kampanyali...MY26
        price_columns = []
        for ci, ch in enumerate(col_headers):
            ch_lower = ch.lower()
            if 'fiyat' in ch_lower or 'tl' in ch_lower:
                year = '2026'  # default
                if '25' in ch or '2025' in ch:
                    year = '2025'
                elif '26' in ch or '2026' in ch:
                    year = '2026'
                elif '24' in ch or '2024' in ch:
                    year = '2024'
                is_campaign = 'kampanya' in ch_lower
                price_columns.append((ci, year, is_campaign))

        # Group by year: for each year, store (list_col, campaign_col)
        year_cols = {}  # year -> {'list': col_idx, 'campaign': col_idx}
        for ci, year, is_campaign in price_columns:
            if year not in year_cols:
                year_cols[year] = {'list': None, 'campaign': None}
            if is_campaign:
                year_cols[year]['campaign'] = ci
            else:
                year_cols[year]['list'] = ci

        if not year_cols:
            print(f"    Fiyat sutunu bulunamadi, headers: {col_headers}")
            continue

        # Process data rows
        for row in rows[1:]:
            cells = row.xpath('.//td | .//th')
            if len(cells) < 3:
                continue

            # Cell 0 = Motor/Sanziman
            engine_spans = cells[0].css('span')
            engine_texts = [' '.join(s.xpath('.//text()').getall()).strip() for s in engine_spans]
            if not engine_texts:
                engine_single = ' '.join(cells[0].xpath('.//text()').getall()).strip()
                engine_texts = [engine_single] if engine_single else ['']

            # Cell 1 = Donanim (multiple spans = multiple trims)
            trim_spans = cells[1].css('span')
            trim_texts = [' '.join(s.xpath('.//text()').getall()).strip() for s in trim_spans]
            if not trim_texts:
                trim_single = ' '.join(cells[1].xpath('.//text()').getall()).strip()
                trim_texts = [trim_single] if trim_single else []

            if not trim_texts:
                continue

            num_trims = len(trim_texts)

            # For each year, try campaign first, fallback to list price
            for year, cols in year_cols.items():
                campaign_col = cols.get('campaign')
                list_col = cols.get('list')

                # Get spans from both columns
                campaign_texts = []
                list_texts = []

                if campaign_col is not None and campaign_col < len(cells):
                    c_spans = cells[campaign_col].css('span')
                    campaign_texts = [' '.join(s.xpath('.//text()').getall()).strip() for s in c_spans]

                if list_col is not None and list_col < len(cells):
                    l_spans = cells[list_col].css('span')
                    list_texts = [' '.join(s.xpath('.//text()').getall()).strip() for s in l_spans]

                for j in range(num_trims):
                    trim = trim_texts[j]
                    if not trim:
                        continue

                    # Try campaign price first, fallback to list price
                    price_str = None
                    camp_price = campaign_texts[j] if j < len(campaign_texts) else ''
                    list_price = list_texts[j] if j < len(list_texts) else ''

                    # Use campaign if it has a valid price, otherwise list
                    for candidate in [camp_price, list_price]:
                        if candidate and re.search(r'\d.*TL', candidate):
                            clean = re.sub(r'[,.]00\D*$', '', candidate)
                            digits = re.sub(r'[^\d]', '', clean)
                            if len(digits) >= 6 and int(digits) > 100000:
                                price_str = clean
                                break

                    if not price_str:
                        continue

                    digits = re.sub(r'[^\d]', '', price_str)
                    price_val = float(digits)

                    # Engine for this row (usually 1 engine per row)
                    engine = engine_texts[0] if engine_texts else ''

                    # Parse fuel from engine text (Hybrid before Elektrik/kW)
                    fuel = 'Benzin'
                    if re.search(r'hybrid|hibrit|phev|hev|mhev', engine, re.IGNORECASE):
                        fuel = 'Hybrid'
                    elif re.search(r'dizel|diesel|cdti', engine, re.IGNORECASE):
                        fuel = 'Dizel'
                    elif re.search(r'elektrik|ev\b|kwh|\bkw\b', engine, re.IGNORECASE) or 'Elektrik' in model_name:
                        fuel = 'Elektrik'

                    # Parse gear
                    gear = 'Manuel'
                    if re.search(r'otomatik|at\b|dct|cvt|eat|auto', engine, re.IGNORECASE):
                        gear = 'Otomatik'
                    if fuel in ('Elektrik', 'Hybrid'):
                        gear = 'Otomatik'

                    raw_name = f"{trim} {engine}".strip()

                    print(f"    [{year}] {trim} | {engine}: {price_str} ({fuel}, {gear})")

                    results.append({
                        "brand": "Opel",
                        "model": model_name,
                        "type": "trim",
                        "model_year": year,
                        "raw_name": raw_name[:100],
                        "trim_name": trim.title() if trim.upper() not in ['GT', 'GS'] else trim,
                        "engine": engine if engine else "Standart Motor",
                        "gear": gear,
                        "fuel": fuel,
                        "price": price_val,
                        "currency": "TRY",
                        "raw_price": price_str
                    })

    if results:
        print(f"\n[Opel] Toplam {len(results)} fiyat kaydi bulundu.")
        with open('data/opel_data.json', 'w', encoding='utf-8') as f:
            json.dump(results, f, ensure_ascii=False, indent=2)
    else:
        print("\n[Opel] Hicbir fiyat kaydi bulunamadi, mevcut dosya korunuyor.")


if __name__ == '__main__':
    scrape_opel()
