import json
import re
import sys
from scrapling.fetchers import Fetcher

PAGES = [
    {
        "url": "https://www.togg.com.tr/price-list",
        "model": "T10X",
        "layout": "v1",  # pl-content-col / version-content
    },
    {
        "url": "https://www.togg.com.tr/t10f-price-list",
        "model": "T10F",
        "layout": "v2",  # list-section-table-column / list-section-table-item
    },
]


def parse_trim_info(raw_name):
    """Trim isminden RWD/4More, menzil ve versiyon bilgisi cikar."""
    # Ornekler:
    #   V1 RWD Standart Menzil
    #   V1 RWD Uzun Menzil
    #   V2 RWD Uzun Menzil
    #   V2 4More Obsidiyen
    #   V2 4More
    trim = raw_name.strip()
    engine = "Elektrik"  # Togg tamamen elektrikli

    # Versiyon + surush tipi
    version_match = re.match(r"(V\d+)\s+(RWD|4More|AWD)", trim)
    if version_match:
        engine = f"{version_match.group(1)} {version_match.group(2)}"

    return trim, engine


def extract_v1(page, model_name):
    """T10X sayfasi: pl-content-col > version-content yapisi."""
    results = []

    cols = page.css("div.pl-content-col")
    if len(cols) < 2:
        print(f"  [WARN] {model_name}: pl-content-col < 2")
        return results

    # Ilk col: trim isimleri, ikinci col: fiyatlar
    trim_col = cols[0]
    price_col = cols[1]

    trims = trim_col.css("div.version-content")
    prices = price_col.css("div.version-content")

    trim_names = [(t.text or "").strip() for t in trims]
    price_texts = [(p.text or "").strip() for p in prices]

    for i, (tname, ptext) in enumerate(zip(trim_names, price_texts)):
        if not tname or not ptext:
            continue
        if "₺" not in ptext and "TL" not in ptext:
            continue

        digits = re.sub(r"[^\d]", "", ptext)
        if len(digits) < 4:
            continue

        try:
            price_val = float(digits)
        except (ValueError, TypeError):
            continue

        if 3000 <= price_val < 250000:
            results.append({
                "brand": "Togg",
                "model": model_name,
                "type": "option",
                "name": tname[:90],
                "price": price_val,
                "currency": "TRY",
            })
            print(f"  [Opsiyon] {model_name} - {tname}: {ptext}")
            continue
        if price_val < 250000:
            continue

        trim_label, engine = parse_trim_info(tname)

        results.append({
            "brand": "Togg",
            "model": model_name,
            "type": "trim",
            "model_year": "2025",
            "raw_name": tname[:100],
            "trim_name": trim_label,
            "engine": engine,
            "gear": "Otomatik",
            "fuel": "Elektrik",
            "price": price_val,
            "currency": "TRY",
            "raw_price": ptext,
        })
        print(f"  {model_name} - {trim_label} ({engine}): {ptext}")

    return results


def extract_v2(page, model_name):
    """T10F sayfasi: list-section-table-column > list-section-table-item yapisi."""
    results = []

    cols = page.css("div.list-section-table-column")
    if len(cols) < 2:
        print(f"  [WARN] {model_name}: list-section-table-column < 2")
        return results

    # Ilk col: trim isimleri, ikinci col: fiyatlar
    trim_col = cols[0]
    price_col = cols[1]

    trims = trim_col.css("div.list-section-table-item")
    prices = price_col.css("div.list-section-table-item")

    trim_names = [(t.text or "").strip() for t in trims]
    price_texts = [(p.text or "").strip() for p in prices]

    for i, (tname, ptext) in enumerate(zip(trim_names, price_texts)):
        if not tname or not ptext:
            continue
        if "₺" not in ptext and "TL" not in ptext:
            continue

        digits = re.sub(r"[^\d]", "", ptext)
        if len(digits) < 4:
            continue

        try:
            price_val = float(digits)
        except (ValueError, TypeError):
            continue

        if 3000 <= price_val < 250000:
            results.append({
                "brand": "Togg",
                "model": model_name,
                "type": "option",
                "name": tname[:90],
                "price": price_val,
                "currency": "TRY",
            })
            print(f"  [Opsiyon] {model_name} - {tname}: {ptext}")
            continue
        if price_val < 250000:
            continue

        trim_label, engine = parse_trim_info(tname)

        results.append({
            "brand": "Togg",
            "model": model_name,
            "type": "trim",
            "model_year": "2025",
            "raw_name": tname[:100],
            "trim_name": trim_label,
            "engine": engine,
            "gear": "Otomatik",
            "fuel": "Elektrik",
            "price": price_val,
            "currency": "TRY",
            "raw_price": ptext,
        })
        print(f"  {model_name} - {trim_label} ({engine}): {ptext}")

    return results


def scrape_togg():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    print("=== Togg Scraper Basliyor ===")
    all_results = []

    for page_info in PAGES:
        url = page_info["url"]
        model = page_info["model"]
        layout = page_info["layout"]

        print(f"\n  {model} sayfasi yukleniyor: {url}")
        page = Fetcher.get(url, stealthy_headers=True, follow_redirects=True)
        print(f"  Status: {page.status}, Body: {len(page.body)} bytes")

        if page.status != 200:
            print(f"  [WARN] {model} sayfasi yuklenemedi!")
            continue

        if layout == "v1":
            results = extract_v1(page, model)
        else:
            results = extract_v2(page, model)

        all_results.extend(results)

    if all_results:
        print(f"\n[Togg] Toplam {len(all_results)} fiyat kaydi bulundu.")
        with open("data/togg_data.json", "w", encoding="utf-8") as f:
            json.dump(all_results, f, ensure_ascii=False, indent=2)
    else:
        print("[Togg] Hicbir fiyat kaydi bulunamadi!")


if __name__ == "__main__":
    scrape_togg()
