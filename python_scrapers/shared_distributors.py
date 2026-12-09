"""Shared distributor parsers for multi-brand automotive portals & HTTP-first table scrapers.

Consolidates duplicate per-brand scrapers so a single parser update fixes every brand
hosted on the same distributor backend:
- Renault Mais Group (`best.renault.com.tr`): Renault, Dacia
- Tofaş ARJ (`arjfiyat.tofas.com.tr`): Alfa Romeo, Jeep
- Chery Omoda/Jaecoo (`omodajaecoo.com.tr`): Omoda, Jaecoo
- Lightweight HTTP HTML Table Parser (`Fetcher.get` first, StealthyFetcher fallback): BYD, Suzuki
"""

from __future__ import annotations

import json
import re
import sys
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests
from bs4 import BeautifulSoup
from scrapling.fetchers import Fetcher

from scraper_core import atomic_write_json, fetcher_get_with_retry
from utils import parse_trim_data, tr_lower, tr_upper


SCRAPER_DIR = Path(__file__).resolve().parent
DATA_DIR = SCRAPER_DIR / "data"

HTTP_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
}


def _write_brand_json(output_filename: str, rows: List[Dict[str, Any]], brand_name: str) -> int:
    return atomic_write_json(output_filename, rows, brand_name)


def _format_tl(val: float | int) -> str:
    return f"{int(round(val)):,}".replace(",", ".") + " TL"


def _normalize_fuel(raw: str) -> str:
    f = tr_lower(raw).strip()
    if "hibrit" in f or "hybrid" in f or "benzin-elektrik" in f or "phev" in f or "mhev" in f:
        return "Hybrid"
    if "elektrik" in f or "electric" in f or f == "ev":
        return "Elektrik"
    if "dizel" in f or "diesel" in f:
        return "Dizel"
    if "lpg" in f:
        return "Benzin"
    return "Benzin"


def _normalize_gear(raw: str, fuel: str) -> str:
    if fuel == "Elektrik":
        return "Otomatik"
    g = tr_lower(raw).strip()
    if any(k in g for k in ("otomatik", "auto", "dct", "dsg", "cvt", "edc", "e-dct", "kavramalı", "at")):
        return "Otomatik"
    if g == "" and fuel == "Hybrid":
        return "Otomatik"
    return "Manuel"


def _turkish_title(text: str) -> str:
    words = text.split()
    out: List[str] = []
    for w in words:
        uw = tr_upper(w)
        if uw == "4XE":
            out.append("4xe")
        elif uw == "E-HYBRID":
            out.append("E-Hybrid")
        elif uw in ("ELEKTRİKLİ", "ELEKTRIKLI"):
            out.append("Elektrikli")
        elif len(w) <= 3 and uw == w:
            out.append(w)
        else:
            out.append(tr_upper(w[0]) + tr_lower(w[1:]) if len(w) > 1 else tr_upper(w))
    return " ".join(out)


# ==============================================================================
# 1. RENAULT MAIS PORTAL (Renault + Dacia) — Pure JSON API, Zero Playwright
# ==============================================================================
def scrape_renault_mais(
    brand_name: str,
    output_filename: str,
    brand_param: str = "",
) -> List[Dict[str, Any]]:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    query = f"brand={brand_param}&cat=" if brand_param else "cat="
    api_url = f"https://best.renault.com.tr/wp-json/service/v1/CatFiyatData?{query}"
    print(f"=== {brand_name} Scraper Başlıyor (Renault Mais JSON API) ===")

    page = Fetcher.get(api_url, stealthy_headers=True, follow_redirects=True, timeout=25)
    raw_body = page.body.decode("utf-8", errors="replace") if isinstance(page.body, (bytes, bytearray)) else str(page.body)
    payload = json.loads(raw_body)
    data = payload.get("results", []) if isinstance(payload, dict) else []
    print(f"  API'den {len(data)} kayıt geldi")

    results: List[Dict[str, Any]] = []
    for item in data:
        ticari_binek = (item.get("TicariBinek") or "Binek").strip()
        vehicle_category = "Ticari" if tr_lower(ticari_binek) == "ticari" else "Binek"

        model_adi = (item.get("ModelAdi") or "").strip()
        versiyon_adi = (item.get("VersiyonAdi") or "").strip()
        ekipman_adi = (item.get("EkipmanAdi") or "").strip()
        model_yili = str(item.get("ModelYili") or datetime.now().year).strip()
        antes_fiyati = item.get("AntesFiyati")
        yakit_tipi = item.get("YakitTipi") or ""
        vites_tipi = item.get("VitesTipi") or ""

        if not model_adi or not antes_fiyati:
            continue

        try:
            price_val = round(float(antes_fiyati))
            if price_val < 100_000:
                continue
        except (ValueError, TypeError):
            continue

        # Clean model name: strip leading 'Yeni ' & trailing 'ELEKTRİKLİ'
        model_name = re.sub(r"^(?:Yeni|YENİ)\s+", "", model_adi, flags=re.I).strip()
        model_name = re.sub(r"\s*ELEKTRİKLİ\s*$", "", model_name, flags=re.I).strip()

        fuel = _normalize_fuel(yakit_tipi)
        gear = _normalize_gear(vites_tipi, fuel)

        raw_name = versiyon_adi
        if ekipman_adi:
            trim_name = _turkish_title(ekipman_adi)
        else:
            parsed_fb = parse_trim_data(raw_name, model_name)
            trim_name = parsed_fb.get("trim_name") or raw_name or "Baz Donanım"

        engine = raw_name
        if ekipman_adi:
            engine = re.sub(re.escape(ekipman_adi), "", engine, flags=re.I).strip()
        engine = re.sub(r"\s+", " ", engine).strip(" -/().,") or "Standart Motor"

        results.append(
            {
                "brand": brand_name,
                "model": model_name,
                "vehicle_category": vehicle_category,
                "type": "trim",
                "model_year": model_yili,
                "raw_name": raw_name[:110],
                "trim_name": trim_name,
                "engine": engine[:60],
                "gear": gear,
                "fuel": fuel,
                "price": float(price_val),
                "currency": "TRY",
                "raw_price": _format_tl(price_val),
            }
        )

    _write_brand_json(output_filename, results, brand_name)
    return results



# ==============================================================================
# 2. TOFAŞ ARJ PORTAL (Alfa Romeo + Jeep) — Pure HTTP, Shared Parser
# ==============================================================================
def _extract_el_text(element) -> str:
    texts = element.xpath(".//text()").getall()
    return " ".join(t.strip() for t in texts if t.strip())


def _parse_tl_text(text: str, min_val: int = 100_000) -> Optional[float]:
    if not text or ("TL" not in text.upper() and "₺" not in text):
        return None
    clean = re.sub(r"[,.]00\D*$", "", text)
    digits = re.sub(r"[^\d]", "", clean)
    if digits and int(digits) >= min_val:
        return float(digits)
    return None


def scrape_tofas_arj(
    brand_name: str,
    brand_slug: str,
    output_filename: str,
    model_map: Optional[Dict[str, str]] = None,
) -> List[Dict[str, Any]]:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    url = f"https://arjfiyat.tofas.com.tr/pricelists?brand={brand_slug}"
    print(f"=== {brand_name} Scraper Başlıyor (Tofaş ARJ Ortak Parser) ===")
    default_year = str(datetime.now().year)
    results: List[Dict[str, Any]] = []
    seen = set()

    page = Fetcher.get(url, stealthy_headers=True, follow_redirects=True, verify=True, timeout=25)
    tables = page.css("table")
    print(f"  Status: {page.status}, {len(tables)} tablo bulundu")

    for table in tables:
        header_texts = [_extract_el_text(h).strip() for h in table.css("th")]
        if len(header_texts) < 6 or "Model" not in header_texts[0]:
            continue

        # Model name from nearest preceding h1
        current_model = brand_name
        for h1 in reversed(table.xpath("preceding::h1")):
            txt = _extract_el_text(h1).strip()
            if tr_lower(txt) != "model" and len(txt) > 2:
                clean = re.sub(r"^(?:YENİ|YENI)\s+", "", txt, flags=re.I).strip()
                clean = re.sub(rf"^{re.escape(brand_name)}\s+", "", clean, flags=re.I).strip()
                clean = re.sub(r"%100\s*", "", clean).strip()
                clean = re.sub(r"\s+", " ", clean).strip()
                if model_map:
                    key_ascii = tr_upper(clean).replace("İ", "I")
                    key_tr = tr_upper(clean)
                    if key_ascii in model_map:
                        current_model = model_map[key_ascii]
                    elif key_tr in model_map:
                        current_model = model_map[key_tr]
                    else:
                        current_model = _turkish_title(clean)
                else:
                    current_model = _turkish_title(clean)
                break

        for row in table.css("tr"):
            cells = row.css("td")
            if len(cells) < 6:
                continue

            raw_model_name = _extract_el_text(cells[0])
            donanim = _extract_el_text(cells[2])
            sanziman = _extract_el_text(cells[3])
            yakit = _extract_el_text(cells[4])
            list_val = _parse_tl_text(_extract_el_text(cells[5]))
            camp_val = _parse_tl_text(_extract_el_text(cells[6])) if len(cells) >= 7 else None

            if not list_val and camp_val:
                list_val = camp_val
                camp_val = None
            if not list_val:
                continue
            if camp_val and camp_val >= list_val:
                camp_val = None

            fuel = _normalize_fuel(yakit)
            gear = _normalize_gear(sanziman, fuel)
            trim_name = donanim.strip() or "Standart"
            raw_name = raw_model_name.strip()

            engine_text = raw_name
            for remove_word in (
                current_model,
                brand_name,
                "YENİ",
                "YENI",
                "%100",
                "ELEKTRİKLİ",
                "ELEKTRIKLI",
                "ELEKTRİK",
                "ELEKTRIK",
            ):
                engine_text = re.sub(r"\b" + re.escape(remove_word) + r"\b", "", engine_text, flags=re.I)
            if trim_name != "Standart":
                engine_text = re.sub(re.escape(trim_name), "", engine_text, flags=re.I)
            engine_text = re.sub(r"\s+", " ", engine_text).strip(" -/(),.")
            if not engine_text:
                engine_text = "Elektrik Motor" if fuel == "Elektrik" else "Standart Motor"

            dedup_key = (current_model, trim_name, raw_name, list_val)
            if dedup_key in seen:
                continue
            seen.add(dedup_key)

            item: Dict[str, Any] = {
                "brand": brand_name,
                "model": current_model,
                "type": "trim",
                "model_year": default_year,
                "raw_name": raw_name[:120],
                "trim_name": trim_name,
                "engine": engine_text[:60],
                "gear": gear,
                "fuel": fuel,
                "price": list_val,
                "currency": "TRY",
                "raw_price": _format_tl(list_val),
            }
            if camp_val:
                item["campaign_price"] = camp_val
                item["raw_campaign_price"] = _format_tl(camp_val)
            results.append(item)

    _write_brand_json(output_filename, results, brand_name)
    return results



# ==============================================================================
# 3. OMODA & JAECOO PORTAL (omodajaecoo.com.tr) — Pure HTTP, Shared Parser
# ==============================================================================
def scrape_omoda_jaecoo(
    brand_name: str,
    model_prefix_upper: str,
    output_filename: str,
) -> List[Dict[str, Any]]:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    url = "https://www.omodajaecoo.com.tr/fiyat-listesi/"
    print(f"=== {brand_name} Scraper Başlıyor (Omoda/Jaecoo Ortak Parser) ===")

    resp = requests.get(url, headers=HTTP_HEADERS, timeout=25)
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "lxml")

    results: List[Dict[str, Any]] = []
    tables = soup.select("div.dvmd_tm_table")
    print(f"  {len(tables)} Divi fiyat tablosu bulundu")

    def detect_model(row_el, version_text: str) -> str:
        parts = [version_text]
        if row_el:
            for img in row_el.select("img"):
                for attr in ("nitro-lazy-src", "data-src", "src", "alt", "title"):
                    val = img.get(attr) or ""
                    if val and not val.startswith("data:"):
                        parts.append(val)
            for h in row_el.select("h1, h2, h3, h4"):
                parts.append(h.get_text(" ", strip=True))
        blob = " ".join(parts).lower()
        if "omoda-7" in blob or "omoda 7" in blob or "omoda7" in blob:
            return "OMODA 7"
        if "omoda-e5" in blob or "omoda e5" in blob:
            return "OMODA E5"
        if "omoda-5" in blob or "omoda 5" in blob or "omoda5" in blob:
            return "OMODA 5"
        if "jaecoo-8" in blob or "jaecoo 8" in blob or "jaecoo8" in blob:
            return "JAECOO 8"
        if "jaecoo-7" in blob or "jaecoo 7" in blob or "jaecoo7" in blob or "jaecoo" in blob:
            return "JAECOO 7"
        return ""

    for table in tables:
        row_container = table.find_parent(class_="et_pb_row")
        model_year = str(datetime.now().year)

        for tr in table.select("div.dvmd_tm_trow"):
            cells = [c.get_text(" ", strip=True) for c in tr.select("div.dvmd_tm_tcell")]
            if len(cells) < 2:
                continue

            if "versiyon" in tr_lower(cells[0]):
                ym = re.search(r"(202[4-9])", " ".join(cells))
                if ym:
                    model_year = ym.group(1)
                continue

            version = cells[0].strip()
            drivetrain = cells[1].strip() if len(cells) > 1 else ""
            gear_text = cells[2].strip() if len(cells) > 2 else ""
            fuel_text = cells[3].strip() if len(cells) > 3 else ""
            engine_text = cells[4].strip() if len(cells) > 4 else ""
            price_val = _parse_tl_text(cells[-1], min_val=500_000)

            if not price_val or not version:
                continue

            model_name = detect_model(row_container, version)
            if not model_name.upper().startswith(model_prefix_upper):
                continue

            drive_m = re.search(r"\b(4x2|4x4)\b", drivetrain, re.I)
            trim_name = f"{version} {drive_m.group(1).lower()}" if drive_m else version
            raw_name = f"{model_name} {trim_name} {engine_text}".strip()

            results.append(
                {
                    "brand": brand_name,
                    "model": model_name,
                    "type": "trim",
                    "model_year": model_year,
                    "raw_name": raw_name[:120],
                    "trim_name": trim_name,
                    "engine": engine_text or "Standart Motor",
                    "gear": "Manuel" if "manuel" in tr_lower(gear_text) else "Otomatik",
                    "fuel": _normalize_fuel(fuel_text),
                    "price": price_val,
                    "currency": "TRY",
                    "raw_price": _format_tl(price_val),
                }
            )

    _write_brand_json(output_filename, results, brand_name)
    return results



# ==============================================================================
# 4. LIGHTWEIGHT HTTP-FIRST HTML TABLE SCRAPER (BYD, Suzuki) — Zero Playwright!
# ==============================================================================
def scrape_http_table_brand(
    brand_name: str,
    url: str,
    output_filename: str,
    min_price: int = 200_000,
    allow_stealth_fallback: bool = True,
    model_normalizer=None,
) -> List[Dict[str, Any]]:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    print(f"=== {brand_name} Scraper Başlıyor (Hafif HTTP Tablo Parser) ===")

    def parse_page_tables(page) -> List[Dict[str, Any]]:
        tables = page.css("table")
        results: List[Dict[str, Any]] = []
        seen = set()
        page_title = page.xpath("//title/text()").get(default="").strip()
        bad_kws = (
            "fiyat",
            "specification",
            "kampanya",
            "sıfır",
            "fırsat",
            "aylık",
            "listesi",
            "özellikler",
        )

        for table in tables:
            header_nodes = table.xpath("preceding::h2 | preceding::h3 | preceding::h1 | preceding::h4")
            model_name = ""
            if header_nodes:
                for node in reversed(header_nodes):
                    txt = re.sub(r"\s+", " ", " ".join(node.xpath(".//text()").getall())).strip()
                    if len(txt) > 2 and not any(kw in tr_lower(txt) for kw in bad_kws):
                        model_name = txt
                        break

            if not model_name or "fiyat" in tr_lower(model_name):
                caption = table.css("caption::text").get(default="").strip()
                if len(caption) > 2 and not any(kw in tr_lower(caption) for kw in bad_kws):
                    model_name = caption
                else:
                    th_texts = " ".join(table.css("th::text").getall()).strip()
                    if len(th_texts) > 2:
                        model_name = th_texts.split("\n")[0][:50]

            if any(kw in tr_lower(model_name) for kw in bad_kws):
                model_name = ""
            if not model_name or len(model_name) < 2:
                model_name = page_title if not any(kw in tr_lower(page_title) for kw in bad_kws) else brand_name

            table_text = " ".join(table.css("th::text, td::text").getall()).upper()
            model_year = str(datetime.now().year)
            for y in ("2026", "2025", "2024"):
                if y in table_text:
                    model_year = y
                    break

            for row in table.css("tr"):
                cells = row.xpath(".//td | .//th")
                if len(cells) < 2:
                    continue
                texts = [
                    re.sub(r"\s+", " ", " ".join(c.xpath(".//text()").getall())).strip()
                    for c in cells
                ]
                raw_name = texts[0]
                if not raw_name or len(raw_name) < 3:
                    continue
                if any(
                    j in tr_lower(raw_name)
                    for j in ("versiyon", "model", "anahtar teslim", "fiyat", "kampanya", "tavsiye edilen")
                ):
                    continue

                prices: List[float] = []
                for cell_txt in texts[1:]:
                    m = re.search(r"(\d{1,3}(?:\.\d{3}){2})", cell_txt)
                    if m:
                        val = float(m.group(1).replace(".", ""))
                        if min_price <= val <= 150_000_000:
                            prices.append(val)

                if not prices:
                    continue

                list_price = max(prices)
                campaign_price = min(prices) if len(prices) >= 2 and min(prices) < list_price else None

                # If row has a model name in column 0 and trim in column 1 (like BYD's 4-col table)
                effective_model = model_name
                effective_raw = raw_name
                if len(texts) >= 3 and not re.search(r"\d{1,3}\.\d{3}\.\d{3}", texts[1]) and len(texts[1]) >= 2:
                    if effective_model == brand_name or "byd" in tr_lower(raw_name):
                        effective_model = raw_name
                        effective_raw = f"{raw_name} {texts[1]}".strip()

                if callable(model_normalizer):
                    effective_model = model_normalizer(effective_model, effective_raw)

                parsed = parse_trim_data(effective_raw, effective_model)
                dedup_key = (effective_model, parsed["trim_name"], effective_raw, list_price)
                if dedup_key in seen:
                    continue
                seen.add(dedup_key)

                item: Dict[str, Any] = {
                    "brand": brand_name,
                    "model": effective_model,
                    "type": "trim",
                    "model_year": model_year,
                    "raw_name": effective_raw[:120],
                    "trim_name": parsed["trim_name"],
                    "engine": parsed["engine"][:60],
                    "gear": parsed["gear"],
                    "fuel": parsed["fuel"],
                    "price": list_price,
                    "currency": "TRY",
                    "raw_price": _format_tl(list_price),
                }
                if campaign_price:
                    item["campaign_price"] = campaign_price
                    item["raw_campaign_price"] = _format_tl(campaign_price)
                results.append(item)

        return results

    results: List[Dict[str, Any]] = []
    try:
        http_page = Fetcher.get(url, stealthy_headers=True, follow_redirects=True, timeout=25)
        results = parse_page_tables(http_page)
        print(f"  Hafif HTTP ile {len(results)} kayıt çekildi (Playwright kullanılmadı).")
    except Exception as exc:
        print(f"  [WARN] Hafif HTTP denemesi başarısız: {exc}")

    # Fallback to StealthyFetcher ONLY if HTTP returned 0 records
    if not results and allow_stealth_fallback:
        print("  [FALLBACK] StealthyFetcher deneniyor...")
        from scrapling.fetchers import StealthyFetcher

        StealthyFetcher.adaptive = True
        page = StealthyFetcher.fetch(url, headless=True, timeout=60000)
        results = parse_page_tables(page)

    _write_brand_json(output_filename, results, brand_name)
    return results



# ==============================================================================
# 5. DOĞUŞ OTO SEAT / CUPRA PORTAL (seat.com.tr + cupraofficial.com.tr)
# ==============================================================================
def scrape_dogus_seat_cupra(
    brand_name: str,
    url: str,
    output_filename: str,
    strip_prefix: str,
) -> List[Dict[str, Any]]:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    print(f"=== {brand_name} Scraper Başlıyor (Doğuş Seat/Cupra Ortak Parser) ===")
    default_year = str(datetime.now().year)
    page = fetcher_get_with_retry(url, timeout=25)
    print(f"  Sayfa boyutu: {len(page.body)} byte")

    soup = BeautifulSoup(page.body, "html.parser")
    model_blocks = soup.select("div.price-model-detail-wrapper-content")
    print(f"  {len(model_blocks)} model bloğu bulundu")

    results: List[Dict[str, Any]] = []
    seen = set()

    for block in model_blocks:
        h1 = block.select_one("h1")
        if not h1:
            continue
        model_name = h1.get_text(strip=True)
        if model_name.upper().startswith(strip_prefix.upper() + " "):
            model_name = model_name[len(strip_prefix) + 1:].strip()
        if model_name.lower().startswith("yeni "):
            model_name = model_name[5:].strip()
        if not model_name:
            continue

        year_blocks = block.select("div.model-year-content[data-model-year]") or [block]
        for year_block in year_blocks:
            model_year = str(year_block.get("data-model-year") or default_year).strip()
            for row in year_block.select("div.table-row"):
                name_el = row.select_one(".model-name")
                details_el = row.select_one(".model-details")
                price_el = row.select_one(".price")

                trim_text = name_el.get_text(strip=True) if name_el else ""
                fuel_text = details_el.get_text(strip=True) if details_el else ""
                price_text = price_el.get_text(strip=True) if price_el else ""

                if not trim_text or not price_text:
                    continue
                price_val = _parse_tl_text(price_text)
                if not price_val:
                    continue

                ft = tr_lower(fuel_text)
                if "elektrik" in ft or "bev" in ft:
                    fuel = "Elektrik"
                elif any(k in ft for k in ("hibrit", "hybrid", "phev", "mhev")):
                    fuel = "Hybrid"
                elif any(k in ft for k in ("dizel", "diesel", "tdi")):
                    fuel = "Dizel"
                else:
                    fuel = "Benzin"

                parsed = parse_trim_data(trim_text, model_name)
                if fuel != "Benzin":
                    parsed["fuel"] = fuel
                if fuel == "Elektrik":
                    parsed["gear"] = "Otomatik"

                engine = parsed["engine"]
                if engine.lower() in ("benzin", "hibrit", "elektrikli", "standart motor", ""):
                    engine = "Standart Motor"

                key = (model_name, parsed["trim_name"], price_val, model_year)
                if key in seen:
                    continue
                seen.add(key)

                results.append(
                    {
                        "brand": brand_name,
                        "model": model_name,
                        "type": "trim",
                        "model_year": model_year,
                        "raw_name": trim_text[:100],
                        "trim_name": parsed["trim_name"],
                        "engine": engine,
                        "gear": parsed["gear"],
                        "fuel": parsed["fuel"],
                        "price": price_val,
                        "currency": "TRY",
                        "raw_price": _format_tl(price_val),
                    }
                )

    _write_brand_json(output_filename, results, brand_name)
    return results
