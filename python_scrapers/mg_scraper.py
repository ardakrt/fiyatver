from datetime import datetime
import re
import sys

from scraper_core import atomic_write_json, fetcher_get_with_retry


def _parse_mg_price(text: str):
    if not text or "Detay" in text:
        return None
    if not re.search(r"[\d.].*[₺TL]", text):
        return None
    clean_price = re.sub(r"[,.]00\D*$", "", text)
    digits = re.sub(r"[^\d]", "", clean_price)
    if len(digits) < 6:
        return None
    val = float(digits)
    return val if val >= 100000 else None


def scrape_mg():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print("=== MG Scraper Basliyor ===")

    url = "https://www.mg-turkey.com/tr/fiyat-listesi.html"
    page = fetcher_get_with_retry(url, timeout=25)
    print(f"  Status: {page.status}, Body: {len(page.body)} chars")

    body_text = page.body.decode("utf-8", errors="replace")
    default_year = str(datetime.now().year)
    results = []

    data_blocks = re.findall(r"var\s+data(\d+)\s*=\s*(\[.*?\])\s*\n", body_text, re.DOTALL)
    print(f"  {len(data_blocks)} data blok bulundu")

    for _block_idx, (_idx, raw_js) in enumerate(data_blocks):
        obj_blocks = re.findall(r"\{(.*?)\}", raw_js, re.DOTALL)

        for obj_block in obj_blocks:
            def get_field(key):
                m = re.search(rf"'{key}'\s*:\s*'(.*?)'(?:\s*,|\s*$)", obj_block, re.DOTALL)
                return m.group(1).strip() if m else ""

            t1 = get_field("t1")
            t2 = get_field("t2")
            t5 = get_field("t5")
            t6 = get_field("t6")
            t7 = get_field("t7")

            model_name = re.sub(r"<[^>]+>", "", t1).strip()
            motor_type = re.sub(r"<[^>]+>", "", t2).strip()
            t5_text = re.sub(r"<[^>]+>", "", t5).strip()
            t6_text = re.sub(r"<[^>]+>", "", t6).strip()

            if not model_name:
                continue

            list_val = _parse_mg_price(t5_text)
            camp_val = _parse_mg_price(t6_text)

            if not list_val and camp_val:
                list_val = camp_val
                camp_val = None
            if not list_val:
                continue
            if camp_val and camp_val >= list_val:
                camp_val = None

            raw_price = t5_text if _parse_mg_price(t5_text) else t6_text

            model_year = default_year
            detail_text = t6 + " " + t7
            year_match = re.search(r"Model\s*Y[ıi]l[ıi].*?(\d{4})", detail_text, re.IGNORECASE)
            if year_match:
                model_year = year_match.group(1)

            fuel = "Benzin"
            if re.search(r"hibrit|hybrid", motor_type, re.IGNORECASE):
                fuel = "Hybrid"
            elif re.search(r"elektrik|ev\b", motor_type, re.IGNORECASE):
                fuel = "Elektrik"
            elif re.search(r"dizel|diesel", motor_type, re.IGNORECASE):
                fuel = "Dizel"

            clean_model_name = model_name
            if clean_model_name.upper().startswith("MG "):
                clean_model_name = clean_model_name[3:].strip()

            parts = clean_model_name.split()
            mg_model = parts[0] if parts else "MG"
            trim_part = " ".join(parts[1:]) if len(parts) > 1 else ""
            trim_part = re.sub(r"Hybrid\+?|Benzin|Dizel|Elektrik", "", trim_part, flags=re.IGNORECASE).strip()

            engine = ""
            engine_match = re.search(r"Motor\s*G[üu]c[üu].*?(\d+\s*PS)", detail_text, re.IGNORECASE)
            if not engine_match:
                engine_match = re.search(r"Maksimum\s*G[üu]c.*?(\d+\s*PS)", detail_text, re.IGNORECASE)
            if engine_match:
                engine = engine_match.group(1)

            if not trim_part:
                trim_part = "Standart"
            if not engine:
                engine = trim_part if trim_part != "Standart" else "Standart Motor"

            gear = "Otomatik"
            print(f"  [{mg_model}] [{model_year}] {trim_part}: {raw_price} (camp={camp_val}) ({fuel}, {gear})")

            item = {
                "brand": "MG",
                "model": mg_model,
                "type": "trim",
                "model_year": model_year,
                "raw_name": model_name[:100],
                "trim_name": trim_part.title() if trim_part.upper() not in ["GT"] else trim_part,
                "engine": engine,
                "gear": gear,
                "fuel": fuel,
                "price": list_val,
                "currency": "TRY",
                "raw_price": raw_price,
            }
            if camp_val:
                item["campaign_price"] = camp_val
                item["raw_campaign_price"] = t6_text
            results.append(item)

    atomic_write_json("mg_data.json", results, "MG")


if __name__ == "__main__":
    scrape_mg()
