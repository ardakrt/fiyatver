import json
import os
import re
import sys
from pathlib import Path

import requests
from bs4 import BeautifulSoup

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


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
OTODEXA_URL = "https://otodexa.ai/markalar/lexus"
SIFIRARACAL_URL = "https://www.sifiraracal.com/lexus-fiyat-listesi"

UPPER_CODES = re.compile(r"\b(Lbx|Nx|Rx|Lm|Es|Ls|Lc|Ux|Rz)\b", re.IGNORECASE)


def _parse_try_price(text: str) -> tuple[float | None, str]:
    if not text:
        return None, ""
    m = re.search(r"(\d{1,2}\.\d{3}\.\d{3})", text)
    if not m:
        return None, ""
    price_val = float(m.group(1).replace(".", ""))
    if 500_000 <= price_val <= 80_000_000:
        return price_val, f"{m.group(1)} TL"
    return None, ""


def _normalize_lexus_model(raw_model: str, fuel: str = "Hybrid") -> str:
    m = re.sub(r"^Lexus\s+", "", raw_model.strip(), flags=re.IGNORECASE)
    m = re.sub(r"\s+Fiyat\s+Listesi$", "", m, flags=re.IGNORECASE).strip()
    m = UPPER_CODES.sub(lambda mm: mm.group(1).upper(), m)
    m = re.sub(r"\b(\d+H)\b", lambda mm: mm.group(1).lower(), m, flags=re.IGNORECASE)
    if fuel == "Hybrid" and "hybrid" not in m.lower():
        m = f"{m} Hybrid"
    return m


def _normalize_fuel(raw_fuel: str, model_hint: str = "") -> str:
    low = (raw_fuel or "").lower()
    if "elektrik" in low or "rz" in model_hint.lower():
        return "Elektrik"
    if "dizel" in low:
        return "Dizel"
    if "hibrit" in low or "hybrid" in low or low in ("", "-"):
        return "Hybrid"
    # Lexus Turkey lineup (LBX, NX, RX, LM) is exclusively Hybrid/Electric even when aggregators mislabel Benzin
    if any(code in model_hint.upper() for code in ("LBX", "NX", "RX", "LM", "ES", "UX", "LS")):
        return "Hybrid"
    return "Benzin"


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

        list_val, list_raw = _parse_try_price(anahtar_teslim)
        camp_val, camp_raw = _parse_try_price(kampanyali2 or kampanyali)
        if list_val is None and camp_val is None:
            continue

        price_val = list_val if list_val is not None else camp_val
        price_str = list_raw if list_val is not None else camp_raw
        campaign_price = camp_val if (list_val is not None and camp_val is not None and camp_val < list_val) else None

        fuel = _normalize_fuel("Hybrid", govde)
        gear = "Manuel" if "manuel" in vites.lower() else "Otomatik"
        model_name = _normalize_lexus_model(govde.title(), fuel)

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

        engine = motor_hacmi if motor_hacmi else (vites if vites else "Hibrit")
        raw_name = f"{trim_raw} {motor_hacmi} {vites}".strip()

        item = {
            "brand": "Lexus",
            "model": model_name,
            "type": "trim",
            "model_year": "2026",
            "raw_name": raw_name[:100],
            "trim_name": trim_name.title() if trim_name.upper() not in ["F SPORT", "GS"] else trim_name,
            "engine": engine,
            "gear": gear,
            "fuel": fuel,
            "price": price_val,
            "currency": "TRY",
            "raw_price": price_str,
        }
        if campaign_price is not None:
            item["campaign_price"] = campaign_price
        results.append(item)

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

        mots = requests.get(m.group(0), headers=HEADERS, timeout=15).json()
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

        price_val, raw_price = _parse_try_price(price_text)
        if price_val is None:
            continue

        if model.upper() in seen:
            continue
        seen.add(model.upper())

        engine, gear, fuel = _fetch_base_motorization(link)
        model_label = _normalize_lexus_model(model, fuel)

        results.append({
            "brand": "Lexus",
            "model": model_label,
            "type": "trim",
            "model_year": "2026",
            "raw_name": f"Lexus {model} {engine} ({price_text})"[:100],
            "trim_name": "Başlangıç",
            "engine": engine,
            "gear": gear,
            "fuel": fuel,
            "price": price_val,
            "currency": "TRY",
            "raw_price": raw_price,
        })

    return results


def _split_lexus_version(model_base: str, version_text: str) -> tuple[str, str]:
    """Splits a Lexus version string (e.g. 'RX 500h AWD F Sport') into (trim_name, engine)."""
    base_code = model_base.upper().replace(" HYBRID", "").strip()
    clean = re.sub(rf"^{re.escape(base_code)}\b\s*", "", version_text.strip(), flags=re.IGNORECASE).strip()

    powertrain_m = re.match(r"^(\d{3}h)\s*(AWD|4x4|4x2|2WD)?\s*(.*)$", clean, flags=re.IGNORECASE)
    if powertrain_m:
        code = powertrain_m.group(1).lower()
        drive = (powertrain_m.group(2) or "").strip()
        rest = (powertrain_m.group(3) or "").strip()
        if code == "500h":
            eng = f"500h 2.4L Turbo Hybrid {drive or 'AWD'}".strip()
        elif code == "350h":
            eng = f"350h 2.5L Hybrid {drive or '4x4'}".strip()
        elif code == "450h":
            eng = f"450h+ 2.5L Plug-in Hybrid {drive or 'AWD'}".strip()
        else:
            eng = f"{code} Hybrid {drive}".strip()
        trim_name = rest if rest else "Standart"
        return trim_name, re.sub(r"\s+", " ", eng)

    # e.g. LBX / LBX Elegant / Elegant 1.5L Hybrid, e-CVT
    eng_m = re.search(r"(\d\.\d\s*L\s*Hybrid(?:,\s*e-?CVT)?)", clean, flags=re.IGNORECASE)
    if eng_m:
        eng = re.sub(r"\s+", " ", eng_m.group(1)).strip()
        trim_name = (clean[: eng_m.start()] + clean[eng_m.end() :]).strip(" ,-")
        return (trim_name or base_code), eng

    if base_code == "LBX":
        return (clean or "LBX"), "1.5L Hybrid 4x2"
    if base_code in ("NX", "RX", "LM"):
        return (clean or "Standart"), "2.5L Hybrid 4x4"
    return (clean or "Standart"), "Hibrit"


def _parse_otodexa_lexus(html: str) -> list[dict]:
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

            version_raw = rest[0]
            price_val, raw_price = _parse_try_price(rest[-1])
            if price_val is None:
                continue

            fuel_raw = rest[1] if len(rest) >= 3 else "Hibrit"
            gear_raw = rest[2] if len(rest) >= 4 else "Otomatik"

            fuel = _normalize_fuel(fuel_raw, model_cell)
            gear = "Manuel" if "manuel" in gear_raw.lower() else "Otomatik"
            model_name = _normalize_lexus_model(model_cell, fuel)
            trim_name, engine = _split_lexus_version(model_name, version_raw)

            key = (model_name, trim_name.lower(), int(price_val))
            if key in seen:
                continue
            seen.add(key)

            results.append({
                "brand": "Lexus",
                "model": model_name,
                "type": "trim",
                "model_year": "2026",
                "raw_name": f"{version_raw} {engine}"[:100],
                "trim_name": trim_name,
                "engine": engine,
                "gear": gear,
                "fuel": fuel,
                "price": price_val,
                "currency": "TRY",
                "raw_price": raw_price,
            })

    return results


def _parse_sifiraracal_lexus(html: str) -> list[dict]:
    soup = BeautifulSoup(html, "lxml")
    results = []
    seen = set()
    current_model_title = ""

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
                    current_model_title = prev.get_text(" ", strip=True)
                    break
                p = p.parent
            continue

        if len(cols) < 5 or not current_model_title:
            continue

        version_raw = cols[0]
        gear_raw = cols[2]
        fuel_raw = cols[3]
        price_val, raw_price = _parse_try_price(cols[4])
        if price_val is None:
            continue
        camp_val, _ = _parse_try_price(cols[5]) if len(cols) > 5 else (None, "")

        fuel = _normalize_fuel(fuel_raw, current_model_title)
        gear = "Manuel" if "manuel" in gear_raw.lower() else "Otomatik"
        model_name = _normalize_lexus_model(current_model_title, fuel)
        trim_name, engine = _split_lexus_version(model_name, version_raw)

        key = (model_name, trim_name.lower(), int(price_val))
        if key in seen:
            continue
        seen.add(key)

        item = {
            "brand": "Lexus",
            "model": model_name,
            "type": "trim",
            "model_year": "2026",
            "raw_name": f"{version_raw} {engine}"[:100],
            "trim_name": trim_name,
            "engine": engine,
            "gear": gear,
            "fuel": fuel,
            "price": price_val,
            "currency": "TRY",
            "raw_price": raw_price,
        }
        if camp_val is not None and camp_val < price_val:
            item["campaign_price"] = camp_val
        results.append(item)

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

    # 2. Yedek kaynak: lexus.com.tr resmi katalog başlangıç fiyatları
    if not results:
        try:
            resp = requests.get(CATALOG_URL, headers=HEADERS, timeout=20)
            print(f"  [Catalog] HTTP {resp.status_code}, {len(resp.content)} bytes")
            if resp.status_code == 200:
                results = _parse_catalog_fallback(resp.text)
                if results:
                    source = "Lexus Türkiye Resmi Katalog"
        except Exception as e:
            print(f"  [Catalog] Hata: {e}")

    # 3. Güncel fiyat listesi yedeği: otodexa.ai (resmi sitede fiyatlar kapatıldığında)
    if not results:
        try:
            resp = requests.get(OTODEXA_URL, headers=HEADERS, timeout=20)
            print(f"  [Otodexa] HTTP {resp.status_code}, {len(resp.content)} bytes")
            if resp.status_code == 200:
                results = _parse_otodexa_lexus(resp.text)
                if results:
                    source = "Otodexa Lexus TR Fiyat Listesi"
        except Exception as e:
            print(f"  [Otodexa] Hata: {e}")

    # 4. İkincil fiyat listesi yedeği: sifiraracal.com
    if not results:
        try:
            resp = requests.get(SIFIRARACAL_URL, headers=HEADERS, timeout=20)
            print(f"  [Sifiraracal] HTTP {resp.status_code}, {len(resp.content)} bytes")
            if resp.status_code == 200:
                results = _parse_sifiraracal_lexus(resp.text)
                if results:
                    source = "Sifiraracal Lexus TR Fiyat Listesi"
        except Exception as e:
            print(f"  [Sifiraracal] Hata: {e}")

    out_path = Path(__file__).resolve().parent / "data" / "lexus_data.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    print(f"\n[Lexus] Kaynak: {source or 'Yok'} — Toplam {len(results)} fiyat kaydi bulundu.")
    for r in results:
        print(
            f"  [{r['model']}] ({r['model_year']}) {r['trim_name']} | "
            f"{r['engine']} | {r['gear']} | {r['fuel']} | {r['price']:,.0f} TL"
        )

    if not results:
        print("[Lexus] Hiçbir kaynaktan fiyat alınamadı; mevcut veri dosyası korunuyor.")
        sys.exit(1)

    tmp_path = out_path.with_suffix(".json.tmp")
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)
    os.replace(tmp_path, out_path)


if __name__ == "__main__":
    scrape_lexus()
