from __future__ import annotations

import json
from pathlib import Path

STUDIO_ROOT = Path(r"e:\fiyatver\python_scrapers\studio_images")
USED_MANIFEST = STUDIO_ROOT / "ikinci-el" / "manifest.json"
OUT_CATALOG = STUDIO_ROOT / "yakitta_vehicle_catalog.json"
RAW_SCRAPE = Path(r"C:\Users\ardak\.gemini\antigravity\brain\7666d24a-88b6-450e-82b4-f7ec51dc241a\scratch\tank_scrape_raw.json")

# Source-verified OEM tank capacities (liters) for:
# 1) Vehicles absent from UltimateSpecs (Tofaş, TR classics, Chery/Jaecoo/Omoda/KGM/Maxus/Isuzu/SWM, 2025-2026 newcomers)
# 2) Multi-generation disambiguations caught during full 330-row manual audit
VERIFIED_USED_OVERRIDES: dict[str, dict] = {
    # Audi
    "audi/a4-b8": {"default": 63, "benzin": 63, "dizel": 63},
    "audi/a4-b9": {"default": 54, "benzin": 54, "dizel": 54},
    "audi/a6-c7": {"default": 65, "benzin": 65, "dizel": 65},
    # BMW
    "bmw/5-serisi-f10": {"default": 70, "benzin": 70, "dizel": 70},
    "bmw/x1-f48": {"default": 51, "benzin": 51, "dizel": 51},
    # Chevrolet
    "chevrolet/cruze": {"default": 60, "benzin": 60, "dizel": 60},
    # Citroen
    "citroen/berlingo-mk2": {"default": 60, "benzin": 60, "dizel": 60},
    "citroen/berlingo-mk3": {"default": 50, "benzin": 60, "dizel": 50},
    # Dacia (Eco-G factory LPG net ~32-40L; petrol tank 50L)
    "dacia/duster-mk1": {"default": 50, "benzin": 50, "dizel": 50},
    "dacia/duster-mk2": {"default": 50, "benzin": 50, "dizel": 50, "lpg": 40},
    "dacia/sandero-stepway-mk2": {"default": 50, "benzin": 50, "dizel": 50, "lpg": 32},
    # Fiat
    "fiat/albea": {"default": 48, "benzin": 48, "dizel": 48},
    "fiat/doblo-d4": {"default": 60, "benzin": 60, "dizel": 60},
    "fiat/doblo-d5": {"default": 53, "dizel": 53},
    "fiat/egea-hb": {"default": 50, "benzin": 50, "dizel": 50},
    "fiat/linea": {"default": 45, "benzin": 45, "dizel": 45},
    "fiat/palio": {"default": 48, "benzin": 48, "dizel": 48},
    "fiat/punto": {"default": 45, "benzin": 45, "dizel": 45},
    "fiat/tempra": {"default": 63, "benzin": 63},
    # Ford
    "ford/fiesta-mk7": {"default": 42, "benzin": 42, "dizel": 40},
    "ford/focus-mk3-sedan": {"default": 55, "benzin": 55, "dizel": 53},
    "ford/mondeo-mk5": {"default": 62.5, "benzin": 62.5, "dizel": 62.5, "hibrit": 51},
    "ford/transit": {"default": 80, "dizel": 80},
    # Honda
    "honda/city": {"default": 40, "benzin": 40},
    "honda/civic-es7": {"default": 50, "benzin": 50},
    "honda/civic-fd6": {"default": 50, "benzin": 50},
    "honda/civic-fb7": {"default": 50, "benzin": 50},
    "honda/civic-fc5": {"default": 47, "benzin": 47, "dizel": 47},
    "honda/civic-fe": {"default": 47, "benzin": 47, "hibrit": 40},
    # Hyundai
    "hyundai/accent-admire": {"default": 45, "benzin": 45, "dizel": 45},
    "hyundai/accent-era": {"default": 45, "benzin": 45, "dizel": 45},
    "hyundai/accent-blue": {"default": 43, "benzin": 43, "dizel": 43},
    "hyundai/elantra": {"default": 50, "benzin": 50, "dizel": 50},
    "hyundai/getz": {"default": 45, "benzin": 45, "dizel": 45},
    "hyundai/i10-ia": {"default": 40, "benzin": 40},
    "hyundai/i20-gb": {"default": 50, "benzin": 50, "dizel": 50},
    "hyundai/i30-gd": {"default": 53, "benzin": 53, "dizel": 53},
    "hyundai/ix35": {"default": 55, "benzin": 55, "dizel": 58},
    "hyundai/tucson-tl": {"default": 62, "benzin": 62, "dizel": 62},
    # Kia
    "kia/rio": {"default": 45, "benzin": 45, "dizel": 45},
    "kia/sportage-ql": {"default": 62, "benzin": 62, "dizel": 62},
    # Mercedes-Benz
    "mercedes-benz/a-serisi-w176": {"default": 50, "benzin": 50, "dizel": 50},
    "mercedes-benz/cla-c117": {"default": 50, "benzin": 50, "dizel": 50},
    "mercedes-benz/c-serisi-w205": {"default": 66, "benzin": 66, "dizel": 66},
    "mercedes-benz/e-serisi-w211": {"default": 65, "benzin": 65, "dizel": 65},
    "mercedes-benz/e-serisi-w212": {"default": 59, "benzin": 59, "dizel": 59},
    "mercedes-benz/e-serisi-w213": {"default": 66, "benzin": 66, "dizel": 66},
    "mercedes-benz/vito-w447": {"default": 70, "dizel": 70},
    # Opel
    "opel/astra-h": {"default": 52, "benzin": 52, "dizel": 52},
    "opel/insignia-a": {"default": 70, "benzin": 70, "dizel": 70},
    # Peugeot
    "peugeot/2008-mk1": {"default": 50, "benzin": 50, "dizel": 50},
    "peugeot/301": {"default": 50, "benzin": 50, "dizel": 50},
    "peugeot/3008-mk2": {"default": 53, "benzin": 53, "dizel": 53, "phev": 43},
    "peugeot/308-mk2": {"default": 53, "benzin": 53, "dizel": 53},
    "peugeot/508-mk2": {"default": 62, "benzin": 62, "dizel": 55, "phev": 43},
    "peugeot/rifter": {"default": 50, "benzin": 60, "dizel": 50},
    # Renault
    "renault/clio-2": {"default": 50, "benzin": 50, "dizel": 50},
    "renault/clio-3": {"default": 55, "benzin": 55, "dizel": 55},
    "renault/kangoo-mk2": {"default": 60, "benzin": 60, "dizel": 60},
    "renault/symbol": {"default": 50, "benzin": 50, "dizel": 50},
    "renault/toros": {"default": 47, "benzin": 47},
    # Seat
    "seat/ibiza-mk4": {"default": 45, "benzin": 45, "dizel": 45},
    # Skoda
    "skoda/fabia-mk3": {"default": 45, "benzin": 45, "dizel": 45},
    "skoda/octavia-a7": {"default": 50, "benzin": 50, "dizel": 50},
    # Tofaş
    "tofas/sahin": {"default": 50, "benzin": 50},
    "tofas/kartal": {"default": 50, "benzin": 50},
    # Toyota
    "toyota/corolla-ae101": {"default": 50, "benzin": 50},
    "toyota/corolla-e170": {"default": 55, "benzin": 55, "dizel": 55},
    # Volkswagen
    "volkswagen/bora": {"default": 55, "benzin": 55, "dizel": 55},
    "volkswagen/caddy-mk4": {"default": 55, "benzin": 55, "dizel": 55},
    "volkswagen/cc": {"default": 70, "benzin": 70, "dizel": 70},
    "volkswagen/golf-6": {"default": 55, "benzin": 55, "dizel": 55},
    "volkswagen/passat-b5": {"default": 62, "benzin": 62, "dizel": 62},
    "volkswagen/tiguan-mk1": {"default": 64, "benzin": 64, "dizel": 64},
    "volkswagen/tiguan-mk2": {"default": 58, "benzin": 58, "dizel": 58, "phev": 45},
    # Volvo
    "volvo/s60-mk2": {"default": 67.5, "benzin": 67.5, "dizel": 67.5},
}

VERIFIED_ZERO_OVERRIDES: dict[str, dict | None] = {
    # Electric-only correction (scraper mis-tagged fuel)
    "jeep/avenger-elektrikli": None,
    # BMW
    "bmw/2-serisi-active-tourer": {"default": 51, "benzin": 51, "hibrit": 45, "phev": 47},
    "bmw/2-serisi-gran-coupe": {"default": 49, "benzin": 49, "hibrit": 49},
    "bmw/5-serisi-sedan": {"default": 60, "benzin": 60, "dizel": 60, "hibrit": 60, "phev": 60},
    "bmw/m-modelleri": {"default": 59, "benzin": 59, "phev": 60},
    # Chery
    "chery/tiggo-7": {"default": 51, "benzin": 51},
    "chery/tiggo-8": {"default": 57, "benzin": 57},
    # Citroen
    "citroen/c4": {"default": 50, "benzin": 50, "hibrit": 44},
    "citroen/c4-x": {"default": 50, "benzin": 50, "hibrit": 44},
    # Cupra
    "cupra/terramar": {"default": 55, "benzin": 55, "hibrit": 55, "phev": 45},
    # Dacia
    "dacia/striker": {"default": 50, "benzin": 50, "hibrit": 50, "lpg": 51.2},
    "dacia/yeni-jogger": {"default": 50, "benzin": 50, "hibrit": 50, "lpg": 40},
    "dacia/yeni-logan": {"default": 50, "benzin": 50, "lpg": 40},
    "dacia/yeni-sandero": {"default": 50, "benzin": 50, "lpg": 40},
    "dacia/yeni-sandero-stepway": {"default": 50, "benzin": 50, "lpg": 40},
    # DS Automobiles
    "ds-automobiles/ds-9": {"default": 60, "benzin": 60, "phev": 42},
    # Fiat
    "fiat/doblo-cargo": {"default": 53, "dizel": 53},
    "fiat/doblo-combi": {"default": 53, "dizel": 53},
    "fiat/fastback": {"default": 44, "benzin": 44, "hibrit": 44},
    "fiat/grizzly": {"default": 44, "benzin": 44, "hibrit": 44},
    "fiat/egea-sedan": {"default": 50, "benzin": 50, "dizel": 50, "hibrit": 50},
    "fiat/egea-cross": {"default": 50, "benzin": 50, "dizel": 50, "hibrit": 50},
    # Honda
    "honda/prelude": {"default": 40, "hibrit": 40},
    # Isuzu
    "isuzu/d-max": {"default": 76, "dizel": 76},
    # Jaecoo
    "jaecoo/jaecoo-7": {"default": 51, "benzin": 51},
    # Jeep
    "jeep/compass-e-hybrid": {"default": 55, "hibrit": 55},
    # KGM (SsangYong)
    "kgm/actyon": {"default": 50, "benzin": 50},
    "kgm/korando": {"default": 50, "benzin": 50},
    "kgm/musso-grand": {"default": 75, "dizel": 75},
    "kgm/torres": {"default": 50, "benzin": 50},
    # Kia
    "kia/seltos": {"default": 50, "benzin": 50},
    "kia/sorento": {"default": 67, "hibrit": 67, "phev": 47},
    # Land Rover
    "land-rover/range-rover-evoque": {"default": 67, "benzin": 67, "dizel": 65, "phev": 57},
    # Lexus
    "lexus/lbx-hybrid": {"default": 36, "hibrit": 36},
    "lexus/rx-hybrid": {"default": 65, "hibrit": 65, "phev": 55},
    # Maxus
    "maxus/deliver-7": {"default": 80, "dizel": 80},
    "maxus/deliver-9": {"default": 80, "dizel": 80},
    # Mercedes-Benz
    "mercedes-benz/amg-sl": {"default": 70, "benzin": 70},
    "mercedes-benz/e-serisi": {"default": 66, "benzin": 66, "dizel": 66, "hibrit": 66, "phev": 50},
    "mercedes-benz/gle": {"default": 85, "dizel": 85, "benzin": 85, "phev": 65},
    "mercedes-benz/gle-coupe": {"default": 85, "dizel": 85, "benzin": 85, "phev": 65},
    "mercedes-benz/maybach-sl": {"default": 70, "benzin": 70},
    # MG
    "mg/mg7": {"default": 65, "benzin": 65},
    "mg/zs": {"default": 41, "hibrit": 41, "benzin": 45},
    # Omoda
    "omoda/omoda-5": {"default": 51, "benzin": 51},
    "omoda/omoda-7": {"default": 51, "benzin": 51},
    # Peugeot
    "peugeot/expert-combi-van": {"default": 69, "dizel": 69},
    "peugeot/expert-traveller": {"default": 69, "dizel": 69},
    "peugeot/expert-van": {"default": 69, "dizel": 69},
    "peugeot/rifter": {"default": 50, "dizel": 50},
    # Renault
    "renault/boreal": {"default": 50, "benzin": 50},
    "renault/clio": {"default": 42, "benzin": 42, "hibrit": 39, "lpg": 32},
    "renault/duster": {"default": 50, "benzin": 50, "hibrit": 50, "lpg": 40},
    "renault/megane-sedan": {"default": 50, "benzin": 50, "dizel": 49},
    "renault/rafale": {"default": 55, "hibrit": 55, "phev": 55},
    # SWM
    "swm/g01-pro": {"default": 52, "benzin": 52},
    # Toyota
    "toyota/corolla": {"default": 50, "benzin": 50, "hibrit": 43},
    "toyota/corolla-cross": {"default": 36, "hibrit": 36},
    "toyota/gr-yaris": {"default": 50, "benzin": 50},
    "toyota/land-cruiser-prado": {"default": 80, "dizel": 80},
    "toyota/proace-city": {"default": 50, "dizel": 50},
    "toyota/proace-max": {"default": 90, "dizel": 90},
    "toyota/proace-max-kamyonet": {"default": 90, "dizel": 90},
    "toyota/yaris": {"default": 36, "hibrit": 36},
    "toyota/yaris-cross": {"default": 36, "hibrit": 36},
    # Volkswagen
    "volkswagen/taigo": {"default": 40, "benzin": 40},
}


def main() -> None:
    raw = json.loads(RAW_SCRAPE.read_text(encoding="utf-8"))
    by_key = {r["key"]: r for r in raw["results"]}
    zero_items_raw = raw["zeroItems"]

    # 1. Update 148 used cars in manifest.json
    used_manifest = json.loads(USED_MANIFEST.read_text(encoding="utf-8"))
    used_out = []
    used_missing = []
    used_from_us = 0
    used_from_oem = 0

    for item in used_manifest["items"]:
        slug_key = f"{item['brand']}/{item['slug']}"
        if slug_key in VERIFIED_USED_OVERRIDES:
            tank_l = VERIFIED_USED_OVERRIDES[slug_key]
            source = "oem-verified"
            used_from_oem += 1
        else:
            scraped = by_key.get(f"used:{slug_key}")
            if scraped and scraped.get("status") == "ok" and scraped.get("tankL"):
                tank_l = scraped["tankL"]
                source = "ultimatespecs"
                used_from_us += 1
            else:
                used_missing.append(slug_key)
                tank_l = None
                source = "missing"

        if tank_l is not None:
            d = tank_l["default"]
            assert 30 <= d <= 110, f"Out-of-bounds used tankL for {slug_key}: {tank_l}"

        item["tankL"] = tank_l
        item["tankSource"] = source
        used_out.append(
            {
                "brand": item["brand"],
                "brandName": item["brandName"],
                "model": item["model"],
                "modelName": item["modelName"],
                "generation": item["generation"],
                "slug": item["slug"],
                "minYear": item["minYear"],
                "maxYear": item["maxYear"],
                "plate": item["plate"],
                "image": f"ikinci-el/{item['file']}",
                "tankL": tank_l,
                "tankSource": source,
            }
        )

    assert not used_missing, f"Missing used tankL: {used_missing}"
    used_manifest["schemaVersion"] = 2
    USED_MANIFEST.write_text(json.dumps(used_manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # 2. Build all zero-km vehicles (EV-only + ICE/Hybrid)
    zero_out = []
    zero_missing = []
    zero_ev = 0
    zero_from_us = 0
    zero_from_oem = 0

    for z in zero_items_raw:
        slug_key = f"{z['brand']}/{z['slug']}"
        is_ev = bool(z["isElectricOnly"])

        if slug_key in VERIFIED_ZERO_OVERRIDES:
            ov = VERIFIED_ZERO_OVERRIDES[slug_key]
            if ov is None:
                is_ev = True
                tank_l = None
                source = "ev-only"
                zero_ev += 1
            else:
                is_ev = False
                tank_l = ov
                source = "oem-verified"
                zero_from_oem += 1
        elif is_ev:
            tank_l = None
            source = "ev-only"
            zero_ev += 1
        else:
            scraped = by_key.get(f"zero:{slug_key}")
            if scraped and scraped.get("status") == "ok" and scraped.get("tankL"):
                tank_l = scraped["tankL"]
                source = "ultimatespecs"
                zero_from_us += 1
            else:
                zero_missing.append(slug_key)
                tank_l = None
                source = "missing"

        if tank_l is not None:
            d = tank_l["default"]
            assert 30 <= d <= 110, f"Out-of-bounds zero tankL for {slug_key}: {tank_l}"

        zero_out.append(
            {
                "brand": z["brand"],
                "brandName": z["brandName"],
                "slug": z["slug"],
                "modelName": z["modelName"],
                "fuels": z["fuels"],
                "isElectricOnly": is_ev,
                "image": z["image"],
                "tankL": tank_l,
                "tankSource": source,
            }
        )

    assert not zero_missing, f"Missing zero tankL: {zero_missing}"

    all_brands = sorted({x["brand"] for x in used_out} | {x["brand"] for x in zero_out})
    catalog = {
        "schemaVersion": 1,
        "generatedAt": "2027-01-01",
        "lpgDefaults": {
            "aftermarketNetL": 35,
            "note": "Sonradan takılan simit/silindir LPG tankları için varsayılan %80 net dolum önerisi; kullanıcı kendi tank litresini düzenleyebilir.",
        },
        "summary": {
            "totalVehicles": len(used_out) + len(zero_out),
            "totalBrands": len(all_brands),
            "usedCount": len(used_out),
            "usedFromUltimateSpecs": used_from_us,
            "usedFromOemVerified": used_from_oem,
            "zeroCount": len(zero_out),
            "zeroIceHybridCount": zero_from_us + zero_from_oem,
            "zeroFromUltimateSpecs": zero_from_us,
            "zeroFromOemVerified": zero_from_oem,
            "zeroEvOnlyCount": zero_ev,
            "missingTankCount": 0,
        },
        "used": used_out,
        "zero": zero_out,
    }
    OUT_CATALOG.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # 3. Verify disk parity on ikinci-el
    disk_webp = sorted(p.relative_to(STUDIO_ROOT / "ikinci-el").as_posix() for p in (STUDIO_ROOT / "ikinci-el").rglob("*.webp"))
    manifest_files = sorted(i["file"] for i in used_manifest["items"])
    assert disk_webp == manifest_files, "Disk vs manifest mismatch!"

    print("BUILD OK!")
    print(json.dumps(catalog["summary"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
