import json
import re
import sys
import requests
from bs4 import BeautifulSoup
from utils import parse_trim_data

BRAND = "Chery"
URL = "https://chery.com.tr/sifir-arac-fiyatlari/"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
}


def parse_price(text):
    if not text:
        return None
    clean = re.sub(r"[,.]00\s*(?:TL|₺)?$", "", text.strip())
    digits = re.sub(r"[^\d]", "", clean)
    if len(digits) >= 6:
        try:
            val = float(digits)
            if 500000 <= val <= 50000000:
                return val
        except ValueError:
            pass
    return None


def detect_model_from_row(row_el):
    if not row_el:
        return "Chery SUV"
    candidates = []
    for img in row_el.select("img"):
        candidates.append(img.get("src") or "")
        candidates.append(img.get("data-src") or "")
        candidates.append(img.get("alt") or "")
    for h in row_el.select("h1, h2, h3, h4"):
        candidates.append(h.get_text(" ", strip=True))
    blob = " ".join(candidates).lower()

    if "tiggo8" in blob or "tiggo 8" in blob or "tiggo-8" in blob:
        return "TIGGO 8 PRO MAX" if "pro-max" in blob or "pro max" in blob else "TIGGO 8"
    if "tiggo7" in blob or "tiggo 7" in blob or "tiggo-7" in blob:
        return "TIGGO 7 PRO MAX" if "pro-max" in blob or "pro max" in blob else "TIGGO 7"
    if "tiggo4" in blob or "tiggo 4" in blob or "tiggo-4" in blob:
        return "TIGGO 4"
    if "omoda5" in blob or "omoda 5" in blob or "omoda-5" in blob:
        return "OMODA 5"
    if "arrizo" in blob:
        return "ARRIZO 8"
    return "Chery SUV"


def scrape_chery():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"=== {BRAND} Scraper Basliyor ===")
    results = []

    try:
        resp = requests.get(URL, headers=HEADERS, timeout=25)
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "lxml")

        tables = soup.select("div.dvmd_tm_table")
        print(f"  {len(tables)} Divi fiyat tablosu bulundu")

        for table in tables:
            row_container = table.find_parent(class_="et_pb_row")
            model_name = detect_model_from_row(row_container)

            for tr in table.select("div.dvmd_tm_trow"):
                cells = [c.get_text(" ", strip=True) for c in tr.select("div.dvmd_tm_tcell")]
                if len(cells) < 3:
                    continue
                if any(h in cells[0].lower() for h in ("model yılı", "versiyon")):
                    continue

                # Columns: [Model Yılı, Versiyon, Liste Fiyatı, Kampanyalı Fiyat?]
                year_match = re.search(r"(202[4-9])", cells[0])
                model_year = year_match.group(1) if year_match else "2026"
                version_text = cells[1].strip()
                list_price = parse_price(cells[2])
                campaign_price = parse_price(cells[3]) if len(cells) > 3 else None

                if not list_price and campaign_price:
                    list_price = campaign_price
                    campaign_price = None
                if not list_price or not version_text:
                    continue
                if campaign_price and campaign_price >= list_price:
                    campaign_price = None

                parsed = parse_trim_data(version_text, model_name)
                # Keep drivetrain (4x2 / 4x4) in trim_name for clarity
                drive_match = re.search(r"\b(4x2|4x4)\b", version_text, re.IGNORECASE)
                trim_name = parsed["trim_name"]
                if drive_match and drive_match.group(1).lower() not in trim_name.lower():
                    trim_name = f"{trim_name} {drive_match.group(1).lower()}"

                item = {
                    "brand": BRAND,
                    "model": model_name,
                    "type": "trim",
                    "model_year": model_year,
                    "raw_name": f"{model_name} {version_text}"[:120],
                    "trim_name": trim_name,
                    "engine": parsed["engine"],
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
                print(f"    {model_name} | {trim_name}: {item['raw_price']}")

        if results:
            with open("data/chery_data.json", "w", encoding="utf-8") as f:
                json.dump(results, f, ensure_ascii=False, indent=2)
            print(f"\n[{BRAND}] Toplam {len(results)} fiyat kaydi bulundu.")
        else:
            print(f"[{BRAND}] Hicbir fiyat kaydi bulunamadi!")

    except Exception as e:
        print(f"  [HATA] {e}")


if __name__ == "__main__":
    scrape_chery()
