"""Isuzu Türkiye scraper — Hafif HTTP-öncelikli parser (Playwright sadece fallback)."""

from __future__ import annotations

import json
import re
import ssl
import sys
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional

from bs4 import BeautifulSoup

try:
    from catalog_fields import normalize_rows
except ImportError:
    def normalize_rows(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        return rows

try:
    from scraper_core import atomic_write_json
except ImportError:
    atomic_write_json = None


BRAND = "Isuzu"
DMAX_URL = "https://www.isuzu.com.tr/satis/fiyat-listesi/d-max"
BIGE_URL = "https://www.isuzu.com.tr/satis/fiyat-listesi/big-e"
HTTP_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
}


def _parse_price(text: str) -> Optional[float]:
    if not text:
        return None
    clean = re.sub(r"[,.]00\s*(?:TL|₺)?$", "", text.strip())
    digits = re.sub(r"[^\d]", "", clean)
    if len(digits) >= 6:
        val = float(digits)
        if 300_000 <= val <= 50_000_000:
            return val
    return None


def _extract_year(text: str) -> str:
    years = re.findall(r"\b(202[5-9])\b", text)
    return max(years) if years else "2026"


def _fetch_html_http(url: str) -> str:
    req = urllib.request.Request(url, headers=HTTP_HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.read().decode("utf-8", errors="ignore")
    except ssl.SSLError:
        # Retry with certifi CA bundle if system store lacks an intermediate CA (never disable TLS verification)
        try:
            import certifi
            ctx = ssl.create_default_context(cafile=certifi.where())
        except ImportError:
            ctx = ssl.create_default_context()
        with urllib.request.urlopen(req, timeout=20, context=ctx) as r:
            return r.read().decode("utf-8", errors="ignore")


def _html_to_lines(html: str) -> str:
    soup = BeautifulSoup(html, "lxml")
    for tag in soup(["script", "style", "noscript"]):
        tag.decompose()
    return soup.get_text("\n")


def _parse_dmax_lines(text: str) -> List[Dict[str, Any]]:
    results: List[Dict[str, Any]] = []
    year = _extract_year(text)
    lines = [re.sub(r"\s+", " ", l).strip() for l in text.splitlines() if l.strip()]

    for i, line in enumerate(lines):
        if line.upper().startswith("D-MAX") and i + 1 < len(lines):
            price_val = _parse_price(lines[i + 1])
            if not price_val:
                continue

            trim_name = re.sub(r"^D-MAX\s*", "", line, flags=re.I).strip() or "Standart"
            gear = "Manuel" if re.search(r"\bMT\b|MANUEL", trim_name, re.I) else "Otomatik"
            raw_price = f"{int(price_val):,}".replace(",", ".") + " TL"
            results.append(
                {
                    "brand": BRAND,
                    "model": "D-Max",
                    "vehicle_category": "Ticari",
                    "type": "trim",
                    "model_year": year,
                    "raw_name": f"Isuzu {line}",
                    "trim_name": trim_name,
                    "engine": "1.9 Dizel 164 bg",
                    "gear": gear,
                    "fuel": "Dizel",
                    "price": price_val,
                    "currency": "TRY",
                    "raw_price": raw_price,
                }
            )
    return results


def _parse_bige_lines(text: str) -> List[Dict[str, Any]]:
    results: List[Dict[str, Any]] = []
    year = _extract_year(text)
    lines = [re.sub(r"\s+", " ", l).strip() for l in text.splitlines() if l.strip()]

    for i, line in enumerate(lines):
        if line.upper().startswith("BIG.E") and i + 1 < len(lines):
            price_val = _parse_price(lines[i + 1])
            if not price_val:
                continue

            trim_name = re.sub(r"^BIG\.e\s*", "", line, flags=re.I).strip()
            trim_name = trim_name[:1].upper() + trim_name[1:] if trim_name else "Standart"
            bat_m = re.search(r"(\d+(?:[.,]\d+)?\s*kWh)", line, re.I)
            engine = f"Elektrikli {bat_m.group(1)}" if bat_m else "Elektrikli"
            raw_price = f"{int(price_val):,}".replace(",", ".") + " TL"
            results.append(
                {
                    "brand": BRAND,
                    "model": "BIG.e",
                    "vehicle_category": "Ticari",
                    "type": "trim",
                    "model_year": year,
                    "raw_name": f"Isuzu {line}",
                    "trim_name": trim_name,
                    "engine": engine,
                    "gear": "Otomatik",
                    "fuel": "Elektrik",
                    "price": price_val,
                    "currency": "TRY",
                    "raw_price": raw_price,
                }
            )
    return results


def scrape_isuzu() -> List[Dict[str, Any]]:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print("=== Isuzu Scraper Başlıyor (Hafif HTTP) ===")

    results: List[Dict[str, Any]] = []
    try:
        dmax_text = _html_to_lines(_fetch_html_http(DMAX_URL))
        results.extend(_parse_dmax_lines(dmax_text))
        bige_text = _html_to_lines(_fetch_html_http(BIGE_URL))
        results.extend(_parse_bige_lines(bige_text))
        print(f"  Hafif HTTP ile {len(results)} kayıt çekildi (Playwright kullanılmadı).")
    except Exception as exc:
        print(f"  [WARN] Hafif HTTP başarısız: {exc}")

    # Fallback to Playwright ONLY if HTTP yields 0 records
    if not results:
        print("  [FALLBACK] Playwright deneniyor...")
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page()
            for url, parser in ((DMAX_URL, _parse_dmax_lines), (BIGE_URL, _parse_bige_lines)):
                try:
                    page.goto(url, wait_until="domcontentloaded", timeout=40000)
                    page.wait_for_timeout(1500)
                    # Parse full DOM HTML instead of inner_text() so hidden tabs (15,7 kWh / 21 kWh) are included
                    results.extend(parser(_html_to_lines(page.content())))
                except Exception as err:
                    print(f"  [WARN] {url}: {err}")
            browser.close()

    if atomic_write_json is not None:
        atomic_write_json("isuzu_data.json", results, BRAND)
        return normalize_rows(results)
    normalized = normalize_rows(results)
    if normalized:
        out_path = Path(__file__).resolve().parent / "data" / "isuzu_data.json"
        out_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = out_path.with_suffix(".json.tmp")
        tmp_path.write_text(json.dumps(normalized, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp_path.replace(out_path)
        print(f"\n[{BRAND}] Toplam {len(normalized)} fiyat kaydı yazıldı.")
    else:
        print(f"[{BRAND}] Hiçbir fiyat kaydı bulunamadı!")
    return normalized


if __name__ == "__main__":
    scrape_isuzu()
