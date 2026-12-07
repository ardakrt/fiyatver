import json
import re
import sys
import requests
from bs4 import BeautifulSoup

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
}

URLS = {
    "2026": "https://www.borusanotomotiv.com/bmw/stage2/fiyat-listesi/static-fiyat-listesi-v2.aspx",
    "2025": "https://www.borusanotomotiv.com/bmw/stage2/fiyat-listesi/static-fiyat-listesi-v2-2025-my.aspx",
}


def extract_text(el):
    if el is None:
        return ""
    return el.get_text(separator=" ", strip=True)


def detect_fuel(fuel_text, model_name):
    ft = fuel_text.lower()
    if "elektrik" in ft or "electric" in ft:
        if "plug-in" in ft or "hibrit" in ft or "hybrid" in ft:
            return "Hybrid"
        return "Elektrik"
    if "plug-in" in ft or "phev" in ft or "mild hybrid" in ft or "hybrid" in ft or "hibrit" in ft:
        return "Hybrid"
    if "dizel" in ft or "diesel" in ft:
        return "Dizel"
    mn = model_name.lower()
    if mn.startswith("bmw i") or (mn.startswith("i") and any(c.isdigit() for c in mn)):
        return "Elektrik"
    return "Benzin"


def detect_gear(gear_text):
    gt = gear_text.lower().strip()
    if "manuel" in gt or "manual" in gt:
        return "Manuel"
    return "Otomatik"


def parse_price(price_text):
    if not price_text:
        return None
    digits = re.sub(r"[^\d]", "", price_text)
    if len(digits) >= 6:
        try:
            val = float(digits)
            if val > 100000:
                return val
        except ValueError:
            pass
    return None


def clean_series_name(raw_series):
    clean_model = raw_series.replace("\n", " ").strip()
    clean_model = re.sub(r"^Yeni\s+", "", clean_model, flags=re.IGNORECASE).strip()
    clean_model = re.sub(r"^BMW\s+", "", clean_model, flags=re.IGNORECASE).strip()
    clean_model = re.sub(r"^Yeni\s+", "", clean_model, flags=re.IGNORECASE).strip()
    return clean_model


def scrape_bmw_page(url, model_year):
    results = []
    resp = requests.get(url, headers=HEADERS, timeout=25, allow_redirects=True)
    resp.raise_for_status()
    soup = BeautifulSoup(resp.content, "html.parser")

    wraps = soup.select("section.model-detail-wrap")
    print(f"  {model_year} model yili: {len(wraps)} seri bulundu")

    for wrap in wraps:
        h2 = wrap.select_one("h2.model-detail-title") or wrap.select_one("h2")
        series_name = extract_text(h2)
        if not series_name:
            continue
        clean_model = clean_series_name(series_name)

        for item in wrap.select("div.package-item"):
            style = item.get("style", "")
            if "display:none" in style.replace(" ", "").lower():
                continue

            model_el = item.select_one(".package-model-name")
            variant_name = extract_text(model_el) or series_name

            # Collapse umbrella "i5" series into "i5 Sedan" / "i5 Touring" to prevent duplicate model rows
            effective_model = clean_model
            if effective_model.lower() == "i5":
                effective_model = "i5 Touring" if "touring" in variant_name.lower() else "i5 Sedan"

            trim_el = item.select_one(".package-name-highlight")
            trim_name = extract_text(trim_el).replace("\xa0", "").strip() if trim_el else "Standart"
            if not trim_name:
                trim_name = "Standart"

            price_el = item.select_one(".package-price")
            price_val = parse_price(extract_text(price_el))
            if not price_val:
                continue

            gear_text = ""
            fuel_text = ""
            volume_cc = ""
            power_kw = ""
            power_bg = ""

            for spec in item.select(".spec-item"):
                label = extract_text(spec.select_one(".spec-label")).lower()
                val = extract_text(spec.select_one(".spec-value"))
                if not val or val == "-":
                    continue
                if label == "şanzıman" or label == "sanziman":
                    gear_text = val
                elif label == "yakıt tipi" or label == "yakit tipi":
                    fuel_text = val
                elif "motor hacmi" in label:
                    volume_cc = val
                elif "motor gücü (kw)" in label or "motor gucu (kw)" in label:
                    power_kw = val
                elif "motor gücü (bg)" in label or "motor gucu (bg)" in label:
                    power_bg = val

            fuel = detect_fuel(fuel_text, variant_name)
            gear = detect_gear(gear_text)

            engine_parts = []
            if volume_cc:
                v_clean = volume_cc.strip()
                engine_parts.append(v_clean if "cc" in v_clean.lower() else f"{v_clean}cc")
            if power_kw:
                kw_clean = re.sub(r"\s*kw\b", "", power_kw.strip(), flags=re.IGNORECASE).strip()
                if kw_clean:
                    engine_parts.append(f"{kw_clean} kW")
            if power_bg:
                p_clean = re.sub(r"\s*bg\b", "", power_bg.strip(), flags=re.IGNORECASE).strip()
                if p_clean:
                    engine_parts.append(f"{p_clean} bg")

            engine = " ".join(engine_parts) if engine_parts else "Standart Motor"

            raw_parts = [variant_name]
            if trim_name and trim_name.lower() not in variant_name.lower():
                raw_parts.append(trim_name)
            if engine_parts:
                raw_parts.extend(engine_parts)
            raw_name = " ".join(raw_parts)

            price_formatted = f"{int(price_val):,}".replace(",", ".") + " TL"

            results.append({
                "brand": "BMW",
                "model": effective_model,
                "type": "trim",
                "model_year": model_year,
                "raw_name": raw_name[:120],
                "trim_name": trim_name,
                "engine": engine,
                "gear": gear,
                "fuel": fuel,
                "price": price_val,
                "currency": "TRY",
                "raw_price": price_formatted,
            })

            print(f"    {effective_model} | {variant_name} {trim_name} ({engine}): {price_formatted} ({fuel})")

    return results


def scrape_bmw():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print("=== BMW Scraper Basliyor ===")

    all_results = []
    for year, url in URLS.items():
        print(f"\n--- {year} Model Yili ---")
        try:
            year_results = scrape_bmw_page(url, year)
            print(f"  {year}: {len(year_results)} kayit")
            all_results.extend(year_results)
        except Exception as e:
            print(f"  [HATA] {year} cekilemedi: {e}")

    if all_results:
        seen = set()
        unique_results = []
        for item in all_results:
            key = (item["model"], item["raw_name"], item["model_year"], item["price"])
            if key not in seen:
                seen.add(key)
                unique_results.append(item)

        dups = len(all_results) - len(unique_results)
        if dups > 0:
            print(f"\n  {dups} duplikat kayit kaldirildi")

        with open("data/bmw_data.json", "w", encoding="utf-8") as f:
            json.dump(unique_results, f, ensure_ascii=False, indent=2)
        print(f"\n[BMW] Toplam {len(unique_results)} benzersiz fiyat kaydi bulundu.")
    else:
        print("[BMW] Hicbir fiyat kaydi bulunamadi!")


if __name__ == "__main__":
    scrape_bmw()
