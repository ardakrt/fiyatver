import sys
sys.stdout.reconfigure(encoding='utf-8')

from pathlib import Path
import json
import re
import requests


HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
}

XML_URL = "https://turkiye.lexus.com.tr/lexus_fiyat_listesi/fiyat.xml"
CATALOG_URL = "https://www.lexus.com.tr/lexusu-kesfet/lexus-kampanyalari"


def _parse_xml_price_list(xml_text: str) -> list[dict]:
    xml_clean = re.sub(r"<!--.*?-->", "", xml_text, flags=re.DOTALL)
    results = []
    fiyat_pattern = re.compile(r'<ModelFiyat\s+id="([^"]*)"[^>]*>(.*?)</ModelFiyat>', re.DOTALL)

    for m in fiyat_pattern.finditer(xml_clean):
        body = m.group(2)

        def get_tag(tag_name, text=body):
            mm = re.search(rf"<{tag_name}>(.*?)</{tag_name}>", text, re.DOTALL)
            return mm.group(1).strip() if mm else ""

        govde = get_tag("Govde")
        trim_raw = get_tag("Model")
        vites = get_tag("VitesTipi")
        motor_hacmi = get_tag("MotorHacmi")
        anahtar_teslim = get_tag("AnahtarTeslimFiyati")
        kampanyali = get_tag("KampanyaliFiyati")
        kampanyali2 = get_tag("KampanyaliFiyati2")

        if not govde:
            continue

        price_str = None
        for candidate in [kampanyali2, kampanyali, anahtar_teslim]:
            if candidate and re.search(r"\d", candidate):
                price_str = candidate
                break

        if not price_str:
            continue

        digits = re.sub(r"[^\d]", "", price_str)
        if len(digits) < 6:
            continue
        price_val = float(digits)

        model_year = "2026"
        fuel = "Hybrid"
        gear = "Manuel" if "Manuel" in vites else "Otomatik"

        model_name = govde.strip().title()
        model_name = re.sub(r"\b(Lbx|Nx|Rx|Lm|Es|Ls|Lc|Ux|Rz)\b", lambda mm: mm.group(1).upper(), model_name)
        model_name = re.sub(r"\b(\d+H)\b", lambda mm: mm.group(1).lower(), model_name, flags=re.IGNORECASE)

        govde_words = model_name.upper().split()
        trim_words = trim_raw.split()
        clean_trim_words = []
        skip = True
        for w in trim_words:
            if skip and w.upper() in govde_words:
                continue
            skip = False
            clean_trim_words.append(w)
        trim_name = " ".join(clean_trim_words).strip()
        trim_name = re.sub(r"^\d+h\s*", "", trim_name).strip()
        trim_name = re.sub(r"^(AWD|4x4|4X4|4x2)\s*", "", trim_name).strip()
        if not trim_name:
            trim_name = "Standart"

        engine = motor_hacmi if motor_hacmi else vites if vites else "Standart Motor"
        raw_name = f"{trim_raw} {motor_hacmi} {vites}".strip()

        results.append({
            "brand": "Lexus",
            "model": model_name,
            "type": "trim",
            "model_year": model_year,
            "raw_name": raw_name[:100],
            "trim_name": trim_name.title() if trim_name.upper() not in ["F SPORT", "GS"] else trim_name,
            "engine": engine,
            "gear": gear,
            "fuel": fuel,
            "price": price_val,
            "currency": "TRY",
            "raw_price": price_str,
        })

    return results


def _extract_json_array(text: str, marker: str):
    pos = text.find(marker)
    if pos == -1:
        return None
    start = text.find("[", pos)
    if start == -1:
        return None
    depth = 0
    in_str = False
    esc = False
    for i in range(start, len(text)):
        ch = text[i]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
        else:
            if ch == '"':
                in_str = True
            elif ch == "[":
                depth += 1
            elif ch == "]":
                depth -= 1
                if depth == 0:
                    return json.loads(text[start : i + 1])
    return None


def _fetch_base_motorization(model_link: str) -> tuple[str, str, str]:
    """Lexus Türkiye araç kişiselleştirme sayfasından temel motor/vites/yakıt bilgisini alır."""
    default_engine, default_gear, default_fuel = "Hibrit", "Otomatik", "Hybrid"
    if not model_link:
        return default_engine, default_gear, default_fuel

    try:
        cfg_url = model_link.rstrip("/") + "/kisisellestirin"
        r = requests.get(cfg_url, headers=HEADERS, timeout=15)
        if r.status_code != 200:
            return default_engine, default_gear, default_fuel

        m = re.search(
            r"https://texus\.lexus-europe\.com/v2/car/getMotorizations/lexus/tr/tr/([a-f0-9-]+)/promotiontimeframe/([a-f0-9-]+)",
            r.text,
        )
        if not m:
            return default_engine, default_gear, default_fuel

        api_url = m.group(0)
        mots = requests.get(api_url, headers=HEADERS, timeout=15).json()
        if not isinstance(mots, list) or not mots:
            return default_engine, default_gear, default_fuel

        mt = mots[0]
        eng_obj = mt.get("Engine") or {}
        wd_obj = mt.get("Wheeldrive") or {}
        tr_obj = mt.get("Transmission") or {}

        eng_name = (eng_obj.get("Name") or "Hibrit").strip()
        wd_name = (wd_obj.get("Name") or "").strip()
        tr_name = (tr_obj.get("Name") or "").strip()

        engine = re.sub(r"\s+", " ", f"{eng_name} {wd_name}".strip())
        gear = "Manuel" if "manuel" in tr_name.lower() else "Otomatik"

        eng_type = eng_obj.get("Type") or {}
        if eng_type.get("Electric"):
            fuel = "Elektrik"
        elif eng_type.get("Hybrid") or "hybrid" in eng_name.lower() or "hibrit" in eng_name.lower():
            fuel = "Hybrid"
        else:
            fuel = "Benzin"

        return engine, gear, fuel
    except Exception:
        return default_engine, default_gear, default_fuel


def _parse_catalog_fallback(html: str) -> list[dict]:
    grid = _extract_json_array(html, '"vehicleGrid":')
    if not isinstance(grid, list):
        return []

    results = []
    seen = set()

    for item in grid:
        if not isinstance(item, dict):
            continue
        model = (item.get("model") or "").strip()
        price_text = (item.get("price") or "").strip()
        link = (item.get("link") or "").strip()
        if not model or not price_text:
            continue

        pm = re.search(r"(\d{1,2}\.\d{3}\.\d{3})", price_text)
        if not pm:
            continue
        raw_price = f"{pm.group(1)} TL"
        price_val = float(pm.group(1).replace(".", ""))

        if model.upper() in seen:
            continue
        seen.add(model.upper())

        engine, gear, fuel = _fetch_base_motorization(link)
        model_label = f"{model} Hybrid" if fuel == "Hybrid" and "hybrid" not in model.lower() else model

        results.append({
            "brand": "Lexus",
            "model": model_label,
            "type": "trim",
            "model_year": "2026",
            "raw_name": f"Lexus {model} {engine} ({price_text})",
            "trim_name": "Başlangıç",
            "engine": engine,
            "gear": gear,
            "fuel": fuel,
            "price": price_val,
            "currency": "TRY",
            "raw_price": raw_price,
        })

    return results


def scrape_lexus():
    print("=== Lexus Scraper Basliyor ===")
    results = []
    source = None

    # 1. Birincil kaynak: resmi donanım bazlı XML fiyat listesi
    try:
        resp = requests.get(XML_URL, headers=HEADERS, timeout=20)
        print(f"  [XML] HTTP {resp.status_code}, {len(resp.content)} bytes")
        if resp.status_code == 200 and "<ModelFiyat" in resp.text:
            results = _parse_xml_price_list(resp.text)
            if results:
                source = "Resmi XML Fiyat Listesi"
    except Exception as e:
        print(f"  [XML] Hata: {e}")

    # 2. Yedek kaynak: lexus.com.tr resmi katalog başlangıç fiyatları + texus motor verisi
    if not results:
        try:
            print("  [Fallback] Resmi XML erişilemiyor, lexus.com.tr katalog fiyatları çekiliyor...")
            resp = requests.get(CATALOG_URL, headers=HEADERS, timeout=20)
            print(f"  [Catalog] HTTP {resp.status_code}, {len(resp.content)} bytes")
            if resp.status_code == 200:
                results = _parse_catalog_fallback(resp.text)
                if results:
                    source = "Lexus Türkiye Resmi Katalog (Başlangıç Fiyatları)"
        except Exception as e:
            print(f"  [Catalog] Hata: {e}")

    out_path = Path(__file__).resolve().parent / "data" / "lexus_data.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    print(f"\n[Lexus] Kaynak: {source or 'Yok'} — Toplam {len(results)} fiyat kaydi bulundu.")
    for r in results:
        print(f"  [{r['model']}] ({r['model_year']}) {r['trim_name']} | {r['engine']} | {r['gear']} | {r['fuel']} | {r['price']:,.0f} TL")

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    scrape_lexus()
