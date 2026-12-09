from datetime import datetime
import re
import sys

from scraper_core import atomic_write_json, fetcher_get_with_retry

# Model ID -> temiz model adi eslesmesi
MODEL_MAP = {
    "honda-jazz-hibrit": "Jazz",
    "honda-hr-v-hibrit": "HR-V",
    "honda-prelude-hibrit": "Prelude",
    "honda-cr-v-hibrit": "CR-V",
    "honda-civic-sedan": "Civic",
    "honda-civic-type-r": "Civic Type R",
    "honda-zr-v-hibrit": "ZR-V",
    "honda-city": "City",
    "honda-eny1": "e:Ny1",
}


def resolve_model_name(model_id: str, section) -> str | None:
    if model_id in MODEL_MAP:
        return MODEL_MAP[model_id]
    # Skip non-car or motorcycle sections
    if not model_id.startswith("honda-"):
        return None
    low = model_id.lower()
    if any(k in low for k in ("motosiklet", "scooter", "crf", "pcx", "forza", "cb", "cbr", "dio", "activa", "africa", "goldwing")):
        return None
    title_el = section.css("h2, h3, .tpl__model-name, .md-title")
    if title_el:
        txt = (title_el[0].text or "").strip()
        txt = re.sub(r"^Honda\s+", "", txt, flags=re.IGNORECASE).strip()
        txt = re.sub(r"\s+e:HEV$|\s+Hibrit$", "", txt, flags=re.IGNORECASE).strip()
        if txt:
            return txt
    return None


def scrape_honda():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    print("=== Honda Scraper Basliyor ===")
    current_year = datetime.now().year
    candidate_urls = [
        (str(current_year), f"https://www.honda.com.tr/otomobil/otomobil-fiyat-listesi-{current_year}"),
        (str(current_year), "https://www.honda.com.tr/otomobil/otomobil-fiyat-listesi"),
        (str(current_year - 1), f"https://www.honda.com.tr/otomobil/otomobil-fiyat-listesi-{current_year - 1}"),
    ]

    page = None
    active_year = str(current_year)
    for yr, url in candidate_urls:
        try:
            candidate = fetcher_get_with_retry(url, timeout=25)
            if candidate.status == 200 and candidate.css("li.table-price-list"):
                page = candidate
                active_year = yr
                print(f"  Aktif URL: {url} (Status: {candidate.status}, Body: {len(candidate.body)} bytes)")
                break
        except Exception as exc:
            print(f"  [WARN] {url} denemesi basarisiz: {exc}")

    if page is None:
        atomic_write_json("honda_data.json", [], "Honda")
        return

    body_text = page.body.decode("utf-8", errors="replace")
    ym = re.search(r"otomobil-fiyat-listesi-(202\d)", body_text)
    if ym:
        active_year = ym.group(1)

    results = []
    model_sections = page.css("li.table-price-list")
    print(f"  {len(model_sections)} model section bulundu (yil={active_year})")

    for section in model_sections:
        model_id = section.attrib.get("id", "")
        model_name = resolve_model_name(model_id, section)
        if not model_name:
            continue

        engine_els = section.css("p.tpl__engine-name")
        engine_info = (engine_els[0].text or "").strip() if engine_els else "Standart Motor"

        fuel = "Benzin"
        gear = "Otomatik"
        motor = ""

        if "Hibrit" in engine_info or "e:HEV" in engine_info:
            fuel = "Hybrid"
        elif "Elektrik" in engine_info or "EV" in engine_info:
            fuel = "Elektrik"
        elif "Dizel" in engine_info:
            fuel = "Dizel"

        if "manuel" in engine_info.lower() or "manual" in engine_info.lower():
            gear = "Manuel"

        motor_match = re.search(r"(\d+\.\d+L)", engine_info)
        if motor_match:
            motor = motor_match.group(1)

        for item in section.css("li.tpl__item"):
            pack_el = item.css("p.tpl__pack-name")
            pack_name = (pack_el[0].text or "").strip() if pack_el else ""
            if not pack_name:
                pack_name = "Standart"

            price_el = item.css("div.dtl__text span")
            if not price_el:
                continue

            price_text = (price_el[0].text or "").strip()
            if not price_text or ("TL" not in price_text and "₺" not in price_text):
                continue

            clean_price = re.sub(r"[,.]00\D*$", "", price_text)
            digits = re.sub(r"[^\d]", "", clean_price)
            if len(digits) < 6:
                continue

            try:
                price_val = float(digits)
                if price_val < 100000:
                    continue
            except (ValueError, TypeError):
                continue

            raw_name = f"{pack_name} {engine_info}".strip()
            engine_display = motor if motor else "Standart Motor"

            results.append({
                "brand": "Honda",
                "model": model_name,
                "type": "trim",
                "model_year": active_year,
                "raw_name": raw_name[:100],
                "trim_name": pack_name,
                "engine": engine_display,
                "gear": gear,
                "fuel": fuel,
                "price": price_val,
                "currency": "TRY",
                "raw_price": price_text,
            })
            print(f"  [{active_year}] {model_name} - {pack_name} ({engine_display}): {price_text} [{fuel}/{gear}]")

    atomic_write_json("honda_data.json", results, "Honda")


if __name__ == "__main__":
    scrape_honda()
