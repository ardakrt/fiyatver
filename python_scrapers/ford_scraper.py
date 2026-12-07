import json
import re
import sys
import time
from datetime import datetime
from scrapling.fetchers import StealthyFetcher
from utils import parse_trim_data

URL = "https://www.ford.com.tr/fiyat-listesi/otomobil"
BRAND = "Ford"


def parse_price_cell(text: str):
    if not text:
        return None
    if "TL" not in text.upper() and "₺" not in text:
        return None
    clean_text = re.sub(r"[,.]00\D*$", "", text)
    digits = re.sub(r"[^\d]", "", clean_text)
    if len(digits) >= 6:
        val = float(digits)
        if val >= 400000:
            return val
    return None


def scrape_ford():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print("=== Ford Scraper Başlıyor ===")
    StealthyFetcher.adaptive = True
    default_year = str(datetime.now().year)

    max_retries = 3
    for attempt in range(max_retries):
        try:
            page = StealthyFetcher.fetch(URL, headless=True, timeout=60000)
            tables = page.css("table")
            results = []
            seen = set()

            bad_kws = [
                "fiyat", "specification", "kampanya", "sıfır",
                "fırsat", "aylık", "listesi", "özellikler", "otomobil",
            ]

            for table in tables:
                header_nodes = table.xpath("preceding::h2 | preceding::h3 | preceding::h1 | preceding::h4")
                model_name = ""
                if header_nodes:
                    for node in reversed(header_nodes):
                        txt = re.sub(r"\s+", " ", " ".join(node.xpath(".//text()").getall())).strip()
                        if len(txt) > 2 and not any(kw in txt.lower() for kw in bad_kws):
                            model_name = txt
                            break

                table_text = " ".join(table.css("th::text, td::text").getall()).upper()
                model_year = default_year
                for y in ("2026", "2025", "2024"):
                    if y in table_text:
                        model_year = y
                        break

                for row in table.css("tr"):
                    cells = row.xpath(".//td | .//th")
                    if len(cells) < 2:
                        continue

                    cell_texts = []
                    for c in cells:
                        t = " ".join(c.xpath(".//text()").getall()).strip()
                        t = re.sub(r"\s+", " ", t)
                        cell_texts.append(t)

                    raw_first = cell_texts[0]
                    if not raw_first or len(raw_first) < 4:
                        continue

                    junk_phrases = [
                        "specification", "kampanya tutarı", "fiyatları belirtilmiş",
                        "detaylı bilgi", "hakkında", "resmi", "ilgili", "satış", "fiyatlar",
                        "donanım", "tavsiye edilen",
                    ]
                    if any(j in raw_first.lower() for j in junk_phrases):
                        continue

                    car_prices = []
                    non_price_parts = []
                    for ct in cell_texts:
                        p = parse_price_cell(ct)
                        if p is not None:
                            car_prices.append(p)
                        elif ct and len(ct) > 1:
                            non_price_parts.append(ct)

                    if not car_prices:
                        continue

                    list_price = max(car_prices)
                    campaign_price = min(car_prices) if len(car_prices) >= 2 and min(car_prices) < list_price else None

                    clean_model = model_name or " ".join(raw_first.split()[:2])
                    clean_model = re.sub(r"^(?:Yeni|Ford)\s+", "", clean_model, flags=re.IGNORECASE).strip()
                    clean_model = clean_model.replace("Sıfır Araç", "").replace("Türkiye", "").replace("*", "").strip()
                    if not clean_model:
                        clean_model = BRAND

                    full_raw_name = re.sub(r"\s+", " ", " ".join(non_price_parts)).strip() or raw_first
                    parsed = parse_trim_data(full_raw_name, clean_model)

                    engine = parsed["engine"]
                    if engine.lower() in ("benzin", "hibrit", "elektrikli", "standart motor", ""):
                        engine = "Elektrik Motor" if parsed["fuel"] == "Elektrik" else "Standart Motor"

                    dedup_key = (clean_model, parsed["trim_name"], full_raw_name, model_year)
                    if dedup_key in seen:
                        continue
                    seen.add(dedup_key)

                    item = {
                        "brand": BRAND,
                        "model": clean_model,
                        "type": "trim",
                        "model_year": model_year,
                        "raw_name": full_raw_name[:120],
                        "trim_name": parsed["trim_name"],
                        "engine": engine[:50],
                        "gear": parsed["gear"],
                        "fuel": parsed["fuel"],
                        "price": list_price,
                        "currency": "TRY",
                        "raw_price": f"{int(list_price):,}".replace(",", ".") + " TL",
                    }
                    if campaign_price:
                        item["campaign_price"] = campaign_price
                        item["raw_campaign_price"] = f"{int(campaign_price):,}".replace(",", ".") + " TL"

                    results.append(item)

            if results:
                print(f"[{BRAND}] Toplam {len(results)} benzersiz fiyat kaydı bulundu.")
                with open("data/ford_data.json", "w", encoding="utf-8") as f:
                    json.dump(results, f, ensure_ascii=False, indent=2)
                break

        except Exception as e:
            print(f"[{BRAND}] Deneme {attempt + 1} başarısız: {e}")
            time.sleep(5)
    else:
        print(f"[{BRAND}] 3 deneme de başarısız oldu!")


if __name__ == "__main__":
    scrape_ford()
