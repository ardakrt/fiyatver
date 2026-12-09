from concurrent.futures import ThreadPoolExecutor, as_completed
import re
import sys
import time

from scraper_core import atomic_write_json, fetcher_get_with_retry

BASE_URL = "https://fiyat.mercedes-benz.com.tr"

# Model code -> clean model name mapping (includes 2025/2026 FL & chassis codes)
MODEL_MAP = {
    "a-serisi-hatchback": "A-Serisi",
    "cla": "CLA",
    "cla-fl": "CLA",
    "cla-sb": "CLA Shooting Brake",
    "cla-shooting-brake-fl": "CLA Shooting Brake",
    "c-serisi-sedan": "C-Serisi",
    "c-serisi-all-terrain": "C-Serisi All-Terrain",
    "c-w520": "C-Serisi EQ",
    "cle-coupe": "CLE Coupe",
    "cle-cabriolet": "CLE Cabriolet",
    "e-serisi": "E-Serisi",
    "yeni-s-serisi": "S-Serisi",
    "s-serisi-fl": "S-Serisi",
    "eqa-fl": "EQA",
    "eqe": "EQE",
    "eqs": "EQS",
    "eqs-fl": "EQS",
    "gla-fl": "GLA",
    "h244": "GLA",
    "glb-fl": "GLB",
    "x244": "GLB",
    "glc": "GLC",
    "glc-coupe": "GLC Coupe",
    "glc-x540": "GLC EQ",
    "gle": "GLE",
    "gle-coupe": "GLE Coupe",
    "gls": "GLS",
    "g-serisi": "G-Serisi",
    "amg-gt-4-kapi-coupe": "AMG GT 4-Kapı Coupe",
    "amg-gt-4-kapi": "AMG GT 4-Kapı Coupe",
    "amg-gt": "AMG GT",
    "amg-sl": "AMG SL",
    "mercedes-maybach-s-serisi": "Maybach S-Serisi",
    "mercedes-maybach-s-fl": "Maybach S-Serisi",
    "mercedes-maybach-gls": "Maybach GLS",
    "maybach-sl": "Maybach SL",
}


def map_fuel(fuel_text):
    """Yakıt tipi eşleştirmesi."""
    f = (fuel_text or "").replace("İ", "i").replace("I", "ı").strip().lower()
    if "dizel" in f:
        return "Dizel"
    if ("elektrik" in f and "benzin" in f) or "hibrit" in f or "hybrid" in f:
        return "Hybrid"
    if "elektrik" in f:
        return "Elektrik"
    return "Benzin"


def map_gear(gear_text):
    """Vites tipi eşleştirmesi."""
    g = (gear_text or "").strip().lower()
    if "manuel" in g:
        return "Manuel"
    return "Otomatik"


def get_model_links():
    """Ana sayfadan tüm model linklerini topla (Angular SSR fallback için 3 deneme)."""
    for attempt in range(3):
        page = fetcher_get_with_retry(f"{BASE_URL}/model", timeout=25)
        html = page.body.decode("utf-8", errors="replace")

        links = re.findall(r'href=["\'](/model/([^/"\']+)/fiyat/(\d{4}))["\']', html)
        seen = set()
        unique = []
        for full_path, code, year in links:
            key = f"{code}/{year}"
            if key not in seen:
                seen.add(key)
                unique.append((full_path, code, year))
        if unique:
            return unique
        time.sleep(1.5 * (attempt + 1))
    return []


def scrape_model_page(path, code, year):
    """Tek bir model sayfasından trim bilgilerini çıkar."""
    url = BASE_URL + path
    page = fetcher_get_with_retry(url, timeout=25)

    if page.status != 200:
        print(f"  [WARN] {code} ({year}): status {page.status}")
        return []

    model_name = MODEL_MAP.get(code, code.replace("-", " ").title())
    results = []

    cards = page.css("div.card.mb-3")

    for card in cards:
        name_els = card.css("div.acc-headers span")
        if not name_els:
            continue
        trim_name = (name_els[0].text or "").strip()
        if not trim_name:
            continue

        package = ""
        hodo_els = card.css("div.acc-headers.hodo span")
        if hodo_els:
            pkg_raw = (hodo_els[0].text or "").replace("\xa0", " ").strip()
            if pkg_raw and pkg_raw not in ("-", "–", "—"):
                package = pkg_raw

        price_text = ""
        price_els = card.css("span.f-18, span.txt-demi.f-18")
        for pe in price_els:
            t = (pe.text or "").strip()
            if "TL" in t and any(c.isdigit() for c in t):
                price_text = t
                break

        if not price_text:
            continue

        digits = re.sub(r"[^\d]", "", price_text)
        if len(digits) < 6:
            continue
        try:
            price_val = float(digits)
            if price_val < 100000:
                continue
        except (ValueError, TypeError):
            continue

        detail_els = card.css("span.f-14-set")
        fuel_text = ""
        engine_text = ""
        power_text = ""
        gear_text = ""
        if len(detail_els) >= 4:
            fuel_text = (detail_els[0].text or "").strip()
            engine_text = (detail_els[1].text or "").strip()
            power_text = (detail_els[2].text or "").strip()
            gear_text = (detail_els[3].text or "").strip()

        fuel = map_fuel(fuel_text)
        gear = map_gear(gear_text)

        full_trim = f"{trim_name} {package}".strip() if package else trim_name

        engine_parts = []
        if engine_text and not re.match(r"^[-\u2013\u2014]+\s*(cm[³3]?)?$", engine_text, re.IGNORECASE):
            engine_parts.append(engine_text)
        if power_text and power_text not in ("-", "–", "—"):
            engine_parts.append(power_text)
        engine_display = " ".join(engine_parts) if engine_parts else ("Elektrik Motor" if fuel == "Elektrik" else "Standart Motor")

        raw_name = f"{full_trim} {gear_text}".strip() if gear_text and gear_text != "-" else full_trim

        results.append({
            "brand": "Mercedes-Benz",
            "model": model_name,
            "type": "trim",
            "model_year": year,
            "raw_name": raw_name[:100],
            "trim_name": full_trim,
            "engine": engine_display[:50],
            "gear": gear,
            "fuel": fuel,
            "price": price_val,
            "currency": "TRY",
            "raw_price": price_text,
        })

    return results


def scrape_mercedes_benz():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    print("=== Mercedes-Benz Scraper Başlıyor (Paralel) ===")

    model_links = get_model_links()
    print(f"  {len(model_links)} model/yıl sayfası bulundu")

    all_results = []
    seen = set()

    if model_links:
        with ThreadPoolExecutor(max_workers=6) as pool:
            futs = {
                pool.submit(scrape_model_page, path, code, year): (code, year)
                for path, code, year in model_links
            }
            for fut in as_completed(futs):
                code, year = futs[fut]
                try:
                    rows = fut.result()
                    added = 0
                    for r in rows:
                        key = (r["model"], r["trim_name"], r["model_year"], r["price"])
                        if key in seen:
                            continue
                        seen.add(key)
                        all_results.append(r)
                        added += 1
                    print(f"  [{MODEL_MAP.get(code, code)}] ({year}): {added} kayıt")
                except Exception as exc:
                    print(f"  [WARN] {code} ({year}): {exc}")

    atomic_write_json("mercedes_benz_data.json", all_results, "Mercedes-Benz")


if __name__ == "__main__":
    scrape_mercedes_benz()
