import json
import re
import sys
from pathlib import Path
import requests
from bs4 import BeautifulSoup

BRAND = "Porsche"
URL = "https://www.porsche.com.tr/fiyat-listesi"
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
}


def _clean_turkish_i(text: str) -> str:
    """Porsche TR HTML'indeki bozuk Türkçe noktasız 'ı' karakterlerini İngilizce model adlarında düzelt."""
    fixed = text.replace("ı", "i").replace("İ", "I")
    return re.sub(r"\s+", " ", fixed).strip()


def _parse_price(text: str) -> float | None:
    if not text:
        return None
    clean = re.sub(r"[,.]00\s*(?:TL|₺)?$", "", text.strip())
    digits = re.sub(r"[^\d]", "", clean)
    if len(digits) >= 6:
        val = float(digits)
        if 1000000 <= val <= 200000000:
            return val
    return None


def _split_model_and_trim(raw_name: str) -> tuple[str, str]:
    name = re.sub(r"^Yeni\s+", "", raw_name, flags=re.IGNORECASE).strip()

    families = [
        ("Taycan Cross Turismo", r"^Taycan\b.*Cross Turismo"),
        ("Cayenne Coupé Electric", r"^Cayenne\b.*Coup[eé].*Electric"),
        ("Cayenne Electric", r"^Cayenne\b.*Electric"),
        ("Cayenne Coupé", r"^Cayenne\b.*Coup[eé]"),
        ("Cayenne", r"^Cayenne\b"),
        ("Taycan", r"^Taycan\b"),
        ("Macan", r"^Macan\b"),
        ("Panamera", r"^Panamera\b"),
        ("911", r"^911\b"),
        ("718 Boxster", r"^718\s+Boxster\b"),
        ("718 Cayman", r"^718\s+Cayman\b"),
        ("718", r"^718\b"),
    ]

    for fam, pattern in families:
        if re.search(pattern, name, re.IGNORECASE):
            # Model ailesini çıkarıp donanım/versiyon adını üret
            trim = name
            for token in fam.replace("Coupé", "Coupe").split():
                trim = re.sub(rf"\b{re.escape(token)}\b", "", trim, count=1, flags=re.IGNORECASE)
            trim = re.sub(r"\s+", " ", trim).strip(" -")
            return fam, trim if trim else "Standart"

    parts = name.split(" ", 1)
    return parts[0], parts[1] if len(parts) > 1 else "Standart"


def _detect_fuel(model: str, full_name: str) -> str:
    low = f"{model} {full_name}".lower()
    if "e-hybrid" in low or "hybrid" in low or "t-hybrid" in low:
        return "Hybrid"
    if "taycan" in low or "electric" in low or model == "Macan":
        return "Elektrik"
    return "Benzin"


def _detect_engine(model: str, full_name: str, fuel: str) -> str:
    if fuel == "Elektrik":
        return "Elektrikli"
    if fuel == "Hybrid":
        return "E-Hybrid"
    if model == "911":
        return "Boxer Turbo"
    return "Turbo Benzin"


def scrape_porsche():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"=== {BRAND} Scraper Başlıyor ===")

    results = []
    seen = set()

    try:
        resp = requests.get(URL, headers=HEADERS, timeout=25)
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "lxml")

        tables = soup.find_all("table")
        print(f"  {len(tables)} fiyat tablosu bulundu.")

        for table in tables:
            for tr in table.find_all("tr"):
                cells = [c.get_text(" ", strip=True) for c in tr.find_all(["td", "th"])]
                if len(cells) < 2:
                    continue
                if cells[0].lower() in {"model", "araç"}:
                    continue

                raw_model = _clean_turkish_i(cells[0])
                price_val = _parse_price(cells[1])
                if not raw_model or not price_val:
                    continue

                model_name, trim_name = _split_model_and_trim(raw_model)
                fuel = _detect_fuel(model_name, raw_model)
                engine = _detect_engine(model_name, raw_model, fuel)
                gear = "Otomatik"

                key = (model_name, trim_name, int(price_val))
                if key in seen:
                    continue
                seen.add(key)

                raw_price = f"{int(price_val):,}".replace(",", ".") + " TL"
                item = {
                    "brand": BRAND,
                    "model": model_name,
                    "type": "trim",
                    "model_year": "2026",
                    "raw_name": f"Porsche {raw_model}"[:120],
                    "trim_name": trim_name[:80],
                    "engine": engine,
                    "gear": gear,
                    "fuel": fuel,
                    "price": price_val,
                    "currency": "TRY",
                    "raw_price": raw_price,
                }
                results.append(item)
                print(f"  [{model_name}] {trim_name} | {fuel} | {raw_price}")

        out_path = Path(__file__).resolve().parent / "data" / "porsche_data.json"
        out_path.parent.mkdir(parents=True, exist_ok=True)
        if results:
            with open(out_path, "w", encoding="utf-8") as f:
                json.dump(results, f, ensure_ascii=False, indent=2)
            print(f"\n[{BRAND}] Toplam {len(results)} fiyat kaydı bulundu.")
        else:
            print(f"[{BRAND}] Hiçbir fiyat kaydı bulunamadı!")

    except Exception as e:
        print(f"[{BRAND}] Hata: {e}")


if __name__ == "__main__":
    scrape_porsche()
