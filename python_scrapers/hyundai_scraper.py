import json
import re
import sys
import requests
from scrapling.fetchers import Fetcher

BRAND = "Hyundai"
PAGE_URL = "https://www.hyundai.com/tr/tr/satis/fiyat-listesi.html"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
}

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


def scrape_hyundai():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"=== {BRAND} Scraper Basliyor (GraphQL PAPI) ===")
    results = []

    try:
        resp = requests.get(PAGE_URL, headers=HEADERS, timeout=25)
        resp.raise_for_status()
        html = resp.text

        # Extract all ModelPriceTable hydration payloads
        markers = re.findall(
            r'<script[^>]*data-app-name="ModelPriceTable"[^>]*>(.*?)</script>',
            html,
            re.DOTALL,
        )
        print(f"  {len(markers)} model hydration blogu bulundu")

        seen_models = set()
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
            if gql_resp.status != 200:
                print(f"  [UYARI] {fallback_model_name} ({model_id}) -> HTTP {gql_resp.status}")
                continue

            rows = (json.loads(gql_resp.body).get("data") or {}).get("hppPriceListTR") or []
            print(f"  [{fallback_model_name}] ({model_id}): {len(rows)} satir")

            for row in rows:
                model_name = clean_model_name(row.get("modelDescription") or fallback_model_name)
                powertrain = (row.get("powertrainNm") or "").strip()
                trim_nm = (row.get("trimNm") or "").replace("*", "").strip()
                fuel_raw = (row.get("fuelTypeNm") or "").strip()
                gear_raw = (row.get("transmissionType") or "").strip()
                model_year = str(row.get("productYear") or "2026").strip()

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

                results.append(item)

        if results:
            seen = set()
            unique = []
            for r in results:
                key = (r["model"], r["raw_name"], r["model_year"], r["price"])
                if key not in seen:
                    seen.add(key)
                    unique.append(r)

            with open("data/hyundai_data.json", "w", encoding="utf-8") as f:
                json.dump(unique, f, ensure_ascii=False, indent=2)
            print(f"\n[{BRAND}] Toplam {len(unique)} benzersiz fiyat kaydi bulundu.")
        else:
            print(f"[{BRAND}] Hicbir fiyat kaydi bulunamadi!")

    except Exception as e:
        print(f"  [HATA] {e}")


if __name__ == "__main__":
    scrape_hyundai()
