"""Ford Türkiye scraper — Resmi carPriceListNewUI JSON API (Playwright kaldırıldı)."""

from __future__ import annotations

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


BRAND = "Ford"
API_BASE = "https://www.ford.com.tr/fwebapi/main/carPriceListNewUI"
CATEGORIES = [
    ("Binek", "Binek"),
]


def _parse_int_price(raw: Any) -> Optional[float]:
    if raw is None:
        return None
    s = str(raw).strip()
    if not s:
        return None
    s = re.sub(r"[,.]00\s*$", "", s)
    digits = re.sub(r"[^\d]", "", s)
    if not digits:
        return None
    val = float(digits)
    return val if 300_000 <= val <= 150_000_000 else None


def _map_fuel(raw: str, desc: str) -> str:
    t = tr_lower(f"{raw or ''} {desc or ''}")
    if "hibrit" in t or "hybrid" in t or "phev" in t or "mhev" in t:
        return "Hybrid"
    if "elektrik" in t or "electric" in t or "gen-e" in t or "mach-e" in t or "kw" in t and "ecoboost" not in t and "ecoblue" not in t:
        return "Elektrik"
    if "dizel" in t or "diesel" in t or "ecoblue" in t:
        return "Dizel"
    return "Benzin"


def _map_gear(raw: str, fuel: str) -> str:
    if fuel == "Elektrik":
        return "Otomatik"
    t = tr_lower(raw or "")
    if any(k in t for k in ("otomatik", "auto", "powershift", "e-cvt", "cvt", "dct", "a/t")):
        return "Otomatik"
    if "manuel" in t or "manual" in t or "m/t" in t:
        return "Manuel"
    return "Otomatik" if fuel == "Hybrid" else "Manuel"


def _format_tl(val: float) -> str:
    return f"{int(round(val)):,}".replace(",", ".") + " TL"


def scrape_ford() -> List[Dict[str, Any]]:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print("=== Ford Scraper Başlıyor (Resmi JSON API) ===")

    default_year = str(datetime.now().year)
    results: List[Dict[str, Any]] = []
    seen = set()

    for api_cartype, vehicle_category in CATEGORIES:
        url = f"{API_BASE}?searchparam=&cartype={api_cartype}"
        try:
            resp = Fetcher.get(url, stealthy_headers=True, follow_redirects=True, timeout=25)
            raw_text = (
                resp.body.decode("utf-8", errors="replace")
                if isinstance(resp.body, (bytes, bytearray))
                else str(resp.body)
            )
            m = re.search(r"\{.*\}", raw_text, re.S)
            payload = json.loads(m.group(0)) if m else {}
            models = payload.get("carPriceList") or []
            print(f"  {api_cartype}: {len(models)} model alındı")
        except Exception as exc:
            print(f"  [WARN] {api_cartype} alınamadı: {exc}")
            continue

        for model_obj in models:
            model_name = re.sub(r"^(?:Yeni|YENİ)\s+", "", (model_obj.get("modelName") or "").strip(), flags=re.I)
            if not model_name:
                continue

            entities = model_obj.get("entities") or []
            # Keep the newest model year per model (matching ford.com.tr/fiyat-listesi/otomobil)
            years_avail = sorted(
                {
                    str(e.get("modelYear") or "").strip()
                    for e in entities
                    if e.get("modelYear")
                    and (
                        _parse_int_price(e.get("deliveredTurnkeyListPrice"))
                        or _parse_int_price(e.get("campaignedTurnkeyPrice"))
                    )
                },
                reverse=True,
            )
            allowed_years = {years_avail[0]} if years_avail else {default_year}

            for ent in entities:
                myear = str(ent.get("modelYear") or default_year).strip()
                if allowed_years and myear not in allowed_years:
                    continue

                list_price = _parse_int_price(ent.get("deliveredTurnkeyListPrice"))
                camp_price = _parse_int_price(ent.get("campaignedTurnkeyPrice"))
                if not list_price and camp_price:
                    list_price = camp_price
                    camp_price = None
                if not list_price:
                    continue
                if camp_price and camp_price >= list_price:
                    camp_price = None

                series = (ent.get("series") or "").strip()
                body = (ent.get("body") or "").strip()
                capacity = (ent.get("capacity") or "").strip()
                engine = (ent.get("engine") or "").strip()
                desc = (ent.get("entityDescription") or "").strip()
                fuel = _map_fuel(ent.get("fuelType") or "", f"{model_name} {engine} {desc}")
                gear = _map_gear(ent.get("gearbox") or desc, fuel)

                trim_parts = [p for p in (series, body if vehicle_category == "Ticari" else "", capacity if vehicle_category == "Ticari" else "") if p]
                trim_name = " · ".join(trim_parts) if trim_parts else "Standart"
                raw_name = f"{model_name} {trim_name} {engine}".strip()
                if not engine or engine == "-":
                    engine = "Elektrik Motor" if fuel == "Elektrik" else "Standart Motor"

                dedup_key = (vehicle_category, model_name, trim_name, engine, gear, myear, list_price)
                if dedup_key in seen:
                    continue
                seen.add(dedup_key)

                item: Dict[str, Any] = {
                    "brand": BRAND,
                    "model": model_name,
                    "vehicle_category": vehicle_category,
                    "type": "trim",
                    "model_year": myear,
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

    out_path = Path(__file__).resolve().parent / "data" / "ford_data.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    normalized = normalize_rows(results)
    if normalized:
        out_path.write_text(json.dumps(normalized, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"\n[{BRAND}] Toplam {len(normalized)} fiyat kaydı yazıldı (JSON API, 0 Playwright).")
    else:
        print(f"[{BRAND}] Hiçbir fiyat kaydı bulunamadı!")
    return normalized


if __name__ == "__main__":
    scrape_ford()
