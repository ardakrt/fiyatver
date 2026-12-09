"""BYD Türkiye scraper — Hafif HTTP tablo parser (Playwright kaldırıldı)."""

import re

from shared_distributors import scrape_http_table_brand


def _clean_byd_model(model_name: str, _raw: str) -> str:
    cleaned = re.sub(r"^(?:Yeni\s+)?BYD\s+", "", (model_name or "").strip(), flags=re.I)
    cleaned = re.sub(r"\s+\d+\s*kW.*$", "", cleaned, flags=re.I).strip()
    cleaned = re.sub(r"\s+(?:AWD|RWD|FWD|4x4|4x2)$", "", cleaned, flags=re.I).strip()
    return cleaned or model_name


def scrape_byd():
    return scrape_http_table_brand(
        "BYD",
        "https://www.bydauto.com.tr/fiyat-listesi",
        "byd_data.json",
        min_price=500_000,
        model_normalizer=_clean_byd_model,
    )


if __name__ == "__main__":
    scrape_byd()
