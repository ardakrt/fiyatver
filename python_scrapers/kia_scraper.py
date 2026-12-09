"""Kia Türkiye scraper — Saf HTTP inline AEM JS priceList parser (Playwright kaldırıldı)."""

from __future__ import annotations

import html as htmllib
import json
import re
import sys
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from scrapling.fetchers import Fetcher
from utils import tr_lower

try:
    from catalog_fields import normalize_rows
except ImportError:
    def normalize_rows(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        return rows


URL = "https://www.kia.com/tr/satis-merkezi/fiyat-listesi.html"
BRAND = "Kia"


def _parse_tl(raw: str) -> Optional[float]:
    if not raw:
        return None
    clean = re.sub(r"[,.]00\s*$", "", raw.strip())
    digits = re.sub(r"[^\d]", "", clean)
    if len(digits) < 6:
        return None
    val = float(digits)
    return val if 400_000 <= val <= 150_000_000 else None


def _map_fuel(raw: str, model_name: str) -> str:
    t = tr_lower(f"{raw} {model_name}")
    if any(k in t for k in ("hibrit", "hybrid", "phev", "mhev", "hev")):
        return "Hybrid"
    if any(k in t for k in ("elektrik", "electric", "ev2", "ev3", "ev4", "ev5", "ev6", "ev9", "niro ev")):
        return "Elektrik"
    if "dizel" in t or "diesel" in t:
        return "Dizel"
    return "Benzin"


def _map_gear(raw: str, fuel: str) -> str:
    if fuel == "Elektrik":
        return "Otomatik"
    g = tr_lower(raw)
    if any(k in g for k in ("otomatik", "dct", "amt", "cvt", "auto", "a/t", "e-cvt")):
        return "Otomatik"
    if "manuel" in g or "manual" in g:
        return "Manuel"
    return "Otomatik"


def _format_tl(val: float) -> str:
    return f"{int(round(val)):,}".replace(",", ".") + " TL"


def _parse_kia_embedded_js(html_text: str, default_year: str) -> List[Dict[str, Any]]:
    results: List[Dict[str, Any]] = []
    seen = set()

    for blk in re.findall(r"var\s+item\s*=\s*\{(.*?)\}\s*;", html_text, re.S):
        if "turnkeyPrice" not in blk:
            continue
        clean = re.sub(r"/\*.*?\*/", "", blk, flags=re.S)
        clean = re.sub(r"//[^\n]*", "", clean)

        fields: Dict[str, str] = {}
        for km in re.finditer(r"'([^']+)'\s*:\s*\"([^\"]*)\"", clean):
            fields[km.group(1)] = htmllib.unescape(km.group(2)).strip()

        if fields.get("isDisplay", "Y").upper() != "Y":
            continue

        model_name = (fields.get("modelDisplayName") or fields.get("modelName") or "").strip()
        if not model_name:
            continue

        list_price = _parse_tl(fields.get("turnkeyPrice", ""))
        camp_price = _parse_tl(fields.get("campaignPrice", ""))
        if not list_price and camp_price:
            list_price = camp_price
            camp_price = None
        if not list_price:
            continue
        if camp_price and camp_price >= list_price:
            camp_price = None

        trim_name = (fields.get("trimDisplayName") or fields.get("trimlName") or fields.get("trimCode") or "Standart").strip()
        engine_name = (fields.get("engineName") or "").strip()
        power = (fields.get("moterPower") or "").strip()
        power_unit = (fields.get("moterPowerUnit") or "PS").strip()
        fuel = _map_fuel(fields.get("fuelDisplayName") or fields.get("fuelName") or "", model_name)
        gear = _map_gear(fields.get("transmissionDisplayName") or fields.get("transmissionName") or "", fuel)
        model_year = (fields.get("tabYear") or default_year).strip()

        eng_parts = [p for p in (engine_name, f"{power} {power_unit}".strip() if power else "") if p and p != "-"]
        engine = " ".join(eng_parts).strip()
        if not engine:
            engine = "Elektrik Motor" if fuel == "Elektrik" else "Standart Motor"

        raw_name = (
            fields.get("modelDisplayNameStr")
            or f"{model_name} {trim_name} {engine}"
        ).strip()
        if trim_name.lower() not in raw_name.lower():
            raw_name = f"{raw_name} {trim_name}".strip()
        raw_name = re.sub(r"\s+", " ", raw_name)

        seat_m = re.search(r"\b(\d+\s*Koltuk)\b", raw_name, re.I)
        if seat_m and seat_m.group(1).lower() not in trim_name.lower():
            trim_name = f"{trim_name} ({seat_m.group(1)})".strip()

        dedup_key = (model_name, trim_name, engine, gear, model_year, list_price)
        if dedup_key in seen:
            continue
        seen.add(dedup_key)

        item: Dict[str, Any] = {
            "brand": BRAND,
            "model": model_name,
            "vehicle_category": "Binek",
            "type": "trim",
            "model_year": model_year,
            "raw_name": raw_name[:120],
            "trim_name": trim_name[:80],
            "engine": engine[:60],
            "gear": gear,
            "fuel": fuel,
            "price": list_price,
            "currency": "TRY",
            "raw_price": _format_tl(list_price),
        }
        if camp_price:
            item["campaign_price"] = camp_price
            item["raw_campaign_price"] = _format_tl(camp_price)
        results.append(item)

    return results


def scrape_kia() -> List[Dict[str, Any]]:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print("=== Kia Scraper Başlıyor (Saf HTTP Inline JS priceList) ===")
    default_year = str(datetime.now().year)

    http_page = Fetcher.get(URL, stealthy_headers=True, follow_redirects=True, timeout=25)
    results = _parse_kia_embedded_js(http_page.html_content or "", default_year)
    print(f"  Saf HTTP ile {len(results)} kayıt çekildi (0 Playwright).")

    out_path = Path(__file__).resolve().parent / "data" / "kia_data.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    normalized = normalize_rows(results)
    if normalized:
        out_path.write_text(json.dumps(normalized, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"[{BRAND}] Toplam {len(normalized)} benzersiz fiyat kaydı yazıldı.")
    else:
        print(f"[{BRAND}] Hiçbir fiyat kaydı bulunamadı!")
    return normalized


if __name__ == "__main__":
    scrape_kia()
