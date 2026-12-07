import json
import re
import sys
from scrapling.fetchers import Fetcher

URL = "https://www.honda.com.tr/otomobil/otomobil-fiyat-listesi-2025"

# Model ID -> temiz model adi eslesmesi
MODEL_MAP = {
    "honda-jazz-hibrit": "Jazz",
    "honda-hr-v-hibrit": "HR-V",
    "honda-prelude-hibrit": "Prelude",
    "honda-cr-v-hibrit": "CR-V",
}


def scrape_honda():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    print("=== Honda Scraper Basliyor ===")
    results = []

    page = Fetcher.get(URL, stealthy_headers=True, follow_redirects=True, timeout=25)
    print(f"  Status: {page.status}, Body: {len(page.body)} bytes")

    if page.status != 200:
        print("[Honda] Sayfa yuklenemedi!")
        return

    # Her otomobil modeli icin li.table-price-list section'lari
    model_sections = page.css("li.table-price-list")
    print(f"  {len(model_sections)} model section bulundu")

    for section in model_sections:
        # Model ID'sini al (honda-jazz-hibrit, honda-hr-v-hibrit, ...)
        model_id = section.attrib.get("id", "")

        # Sadece otomobil modelleri (motosiklet atla)
        if model_id not in MODEL_MAP:
            continue

        model_name = MODEL_MAP[model_id]

        # Motor bilgisi (tpl__engine-name)
        engine_els = section.css("p.tpl__engine-name")
        engine_info = "Standart Motor"
        if engine_els:
            raw_engine = engine_els[0].text or ""
            engine_info = raw_engine.strip()

        # Parse engine -> motor hacmi, yakit, vites
        engine_str = engine_info  # ornek: "1.5L Hibrit Otomatik"
        fuel = "Benzin"
        gear = "Otomatik"
        motor = ""

        if "Hibrit" in engine_str:
            fuel = "Hybrid"
        elif "Elektrik" in engine_str or "EV" in engine_str:
            fuel = "Elektrik"
        elif "Dizel" in engine_str:
            fuel = "Dizel"

        if "manuel" in engine_str.lower() or "manual" in engine_str.lower():
            gear = "Manuel"

        # Motor hacmi: 1.5L, 2.0L vb.
        motor_match = re.search(r"(\d+\.\d+L)", engine_str)
        if motor_match:
            motor = motor_match.group(1)

        # Her trim (li.tpl__item) icin pack adi ve fiyat
        trim_items = section.css("li.tpl__item")

        for item in trim_items:
            # Pack (trim) adi
            pack_el = item.css("p.tpl__pack-name")
            pack_name = ""
            if pack_el:
                pack_name = (pack_el[0].text or "").strip()

            if not pack_name:
                pack_name = "Standart"

            # Fiyat (dtl__text icindeki span)
            price_el = item.css("div.dtl__text span")
            if not price_el:
                continue

            price_text = (price_el[0].text or "").strip()
            if not price_text:
                continue

            # TL icermeyen fiyatlari atla
            if "TL" not in price_text and "₺" not in price_text:
                continue

            # Fiyat temizleme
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
                "model_year": "2025",
                "raw_name": raw_name[:100],
                "trim_name": pack_name,
                "engine": engine_display,
                "gear": gear,
                "fuel": fuel,
                "price": price_val,
                "currency": "TRY",
                "raw_price": price_text.strip(),
            })
            print(f"  {model_name} - {pack_name} ({engine_display}): {price_text.strip()} [{fuel}/{gear}]")

    if results:
        print(f"\n[Honda] Toplam {len(results)} fiyat kaydi bulundu.")
        with open("data/honda_data.json", "w", encoding="utf-8") as f:
            json.dump(results, f, ensure_ascii=False, indent=2)
    else:
        print("[Honda] Hicbir fiyat kaydi bulunamadi!")


if __name__ == "__main__":
    scrape_honda()
