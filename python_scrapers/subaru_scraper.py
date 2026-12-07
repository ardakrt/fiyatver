import io
import json
import re
import sys
from pathlib import Path
import pdfplumber
import requests
from bs4 import BeautifulSoup, Comment

BRAND = "Subaru"
PDF_URL = "https://www.subaru.com.tr/documents/Subaru_BayiFiyatListesi_Guncel.pdf"
HTML_URL = "https://www.subaru.com.tr/fiyat-listesi"
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
}


def _parse_price(text: str) -> float | None:
    digits = re.sub(r"[^\d]", "", text or "")
    if len(digits) >= 6:
        val = float(digits)
        if 500000 <= val <= 50000000:
            return val
    return None


def _parse_pdf(content: bytes) -> list[dict]:
    results = []
    seen = set()

    with pdfplumber.open(io.BytesIO(content)) as pdf:
        full_text = "\n".join(p.extract_text() or "" for p in pdf.pages)

    current_year = "2026"
    current_model = None
    current_engine = "2.0i e-BOXER"
    current_fuel = "Hybrid"

    for raw_line in full_text.splitlines():
        line = re.sub(r"\s+", " ", raw_line).strip()
        if not line:
            continue

        ym = re.match(r"^(202[4-9])\s+MODEL\s+YILI", line, re.IGNORECASE)
        if ym:
            current_year = ym.group(1)
            continue

        low = line.lower()
        if "forester" in low and not re.search(r"\d\.\d{3}\.\d{3}", line):
            current_model = "Forester"
            current_engine = "2.0i e-BOXER"
            current_fuel = "Hybrid"
            continue
        if "crosstrek" in low and not re.search(r"\d\.\d{3}\.\d{3}", line):
            current_model = "Crosstrek"
            current_engine = "2.0i e-BOXER"
            current_fuel = "Hybrid"
            continue
        if "solterra" in low and not re.search(r"\d\.\d{3}\.\d{3}", line):
            current_model = "Solterra"
            current_engine = "Elektrikli AWD"
            current_fuel = "Elektrik"
            continue
        if "outback" in low and not re.search(r"\d\.\d{3}\.\d{3}", line):
            current_model = "Outback"
            current_engine = "2.5i Boxer"
            current_fuel = "Benzin"
            continue

        pm = re.search(r"([A-Za-zÇĞİÖŞÜçğıöşü0-9\-+ ]+?)\s+(\d{1,2}\.\d{3}\.\d{3})\s*(?:₺|TL)?$", line)
        if pm and current_model:
            trim_name = pm.group(1).strip()
            price_val = _parse_price(pm.group(2))
            if not price_val or not trim_name:
                continue
            if any(skip in trim_name.lower() for skip in ["tavsiye", "fiyat", "anahtar", "harç", "yasal"]):
                continue

            key = (current_model, current_year, trim_name, int(price_val))
            if key in seen:
                continue
            seen.add(key)

            raw_price = f"{int(price_val):,}".replace(",", ".") + " TL"
            results.append({
                "brand": BRAND,
                "model": current_model,
                "type": "trim",
                "model_year": current_year,
                "raw_name": f"Subaru {current_model} {current_engine} {trim_name}",
                "trim_name": trim_name,
                "engine": current_engine,
                "gear": "Otomatik",
                "fuel": current_fuel,
                "price": price_val,
                "currency": "TRY",
                "raw_price": raw_price,
            })

    return results


def _parse_html_fallback(html: str) -> list[dict]:
    soup = BeautifulSoup(html, "lxml")
    for c in soup.find_all(string=lambda t: isinstance(t, Comment)):
        c.extract()

    results = []
    seen = set()

    for a in soup.find_all("a"):
        href = (a.get("href") or "").lower()
        txt = a.get_text(" | ", strip=True)
        if not re.search(r"\d\.\d{3}\.\d{3}", txt):
            continue

        if "forester" in href:
            model, engine, fuel = "Forester", "2.0i e-BOXER", "Hybrid"
        elif "crosstrek" in href:
            model, engine, fuel = "Crosstrek", "2.0i e-BOXER", "Hybrid"
        elif "solterra" in href:
            model, engine, fuel = "Solterra", "Elektrikli AWD", "Elektrik"
        else:
            continue

        first_part = txt.split("|")[0].strip()
        trim_name = re.sub(r"^2\.0i\s*", "", first_part, flags=re.IGNORECASE).strip() or "Standart"

        # Kartta birden fazla model yılı (2025 & 2026) olabilir
        pairs = re.findall(r"(202[3-9])\s*model\s*yılı\s*\|\s*(\d{1,2}\.\d{3}\.\d{3})", txt, re.IGNORECASE)
        for year, pstr in pairs:
            if int(year) < 2025:
                continue
            price_val = _parse_price(pstr)
            if not price_val:
                continue
            key = (model, year, trim_name, int(price_val))
            if key in seen:
                continue
            seen.add(key)
            raw_price = f"{int(price_val):,}".replace(",", ".") + " TL"
            results.append({
                "brand": BRAND,
                "model": model,
                "type": "trim",
                "model_year": year,
                "raw_name": f"Subaru {model} {engine} {trim_name}",
                "trim_name": trim_name,
                "engine": engine,
                "gear": "Otomatik",
                "fuel": fuel,
                "price": price_val,
                "currency": "TRY",
                "raw_price": raw_price,
            })

    return results


def scrape_subaru():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"=== {BRAND} Scraper Başlıyor ===")

    results = []
    source = None

    try:
        r = requests.get(PDF_URL, headers=HEADERS, timeout=25)
        print(f"  [PDF] HTTP {r.status_code}, {len(r.content)} bytes")
        if r.status_code == 200 and r.content.startswith(b"%PDF"):
            results = _parse_pdf(r.content)
            if results:
                source = "Resmi PDF Fiyat Listesi"
    except Exception as e:
        print(f"  [PDF] Hata: {e}")

    if not results:
        try:
            r = requests.get(HTML_URL, headers=HEADERS, timeout=25)
            print(f"  [HTML] HTTP {r.status_code}")
            if r.status_code == 200:
                results = _parse_html_fallback(r.text)
                if results:
                    source = "Resmi HTML Fiyat Listesi"
        except Exception as e:
            print(f"  [HTML] Hata: {e}")

    out_path = Path(__file__).resolve().parent / "data" / "subaru_data.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    if results:
        print(f"\n[{BRAND}] Kaynak: {source} — Toplam {len(results)} fiyat kaydı bulundu.")
        for item in results:
            print(f"  [{item['model']}] ({item['model_year']}) {item['trim_name']} | {item['engine']} | {item['fuel']} | {item['raw_price']}")
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(results, f, ensure_ascii=False, indent=2)
    else:
        print(f"[{BRAND}] Hiçbir fiyat kaydı bulunamadı!")


if __name__ == "__main__":
    scrape_subaru()
