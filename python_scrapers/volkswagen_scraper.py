import json
import re
import sys
from scrapling.fetchers import Fetcher


API_URL = "https://binekarac2.vw.com.tr/app/local/fiyatlardata/fiyatlar666.json?v=2026"


def detect_fuel(motor_text, model_name):
    """Motor ve model adından yakıt tipini tespit et."""
    m = motor_text.lower()
    name = model_name.lower()
    if "phev" in m or "ehybrid" in m or "e-hybrid" in m or "hybrid" in m or "hibrit" in m or "mhev" in m:
        return "Hybrid"
    if "kw" in m or name.startswith("id.") or name.startswith("id "):
        return "Elektrik"
    if "tdi" in m:
        return "Dizel"
    if "tsi" in m or "tfsi" in m or "mpi" in m:
        return "Benzin"
    return "Benzin"


def detect_gear(sanziman_text):
    """Şanzıman metninden vites tipini tespit et."""
    s = sanziman_text.strip().lower()
    if s in ("dsg", "otomatik", "tiptronic"):
        return "Otomatik"
    if s == "manuel":
        return "Manuel"
    # Elektrikli araçlar genelde "Otomatik" yazar
    return "Otomatik"


def parse_subitems(subitems):
    """SubItem listesinden field değerlerini dict olarak döndür."""
    fields = {}
    for si in subitems:
        title = si.get("-Title", "")
        value = si.get("-Value", "")
        # Title'dan parantez/yıldız temizle: "Model (*4)" -> "Model"
        clean_title = re.sub(r"\s*\([^)]*\)", "", title).strip()
        fields[clean_title] = value
    return fields


def scrape_volkswagen():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    print("=== Volkswagen Scraper Başlıyor ===")

    page = Fetcher.get(API_URL, stealthy_headers=True, follow_redirects=True, timeout=25)
    if page.status != 200:
        print(f"[HATA] API yanıt kodu: {page.status}")
        return

    data = json.loads(page.body)
    fiyat_bilgisi = data.get("Data", {}).get("FiyatBilgisi", [])

    results = []

    for fb in fiyat_bilgisi:
        # Aktif=0 -> eski model yılı (2025), Aktif=1 -> güncel (2026)
        aktif = fb.get("Aktif", "0")
        arac_list = fb.get("Arac", [])

        for arac in arac_list:
            price_data = arac.get("AracXML", {}).get("PriceData", {})
            vw_model_name = price_data.get("-ModelName", "").strip()

            # Model yılını DateInfo'dan çıkar
            date_info = price_data.get("DateInfo", "")
            model_year = "2026"
            year_match = re.search(r"(202\d)\s+Model", date_info)
            if year_match:
                model_year = year_match.group(1)

            # SubList -> Item (bazen dict bazen list)
            sublist = price_data.get("SubList", {})
            items = sublist.get("Item", [])
            if isinstance(items, dict):
                items = [items]

            for item in items:
                subitems = item.get("SubItem", [])
                fields = parse_subitems(subitems)

                # Gerekli alanları çek
                model_text = fields.get("Model", "")
                motor = fields.get("Motor", "")
                sanziman = fields.get("Şanzıman", "")
                donanim = fields.get("Donanım", "")

                # Fiyat: "Fiyat" key'ini bul
                price_str = ""
                for key, val in fields.items():
                    if key.startswith("Fiyat") and ("₺" in val or "TL" in val):
                        price_str = val
                        break

                if not price_str:
                    continue

                # Fiyatı parse et
                clean_price = re.sub(r"[,.]00$", "", price_str)
                digits = re.sub(r"[^\d]", "", clean_price)
                if len(digits) < 6:
                    continue
                try:
                    price_val = float(digits)
                    if price_val < 100000:
                        continue
                except (ValueError, TypeError):
                    continue

                fuel = detect_fuel(motor, vw_model_name)
                gear = detect_gear(sanziman)

                # raw_name: model + donanım + şanzıman
                raw_parts = [p for p in [model_text, donanim, sanziman] if p]
                raw_name = " ".join(raw_parts)

                # trim_name: donanım + şanzıman tipi
                trim_parts = [p for p in [donanim, sanziman] if p]
                trim_name = " ".join(trim_parts) if trim_parts else "Standart"

                # engine: motor bilgisi
                engine = motor if motor else "Standart Motor"

                results.append({
                    "brand": "Volkswagen",
                    "model": vw_model_name,
                    "type": "trim",
                    "model_year": model_year,
                    "raw_name": raw_name[:100],
                    "trim_name": trim_name,
                    "engine": engine,
                    "gear": gear,
                    "fuel": fuel,
                    "price": price_val,
                    "currency": "TRY",
                    "raw_price": price_str,
                })

    if results:
        print(f"[Volkswagen] Toplam {len(results)} fiyat kaydı bulundu.")
        for r in results:
            print(f"  {r['model']} | {r['trim_name']} | {r['engine']} | {r['fuel']}/{r['gear']} | {r['model_year']} | {r['raw_price']}")
        with open("data/volkswagen_data.json", "w", encoding="utf-8") as f:
            json.dump(results, f, ensure_ascii=False, indent=2)
    else:
        print("[Volkswagen] Hiçbir fiyat kaydı bulunamadı!")


if __name__ == "__main__":
    scrape_volkswagen()
