from datetime import datetime
import re
import sys

from scraper_core import atomic_write_json, fetcher_get_with_retry

BRAND = "DS Automobiles"
BASE_URL = "https://talep.dsautomobiles.com.tr"

# Model route -> display name (DS Turkey publishes DS 7 under ds4 route, and N°4 / N°8 under n4 / n8)
MODELS = {
    "ds7": "DS 7",
    "ds4": "DS 4",
    "ds9": "DS 9",
    "n4": "DS N°4",
    "n8": "DS N°8",
}


def detect_fuel(raw_name):
    """Yakit tipini model isminden tespit et."""
    lower = raw_name.lower()
    if "e-tense" in lower or "plug-in" in lower or "hybrid" in lower:
        return "Hybrid"
    if "elektrik" in lower or "long range" in lower or "fwd" in lower or "awd" in lower:
        if "hybrid" not in lower and "bluehdi" not in lower and "puretech" not in lower:
            return "Elektrik"
    if "bluehdi" in lower or "hdi" in lower:
        return "Dizel"
    if "puretech" in lower:
        return "Benzin"
    return "Benzin"


def detect_gear(raw_name):
    """Vites tipini tespit et."""
    lower = raw_name.lower()
    if "manuel" in lower:
        return "Manuel"
    return "Otomatik"


def extract_engine(raw_name, model_name):
    """Motor bilgisini model isminden cikar."""
    engine = raw_name
    for prefix in (model_name, "DS N°4", "DS N°8", "N°4", "N°8", "DS 7", "DS 4", "DS 9"):
        engine = re.sub(rf"^{re.escape(prefix)}\s*", "", engine, flags=re.IGNORECASE).strip()
    for trim in (
        "ÉTOILE", "Étoile", "ETOILE", "Etoile",
        "RIVOLI", "Rivoli",
        "PALLAS", "Pallas",
        "OPÉRA", "Opéra", "OPERA", "Opera",
        "PERFORMANCE LINE", "Performance Line",
        "BASTILLE", "Bastille",
        "LA PREMIÈRE", "La Première",
        "JULES VERNE", "Jules Verne",
    ):
        engine = re.sub(rf"\b{re.escape(trim)}\b", "", engine, flags=re.IGNORECASE).strip()
    engine = re.sub(r"\s+", " ", engine).strip()
    return engine if engine else "Standart Motor"


def extract_trim(raw_name, model_name):
    """Trim ismini model isminden cikar."""
    rest = raw_name
    for prefix in (model_name, "DS N°4", "DS N°8", "N°4", "N°8", "DS 7", "DS 4", "DS 9"):
        rest = re.sub(rf"^{re.escape(prefix)}\s*", "", rest, flags=re.IGNORECASE).strip()
    trims = (
        ("ÉTOILE", "Étoile"),
        ("ETOILE", "Étoile"),
        ("RIVOLI", "Rivoli"),
        ("PALLAS", "Pallas"),
        ("OPÉRA", "Opéra"),
        ("OPERA", "Opéra"),
        ("PERFORMANCE LINE", "Performance Line"),
        ("BASTILLE", "Bastille"),
        ("LA PREMIÈRE", "La Première"),
        ("JULES VERNE", "Jules Verne"),
    )
    up = rest.upper()
    for needle, label in trims:
        if needle in up:
            return label
    parts = rest.split()
    return parts[0] if parts else "Standart"


def parse_price(text):
    """Fiyat metninden numerik deger cikar. '₺4.089.850' -> 4089850.0 (leasing fiyatlarini reddet)."""
    if not text or text.strip() == "-":
        return None
    if "LEASING" in text.upper():
        return None
    if "₺" in text:
        text = text[text.index("₺"):]
    elif "TL" not in text.upper():
        return None
    clean = re.sub(r"[,.]00\D*$", "", text)
    digits = re.sub(r"[^\d]", "", clean)
    if len(digits) >= 6:
        try:
            val = float(digits)
            # Car list prices are well above 500k TL; monthly leasing is ~90k-200k TL
            if val >= 500_000:
                return val
        except ValueError:
            pass
    return None


def format_price(val):
    return f"{int(val):,}".replace(",", ".") + " TL"


def infer_ds_model(raw_name, fallback_display):
    rn = raw_name or ""
    m_num = re.search(r"\b(?:DS\s*)?N[°oº]?\s*(4|8)\b", rn, re.IGNORECASE)
    if m_num:
        return f"DS N°{m_num.group(1)}"
    m = re.search(r"\bDS\s*(3|4|7|9)\b", rn, re.IGNORECASE)
    if m:
        return f"DS {m.group(1)}"
    return fallback_display


def add_result(results, model_display, raw_name, year, price_val, fuel_label):
    resolved_model = infer_ds_model(raw_name, model_display)
    fl = fuel_label.upper()
    if "DİZEL" in fl or "DIZEL" in fl:
        fuel = "Dizel"
    elif "HİBRİT" in fl or "HIBRIT" in fl or "HYBRID" in fl:
        fuel = "Hybrid"
    elif "ELEKTRİK" in fl or "ELEKTRIK" in fl:
        fuel = "Elektrik"
    elif "BENZİN" in fl or "BENZIN" in fl:
        fuel = "Benzin"
    else:
        fuel = detect_fuel(raw_name)

    gear = detect_gear(raw_name)
    trim = extract_trim(raw_name, resolved_model)
    engine = extract_engine(raw_name, resolved_model)

    results.append({
        "brand": BRAND,
        "model": resolved_model,
        "type": "trim",
        "model_year": year,
        "raw_name": raw_name[:100],
        "trim_name": trim,
        "engine": engine[:50],
        "gear": gear,
        "fuel": fuel,
        "price": price_val,
        "currency": "TRY",
        "raw_price": format_price(price_val),
    })
    print(f"      [{year}] {resolved_model} {trim}: {format_price(price_val)} ({fuel})")


def scrape_ds_automobiles():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"=== {BRAND} Scraper Basliyor ===")
    default_year = str(datetime.now().year)
    results = []

    for route, model_display in MODELS.items():
        url = f"{BASE_URL}/fiyat-listesi-{route}.html"
        print(f"\n  [{model_display}] {url}")

        try:
            page = fetcher_get_with_retry(url, timeout=25)
            if page.status != 200:
                print(f"    Status: {page.status}, atlaniyor")
                continue

            html = page.body.decode("utf-8", errors="replace")
            grid_match = re.search(r'<ul class="price-grid[^"]*">(.*?)</ul>', html, re.DOTALL)
            if not grid_match:
                print("    price-grid bulunamadi!")
                continue

            grid = grid_match.group(1)

            year_columns = []
            header_match = re.findall(r'<li class="first">(.*?)</li>', grid, re.DOTALL)
            for h in header_match:
                strongs = [s.strip() for s in re.findall(r"<strong[^>]*>(.*?)</strong>", h, re.DOTALL) if s.strip()]
                for si, s in enumerate(strongs):
                    if "LEASING" in s.upper():
                        continue
                    year_match = re.search(r"(202[4-9])\s*İMAL YILI", s)
                    if year_match:
                        year_columns.append({"index": si, "year": year_match.group(1)})

            current_fuel = ""
            li_pattern = re.compile(r"<li\b([^>]*)>(.*?)</li>", re.DOTALL)
            for li_match in li_pattern.finditer(grid):
                li_attrs = li_match.group(1)
                li_body = li_match.group(2)

                if "short" in li_attrs:
                    strong_match = re.search(r"<strong[^>]*>(.*?)</strong>", li_body, re.DOTALL)
                    if strong_match:
                        current_fuel = strong_match.group(1).strip()
                    continue

                if "first" in li_attrs:
                    continue

                em_pairs = [
                    (attrs, re.sub(r"\s+", " ", body).strip())
                    for attrs, body in re.findall(r"<em([^>]*)>(.*?)</em>", li_body, re.DOTALL)
                ]
                if not em_pairs or not em_pairs[0][1]:
                    continue

                raw_name = em_pairs[0][1]
                if len(raw_name) < 3:
                    continue

                if year_columns:
                    matched_any = False
                    for yc in year_columns:
                        col_idx = yc["index"]
                        if col_idx < len(em_pairs):
                            attrs, em_text = em_pairs[col_idx]
                            if "LEASING" in attrs.upper():
                                continue
                            pval = parse_price(em_text)
                            if pval:
                                add_result(results, model_display, raw_name, yc["year"], pval, current_fuel)
                                matched_any = True
                    if not matched_any:
                        for attrs, em_text in em_pairs[1:]:
                            if "LEASING" in attrs.upper():
                                continue
                            pval = parse_price(em_text)
                            if pval:
                                add_result(results, model_display, raw_name, year_columns[0]["year"], pval, current_fuel)
                                break
                else:
                    for attrs, em_text in em_pairs[1:]:
                        if "LEASING" in attrs.upper():
                            continue
                        pval = parse_price(em_text)
                        if pval:
                            add_result(results, model_display, raw_name, default_year, pval, current_fuel)
                            break

        except Exception as exc:
            print(f"    [WARN] {route} hatasi: {exc}")

    seen = set()
    unique = []
    for r in results:
        key = (r["model"], r["raw_name"], r["model_year"], r["price"])
        if key not in seen:
            seen.add(key)
            unique.append(r)

    atomic_write_json("ds_automobiles_data.json", unique, BRAND)


if __name__ == "__main__":
    scrape_ds_automobiles()
