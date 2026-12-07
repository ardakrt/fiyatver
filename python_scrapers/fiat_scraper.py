import json
import re
import sys
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright

BRAND = "Fiat"
URLS = [
    ("https://talep.fiat.com.tr/fiyat-listesi/Binek-Ara%C3%A7-Fiyat-Listesi", "Binek"),
    ("https://talep.fiat.com.tr/fiyat-listesi/Ticari-Ara%C3%A7-Fiyat-Listesi", "Ticari"),
]


def parse_price(text, min_val=200000):
    if not text:
        return None
    m = re.search(r"(\d{1,2}(?:\.\d{3}){2}|\d{2,3}\.\d{3}|\d\.\d{3})", text)
    if not m:
        return None
    digits = m.group(1).replace(".", "")
    try:
        val = float(digits)
        return val if val >= min_val else None
    except ValueError:
        return None


def format_price(val):
    return f"{int(val):,}".replace(",", ".") + " TL"


def detect_fuel(text, model_name=""):
    t = f"{text or ''} {model_name or ''}".lower()
    if "hibrit" in t or "hybrid" in t or "mhev" in t or "phev" in t:
        return "Hybrid"
    if "elektrik" in t or "electric" in t or "500e" in t or "topolino" in t:
        return "Elektrik"
    if "dizel" in t or "diesel" in t or "multijet" in t:
        return "Dizel"
    return "Benzin"


def detect_gear(text, fuel):
    t = (text or "").replace("İ", "i").replace("I", "ı").lower()
    if re.search(r"\b(?:otomatik|dct|edct|e-dct|at|cvt|auto|amt)\b", t):
        return "Otomatik"
    if re.search(r"\b(?:manuel|manual|mt)\b", t):
        return "Manuel"
    if fuel in ("Elektrik", "Hybrid"):
        return "Otomatik"
    return "Manuel"


def scrape_fiat():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"=== {BRAND} Scraper Basliyor (talep.fiat.com.tr) ===")
    results = []

    try:
        soups = []
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(
                user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                locale="tr-TR",
            )
            page = ctx.new_page()
            for target_url, v_cat in URLS:
                try:
                    page.goto(target_url, wait_until="networkidle", timeout=45000)
                    page.wait_for_timeout(2200)
                    soups.append((BeautifulSoup(page.content(), "lxml"), v_cat))
                except Exception as url_err:
                    print(f"  [WARN] {v_cat} sayfasi acilamadi: {url_err}")
            browser.close()

        for soup, vehicle_category in soups:
            panels = soup.select("mat-expansion-panel")
            print(f"  [{vehicle_category}] {len(panels)} model paneli bulundu")

            for panel in panels:
                header = panel.select_one("mat-panel-title")
                if not header:
                    continue
                header_parts = [s.strip() for s in header.stripped_strings if s.strip()]
                if not header_parts:
                    continue

                model_name = header_parts[0]
                year_match = re.search(r"(202[4-9])", " ".join(header_parts))
                model_year = year_match.group(1) if year_match else "2026"

                for table in panel.select("table"):
                    th_texts = [th.get_text(" ", strip=True).lower() for th in table.select("th")]
                    if not th_texts:
                        continue

                    if "opsiyon" in th_texts[0]:
                        for tr in table.select("tbody tr"):
                            tds = tr.select("td")
                            if len(tds) < 2:
                                continue
                            opt_name = tds[0].get_text(" ", strip=True)
                            opt_prices = []
                            for td in tds[1:]:
                                op = parse_price(td.get_text(" ", strip=True), min_val=2500)
                                if op and op <= 600000:
                                    opt_prices.append(op)
                            if opt_name and opt_prices:
                                results.append({
                                    "brand": BRAND,
                                    "model": model_name,
                                    "vehicle_category": vehicle_category,
                                    "type": "option",
                                    "name": opt_name[:90],
                                    "price": opt_prices[0],
                                    "currency": "TRY",
                                })
                        continue

                    for tr in table.select("tbody tr"):
                        tds = tr.select("td")
                        if len(tds) < 2:
                            continue

                        cell0_parts = [
                            s.strip()
                            for s in tds[0].stripped_strings
                            if s.strip() and s.strip() not in ("local_gas_station", "oil_barrel", "bolt", "energy_program_saving", "eco", "ev_station", "share")
                        ]
                        if not cell0_parts:
                            continue

                        trim_line = cell0_parts[0]
                        engine_line = cell0_parts[1] if len(cell0_parts) > 1 else ""
                        fuel_line = cell0_parts[2] if len(cell0_parts) > 2 else ""

                        prices = []
                        for td in tds[1:]:
                            pv = parse_price(td.get_text(" ", strip=True))
                            if pv:
                                prices.append(pv)
                        if not prices:
                            continue

                        list_price = prices[0]
                        campaign_price = prices[1] if len(prices) > 1 and prices[1] < list_price else None

                        fuel = detect_fuel(f"{fuel_line} {engine_line} {trim_line}", model_name)
                        gear = detect_gear(f"{trim_line} {engine_line}", fuel)
                        engine = engine_line or trim_line
                        raw_name = f"{model_name} {trim_line} {engine_line}".strip()

                        item = {
                            "brand": BRAND,
                            "model": model_name,
                            "vehicle_category": vehicle_category,
                            "type": "trim",
                            "model_year": model_year,
                            "raw_name": raw_name[:120],
                            "trim_name": trim_line,
                            "engine": engine,
                            "gear": gear,
                            "fuel": fuel,
                            "price": list_price,
                            "currency": "TRY",
                            "raw_price": format_price(list_price),
                        }
                        if campaign_price:
                            item["campaign_price"] = campaign_price
                            item["raw_campaign_price"] = format_price(campaign_price)

                        results.append(item)
                        camp_str = f" (Kampanya: {item['raw_campaign_price']})" if campaign_price else ""
                        print(f"    [{vehicle_category}] {model_name} | {trim_line} ({engine}): {item['raw_price']}{camp_str} [{fuel}/{gear}]")

        if results:
            seen = set()
            unique = []
            for r in results:
                key = (
                    r.get("type", "trim"),
                    r["model"],
                    r.get("raw_name") or r.get("name"),
                    r.get("model_year", ""),
                    r["price"],
                )
                if key not in seen:
                    seen.add(key)
                    unique.append(r)

            with open("data/fiat_data.json", "w", encoding="utf-8") as f:
                json.dump(unique, f, ensure_ascii=False, indent=2)
            print(f"\n[{BRAND}] Toplam {len(unique)} benzersiz fiyat kaydi bulundu.")
        else:
            print(f"[{BRAND}] Hicbir fiyat kaydi bulunamadi!")

    except Exception as e:
        print(f"  [HATA] {e}")


if __name__ == "__main__":
    scrape_fiat()
