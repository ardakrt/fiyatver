"""Suzuki Türkiye otomobil scraper — Saf HTTP inline Bootstrap-Table parser (Playwright kaldırıldı)."""

from __future__ import annotations

import html as htmllib
import json
import re
import sys
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from scrapling.fetchers import Fetcher
from utils import parse_trim_data, tr_lower

try:
    from catalog_fields import normalize_rows
except ImportError:
    def normalize_rows(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        return rows


URL = "https://www.suzuki.com.tr/tr/otomobil/fiyat-listesi.html"
BRAND = "Suzuki"

MODEL_ALIASES = [
    ("vitara", "VITARA HİBRİT"),
    ("s-cross", "S-CROSS HİBRİT"),
    ("scross", "S-CROSS HİBRİT"),
    ("swift", "SWIFT HİBRİT"),
    ("jimny", "JIMNY"),
    ("ignis", "IGNIS HİBRİT"),
]


def _strip_tags(raw: str) -> str:
    txt = re.sub(r"<[^>]+>", " ", raw or "")
    txt = htmllib.unescape(txt)
    return re.sub(r"\s+", " ", txt).strip()


def _parse_price(raw: str) -> Optional[float]:
    m = re.search(r"(\d{1,3}(?:\.\d{3}){2})", raw or "")
    if not m:
        return None
    val = float(m.group(1).replace(".", ""))
    return val if 400_000 <= val <= 150_000_000 else None


def _resolve_model(title_text: str) -> str:
    low = tr_lower(title_text)
    for key, canonical in MODEL_ALIASES:
        if key in low:
            return canonical
    first = title_text.split()[0] if title_text.split() else "Suzuki"
    return first.upper()


def _map_gear(raw: str) -> str:
    g = tr_lower(raw)
    if any(k in g for k in ("otomatik", "cvt", "6at", "at", "auto")):
        return "Otomatik"
    if "manuel" in g or "mt" in g:
        return "Manuel"
    return "Otomatik"


def _map_fuel(raw_fuel: str, title: str) -> str:
    t = tr_lower(f"{raw_fuel} {title}")
    if any(k in t for k in ("mhev", "hibrit", "hybrid")):
        return "Hybrid"
    if "elektrik" in t:
        return "Elektrik"
    if "dizel" in t:
        return "Dizel"
    return "Benzin"


def _extract_table_years(page) -> Dict[str, str]:
    years: Dict[str, str] = {}
    default_year = str(datetime.now().year)
    for idx, tbl in enumerate(page.css("table"), start=1):
        tid = tbl.attrib.get("id") or f"table{idx}"
        head_text = " ".join(tbl.css("th::text").getall())
        m = re.search(r"\b(202[4-9])\b", head_text)
        years[tid] = m.group(1) if m else default_year
    return years


def _parse_bootstrap_js_arrays(html_text: str, table_years: Dict[str, str]) -> List[Dict[str, Any]]:
    default_year = str(datetime.now().year)
    results: List[Dict[str, Any]] = []
    seen = set()

    # Match `var data1 = [ ... ]` blocks used by bootstrapTable({data: data1})
    for arr_m in re.finditer(r"var\s+data(\d+)\s*=\s*\[(.*?)\]\s*;?\s*\n?\s*\$table\1\.bootstrapTable", html_text, re.S):
        tbl_num = arr_m.group(1)
        body = arr_m.group(2)
        model_year = table_years.get(f"table{tbl_num}", default_year)

        for obj_m in re.finditer(r"\{(.*?)\}", body, re.S):
            fields: Dict[str, str] = {}
            for fm in re.finditer(r"['\"](t\d+)['\"]\s*:\s*'([^']*)'|['\"](t\d+)['\"]\s*:\s*\"([^\"]*)\"", obj_m.group(1)):
                k = fm.group(1) or fm.group(3)
                v = fm.group(2) if fm.group(1) else fm.group(4)
                fields[k] = _strip_tags(v)

            raw_name = fields.get("t1", "").strip()
            if not raw_name:
                continue

            prices = [p for p in (_parse_price(fields.get("t5", "")), _parse_price(fields.get("t6", ""))) if p]
            if not prices:
                continue

            list_price = max(prices)
            campaign_price = min(prices) if len(prices) >= 2 and min(prices) < list_price else None

            model_name = _resolve_model(raw_name)
            parsed = parse_trim_data(raw_name, model_name)
            gear = _map_gear(fields.get("t2", "") or parsed.get("gear", ""))
            fuel = _map_fuel(fields.get("t3", ""), raw_name)
            traction = fields.get("t4", "").strip()

            trim_name = parsed.get("trim_name") or raw_name
            if traction and traction.lower() not in trim_name.lower() and traction.lower() not in raw_name.lower():
                trim_name = f"{trim_name} {traction}".strip()
            color_m = re.search(r"\((Tek Renk|Çift Renk)\)", raw_name, re.I)
            if color_m and color_m.group(1).lower() not in trim_name.lower():
                trim_name = f"{trim_name} ({color_m.group(1)})".strip()

            dedup_key = (model_name, trim_name, raw_name, model_year, list_price)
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
                "engine": (parsed.get("engine") or "Standart Motor")[:60],
                "gear": gear,
                "fuel": fuel,
                "price": list_price,
                "currency": "TRY",
                "raw_price": f"{int(round(list_price)):,}".replace(",", ".") + " TL",
            }
            if campaign_price:
                item["campaign_price"] = campaign_price
                item["raw_campaign_price"] = f"{int(round(campaign_price)):,}".replace(",", ".") + " TL"
            results.append(item)

    return results


def scrape_suzuki() -> List[Dict[str, Any]]:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print("=== Suzuki Scraper Başlıyor (Saf HTTP Inline Bootstrap-Table) ===")

    page = Fetcher.get(URL, stealthy_headers=True, follow_redirects=True, timeout=25)
    html_text = page.html_content or ""
    table_years = _extract_table_years(page)
    results = _parse_bootstrap_js_arrays(html_text, table_years)
    print(f"  Saf HTTP ile {len(results)} kayıt çekildi (0 Playwright).")

    out_path = Path(__file__).resolve().parent / "data" / "suzuki_data.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    normalized = normalize_rows(results)
    if normalized:
        out_path.write_text(json.dumps(normalized, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"[{BRAND}] Toplam {len(normalized)} benzersiz fiyat kaydı yazıldı.")
    else:
        print(f"[{BRAND}] Hiçbir fiyat kaydı bulunamadı!")
    return normalized


if __name__ == "__main__":
    scrape_suzuki()
