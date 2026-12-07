import json
import re
import sys
import time
from datetime import datetime
from scrapling.fetchers import StealthyFetcher
from utils import parse_trim_data

URL = "https://www.kia.com/tr/satis-merkezi/fiyat-listesi.html"
BRAND = "Kia"

KNOWN_KIA_MODELS = [
    ("NIRO EV", "Niro EV"),
    ("NIRO", "Niro"),
    ("PICANTO", "Picanto"),
    ("STONIC", "Stonic"),
    ("SELTOS", "Seltos"),
    ("SPORTAGE", "Sportage"),
    ("SORENTO", "Sorento"),
    ("XCEED", "XCeed"),
    ("CEED", "Ceed"),
    ("CERATO", "Cerato"),
    ("EV2", "EV2"),
    ("EV3", "EV3"),
    ("EV6", "EV6"),
    ("EV9", "EV9"),
]


def clean_kia_model(raw_text: str) -> str:
    txt = re.sub(r"\s+", " ", (raw_text or "")).strip()
    upper = txt.upper()
    for key, canonical in KNOWN_KIA_MODELS:
        if re.search(r"\b" + re.escape(key) + r"\b", upper):
            return canonical
    # Fallback: strip displacement suffixes like "1.0L" and trailing dashes
    cleaned = re.sub(r"\b\d+[.,]\d+\s*L\b", "", txt, flags=re.IGNORECASE)
    cleaned = re.sub(r"\b(?:Sıfır Araç|Türkiye|Kia|Yeni)\b", "", cleaned, flags=re.IGNORECASE)
    cleaned = cleaned.replace("*", "").strip(" -–—")
    return cleaned or "Kia"


def parse_price_cell(text: str):
    if not text:
        return None
    if "TL" not in text.upper() and "₺" not in text:
        return None
    clean_text = re.sub(r"[,.]00\D*$", "", text)
    digits = re.sub(r"[^\d]", "", clean_text)
    if len(digits) >= 6:
        val = float(digits)
        if val >= 500000:
            return val
    return None


def scrape_kia():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print("=== Kia Scraper Başlıyor ===")
    StealthyFetcher.adaptive = True
    default_year = str(datetime.now().year)

    max_retries = 3
    for attempt in range(max_retries):
        try:
            page = StealthyFetcher.fetch(URL, headless=True, timeout=60000)
            tables = page.css("table")
            results = []
            seen = set()

            for table in tables:
                table_text = " ".join(table.css("th::text, td::text").getall()).upper()
                model_year = default_year
                for y in ("2026", "2025", "2024"):
                    if y in table_text:
                        model_year = y
                        break

                rows = table.css("tr")
                for row in rows:
                    cells = row.xpath(".//td | .//th")
                    if len(cells) < 2:
                        continue

                    cell_texts = []
                    for c in cells:
                        t = " ".join(c.xpath(".//text()").getall()).strip()
                        t = re.sub(r"\s+", " ", t)
                        cell_texts.append(t)

                    raw_first = cell_texts[0]
                    if not raw_first or len(raw_first) < 3:
                        continue

                    junk_phrases = [
                        "specification", "kampanya tutarı", "fiyatları belirtilmiş",
                        "detaylı bilgi", "hakkında", "resmi", "ilgili", "satış", "fiyatlar",
                        "model adı", "anahtar teslim",
                    ]
                    if any(j in raw_first.lower() for j in junk_phrases):
                        continue

                    # Collect valid car prices (>= 500.000 TL) in row order.
                    # On Kia's table: first car price is Anahtar Teslim (list),
                    # middle cell may be discount amount (< 500.000 TL, skipped),
                    # last car price is Kampanyalı Anahtar Teslim!
                    car_prices = []
                    non_price_parts = []
                    for ct in cell_texts:
                        p = parse_price_cell(ct)
                        if p is not None:
                            car_prices.append(p)
                        elif ct and ct.lower() != "detay" and not re.match(r"^[\d.,*]+\s*(?:TL|₺)$", ct, re.I):
                            non_price_parts.append(ct)

                    if not car_prices:
                        continue

                    list_price = max(car_prices)
                    campaign_price = min(car_prices) if len(car_prices) >= 2 and min(car_prices) < list_price else None

                    full_raw_name = re.sub(r"\s+", " ", " ".join(non_price_parts)).strip() or raw_first
                    clean_model = clean_kia_model(raw_first)
                    parsed = parse_trim_data(full_raw_name, clean_model)

                    engine = parsed["engine"]
                    if engine.lower() in ("benzin", "hibrit", "elektrikli", "standart motor", ""):
                        engine = "Elektrik Motor" if parsed["fuel"] == "Elektrik" else "Standart Motor"

                    dedup_key = (clean_model, parsed["trim_name"], full_raw_name, model_year, list_price)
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
                with open("data/kia_data.json", "w", encoding="utf-8") as f:
                    json.dump(results, f, ensure_ascii=False, indent=2)
                break

        except Exception as e:
            print(f"[{BRAND}] Deneme {attempt + 1} başarısız: {e}")
            time.sleep(5)
    else:
        print(f"[{BRAND}] 3 deneme de başarısız oldu!")


if __name__ == "__main__":
    scrape_kia()
