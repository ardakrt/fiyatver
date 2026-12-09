from datetime import datetime
import re
import sys

from scraper_core import atomic_write_json, fetcher_get_with_retry

PAGES = [
    {
        "url": "https://www.togg.com.tr/price-list",
        "model": "T10X",
        "layout": "v1",
    },
    {
        "url": "https://www.togg.com.tr/t10f-price-list",
        "model": "T10F",
        "layout": "v2",
    },
]


def parse_trim_info(raw_name):
    """Trim isminden RWD/4More, menzil ve versiyon bilgisi cikar."""
    trim = raw_name.strip()
    engine = "Elektrik"
    version_match = re.match(r"(V\d+)\s+(RWD|4More|AWD)", trim)
    if version_match:
        engine = f"{version_match.group(1)} {version_match.group(2)}"
    return trim, engine


def extract_pairs(page, model_name, col_selector, item_selector, default_year):
    results = []
    cols = page.css(col_selector)
    if len(cols) < 2:
        print(f"  [WARN] {model_name}: {col_selector} < 2")
        return results

    trims = cols[0].css(item_selector)
    prices = cols[1].css(item_selector)
    trim_names = [(t.text or "").strip() for t in trims]
    price_texts = [(p.text or "").strip() for p in prices]

    for tname, ptext in zip(trim_names, price_texts):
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
            continue
        if price_val < 250000:
            continue

        trim_label, engine = parse_trim_info(tname)
        results.append({
            "brand": "Togg",
            "model": model_name,
            "type": "trim",
            "model_year": default_year,
            "raw_name": tname[:100],
            "trim_name": trim_label,
            "engine": engine,
            "gear": "Otomatik",
            "fuel": "Elektrik",
            "price": price_val,
            "currency": "TRY",
            "raw_price": ptext,
        })
        print(f"  [{default_year}] {model_name} - {trim_label} ({engine}): {ptext}")

    return results


def scrape_togg():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    print("=== Togg Scraper Basliyor ===")
    default_year = str(datetime.now().year)
    all_results = []

    for page_info in PAGES:
        url = page_info["url"]
        model = page_info["model"]
        layout = page_info["layout"]

        print(f"\n  {model} sayfasi yukleniyor: {url}")
        try:
            page = fetcher_get_with_retry(url, timeout=25)
        except Exception as exc:
            print(f"  [WARN] {model} hatasi: {exc}")
            continue
        print(f"  Status: {page.status}, Body: {len(page.body)} bytes")
        if page.status != 200:
            continue

        if layout == "v1":
            rows = extract_pairs(page, model, "div.pl-content-col", "div.version-content", default_year)
        else:
            rows = extract_pairs(page, model, "div.list-section-table-column", "div.list-section-table-item", default_year)
        all_results.extend(rows)

    atomic_write_json("togg_data.json", all_results, "Togg")


if __name__ == "__main__":
    scrape_togg()
