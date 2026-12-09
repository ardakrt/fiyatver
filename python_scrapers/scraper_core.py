"""Shared resilience & atomic I/O helpers for FiyatVer car scrapers."""

from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests

try:
    from catalog_fields import normalize_rows
except ImportError:  # pragma: no cover
    def normalize_rows(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        return rows


SCRAPER_DIR = Path(__file__).resolve().parent
DATA_DIR = SCRAPER_DIR / "data"

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
}


def fetch_with_retry(
    url: str,
    *,
    method: str = "GET",
    session: Optional[requests.Session] = None,
    headers: Optional[Dict[str, str]] = None,
    data: Any = None,
    json_body: Any = None,
    timeout: int = 25,
    retries: int = 2,
    backoff: float = 1.2,
) -> requests.Response:
    """HTTP request with explicit timeout and retry/backoff on transient errors."""
    client = session or requests
    req_headers = {**DEFAULT_HEADERS, **(headers or {})}
    last_exc: Optional[Exception] = None
    for attempt in range(retries + 1):
        try:
            resp = client.request(
                method,
                url,
                headers=req_headers,
                data=data,
                json=json_body,
                timeout=timeout,
            )
            if resp.status_code >= 500 and attempt < retries:
                time.sleep(backoff * (attempt + 1))
                continue
            return resp
        except Exception as exc:  # noqa: BLE001
            last_exc = exc
            if attempt < retries:
                time.sleep(backoff * (attempt + 1))
    raise RuntimeError(f"HTTP {method} {url} başarısız: {last_exc}")


def fetcher_get_with_retry(
    url: str,
    *,
    timeout: int = 25,
    retries: int = 2,
    backoff: float = 1.2,
    stealthy_headers: bool = True,
    follow_redirects: bool = True,
    verify: bool = True,
):
    """Wrap scrapling Fetcher.get with retry + explicit timeout."""
    from scrapling.fetchers import Fetcher

    last_exc: Optional[Exception] = None
    for attempt in range(retries + 1):
        try:
            page = Fetcher.get(
                url,
                stealthy_headers=stealthy_headers,
                follow_redirects=follow_redirects,
                verify=verify,
                timeout=timeout,
            )
            if getattr(page, "status", 200) >= 500 and attempt < retries:
                time.sleep(backoff * (attempt + 1))
                continue
            return page
        except Exception as exc:  # noqa: BLE001
            last_exc = exc
            if attempt < retries:
                time.sleep(backoff * (attempt + 1))
    raise RuntimeError(f"Fetcher.get {url} başarısız: {last_exc}")


def atomic_write_json(
    output_filename: str,
    rows: List[Dict[str, Any]],
    brand_name: str,
    *,
    normalize: bool = True,
    exit_on_empty: bool = True,
) -> int:
    """Atomically write normalized rows to data/<output_filename>.

    Never overwrites an existing valid JSON file with an empty array.
    """
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    out_path = DATA_DIR / output_filename
    normalized = normalize_rows(rows) if normalize else rows

    if not normalized:
        print(f"[{brand_name}] Hicbir fiyat kaydi bulunamadi! (mevcut dosya korundu)", flush=True)
        if exit_on_empty:
            sys.exit(1)
        return 0

    tmp_path = out_path.with_suffix(".json.tmp")
    tmp_path.write_text(
        json.dumps(normalized, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    os.replace(tmp_path, out_path)
    print(f"\n[{brand_name}] Toplam {len(normalized)} benzersiz fiyat kaydi yazildi -> {out_path.name}", flush=True)
    return len(normalized)
