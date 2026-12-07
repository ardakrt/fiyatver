import sys
sys.stdout.reconfigure(encoding='utf-8')

from scrapling.fetchers import Fetcher
import json
import re
from utils import parse_trim_data


def scrape_nissan():
    print("=== Nissan Scraper Basliyor ===")

    urls = [
        ('2026', 'https://www.nissan.com.tr/fiyat-listesi/2026-price-list.html'),
        ('2025', 'https://www.nissan.com.tr/fiyat-listesi/2025-price-list.html'),
    ]

    results = []

    # Known Nissan passenger car models (binek) - skip commercial vehicles
    commercial_keywords = ['VAN', 'CARGO', 'COMBI EV', 'TOWNSTAR', 'NAVARA', 'INTERSTAR']

    for default_year, url in urls:
        print(f"\n  --- {default_year} sayfasi ---")
        page = Fetcher.get(url, stealthy_headers=True)
        print(f"  Status: {page.status}, Body: {len(page.body)} chars")

        tables = page.css('table')
        print(f"  {len(tables)} tablo bulundu")

        for i, table in enumerate(tables):
            # Find model name from preceding h2/h3 with class "heading"
            prev_h3 = table.xpath('preceding::h3[contains(@class,"heading")]')
            prev_h2 = table.xpath('preceding::h2[contains(@class,"heading")]')
            all_headers = list(prev_h3) + list(prev_h2)

            model_name = ''
            if all_headers:
                # Take the closest one (last in document order)
                for h in reversed(all_headers):
                    txt = ' '.join(h.xpath('.//text()').getall()).strip()
                    if txt and len(txt) > 2:
                        model_name = txt
                        break

            if not model_name:
                print(f"  Tablo {i}: Model ismi bulunamadi, atlaniyor")
                continue

            # Clean model name: remove "NISSAN" prefix, "YENİ" prefix
            clean_model = model_name.upper()
            clean_model = re.sub(r'^(YEN[İI]\s+)?NISSAN\s+', '', clean_model).strip()
            clean_model = re.sub(r'^YEN[İI]\s+', '', clean_model).strip()

            # Skip commercial vehicles
            if any(kw in clean_model.upper() for kw in commercial_keywords):
                print(f"  Tablo {i}: {clean_model} - Ticari arac, atlaniyor")
                continue

            # Determine model year from URL default
            model_year = default_year

            print(f"\n  [{clean_model}] (raw: {model_name})")

            rows = table.css('tr')
            # First row is header - parse it to find price column indices
            if not rows:
                continue

            header_row = rows[0]
            header_cells = header_row.xpath('.//td | .//th')
            header_texts = []
            for hc in header_cells:
                ht = ' '.join(hc.xpath('.//text()').getall()).strip()
                header_texts.append(ht)

            # Find price columns - prefer campaign/discount price over list price
            # Columns could be: Version | Liste Fiyatı | Nakit İndirimli | Kredi Kampanyalı | Mart Ayına Özel
            price_col_idx = None  # Best price column (rightmost campaign column)
            list_price_col_idx = None

            for ci, ht in enumerate(header_texts):
                ht_lower = ht.lower()
                if 'liste' in ht_lower and ('fiyat' in ht_lower or 'tl' in ht_lower):
                    list_price_col_idx = ci
                if any(kw in ht_lower for kw in ['nakit', 'kampanya', 'indirim', 'özel', 'avantaj']):
                    price_col_idx = ci  # Keep updating to get the last (rightmost) one

            # If no campaign column, fall back to list price
            if price_col_idx is None:
                price_col_idx = list_price_col_idx
            if price_col_idx is None:
                # Just use the last column with TL
                for ci in range(len(header_texts) - 1, 0, -1):
                    if 'tl' in header_texts[ci].lower() or 'fiyat' in header_texts[ci].lower():
                        price_col_idx = ci
                        break
            if price_col_idx is None and len(header_texts) >= 2:
                price_col_idx = len(header_texts) - 1

            # Also keep list price column as fallback for individual rows
            if list_price_col_idx is None:
                list_price_col_idx = price_col_idx

            for row in rows[1:]:
                cells = row.xpath('.//td | .//th')
                if len(cells) < 2:
                    continue

                # First cell = version/trim name
                raw_name = ' '.join(cells[0].xpath('.//text()').getall()).strip()
                if not raw_name or len(raw_name) < 3:
                    continue

                # Try to get price from preferred column, fallback to list price
                price_str = None
                for try_col in [price_col_idx, list_price_col_idx]:
                    if try_col is not None and try_col < len(cells):
                        cell_text = ' '.join(cells[try_col].xpath('.//text()').getall()).strip()
                        if re.search(r'[\d.].*TL', cell_text):
                            clean_text = re.sub(r'[,.]00\D*$', '', cell_text)
                            digits = re.sub(r'[^\d]', '', clean_text)
                            if len(digits) >= 6 and int(digits) > 100000:
                                price_str = clean_text
                                break

                if not price_str:
                    # Try all cells for a price
                    for c in cells[1:]:
                        ct = ' '.join(c.xpath('.//text()').getall()).strip()
                        if 'TL' in ct or '₺' in ct:
                            clean_text = re.sub(r'[,.]00\D*$', '', ct)
                            digits = re.sub(r'[^\d]', '', clean_text)
                            if len(digits) >= 6 and int(digits) > 100000:
                                price_str = clean_text
                                break

                if not price_str:
                    continue

                # Parse price
                clean_price = re.sub(r'[,.]00\D*$', '', price_str)
                digits = re.sub(r'[^\d]', '', clean_price)
                price_val = float(digits)

                # Determine proper model name from clean_model
                # e.g. "QASHQAI YENİ e-POWER" -> model = "Qashqai e-Power"
                # First word is the base model
                model_parts = clean_model.split()
                base_model = model_parts[0].title() if model_parts else clean_model.title()

                # Handle special sub-models
                if 'E-POWER' in clean_model.upper():
                    base_model = base_model + ' e-Power'
                elif 'MILD HYBRID' in clean_model.upper():
                    base_model = base_model + ' Mild Hybrid'

                # Parse trim from raw_name
                parsed = parse_trim_data(raw_name, base_model)

                # Detect fuel from model name and raw_name
                fuel = parsed['fuel']
                if 'E-POWER' in clean_model.upper() or 'e-POWER' in raw_name:
                    fuel = 'Hybrid'
                elif 'MILD HYBRID' in clean_model.upper():
                    fuel = 'Hybrid'
                elif 'EV' in clean_model.upper() or 'Elektrik' in raw_name:
                    fuel = 'Elektrik'

                gear = parsed['gear']

                print(f"    [{model_year}] {raw_name}: {price_str} ({fuel}, {gear})")

                results.append({
                    "brand": "Nissan",
                    "model": base_model,
                    "type": "trim",
                    "model_year": model_year,
                    "raw_name": raw_name[:100],
                    "trim_name": parsed['trim_name'],
                    "engine": parsed['engine'] if parsed['engine'] else "Standart Motor",
                    "gear": gear,
                    "fuel": fuel,
                    "price": price_val,
                    "currency": "TRY",
                    "raw_price": price_str
                })

    print(f"\n[Nissan] Toplam {len(results)} fiyat kaydi bulundu.")
    with open('data/nissan_data.json', 'w', encoding='utf-8') as f:
        json.dump(results, f, ensure_ascii=False, indent=2)


if __name__ == '__main__':
    scrape_nissan()
