from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime
import json
import re
import sys
import time

from scrapling.fetchers import Fetcher

from scraper_core import atomic_write_json, fetch_with_retry

BRAND = "Hyundai"
PAGE_URL = "https://www.hyundai.com/tr/tr/satis/fiyat-listesi.html"

GRAPHQL_QUERY = """
query HppPriceListTR(
  $service: TrimmedString!
  $country: TrimmedString!
  $modelId: TrimmedString!
) {
  hppPriceListTR(
    service: $service,
    country: $country,
    modelId: $modelId
  ) {
    plant
    productYear
    modelDescription
    powertrainNm
    trimNm
    fuelTypeNm
    transmissionType
    maxPrice
    maxcampaignPrice
  }
}
"""


def clean_model_name(raw):
    name = (raw or "").strip()
    name = re.sub(r"\s*-\s*(Yerli Üretim|İthal)$", "", name, flags=re.IGNORECASE).strip()
    name = re.sub(r"^Yeni\s+", "", name, flags=re.IGNORECASE).strip()
    return name


def parse_price(val):
    if val is None:
        return None
    if isinstance(val, (int, float)):
        return float(val) if val > 100000 else None
    digits = re.sub(r"[^\d]", "", str(val))
    if len(digits) >= 6:
        try:
            num = float(digits)
            return num if num > 100000 else None
        except ValueError:
            return None
    return None


def format_price(val):
    return f"{int(val):,}".replace(",", ".") + " TL"


def detect_gear(sanziman_text):
    s = (sanziman_text or "").strip().upper()
    if any(k in s for k in ("DCT", "OTOMATİK", "OTOMATIK", "CVT", "AMT", "AUTO")) or s == "AT":
        return "Otomatik"
    if "MANUEL" in s or s == "MT":
        return "Manuel"
    return "Otomatik"


def detect_fuel(yakit_text, model_name=""):
    y = f"{yakit_text or ''} {model_name or ''}".replace("İ", "i").replace("I", "ı").lower()
    if "hibrit" in y or "hybrid" in y or "hev" in y or "phev" in y or "mhev" in y:
        return "Hybrid"
    if "elektrik" in y or "electric" in y or "ioniq" in y or "inster" in y:
        return "Elektrik"
    if "dizel" in y or "diesel" in y:
        return "Dizel"
    return "Benzin"


def fetch_hyundai_model(papi_url: str, model_id: str, fallback_model_name: str, default_year: str):
    items = []
    gql_resp = None
    for attempt in range(3):
        try:
            gql_resp = Fetcher.post(
                f"{papi_url}/papi",
                headers={
                    "Origin": "https://www.hyundai.com",
                    "Referer": PAGE_URL,
                    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
                },
                json={
                    "query": GRAPHQL_QUERY,
                    "variables": {"service": "S03", "country": "tr", "modelId": model_id},
                },
                timeout=20,
            )
            if gql_resp.status == 200:
                break
        except Exception:
            if attempt < 2:
                time.sleep(1.0 * (attempt + 1))

    if not gql_resp or gql_resp.status != 200:
        print(f"  [UYARI] {fallback_model_name} ({model_id}) -> HTTP {getattr(gql_resp, 'status', 'ERR')}")
        return items

    rows = (json.loads(gql_resp.body).get("data") or {}).get("hppPriceListTR") or []
    print(f"  [{fallback_model_name}] ({model_id}): {len(rows)} satir")

    for row in rows:
        model_name = clean_model_name(row.get("modelDescription") or fallback_model_name)
        powertrain = (row.get("powertrainNm") or "").strip()
        trim_nm = (row.get("trimNm") or "").replace("*", "").strip()
        fuel_raw = (row.get("fuelTypeNm") or "").strip()
        gear_raw = (row.get("transmissionType") or "").strip()
        model_year = str(row.get("productYear") or default_year).strip()

        list_price = parse_price(row.get("maxPrice"))
        campaign_price = parse_price(row.get("maxcampaignPrice"))
        if not list_price and campaign_price:
            list_price = campaign_price
            campaign_price = None
        if not list_price:
            continue
        if campaign_price and campaign_price >= list_price:
            campaign_price = None

        fuel = detect_fuel(fuel_raw, model_name)
        gear = detect_gear(gear_raw)
        trim_name = trim_nm or powertrain or "Standart"
        engine = powertrain or "Standart Motor"
        raw_name = f"{model_name} {powertrain} {trim_nm}".strip()

        item = {
            "brand": BRAND,
            "model": model_name,
            "type": "trim",
            "model_year": model_year,
            "raw_name": raw_name[:120],
            "trim_name": trim_name,
            "engine": engine,
            "gear": gear,
            "fuel": fuel,
            "price": list_price,
            "currency": "TRY",
            "raw_price": format_price(list_price),
        }
        if campaign_price:
            item["campaign_price"] = campaign_price
            item["raw_campaign_price"] = format_price(campaign_price)
        items.append(item)

    return items


def scrape_hyundai():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"=== {BRAND} Scraper Basliyor (Paralel GraphQL PAPI) ===")
    default_year = str(datetime.now().year)
    results = []

    resp = fetch_with_retry(PAGE_URL, timeout=25)
    resp.raise_for_status()
    html = resp.text

    markers = re.findall(
        r'<script[^>]*data-app-name="ModelPriceTable"[^>]*>(.*?)</script>',
        html,
        re.DOTALL,
    )
    print(f"  {len(markers)} model hydration blogu bulundu")

    seen_models = set()
    jobs = []
    for raw_json in markers:
        try:
            cfg = json.loads(raw_json.strip())
        except json.JSONDecodeError:
            continue
        papi_url = (cfg.get("papiUrl") or "https://org-eu-www.hyundai.com/eu").rstrip("/")
        model_id = cfg.get("modelId")
        fallback_model_name = clean_model_name(cfg.get("modelName") or "")
        if not model_id or model_id in seen_models:
            continue
        seen_models.add(model_id)
        jobs.append((papi_url, model_id, fallback_model_name))

    if jobs:
        with ThreadPoolExecutor(max_workers=6) as pool:
            futs = [
                pool.submit(fetch_hyundai_model, p_url, mid, fname, default_year)
                for p_url, mid, fname in jobs
            ]
            for fut in as_completed(futs):
                results.extend(fut.result())

    seen = set()
    unique = []
    for r in results:
        key = (r["model"], r["raw_name"], r["model_year"], r["price"])
        if key not in seen:
            seen.add(key)
            unique.append(r)

    atomic_write_json("hyundai_data.json", unique, BRAND)


if __name__ == "__main__":
    scrape_hyundai()
