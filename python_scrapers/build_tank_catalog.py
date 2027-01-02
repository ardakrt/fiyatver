from __future__ import annotations

import json
import re
from collections import defaultdict
from pathlib import Path

from extra_tr_generations import EXTRA_TR_GENERATIONS

STUDIO_ROOT = Path(r"e:\fiyatver\python_scrapers\studio_images")
LOGOS_ROOT = Path(r"e:\fiyatver\fiyatver-web\public\logos")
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
    "mercedes-benz/sprinter": {"default": 71, "dizel": 71},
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

# Canonical model key overrides for zero-km items so they align cleanly with `used` model keys
ZERO_MODEL_OVERRIDES: dict[str, str] = {
    "audi/a3-sedan": "a3",
    "audi/a3-sportback": "a3",
    "audi/a3-allstreet": "a3",
    "audi/a5-sedan": "a5",
    "audi/a5-avant": "a5",
    "audi/a6-sedan": "a6",
    "audi/a6-avant": "a6",
    "bmw/3-serisi-sedan": "3-serisi",
    "bmw/5-serisi-sedan": "5-serisi",
    "bmw/7-serisi-sedan": "7-serisi",
    "citroen/berlingo-van": "berlingo",
    "dacia/yeni-jogger": "jogger",
    "dacia/yeni-logan": "logan",
    "dacia/yeni-sandero": "sandero",
    "dacia/yeni-sandero-stepway": "sandero-stepway",
    "fiat/doblo-cargo": "doblo",
    "fiat/doblo-combi": "doblo",
    "fiat/ducato-kamyonet": "ducato",
    "fiat/ducato-minibus": "ducato",
    "fiat/ducato-van": "ducato",
    "fiat/egea-sedan": "egea",
    "fiat/egea-cross": "egea",
    "ford/tourneo-courier-journey": "tourneo-courier",
    "jeep/compass-e-hybrid": "compass",
    "mercedes-benz/c-serisi-all-terrain": "c-serisi",
    "opel/yeni-astra": "astra",
    "peugeot/partner-van": "partner",
    "renault/kangoo-multix": "kangoo",
    "renault/kangoo-van": "kangoo",
    "renault/megane-sedan": "megane",
    "volkswagen/yeni-t-roc": "t-roc",
    "suzuki/s-cross-hibrit": "s-cross",
    "suzuki/swift-hibrit": "swift",
    "suzuki/vitara-hibrit": "vitara",
    "lexus/lbx-hybrid": "lbx",
    "lexus/lm-hybrid": "lm",
    "lexus/nx-hybrid": "nx",
    "lexus/rx-hybrid": "rx",
    "hyundai/santa-fe-hibrit": "santa-fe",
    "byd/byd-seal": "seal",
    "byd/byd-tang": "tang",
    "jaecoo/jaecoo-7": "7",
    "omoda/omoda-5": "5",
    "omoda/omoda-7": "7",
}

# Year-range & canonical model refinements for the 148 studio-imaged used cars
# (closes 2008-2014 & 2023-2026 gaps and unifies Accent generations under model="accent")
USED_META_REFINEMENTS: dict[str, dict] = {
    "audi/a4-b9": {"maxYear": 2024},
    "citroen/c3-mk3": {"maxYear": 2024},
    "dacia/duster-mk1": {"minYear": 2010},
    "fiat/doblo-d5": {"maxYear": 2026},
    "fiat/ducato": {"maxYear": 2026},
    "fiat/egea-hb": {"maxYear": 2025},
    "fiat/fiorino": {"minYear": 2008, "maxYear": 2024},
    "ford/focus-mk3-sedan": {"minYear": 2012, "maxYear": 2018},
    "ford/focus-mk4-hb": {"maxYear": 2025},
    "ford/ranger": {"maxYear": 2026},
    "ford/transit": {"maxYear": 2026},
    "honda/city": {"maxYear": 2026},
    "honda/civic-fe": {"maxYear": 2026},
    "hyundai/accent-era": {"model": "accent"},
    "hyundai/accent-blue": {"model": "accent"},
    "hyundai/i10-ia": {"minYear": 2014, "maxYear": 2019},
    "kia/ceed": {"maxYear": 2026},
    "mercedes-benz/c-serisi-w204": {"minYear": 2008, "maxYear": 2014},
    "mercedes-benz/sprinter": {"maxYear": 2026},
    "mercedes-benz/vito-w447": {"maxYear": 2026},
    "mitsubishi/l200": {"maxYear": 2025},
    "opel/crossland": {"maxYear": 2024},
    "peugeot/508-mk2": {"maxYear": 2025},
    "renault/megane-4-hb": {"maxYear": 2024},
    "skoda/octavia-a7": {"minYear": 2013},
    "toyota/rav4-xa50": {"maxYear": 2026},
    "volkswagen/caddy-mk5": {"maxYear": 2026},
    "volkswagen/polo": {"maxYear": 2026},
    "volvo/s60-mk2": {"minYear": 2011, "maxYear": 2018},
}

# Detailed engine/drivetrain/fuel tank variant breakdowns for key multi-tank models
CUSTOM_TANK_VARIANTS: dict[str, list[dict]] = {
    "fiat/egea-sedan": [
        {"label": "1.4 Fire / 1.3-1.6 MultiJet / 1.5 T4 Hibrit", "fuel": "benzin", "liters": 50},
    ],
    "fiat/egea-cross": [
        {"label": "1.4 Fire / 1.6 MultiJet / 1.5 T4 Hibrit", "fuel": "benzin", "liters": 50},
    ],
    "fiat/egea-hb": [
        {"label": "1.4 Fire / 1.3-1.6 MultiJet", "fuel": "benzin", "liters": 50},
    ],
    "toyota/corolla": [
        {"label": "1.5 Vision/Dream/Flame/Passion Benzin", "fuel": "benzin", "liters": 50},
        {"label": "1.8 Hybrid (E210)", "fuel": "hibrit", "liters": 43},
    ],
    "toyota/c-hr-mk1": [
        {"label": "1.2 Turbo Benzin", "fuel": "benzin", "liters": 50},
        {"label": "1.8 Hybrid", "fuel": "hibrit", "liters": 43},
    ],
    "toyota/c-hr": [
        {"label": "1.8 Hybrid / 2.0 Hybrid", "fuel": "hibrit", "liters": 43},
    ],
    "jaecoo/jaecoo-7": [
        {"label": "1.6 TGDI 4x2 (Revive)", "fuel": "benzin", "drivetrain": "4x2", "liters": 51},
        {"label": "1.6 TGDI 4x4 (Evolve)", "fuel": "benzin", "drivetrain": "4x4", "liters": 57},
    ],
    "cupra/terramar": [
        {"label": "1.5 eTSI 4x2", "fuel": "hibrit", "drivetrain": "4x2", "liters": 55},
        {"label": "2.0 TSI 4Drive", "fuel": "benzin", "drivetrain": "4x4", "liters": 60},
        {"label": "1.5 e-Hybrid PHEV", "fuel": "phev", "liters": 45},
    ],
    "renault/duster": [
        {"label": "1.0 Eco-G / 1.2 TCe 4x2 / 1.6 E-Tech", "fuel": "benzin", "drivetrain": "4x2", "liters": 50},
        {"label": "1.2 TCe Mild Hybrid 4x4", "fuel": "hibrit", "drivetrain": "4x4", "liters": 55},
        {"label": "1.0 Eco-G LPG Tankı (Net)", "fuel": "lpg", "liters": 40},
    ],
    "renault/clio": [
        {"label": "1.0 TCe / SCe Benzin", "fuel": "benzin", "liters": 42},
        {"label": "1.6 E-Tech Full Hybrid", "fuel": "hibrit", "liters": 39},
        {"label": "1.0 TCe ECO-G LPG (Net)", "fuel": "lpg", "liters": 32},
    ],
    "volkswagen/passat-b8": [
        {"label": "1.4-1.5 TSI / 1.6-2.0 TDI", "fuel": "benzin", "liters": 66},
        {"label": "GTE Plug-in Hybrid", "fuel": "phev", "liters": 50},
    ],
    "bmw/3-serisi-f30": [
        {"label": "316i / 318i / 320i Benzin", "fuel": "benzin", "liters": 60},
        {"label": "320d Dizel", "fuel": "dizel", "liters": 57},
        {"label": "330e Plug-in Hybrid", "fuel": "phev", "liters": 41},
    ],
    "peugeot/508-mk2": [
        {"label": "1.6 PureTech Benzin", "fuel": "benzin", "liters": 62},
        {"label": "1.5 BlueHDi Dizel", "fuel": "dizel", "liters": 55},
        {"label": "Hybrid 225 PHEV", "fuel": "phev", "liters": 43},
    ],
    "mg/hs": [
        {"label": "1.5 T-GDI Benzin / Hybrid+", "fuel": "benzin", "liters": 55},
        {"label": "1.5 PHEV Plug-in Hybrid", "fuel": "phev", "liters": 37},
    ],
    "mg/zs": [
        {"label": "1.5 Hybrid+", "fuel": "hibrit", "liters": 41},
        {"label": "1.5 / 1.0T Benzin (Classic)", "fuel": "benzin", "liters": 45},
    ],
    "honda/civic-fe": [
        {"label": "1.5 VTEC Turbo / Eco LPG Sedan", "fuel": "benzin", "liters": 47},
        {"label": "2.0 e:HEV Hybrid Hatchback", "fuel": "hibrit", "liters": 40},
    ],
}

# Accurate TR-market generation launch year (`minYear`) for zero-km models (maxYear = 2026)
# Prevents year-matching misses like "2023 MG HS", "2022 Hyundai Bayon", "2021 Fiat Egea Sedan", etc.
ZERO_MIN_YEAR: dict[str, int] = {
    # Alfa Romeo
    "alfa-romeo/junior-elettrica": 2024,
    "alfa-romeo/junior-ibrida": 2024,
    "alfa-romeo/tonale": 2022,
    # Alpine
    "alpine/a290": 2025,
    # Audi
    "audi/a3-allstreet": 2024,
    "audi/a3-sedan": 2021,
    "audi/a3-sportback": 2021,
    "audi/a5-avant": 2025,
    "audi/a5-sedan": 2025,
    "audi/a6": 2019,
    "audi/a6-avant": 2019,
    "audi/a6-sedan": 2019,
    "audi/a6-avant-e-tron": 2025,
    "audi/a6-sportback-e-tron": 2025,
    "audi/a8-l": 2018,
    "audi/e-tron-gt": 2021,
    "audi/rs-e-tron-gt": 2021,
    "audi/s-e-tron-gt": 2024,
    "audi/q3": 2019,
    "audi/q3-sportback": 2020,
    "audi/q4-e-tron": 2021,
    "audi/q4-sportback-e-tron": 2021,
    "audi/q5": 2018,
    "audi/q5-sportback": 2021,
    "audi/q6-e-tron": 2024,
    "audi/q6-sportback-e-tron": 2025,
    "audi/q7": 2016,
    "audi/q8": 2019,
    "audi/rs-q8": 2020,
    "audi/rs-3-sedan": 2021,
    "audi/rs-3-sportback": 2021,
    "audi/s3-sedan": 2021,
    "audi/s3-sportback": 2021,
    "audi/s5-avant": 2025,
    "audi/s5-sedan": 2025,
    "audi/rs-5-avant": 2025,
    "audi/rs-5-sedan": 2025,
    # BMW
    "bmw/1-serisi": 2020,
    "bmw/2-serisi-active-tourer": 2022,
    "bmw/2-serisi-gran-coupe": 2020,
    "bmw/3-serisi-sedan": 2020,
    "bmw/4-serisi-cabrio": 2021,
    "bmw/4-serisi-coupe": 2021,
    "bmw/4-serisi-gran-coupe": 2021,
    "bmw/5-serisi-sedan": 2024,
    "bmw/7-serisi-sedan": 2023,
    "bmw/i4": 2022,
    "bmw/i5-sedan": 2024,
    "bmw/i5-touring": 2024,
    "bmw/i7-sedan": 2023,
    "bmw/ix": 2022,
    "bmw/ix1": 2023,
    "bmw/ix2": 2024,
    "bmw/m-modelleri": 2021,
    "bmw/x1": 2023,
    "bmw/x2": 2018,
    "bmw/x3": 2018,
    "bmw/x5": 2019,
    "bmw/x6": 2020,
    "bmw/x7": 2019,
    # BYD
    "byd/byd-seal": 2024,
    "byd/byd-tang": 2024,
    # Chery
    "chery/tiggo-7": 2023,
    "chery/tiggo-8": 2023,
    # Citroen
    "citroen/ami": 2022,
    "citroen/berlingo": 2025,
    "citroen/berlingo-van": 2019,
    "citroen/c3-aircross": 2018,
    "citroen/c4": 2021,
    "citroen/c4-x": 2023,
    "citroen/c5-aircross": 2019,
    "citroen/e-c3": 2024,
    "citroen/e-c4": 2021,
    "citroen/e-c4-x": 2023,
    "citroen/jumper": 2015,
    "citroen/jumpy-kamyonet": 2017,
    "citroen/jumpy-van": 2017,
    "citroen/spacetourer": 2017,
    # Cupra
    "cupra/formentor": 2021,
    "cupra/leon": 2021,
    "cupra/terramar": 2025,
    # Dacia
    "dacia/striker": 2025,
    "dacia/yeni-jogger": 2022,
    "dacia/yeni-logan": 2021,
    "dacia/yeni-sandero": 2021,
    "dacia/yeni-sandero-stepway": 2021,
    # DS
    "ds-automobiles/ds-7": 2018,
    "ds-automobiles/ds-9": 2021,
    # Fiat
    "fiat/500e": 2022,
    "fiat/600": 2024,
    "fiat/doblo-cargo": 2023,
    "fiat/doblo-combi": 2023,
    "fiat/ducato-kamyonet": 2015,
    "fiat/ducato-minibus": 2015,
    "fiat/ducato-van": 2015,
    "fiat/e-doblo-cargo": 2023,
    "fiat/e-doblo-panorama-m1": 2023,
    "fiat/egea-cross": 2021,
    "fiat/egea-sedan": 2015,
    "fiat/fastback": 2025,
    "fiat/grande-panda-elektrikli": 2025,
    "fiat/grizzly": 2026,
    "fiat/scudo-combi": 2022,
    "fiat/scudo-kamyonet": 2022,
    "fiat/scudo-van": 2022,
    "fiat/topolino": 2024,
    "fiat/ulysse-8-1": 2023,
    # Ford
    "ford/capri": 2025,
    "ford/explorer": 2024,
    "ford/kuga": 2020,
    "ford/puma": 2020,
    "ford/puma-gen-e": 2025,
    "ford/tourneo-courier-journey": 2024,
    # Honda
    "honda/cr-v": 2019,
    "honda/hr-v": 2022,
    "honda/jazz": 2021,
    "honda/prelude": 2026,
    # Hyundai
    "hyundai/bayon": 2021,
    "hyundai/i20": 2021,
    "hyundai/i30": 2018,
    "hyundai/inster": 2025,
    "hyundai/ioniq-3": 2026,
    "hyundai/ioniq-5": 2022,
    "hyundai/ioniq-6": 2023,
    "hyundai/ioniq-9": 2025,
    "hyundai/kona": 2018,
    "hyundai/kona-elektrik": 2020,
    "hyundai/santa-fe-hibrit": 2021,
    "hyundai/tucson": 2021,
    # Isuzu
    "isuzu/big-e": 2025,
    "isuzu/d-max": 2020,
    # Jaecoo
    "jaecoo/jaecoo-7": 2024,
    # Jeep
    "jeep/avenger-4xe": 2025,
    "jeep/avenger-e-hybrid": 2024,
    "jeep/avenger-elektrikli": 2023,
    "jeep/compass-e-hybrid": 2022,
    # KGM
    "kgm/actyon": 2025,
    "kgm/korando": 2020,
    "kgm/musso-ev": 2025,
    "kgm/musso-grand": 2019,
    "kgm/torres": 2023,
    "kgm/torres-evx": 2024,
    # Kia
    "kia/ev2": 2026,
    "kia/ev3": 2024,
    "kia/ev6": 2022,
    "kia/ev9": 2024,
    "kia/niro-ev": 2022,
    "kia/picanto": 2017,
    "kia/seltos": 2024,
    "kia/sorento": 2021,
    "kia/sportage": 2022,
    "kia/stonic": 2018,
    "kia/xceed": 2020,
    # Land Rover
    "land-rover/defender-110": 2020,
    "land-rover/defender-130": 2022,
    "land-rover/discovery": 2017,
    "land-rover/discovery-sport": 2015,
    "land-rover/range-rover": 2018,
    "land-rover/range-rover-evoque": 2019,
    "land-rover/range-rover-sport": 2018,
    "land-rover/range-rover-velar": 2018,
    # Lexus
    "lexus/lbx-hybrid": 2024,
    "lexus/lm-hybrid": 2024,
    "lexus/nx-hybrid": 2022,
    "lexus/rx-hybrid": 2023,
    # Maxus
    "maxus/deliver-7": 2024,
    "maxus/deliver-9": 2022,
    # Mercedes-Benz
    "mercedes-benz/a-serisi": 2019,
    "mercedes-benz/amg-gt": 2024,
    "mercedes-benz/amg-gt-4-kapi-coupe": 2024,
    "mercedes-benz/amg-sl": 2022,
    "mercedes-benz/c-serisi-all-terrain": 2022,
    "mercedes-benz/c-serisi-eq": 2025,
    "mercedes-benz/cla": 2020,
    "mercedes-benz/cla-shooting-brake": 2020,
    "mercedes-benz/cle-cabriolet": 2024,
    "mercedes-benz/cle-coupe": 2024,
    "mercedes-benz/e-serisi": 2024,
    "mercedes-benz/eqe": 2022,
    "mercedes-benz/eqs": 2022,
    "mercedes-benz/g-serisi": 2018,
    "mercedes-benz/gla": 2020,
    "mercedes-benz/glb": 2020,
    "mercedes-benz/glc": 2016,
    "mercedes-benz/glc-coupe": 2017,
    "mercedes-benz/glc-eq": 2026,
    "mercedes-benz/gle": 2019,
    "mercedes-benz/gle-coupe": 2020,
    "mercedes-benz/gls": 2020,
    "mercedes-benz/maybach-gls": 2021,
    "mercedes-benz/maybach-s-serisi": 2021,
    "mercedes-benz/maybach-sl": 2025,
    "mercedes-benz/s-serisi": 2021,
    # MG
    "mg/hs": 2019,
    "mg/mg7": 2024,
    "mg/zs": 2019,
    # Microlino
    "microlino/microlino": 2024,
    "microlino/microlino-lite": 2024,
    # MINI
    "mini/cooper-3-kapi": 2015,
    "mini/cooper-5-kapi": 2015,
    "mini/cooper-s-3-kapi": 2015,
    "mini/cooper-s-cabrio": 2016,
    "mini/countryman-c": 2017,
    "mini/countryman-e": 2024,
    "mini/countryman-s-all4": 2017,
    "mini/countryman-se-all4": 2024,
    "mini/john-cooper-works": 2015,
    "mini/john-cooper-works-cabrio": 2016,
    "mini/john-cooper-works-countryman-all4": 2017,
    # Nissan
    "nissan/juke": 2020,
    "nissan/qashqai": 2022,
    "nissan/qashqai-e-power": 2022,
    # Omoda
    "omoda/omoda-5": 2023,
    "omoda/omoda-7": 2025,
    # Opel
    "opel/combo": 2019,
    "opel/combo-elektrik": 2022,
    "opel/corsa": 2020,
    "opel/corsa-elektrik": 2021,
    "opel/frontera": 2025,
    "opel/frontera-elektrik": 2025,
    "opel/grandland": 2018,
    "opel/grandland-elektrik": 2025,
    "opel/mokka": 2021,
    "opel/mokka-gse": 2025,
    "opel/yeni-astra": 2022,
    "opel/zafira": 2020,
    # Peugeot
    "peugeot/2008": 2020,
    "peugeot/3008": 2024,
    "peugeot/308": 2022,
    "peugeot/408": 2023,
    "peugeot/5008": 2018,
    "peugeot/boxer-minibus": 2015,
    "peugeot/boxer-van": 2015,
    "peugeot/e-2008": 2021,
    "peugeot/e-208": 2021,
    "peugeot/e-3008": 2024,
    "peugeot/e-5008": 2024,
    "peugeot/expert-combi-van": 2017,
    "peugeot/expert-traveller": 2017,
    "peugeot/expert-van": 2017,
    "peugeot/partner-van": 2019,
    "peugeot/rifter": 2025,
    # Porsche
    "porsche/911": 2019,
    "porsche/cayenne": 2018,
    "porsche/cayenne-coupe": 2019,
    "porsche/cayenne-coupe-electric": 2026,
    "porsche/cayenne-electric": 2026,
    "porsche/macan": 2024,
    "porsche/panamera": 2017,
    "porsche/taycan": 2020,
    "porsche/taycan-cross-turismo": 2021,
    # Renault
    "renault/austral": 2023,
    "renault/boreal": 2025,
    "renault/captur": 2020,
    "renault/clio": 2020,
    "renault/duster": 2024,
    "renault/kangoo-multix": 2022,
    "renault/kangoo-van": 2022,
    "renault/master-kamyonet": 2015,
    "renault/master-minibus": 2015,
    "renault/master-panelvan": 2015,
    "renault/megane-sedan": 2016,
    "renault/r5-e-tech": 2025,
    "renault/rafale": 2024,
    "renault/scenic-e-tech": 2024,
    "renault/trafic-combi": 2015,
    "renault/trafic-panelvan": 2015,
    # Seat
    "seat/arona": 2018,
    "seat/ateca": 2017,
    "seat/ibiza": 2018,
    "seat/leon": 2021,
    # Skoda
    "skoda/elroq": 2025,
    "skoda/enyaq": 2021,
    "skoda/enyaq-coupe": 2022,
    "skoda/fabia": 2022,
    "skoda/kamiq": 2020,
    "skoda/karoq": 2018,
    "skoda/kodiaq": 2017,
    "skoda/octavia": 2021,
    "skoda/scala": 2020,
    "skoda/superb": 2024,
    # Subaru
    "subaru/crosstrek": 2024,
    "subaru/forester": 2019,
    # Suzuki
    "suzuki/s-cross-hibrit": 2022,
    "suzuki/swift-hibrit": 2018,
    "suzuki/vitara-hibrit": 2019,
    # SWM
    "swm/g01-pro": 2024,
    # Tesla
    "tesla/model-y": 2022,
    # Togg
    "togg/t10f": 2025,
    "togg/t10x": 2023,
    # Toyota
    "toyota/c-hr": 2024,
    "toyota/corolla": 2019,
    "toyota/corolla-cross": 2022,
    "toyota/corolla-hatchback-hybrid": 2019,
    "toyota/gr-yaris": 2021,
    "toyota/hilux": 2025,
    "toyota/land-cruiser-prado": 2024,
    "toyota/proace-cargo": 2017,
    "toyota/proace-city": 2020,
    "toyota/proace-city-cargo": 2020,
    "toyota/proace-max": 2024,
    "toyota/proace-max-kamyonet": 2024,
    "toyota/proace-verso": 2017,
    "toyota/yaris": 2020,
    "toyota/yaris-cross": 2021,
    # Volkswagen
    "volkswagen/golf": 2021,
    "volkswagen/golf-gti": 2021,
    "volkswagen/golf-r": 2021,
    "volkswagen/id-4": 2022,
    "volkswagen/passat": 2024,
    "volkswagen/t-cross": 2019,
    "volkswagen/taigo": 2022,
    "volkswagen/tayron": 2025,
    "volkswagen/tiguan": 2025,
    "volkswagen/touareg": 2019,
    "volkswagen/yeni-t-roc": 2018,
    # Volvo
    "volvo/ec40": 2024,
    "volvo/es90": 2025,
    "volvo/ex30": 2024,
    "volvo/ex40": 2024,
    "volvo/ex60": 2026,
    "volvo/v60": 2019,
    "volvo/xc60": 2018,
    "volvo/xc90": 2016,
}


def infer_body_style(slug: str, model_name: str, generation: str = "") -> str:
    txt = f"{slug} {model_name} {generation}".lower()
    if any(k in txt for k in ["variant", "avant", "touring", "wagon", "sw", "kartal", "toros"]):
        return "Station Wagon"
    if any(k in txt for k in ["cabrio", "convertible", "sl", "roadster"]):
        return "Cabrio"
    if any(k in txt for k in ["coupe", "coupé", "scirocco", "amg-gt", "911", "prelude"]):
        return "Coupe"
    if any(k in txt for k in ["hilux", "ranger", "l200", "d-max", "musso", "amarok", "navara"]):
        return "Pickup"
    if any(k in txt for k in ["transit", "ducato", "sprinter", "boxer", "jumper", "master", "trafic", "deliver", "kamyonet", "panelvan", "cargo", "van", "expert", "jumpy", "scudo", "proace-max", "transporter"]):
        return "Panelvan"
    if any(k in txt for k in ["doblo", "fiorino", "caddy", "berlingo", "rifter", "partner", "kangoo", "combo", "courier", "tourneo", "vito", "spacetourer", "ulysse", "zafira", "jogger", "proace", "lm"]):
        return "MPV"
    if any(k in txt for k in ["cross", "stepway", "allstreet", "all-terrain", "bayon", "stonic", "arona", "t-cross", "t-roc", "taigo", "puma", "mokka", "crossland", "juke", "c-hr", "yaris-cross", "corolla-cross", "hr-v", "avenger", "junior", "lbx", "xceed", "captur", "frontera", "kona", "2008", "c3-aircross", "kamiq"]):
        return "Crossover"
    if any(k in txt for k in ["suv", "duster", "tucson", "sportage", "qashqai", "tiguan", "tayron", "touareg", "kodiaq", "karoq", "ateca", "formentor", "terramar", "3008", "5008", "c5-aircross", "grandland", "kuga", "rav4", "cr-v", "x1", "x2", "x3", "x5", "x6", "x7", "ix", "q3", "q5", "q6", "q7", "q8", "gla", "glb", "glc", "gle", "gls", "g-serisi", "defender", "discovery", "range-rover", "cayenne", "macan", "xc40", "xc60", "xc90", "ex30", "ex40", "ex60", "tiggo", "jaecoo", "omoda", "torres", "actyon", "korando", "g01", "hs", "zs", "seltos", "sorento", "santa-fe", "austral", "rafale", "boreal", "tonale", "compass", "forester", "crosstrek", "vitara", "s-cross", "nx", "rx", "ds-7", "t10x", "model-y", "tang", "id-4", "elroq", "enyaq", "ev3", "ev6", "ev9", "niro", "countryman", "land-cruiser", "kadjar", "ix35", "striker", "grizzly"]):
        return "SUV"
    if any(k in txt for k in ["sedan", "passat", "corolla", "civic", "jetta", "bora", "accent", "elantra", "city", "linea", "albea", "tempra", "sahin", "broadway", "symbol", "fluence", "talisman", "301", "c-elysee", "508", "insignia", "vectra", "mondeo", "octavia", "superb", "logan", "cruze", "s60", "a4", "a6", "a8", "3-serisi", "5-serisi", "7-serisi", "c-serisi", "e-serisi", "s-serisi", "cla", "ds-9", "mg7", "cc", "t10f", "seal", "eqe", "eqs", "taycan", "panamera", "es90", "ioniq-6"]):
        return "Sedan"
    return "Hatchback"


def build_default_tank_variants(tank_l: dict | None, slug_key: str) -> list[dict]:
    if tank_l is None:
        return []
    if slug_key in CUSTOM_TANK_VARIANTS:
        return CUSTOM_TANK_VARIANTS[slug_key]
    label_map = {
        "benzin": "Benzin",
        "dizel": "Dizel",
        "hibrit": "Hibrit",
        "phev": "Plug-in Hybrid (PHEV)",
        "lpg": "Fabrika LPG (Net)",
    }
    variants = []
    seen: set[tuple[str, float]] = set()
    for fk in ("benzin", "dizel", "hibrit", "phev", "lpg"):
        if fk in tank_l:
            v = tank_l[fk]
            if (fk, v) not in seen:
                seen.add((fk, v))
                variants.append({"label": label_map[fk], "fuel": fk, "liters": v})
    if not variants:
        variants.append({"label": "Standart", "fuel": "benzin", "liters": tank_l["default"]})
    return variants


def build_aliases(model: str, slug: str, model_name: str, extra: list[str] | None = None) -> list[str]:
    out: list[str] = []
    raw = [model, slug, model_name.lower().strip(), re.sub(r"^yeni\s+", "", model_name.lower().strip())]
    if extra:
        raw.extend(extra)
    for item in raw:
        val = item.strip()
        if val and val not in out:
            out.append(val)
    return out


def main() -> None:
    raw = json.loads(RAW_SCRAPE.read_text(encoding="utf-8"))
    by_key = {r["key"]: r for r in raw["results"]}
    zero_items_raw = raw["zeroItems"]

    # 1. Update 148 studio-imaged used cars in manifest.json + catalog
    used_manifest = json.loads(USED_MANIFEST.read_text(encoding="utf-8"))
    used_out = []
    used_missing = []
    used_from_us = 0
    used_from_oem = 0

    for item in used_manifest["items"]:
        slug_key = f"{item['brand']}/{item['slug']}"
        ref = USED_META_REFINEMENTS.get(slug_key, {})
        if "minYear" in ref:
            item["minYear"] = ref["minYear"]
        if "maxYear" in ref:
            item["maxYear"] = ref["maxYear"]
        if "model" in ref:
            item["model"] = ref["model"]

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
        body_style = infer_body_style(item["slug"], item["modelName"], item.get("generation", ""))
        logo_file = LOGOS_ROOT / f"{item['brand']}.webp"
        assert logo_file.exists(), f"Missing brand logo: {logo_file}"
        used_out.append(
            {
                "brand": item["brand"],
                "brandName": item["brandName"],
                "brandLogo": f"logos/{item['brand']}.webp",
                "model": item["model"],
                "modelName": item["modelName"],
                "generation": item["generation"],
                "slug": item["slug"],
                "minYear": item["minYear"],
                "maxYear": item["maxYear"],
                "bodyStyle": body_style,
                "aliases": build_aliases(item["model"], item["slug"], item["modelName"]),
                "plate": item["plate"],
                "image": f"ikinci-el/{item['file']}",
                "hasStudioImage": True,
                "isElectricOnly": False,
                "tankL": tank_l,
                "tankVariants": build_default_tank_variants(tank_l, slug_key),
                "tankSource": source,
            }
        )

    assert not used_missing, f"Missing used tankL: {used_missing}"

    # 1b. Append verified extra Turkish older & 2023-2026 bridge generations to catalog["used"],
    #     and auto-promote any extra generation whose own studio WebP exists on disk into manifest.json!
    existing_used_slugs = {(u["brand"], u["slug"]) for u in used_out}
    manifest_by_file = {it["file"]: it for it in used_manifest["items"]}
    extra_added = 0
    promoted_studio = 0
    for ex in EXTRA_TR_GENERATIONS:
        if (ex["brand"], ex["slug"]) in existing_used_slugs:
            # Already promoted into manifest.json on an earlier run; skip duplicate!
            continue
        d = ex["tankL"]["default"]
        assert 30 <= d <= 110, f"Out-of-bounds extra tankL for {ex['brand']}/{ex['slug']}"
        logo_file = LOGOS_ROOT / f"{ex['brand']}.webp"
        assert logo_file.exists(), f"Missing brand logo: {logo_file}"

        rel_studio = f"{ex['brand']}/{ex['slug']}.webp"
        own_studio_path = STUDIO_ROOT / "ikinci-el" / rel_studio
        has_own_studio = own_studio_path.exists()
        img_val = f"ikinci-el/{rel_studio}" if has_own_studio else ex.get("image")

        if has_own_studio and rel_studio not in manifest_by_file:
            manifest_by_file[rel_studio] = {
                "brand": ex["brand"],
                "brandName": ex["brandName"],
                "model": ex["model"],
                "modelName": ex["modelName"],
                "generation": ex["generation"],
                "slug": ex["slug"],
                "minYear": ex["minYear"],
                "maxYear": ex["maxYear"],
                "plate": ex["modelName"].upper(),
                "file": rel_studio,
                "sizeKb": round(own_studio_path.stat().st_size / 1024, 1),
                "tankL": ex["tankL"],
                "tankSource": "oem-verified",
            }
            promoted_studio += 1

        used_out.append(
            {
                "brand": ex["brand"],
                "brandName": ex["brandName"],
                "brandLogo": f"logos/{ex['brand']}.webp",
                "model": ex["model"],
                "modelName": ex["modelName"],
                "generation": ex["generation"],
                "slug": ex["slug"],
                "minYear": ex["minYear"],
                "maxYear": ex["maxYear"],
                "bodyStyle": ex["bodyStyle"],
                "aliases": build_aliases(ex["model"], ex["slug"], ex["modelName"], ex.get("aliases")),
                "plate": ex["modelName"].upper() if has_own_studio else None,
                "image": img_val,
                "hasStudioImage": has_own_studio,
                "isElectricOnly": False,
                "tankL": ex["tankL"],
                "tankVariants": ex["tankVariants"],
                "tankSource": "oem-verified",
            }
        )
        existing_used_slugs.add((ex["brand"], ex["slug"]))
        extra_added += 1

    # Save updated ikinci-el/manifest.json sorted cleanly
    manifest_items = sorted(manifest_by_file.values(), key=lambda x: (x["brand"], x["model"], x["minYear"], x["slug"]))
    used_manifest["schemaVersion"] = 2
    used_manifest["totalImages"] = len(manifest_items)
    used_manifest["items"] = manifest_items
    USED_MANIFEST.write_text(json.dumps(used_manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    used_out.sort(key=lambda x: (x["brand"], x["model"], x["minYear"], x["slug"]))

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

        min_year = ZERO_MIN_YEAR.get(slug_key)
        assert min_year is not None, f"Missing ZERO_MIN_YEAR for {slug_key}"
        canonical_model = ZERO_MODEL_OVERRIDES.get(slug_key, z["slug"])
        body_style = infer_body_style(z["slug"], z["modelName"])

        logo_file = LOGOS_ROOT / f"{z['brand']}.webp"
        assert logo_file.exists(), f"Missing brand logo: {logo_file}"

        zero_out.append(
            {
                "brand": z["brand"],
                "brandName": z["brandName"],
                "brandLogo": f"logos/{z['brand']}.webp",
                "model": canonical_model,
                "slug": z["slug"],
                "modelName": z["modelName"],
                "minYear": min_year,
                "maxYear": 2026,
                "bodyStyle": body_style,
                "aliases": build_aliases(canonical_model, z["slug"], z["modelName"]),
                "fuels": z["fuels"],
                "isElectricOnly": is_ev,
                "image": z["image"],
                "hasStudioImage": bool(z["image"]),
                "tankL": tank_l,
                "tankVariants": build_default_tank_variants(tank_l, slug_key),
                "tankSource": source,
            }
        )

    assert not zero_missing, f"Missing zero tankL: {zero_missing}"

    # 3. Verify ZERO internal year gaps within same (brand, model) across entire catalog!
    all_entries = used_out + zero_out
    by_bm: dict[tuple[str, str], list[tuple[int, int, str]]] = defaultdict(list)
    for e in all_entries:
        by_bm[(e["brand"], e["model"])].append((e["minYear"], e["maxYear"], e["slug"]))

    internal_gaps = []
    for (b, m), ranges in sorted(by_bm.items()):
        rs = sorted(ranges)
        cur_end = rs[0][1]
        for mn, mx, sl in rs[1:]:
            if mn > cur_end + 1:
                internal_gaps.append((b, m, cur_end, mn))
            cur_end = max(cur_end, mx)

    all_brands = sorted({x["brand"] for x in all_entries})
    catalog = {
        "schemaVersion": 3,
        "generatedAt": "2027-01-02",
        "lpgDefaults": {
            "aftermarketNetL": 35,
            "note": "Sonradan takılan simit/silindir LPG tankları için varsayılan %80 net dolum önerisi; kullanıcı kendi tank litresini düzenleyebilir.",
        },
        "summary": {
            "totalVehicles": len(all_entries),
            "totalBrands": len(all_brands),
            "brandLogosVerifiedCount": len(all_brands),
            "distinctModels": len(by_bm),
            "usedCount": len(used_out),
            "usedStudioImagedCount": len(manifest_items),
            "usedExtraGenerationsCount": sum(1 for u in used_out if not u["hasStudioImage"]),
            "usedFromUltimateSpecs": used_from_us,
            "usedFromOemVerified": used_from_oem + extra_added,
            "zeroCount": len(zero_out),
            "zeroIceHybridCount": zero_from_us + zero_from_oem,
            "zeroFromUltimateSpecs": zero_from_us,
            "zeroFromOemVerified": zero_from_oem,
            "zeroEvOnlyCount": zero_ev,
            "missingTankCount": 0,
            "internalYearGapCount": len(internal_gaps),
        },
        "used": used_out,
        "zero": zero_out,
    }
    OUT_CATALOG.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # 4. Verify disk parity on ikinci-el
    disk_webp = sorted(p.relative_to(STUDIO_ROOT / "ikinci-el").as_posix() for p in (STUDIO_ROOT / "ikinci-el").rglob("*.webp"))
    manifest_files = sorted(i["file"] for i in used_manifest["items"])
    assert disk_webp == manifest_files, "Disk vs manifest mismatch!"

    print("BUILD v3 OK!")
    print(json.dumps(catalog["summary"], ensure_ascii=False, indent=2))
    if internal_gaps:
        print("INTERNAL_GAPS:", internal_gaps)


if __name__ == "__main__":
    main()
