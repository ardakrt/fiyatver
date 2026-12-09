import json
import os
import re
import sys
from pathlib import Path

import requests
from bs4 import BeautifulSoup

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


BRAND = "Tesla"
OTODEXA_URL = "https://otodexa.ai/markalar/tesla"
SIFIRARACAL_URL = "https://www.sifiraracal.com/tesla-fiyat-listesi"
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
}


def _parse_try_price(text: str) -> tuple[float | None, str]:
    if not text:
        return None, ""
    m = re.search(r"(\d{1,2}\.\d{3}\.\d{3})", text)
    if not m:
        return None, ""
    val = float(m.group(1).replace(".", ""))
    if 500_000 <= val <= 30_000_000:
        return val, f"{m.group(1)} TL"
    return None, ""


def _clean_tesla_trim(model_name: str, version_raw: str, wltp_text: str = "") -> tuple[str, str]:
    clean = re.sub(rf"^{re.escape(model_name)}\b\s*", "", version_raw.strip(), flags=re.IGNORECASE).strip()
    clean = re.sub(r"\bLong Range\s+Long Range\b", "Long Range", clean, flags=re.IGNORECASE)
    clean = re.sub(r"\s+", " ", clean).strip()

    is_awd = any(k in clean.lower() for k in ("dört çeker", "4 çeker", "çift motor", "awd"))
    trim_name = re.sub(r"\s*Çift Motor(?:lu)?\s*", " ", clean, flags=re.IGNORECASE)
    trim_name = re.sub(r"\s+", " ", trim_name).strip() or "Standart"

    wltp_m = re.search(r"(\d{3,4})\s*km", wltp_text or "", flags=re.IGNORECASE)
    base_engine = "Çift Motor AWD" if is_awd else "Elektrik Motor"
    engine = f"{base_engine} ({wltp_m.group(1)} km WLTP)" if wltp_m else base_engine
    return trim_name, engine


def _parse_otodexa_tesla(html: str) -> list[dict]:
    soup = BeautifulSoup(html, "lxml")
    results = []
    seen = set()

    for table in soup.find_all("table"):
        thead = table.find("thead")
        header_row = thead.find("tr") if thead else table.find("tr")
        if not header_row:
            continue
        headers = [c.get_text(" ", strip=True).lower() for c in header_row.find_all(["th", "td"])]
        if not any("fiyat" in h for h in headers):
            continue
        expected_cols = len(headers)

        current_model = ""
        rowspan_remaining = 0

        for tr in table.find_all("tr"):
            if tr is header_row or tr.find_parent("thead") or not tr.find("td"):
                continue

            row_cells = tr.find_all(["th", "td"])
            if not row_cells:
                continue

            cells = [c.get_text(" ", strip=True) for c in row_cells]
            if rowspan_remaining > 0 or len(cells) < expected_cols:
                model_cell = current_model
                if rowspan_remaining > 0:
                    rowspan_remaining -= 1
                rest = cells
            else:
                model_cell = cells[0]
                rs = row_cells[0].get("rowspan")
                if rs and str(rs).isdigit() and int(rs) > 1:
                    current_model = model_cell
                    rowspan_remaining = int(rs) - 1
                else:
                    current_model = model_cell
                rest = cells[1:]

            if len(rest) < 2:
                continue

            model_name = re.sub(r"^Tesla\s+", "", model_cell.strip(), flags=re.IGNORECASE).strip() or "Model Y"
            version_raw = rest[0]
            price_val, raw_price = _parse_try_price(rest[-1])
            if price_val is None:
                continue

            wltp_text = next((c for c in rest[1:-1] if "km" in c.lower()), "")
            trim_name, engine = _clean_tesla_trim(model_name, version_raw, wltp_text)

            key = (model_name, trim_name.lower(), int(price_val))
            if key in seen:
                continue
            seen.add(key)

            results.append({
                "brand": BRAND,
                "model": model_name,
                "type": "trim",
                "model_year": "2026",
                "raw_name": f"{version_raw} {wltp_text}".strip()[:100],
                "trim_name": trim_name,
                "engine": engine,
                "gear": "Otomatik",
                "fuel": "Elektrik",
                "price": price_val,
                "currency": "TRY",
                "raw_price": raw_price,
            })

    return results


def _parse_sifiraracal_tesla(html: str) -> list[dict]:
    soup = BeautifulSoup(html, "lxml")
    results = []
    seen = set()
    current_model = "Model Y"

    rows = soup.find_all("div", class_=lambda c: c and "h-[30px]" in c and "items-center" in c)
    for row in rows:
        cols = [c.get_text(" ", strip=True) for c in row.find_all(["div", "span", "a"], recursive=False)]
        if not cols:
            continue
        if cols[0] == "Versiyon":
            p = row.parent
            for _ in range(4):
                if not p:
                    break
                prev = p.find_previous_sibling()
                if prev and "Fiyat Listesi" in prev.get_text(" ", strip=True):
                    title = prev.get_text(" ", strip=True)
                    current_model = re.sub(r"\s+Fiyat\s+Listesi$", "", title, flags=re.IGNORECASE).strip()
                    current_model = re.sub(r"^Tesla\s+", "", current_model, flags=re.IGNORECASE).strip() or "Model Y"
                    break
                p = p.parent
            continue

        if len(cols) < 5:
            continue

        version_raw = cols[0]
        price_val, raw_price = _parse_try_price(cols[4])
        if price_val is None:
            continue

        trim_name, engine = _clean_tesla_trim(current_model, version_raw)
        key = (current_model, trim_name.lower(), int(price_val))
        if key in seen:
            continue
        seen.add(key)

        results.append({
            "brand": BRAND,
            "model": current_model,
            "type": "trim",
            "model_year": "2026",
            "raw_name": f"{current_model} {version_raw}"[:100],
            "trim_name": trim_name,
            "engine": engine,
            "gear": "Otomatik",
            "fuel": "Elektrik",
            "price": price_val,
            "currency": "TRY",
            "raw_price": raw_price,
        })

    return results


def scrape_tesla():
    print(f"=== {BRAND} Scraper Başlıyor ===")
    results = []
    source = None

    try:
        resp = requests.get(OTODEXA_URL, headers=HEADERS, timeout=20)
        print(f"  [Otodexa] HTTP {resp.status_code}, {len(resp.content)} bytes")
        if resp.status_code == 200:
            results = _parse_otodexa_tesla(resp.text)
            if results:
                source = "Otodexa Tesla TR Fiyat Listesi"
    except Exception as e:
        print(f"  [Otodexa] Hata: {e}")

    if not results:
        try:
            resp = requests.get(SIFIRARACAL_URL, headers=HEADERS, timeout=20)
            print(f"  [Sifiraracal] HTTP {resp.status_code}, {len(resp.content)} bytes")
            if resp.status_code == 200:
                results = _parse_sifiraracal_tesla(resp.text)
                if results:
                    source = "Sifiraracal Tesla TR Fiyat Listesi"
        except Exception as e:
            print(f"  [Sifiraracal] Hata: {e}")

    out_path = Path(__file__).resolve().parent / "data" / "tesla_data.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    print(f"\n[{BRAND}] Kaynak: {source or 'Yok'} — Toplam {len(results)} fiyat kaydı bulundu.")
    for r in results:
        print(f"  [{r['model']}] ({r['model_year']}) {r['trim_name']} | {r['engine']} | {r['raw_price']}")

    if not results:
        print(f"[{BRAND}] Hiçbir kaynaktan fiyat alınamadı; mevcut veri dosyası korunuyor.")
        sys.exit(1)

    tmp_path = out_path.with_suffix(".json.tmp")
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)
    os.replace(tmp_path, out_path)


if __name__ == "__main__":
    scrape_tesla()
