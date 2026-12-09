from datetime import datetime
import re
import sys

from scraper_core import atomic_write_json, fetcher_get_with_retry
from utils import parse_trim_data


def _extract_cell_price(cell_text: str):
    if not cell_text or ("TL" not in cell_text.upper() and "₺" not in cell_text):
        return None, None
    clean_text = re.sub(r"[,.]00\D*$", "", cell_text)
    digits = re.sub(r"[^\d]", "", clean_text)
    if len(digits) >= 6 and int(digits) > 100000:
        return float(digits), clean_text
    return None, None


def scrape_nissan():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print("=== Nissan Scraper Basliyor ===")

    current_year = datetime.now().year
    urls = [
        (str(current_year), f"https://www.nissan.com.tr/fiyat-listesi/{current_year}-price-list.html"),
        (str(current_year - 1), f"https://www.nissan.com.tr/fiyat-listesi/{current_year - 1}-price-list.html"),
    ]

    results = []
    commercial_keywords = ["VAN", "CARGO", "COMBI EV", "TOWNSTAR", "NAVARA", "INTERSTAR"]

    for default_year, url in urls:
        print(f"\n  --- {default_year} sayfasi ---")
        try:
            page = fetcher_get_with_retry(url, timeout=25)
        except Exception as exc:
            print(f"  [WARN] {url} cekilemedi: {exc}")
            continue
        print(f"  Status: {page.status}, Body: {len(page.body)} chars")
        if page.status != 200:
            continue

        tables = page.css("table")
        print(f"  {len(tables)} tablo bulundu")

        for i, table in enumerate(tables):
            prev_h3 = table.xpath('preceding::h3[contains(@class,"heading")]')
            prev_h2 = table.xpath('preceding::h2[contains(@class,"heading")]')
            all_headers = list(prev_h3) + list(prev_h2)

            model_name = ""
            if all_headers:
                for h in reversed(all_headers):
                    txt = " ".join(h.xpath(".//text()").getall()).strip()
                    if txt and len(txt) > 2:
                        model_name = txt
                        break

            if not model_name:
                continue

            clean_model = model_name.upper()
            clean_model = re.sub(r"^(YEN[İI]\s+)?NISSAN\s+", "", clean_model).strip()
            clean_model = re.sub(r"^YEN[İI]\s+", "", clean_model).strip()

            if any(kw in clean_model.upper() for kw in commercial_keywords):
                continue

            model_year = default_year
            rows = table.css("tr")
            if not rows:
                continue

            header_cells = rows[0].xpath(".//td | .//th")
            header_texts = [" ".join(hc.xpath(".//text()").getall()).strip() for hc in header_cells]

            camp_col_idx = None
            list_price_col_idx = None

            for ci, ht in enumerate(header_texts):
                ht_lower = ht.lower()
                if "liste" in ht_lower and ("fiyat" in ht_lower or "tl" in ht_lower):
                    list_price_col_idx = ci
                if any(kw in ht_lower for kw in ["nakit", "kampanya", "indirim", "özel", "avantaj"]):
                    camp_col_idx = ci

            if list_price_col_idx is None:
                for ci in range(1, len(header_texts)):
                    if "tl" in header_texts[ci].lower() or "fiyat" in header_texts[ci].lower():
                        list_price_col_idx = ci
                        break
            if list_price_col_idx is None and len(header_texts) >= 2:
                list_price_col_idx = 1

            for row in rows[1:]:
                cells = row.xpath(".//td | .//th")
                if len(cells) < 2:
                    continue

                raw_name = " ".join(cells[0].xpath(".//text()").getall()).strip()
                if not raw_name or len(raw_name) < 3:
                    continue

                list_val, list_str = (None, None)
                camp_val, camp_str = (None, None)

                if list_price_col_idx is not None and list_price_col_idx < len(cells):
                    ct = " ".join(cells[list_price_col_idx].xpath(".//text()").getall()).strip()
                    list_val, list_str = _extract_cell_price(ct)

                if camp_col_idx is not None and camp_col_idx != list_price_col_idx and camp_col_idx < len(cells):
                    ct = " ".join(cells[camp_col_idx].xpath(".//text()").getall()).strip()
                    camp_val, camp_str = _extract_cell_price(ct)

                if not list_val and camp_val:
                    list_val, list_str = camp_val, camp_str
                    camp_val, camp_str = None, None

                if not list_val:
                    for c in cells[1:]:
                        ct = " ".join(c.xpath(".//text()").getall()).strip()
                        val, s = _extract_cell_price(ct)
                        if val:
                            list_val, list_str = val, s
                            break

                if not list_val:
                    continue
                if camp_val and camp_val >= list_val:
                    camp_val, camp_str = None, None

                model_parts = clean_model.split()
                base_model = model_parts[0].title() if model_parts else clean_model.title()
                if "E-POWER" in clean_model.upper():
                    base_model = base_model + " e-Power"
                elif "MILD HYBRID" in clean_model.upper():
                    base_model = base_model + " Mild Hybrid"

                parsed = parse_trim_data(raw_name, base_model)
                fuel = parsed["fuel"]
                if "E-POWER" in clean_model.upper() or "e-POWER" in raw_name:
                    fuel = "Hybrid"
                elif "MILD HYBRID" in clean_model.upper():
                    fuel = "Hybrid"
                elif "EV" in clean_model.upper() or "Elektrik" in raw_name:
                    fuel = "Elektrik"

                item = {
                    "brand": "Nissan",
                    "model": base_model,
                    "type": "trim",
                    "model_year": model_year,
                    "raw_name": raw_name[:100],
                    "trim_name": parsed["trim_name"],
                    "engine": parsed["engine"] if parsed["engine"] else "Standart Motor",
                    "gear": parsed["gear"],
                    "fuel": fuel,
                    "price": list_val,
                    "currency": "TRY",
                    "raw_price": list_str or "",
                }
                if camp_val:
                    item["campaign_price"] = camp_val
                    item["raw_campaign_price"] = camp_str or ""
                results.append(item)

    atomic_write_json("nissan_data.json", results, "Nissan")


if __name__ == "__main__":
    scrape_nissan()
