import json
import re
import sys
from urllib.parse import urljoin
from bs4 import BeautifulSoup
from scrapling.fetchers import StealthySession

BRAND = "Volvo"
BASE_URL = "https://www.volvocars.com"
LIST_URL = "https://www.volvocars.com/tr/fiyat-listesi/"


def parse_price(text):
    if not text:
        return None
    m = re.search(r"(\d{1,2}(?:\.\d{3}){2})", text)
    if not m:
        return None
    digits = m.group(1).replace(".", "")
    try:
        val = float(digits)
        return val if val >= 500000 else None
    except ValueError:
        return None


def detect_fuel(text):
    t = (text or "").lower()
    if "hibrit" in t or "hybrid" in t or "plug-in" in t or "mild" in t:
        return "Hybrid"
    if "elektrik" in t or "electric" in t:
        return "Elektrik"
    if "dizel" in t or "diesel" in t:
        return "Dizel"
    return "Benzin"


def detect_gear(text):
    t = (text or "").lower()
    if "manuel" in t or "manual" in t:
        return "Manuel"
    return "Otomatik"


def clean_engine(hacim, guc):
    parts = []
    h = (hacim or "").strip()
    if h and h != "-":
        parts.append(h if "cc" in h.lower() else f"{h}cc")
    g = (guc or "").strip()
    if g and g != "-":
        m = re.search(r"(\d+\s*kW\s*/\s*\d+\s*(?:hp|bg)|\d+\s*(?:hp|bg|kW))", g, re.IGNORECASE)
        parts.append(m.group(1) if m else g.split()[0])
    return " ".join(parts) if parts else "Standart Motor"


def extract_model_and_trim(raw_model_cell, slug_hint):
    text = re.sub(r"\s+", " ", (raw_model_cell or "").strip())
    slug_upper = slug_hint.upper().replace("-", " ")
    if text.upper().startswith(slug_upper + " ") or text.upper().startswith(slug_upper + ","):
        return slug_upper, text[len(slug_upper):].strip(" ,-")
    parts = text.split(" ", 1)
    if len(parts) == 2:
        return parts[0].strip(" ,-"), parts[1].strip(" ,-")
    return (slug_upper or text).strip(" ,-"), "Standart"


def scrape_volvo():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"=== {BRAND} Scraper Basliyor (StealthySession HTML) ===")
    results = []

    try:
        with StealthySession(headless=True) as session:
            index_page = session.fetch(LIST_URL, timeout=45000, network_idle=True)
            body = index_page.body.decode("utf-8", errors="replace") if isinstance(index_page.body, bytes) else str(index_page.body)
            soup = BeautifulSoup(body, "lxml")

            model_links = []
            seen_urls = set()
            for a in soup.select("a[href]"):
                href = a.get("href", "")
                m = re.match(r"^(/tr/l/fiyat-listesi/(202[4-9])/([a-z0-9-]+))(?:#.*)?$", href, re.I)
                if m:
                    clean_url = urljoin(BASE_URL, m.group(1))
                    if clean_url not in seen_urls:
                        seen_urls.add(clean_url)
                        model_links.append((m.group(2), m.group(3), clean_url))

            print(f"  {len(model_links)} model fiyat sayfasi bulundu")

            for year_from_url, slug, url in model_links:
                try:
                    mpage = session.fetch(url, timeout=35000, network_idle=True)
                    mbody = mpage.body.decode("utf-8", errors="replace") if isinstance(mpage.body, bytes) else str(mpage.body)
                    msoup = BeautifulSoup(mbody, "lxml")
                    found = 0
                    for table in msoup.select("table"):
                        for tr in table.select("tr"):
                            cells = [td.get_text(" ", strip=True) for td in tr.select("td")]
                            if len(cells) < 6:
                                continue
                            raw_model = cells[0]
                            model_year = cells[1] if re.match(r"^202\d$", cells[1]) else year_from_url
                            fuel_text = cells[2]
                            hacim = cells[3]
                            guc = cells[4]
                            gear_text = cells[5]
                            price_val = parse_price(cells[-1])
                            if not price_val:
                                continue

                            model_name, trim_name = extract_model_and_trim(raw_model, slug)
                            engine = clean_engine(hacim, guc)
                            fuel = detect_fuel(f"{fuel_text} {raw_model}")
                            gear = detect_gear(gear_text)

                            results.append({
                                "brand": BRAND,
                                "model": model_name,
                                "type": "trim",
                                "model_year": model_year,
                                "raw_name": raw_model[:120],
                                "trim_name": trim_name or "Standart",
                                "engine": engine,
                                "gear": gear,
                                "fuel": fuel,
                                "price": price_val,
                                "currency": "TRY",
                                "raw_price": f"{int(price_val):,}".replace(",", ".") + " TL",
                            })
                            found += 1
                    print(f"    {slug.upper()} ({year_from_url}): {found} satir")
                except Exception as e:
                    print(f"    [UYARI] {slug}: {e}")

        if results:
            seen = set()
            unique = []
            for r in results:
                key = (r["model"], r["raw_name"], r["model_year"], r["price"])
                if key not in seen:
                    seen.add(key)
                    unique.append(r)

            with open("data/volvo_data.json", "w", encoding="utf-8") as f:
                json.dump(unique, f, ensure_ascii=False, indent=2)
            print(f"\n[{BRAND}] Toplam {len(unique)} benzersiz fiyat kaydi bulundu.")
        else:
            print(f"[{BRAND}] Hicbir fiyat kaydi bulunamadi!")

    except Exception as e:
        print(f"  [HATA] {e}")


if __name__ == "__main__":
    scrape_volvo()
