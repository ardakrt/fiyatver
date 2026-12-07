import json
import re
import sys
from pathlib import Path
import requests
from bs4 import BeautifulSoup

BRAND = "KGM"
URL = "https://www.ssangyong.com.tr/fiyat-listesi"
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
}


def _parse_price(text: str) -> float | None:
    if not text:
        return None
    clean = re.sub(r"[,.]00\s*(?:TL|₺)?$", "", text.strip())
    digits = re.sub(r"[^\d]", "", clean)
    if len(digits) >= 6:
        val = float(digits)
        if 300000 <= val <= 50000000:
            return val
    return None


def _normalize_model(raw: str) -> str:
    m = re.sub(r"^Yeni\s+", "", raw.strip(), flags=re.IGNORECASE).strip()
    upper = m.upper()
    mapping = {
        "MUSSO EV": "Musso EV",
        "ACTYON": "Actyon",
        "MUSSO GRAND": "Musso Grand",
        "TORRES EVX": "Torres EVX",
        "TORRES": "Torres",
        "KORANDO": "Korando",
        "TIVOLI": "Tivoli",
        "REXTON": "Rexton",
    }
    return mapping.get(upper, m.title())


def _detect_fuel(model: str, desc: str) -> str:
    blob = f"{model} {desc}".lower()
    if "evx" in blob or " ev" in blob or blob.endswith("ev") or "elektrik" in blob:
        return "Elektrik"
    if "hibrit" in blob or "hybrid" in blob:
        return "Hybrid"
    if "dizel" in blob or "diesel" in blob or re.search(r"\bd\d\.\d\b", blob):
        return "Dizel"
    return "Benzin"


def _detect_gear(desc: str, fuel: str) -> str:
    if fuel == "Elektrik":
        return "Otomatik"
    d = desc.lower()
    if "manuel" in d or "manual" in d or re.search(r"\bmt\b", d):
        return "Manuel"
    return "Otomatik"


def _extract_engine(model: str, desc: str, fuel: str) -> str:
    if fuel == "Elektrik":
        return "Elektrikli"
    m = re.search(r"\b(D?\d\.\d\s*(?:GDI\s*Turbo|T-GDI|Turbo|TDI|e-XDi|XDi)?)\b", desc, re.IGNORECASE)
    if m:
        return re.sub(r"\s+", " ", m.group(1)).strip()
    return "1.5 Turbo" if fuel == "Benzin" else "2.2 Dizel"


def scrape_kgm():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"=== {BRAND} (SsangYong) Scraper Başlıyor ===")

    results = []
    seen = set()

    try:
        resp = requests.get(URL, headers=HEADERS, timeout=25)
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "lxml")

        tables = soup.find_all("table")
        print(f"  {len(tables)} fiyat tablosu bulundu.")

        for table in tables:
            rows = table.find_all("tr")
            if len(rows) < 2:
                continue

            header_cells = [c.get_text(" ", strip=True) for c in rows[0].find_all(["th", "td"])]
            if not header_cells:
                continue

            model_raw = header_cells[0]
            model_name = _normalize_model(model_raw)
            header_joined = " ".join(header_cells)
            ym = re.search(r"\b(202[4-9])\b", header_joined)
            model_year = ym.group(1) if ym else "2026"

            for row in rows[1:]:
                cells = [c.get_text(" ", strip=True) for c in row.find_all(["td", "th"])]
                if len(cells) < 2:
                    continue

                desc = re.sub(r"\s+", " ", cells[0]).strip()
                if not desc:
                    continue

                # Son sütun kampanyalı fiyat varsa onu, yoksa liste fiyatını al
                price_val = None
                for c in reversed(cells[1:]):
                    p = _parse_price(c)
                    if p:
                        price_val = p
                        break
                if not price_val:
                    continue

                fuel = _detect_fuel(model_name, desc)
                gear = _detect_gear(desc, fuel)
                engine = _extract_engine(model_name, desc, fuel)

                # Trim adını temizle
                trim_name = re.sub(rf"^{re.escape(model_name)}\s+", "", desc, flags=re.IGNORECASE).strip()
                if not trim_name:
                    trim_name = "Standart"

                key = (model_name, model_year, trim_name, int(price_val))
                if key in seen:
                    continue
                seen.add(key)

                raw_price = f"{int(price_val):,}".replace(",", ".") + " TL"
                item = {
                    "brand": BRAND,
                    "model": model_name,
                    "type": "trim",
                    "model_year": model_year,
                    "raw_name": f"{model_name} {desc}"[:120],
                    "trim_name": trim_name[:80],
                    "engine": engine,
                    "gear": gear,
                    "fuel": fuel,
                    "price": price_val,
                    "currency": "TRY",
                    "raw_price": raw_price,
                }
                results.append(item)
                print(f"  [{model_name}] ({model_year}) {trim_name} | {engine} | {gear} | {fuel} | {raw_price}")

        out_path = Path(__file__).resolve().parent / "data" / "kgm_data.json"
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
    scrape_kgm()
