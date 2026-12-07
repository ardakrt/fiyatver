import json
import re
import sys
from datetime import datetime
from scrapling.fetchers import Fetcher
from utils import tr_lower, tr_upper

URL = "https://arjfiyat.tofas.com.tr/pricelists?brand=jeep"
BRAND = "Jeep"


def extract_text(element):
    texts = element.xpath(".//text()").getall()
    return " ".join(t.strip() for t in texts if t.strip())


def normalize_fuel(fuel_raw):
    f = tr_lower(fuel_raw).strip()
    if "elektrik" in f or "electric" in f:
        return "Elektrik"
    if "hibrit" in f or "hybrid" in f:
        return "Hybrid"
    if "dizel" in f or "diesel" in f:
        return "Dizel"
    return "Benzin"


def normalize_gear(gear_raw, fuel):
    if fuel == "Elektrik":
        return "Otomatik"
    g = tr_lower(gear_raw).strip()
    if "otomatik" in g or "dct" in g or "dsg" in g or "cvt" in g or "kavramalı" in g or "auto" in g:
        return "Otomatik"
    if g == "" and fuel == "Hybrid":
        return "Otomatik"
    return "Manuel"


def turkish_title(text):
    words = text.split()
    result = []
    for w in words:
        upper_w = tr_upper(w)
        if upper_w == "4XE":
            result.append("4xe")
        elif upper_w == "E-HYBRID":
            result.append("E-Hybrid")
        elif upper_w in ("ELEKTRİKLİ", "ELEKTRIKLI"):
            result.append("Elektrikli")
        elif len(w) <= 3 and upper_w == w:
            result.append(w)
        else:
            result.append(tr_upper(w[0]) + tr_lower(w[1:]) if len(w) > 1 else tr_upper(w))
    return " ".join(result)


MODEL_MAP = {
    "AVENGER E-HYBRID": "Avenger E-Hybrid",
    "AVENGER 4XE": "Avenger 4xe",
    "AVENGER ELEKTRIKLI": "Avenger Elektrikli",
    "AVENGER ELEKTRİKLİ": "Avenger Elektrikli",
    "COMPASS E-HYBRID": "Compass E-Hybrid",
    "COMPASS": "Compass",
    "RENEGADE": "Renegade",
    "WRANGLER": "Wrangler",
    "GRAND CHEROKEE": "Grand Cherokee",
}


def get_model_from_table(table):
    preceding_h1s = table.xpath("preceding::h1")
    if preceding_h1s:
        for h1 in reversed(preceding_h1s):
            txt = extract_text(h1).strip()
            if tr_lower(txt) != "model" and len(txt) > 2:
                clean = txt
                clean = re.sub(r"^(?:YENİ|YENI)\s+", "", clean, flags=re.IGNORECASE).strip()
                clean = re.sub(r"^JEEP\s+", "", clean, flags=re.IGNORECASE).strip()
                clean = re.sub(r"%100\s*", "", clean).strip()
                clean = re.sub(r"\s+", " ", clean).strip()

                key = tr_upper(clean).replace("İ", "I")
                if key in MODEL_MAP:
                    return MODEL_MAP[key]
                key_tr = tr_upper(clean)
                if key_tr in MODEL_MAP:
                    return MODEL_MAP[key_tr]
                return turkish_title(clean)
    return BRAND


def parse_tl_price(text):
    if not text or "TL" not in text.upper():
        return None
    clean_price = re.sub(r"[,.]00\D*$", "", text)
    digits = re.sub(r"[^\d]", "", clean_price)
    if digits and int(digits) >= 100000:
        return float(digits)
    return None


def scrape_jeep():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"=== {BRAND} Scraper Başlıyor ===")
    results = []
    seen = set()
    default_year = str(datetime.now().year)

    try:
        page = Fetcher.get(URL, stealthy_headers=True, follow_redirects=True, verify=True, timeout=25)
        print(f"  Status: {page.status}, Body: {len(page.body)} bytes")

        tables = page.css("table")
        print(f"  {len(tables)} tablo bulundu")

        for table in tables:
            headers = table.css("th")
            header_texts = [extract_text(h).strip() for h in headers]

            if len(header_texts) < 6 or "Model" not in header_texts[0]:
                continue

            current_model = get_model_from_table(table)

            for row in table.css("tr"):
                cells = row.css("td")
                if len(cells) < 6:
                    continue

                raw_model_name = extract_text(cells[0])
                donanim = extract_text(cells[2])
                sanziman = extract_text(cells[3])
                yakit = extract_text(cells[4])
                list_price_val = parse_tl_price(extract_text(cells[5]))
                campaign_price_val = parse_tl_price(extract_text(cells[6])) if len(cells) >= 7 else None

                if not list_price_val and campaign_price_val:
                    list_price_val = campaign_price_val
                    campaign_price_val = None
                if not list_price_val:
                    continue
                if campaign_price_val and campaign_price_val >= list_price_val:
                    campaign_price_val = None

                fuel = normalize_fuel(yakit)
                gear = normalize_gear(sanziman, fuel)
                trim_name = donanim.strip() if donanim.strip() else "Standart"
                raw_name = raw_model_name.strip()

                engine_text = raw_name
                for remove_word in [
                    current_model, BRAND, "JEEP", "YENİ", "YENI",
                    "%100", "ELEKTRİKLİ", "ELEKTRIKLI", "ELEKTRİK", "ELEKTRIK",
                ]:
                    engine_text = re.sub(
                        r"\b" + re.escape(remove_word) + r"\b",
                        "",
                        engine_text,
                        flags=re.IGNORECASE,
                    ).strip()
                if trim_name and trim_name != "Standart":
                    engine_text = re.sub(
                        r"\b" + re.escape(trim_name) + r"\b",
                        "",
                        engine_text,
                        flags=re.IGNORECASE,
                    ).strip()
                engine_text = re.sub(r"\s+", " ", engine_text).strip(" -/().,")
                if not engine_text:
                    engine_text = "Elektrik Motor" if fuel == "Elektrik" else "Standart Motor"

                dedup_key = (current_model, trim_name, raw_name, list_price_val)
                if dedup_key in seen:
                    continue
                seen.add(dedup_key)

                price_formatted = f"{int(list_price_val):,}".replace(",", ".") + " TL"
                item = {
                    "brand": BRAND,
                    "model": current_model,
                    "type": "trim",
                    "model_year": default_year,
                    "raw_name": raw_name[:100],
                    "trim_name": turkish_title(trim_name) if trim_name.upper() == trim_name else trim_name,
                    "engine": engine_text[:50],
                    "gear": gear,
                    "fuel": fuel,
                    "price": list_price_val,
                    "currency": "TRY",
                    "raw_price": price_formatted,
                }
                if campaign_price_val:
                    item["campaign_price"] = campaign_price_val
                    item["raw_campaign_price"] = f"{int(campaign_price_val):,}".replace(",", ".") + " TL"

                results.append(item)
                print(f"    [{current_model}] {raw_name}: {price_formatted} ({fuel}, {gear})")

        if results:
            print(f"\n[{BRAND}] Toplam {len(results)} benzersiz fiyat kaydı bulundu.")
            with open("data/jeep_data.json", "w", encoding="utf-8") as f:
                json.dump(results, f, ensure_ascii=False, indent=2)
        else:
            print(f"[{BRAND}] Hiçbir fiyat kaydı bulunamadı!")

    except Exception as e:
        print(f"[{BRAND}] Genel hata: {e}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    scrape_jeep()
