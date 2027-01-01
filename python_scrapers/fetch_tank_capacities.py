from __future__ import annotations

import hashlib
import json
import re
import time
import unicodedata
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

STUDIO_ROOT = Path(r"e:\fiyatver\python_scrapers\studio_images")
DATA_ROOT = Path(r"e:\fiyatver\python_scrapers\data")
USED_MANIFEST = STUDIO_ROOT / "ikinci-el" / "manifest.json"
CACHE_DIR = Path(r"C:\Users\ardak\.gemini\antigravity\brain\7666d24a-88b6-450e-82b4-f7ec51dc241a\scratch\ultimatespecs_cache")
OUT_RAW = Path(r"C:\Users\ardak\.gemini\antigravity\brain\7666d24a-88b6-450e-82b4-f7ec51dc241a\scratch\tank_scrape_raw.json")

CACHE_DIR.mkdir(parents=True, exist_ok=True)

HDR = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
}

BRAND_TO_US = {
    "alfa-romeo": "Alfa-Romeo",
    "alpine": "Alpine",
    "audi": "Audi",
    "bmw": "BMW",
    "byd": "BYD",
    "chery": "Chery",
    "chevrolet": "Chevrolet",
    "citroen": "Citroen",
    "cupra": "Cupra",
    "dacia": "Dacia",
    "ds-automobiles": "DS",
    "fiat": "Fiat",
    "ford": "Ford",
    "honda": "Honda",
    "hyundai": "Hyundai",
    "isuzu": "Isuzu",
    "jeep": "Jeep",
    "kia": "Kia",
    "land-rover": "Land-Rover",
    "lexus": "Lexus",
    "mercedes-benz": "Mercedes-Benz",
    "mg": "MG",
    "mini": "Mini",
    "mitsubishi": "Mitsubishi",
    "nissan": "Nissan",
    "opel": "Opel",
    "peugeot": "Peugeot",
    "porsche": "Porsche",
    "renault": "Renault",
    "seat": "Seat",
    "skoda": "Skoda",
    "subaru": "Subaru",
    "suzuki": "Suzuki",
    "toyota": "Toyota",
    "volkswagen": "Volkswagen",
    "volvo": "Volvo",
}

# Model slug aliases for UltimateSpecs model page lookup
MODEL_ALIASES: dict[tuple[str, str], list[str]] = {
    ("fiat", "egea"): ["Tipo"],
    ("fiat", "egea-sedan"): ["Tipo"],
    ("fiat", "egea-cross"): ["Tipo"],
    ("fiat", "egea-hb"): ["Tipo"],
    ("fiat", "egea-cross-wagon"): ["Tipo"],
    ("fiat", "topolino"): ["Topolino"],
    ("fiat", "grande-panda"): ["Panda", "Grande-Panda"],
    ("fiat", "albea"): ["Siena", "Albea", "Palio"],
    ("renault", "symbol"): ["Symbol", "Thalia", "Clio-Symbol"],
    ("renault", "broadway"): ["9", "R9"],
    ("renault", "toros"): ["12", "R12"],
    ("renault", "megane-e-tech"): ["Megane"],
    ("renault", "megane-sedan"): ["Megane"],
    ("renault", "clio"): ["Clio"],
    ("bmw", "1-serisi"): ["1-Series"],
    ("bmw", "2-serisi"): ["2-Series"],
    ("bmw", "2-serisi-active-tourer"): ["2-Series"],
    ("bmw", "2-serisi-gran-coupe"): ["2-Series"],
    ("bmw", "3-serisi"): ["3-Series"],
    ("bmw", "4-serisi"): ["4-Series"],
    ("bmw", "5-serisi"): ["5-Series"],
    ("bmw", "7-serisi"): ["7-Series"],
    ("bmw", "8-serisi"): ["8-Series"],
    ("bmw", "3-serisi-sedan"): ["3-Series"],
    ("bmw", "4-serisi-cabrio"): ["4-Series"],
    ("bmw", "4-serisi-coupe"): ["4-Series"],
    ("bmw", "4-serisi-gran-coupe"): ["4-Series"],
    ("bmw", "5-serisi-sedan"): ["5-Series"],
    ("bmw", "7-serisi-sedan"): ["7-Series"],
    ("mercedes-benz", "c-serisi-all-terrain"): ["C-Class"],
    ("mercedes-benz", "cle-cabriolet"): ["CLE"],
    ("mercedes-benz", "cle-coupe"): ["CLE"],
    ("mercedes-benz", "amg-sl"): ["SL", "AMG-SL"],
    ("mercedes-benz", "maybach-s-serisi"): ["S-Class"],
    ("mini", "cooper-s-3-kapi"): ["Cooper", "Hatch", "Mini"],
    ("mini", "cooper-s-cabrio"): ["Cabrio", "Convertible", "Cooper"],
    ("mini", "john-cooper-works"): ["Cooper", "Hatch", "Mini"],
    ("mini", "john-cooper-works-cabrio"): ["Cabrio", "Convertible", "Cooper"],
    ("lexus", "lbx-hybrid"): ["LBX"],
    ("suzuki", "s-cross-hibrit"): ["SX4-S-Cross", "S-Cross", "SX4"],
    ("renault", "megane-sedan"): ["Megane"],
    ("toyota", "corolla"): ["Corolla"],
    ("toyota", "proace-city"): ["Proace-City"],
    ("toyota", "proace-city-cargo"): ["Proace-City"],
    ("toyota", "proace-max"): ["Proace-Max"],
    ("toyota", "proace-max-kamyonet"): ["Proace-Max"],
    ("toyota", "yaris-cross"): ["Yaris-Cross"],
    ("land-rover", "range-rover-evoque"): ["Range-Rover-Evoque"],
    ("mercedes-benz", "a-serisi"): ["A-Class"],
    ("mercedes-benz", "b-serisi"): ["B-Class"],
    ("mercedes-benz", "c-serisi"): ["C-Class"],
    ("mercedes-benz", "e-serisi"): ["E-Class"],
    ("mercedes-benz", "s-serisi"): ["S-Class"],
    ("mercedes-benz", "v-serisi"): ["V-Class", "Vito"],
    ("mercedes-benz", "vito"): ["Vito", "V-Class"],
    ("mercedes-benz", "c-serisi-sedan"): ["C-Class"],
    ("mercedes-benz", "e-serisi-sedan"): ["E-Class"],
    ("mercedes-benz", "a-serisi-sedan"): ["A-Class"],
    ("mercedes-benz", "a-serisi-hatchback"): ["A-Class"],
    ("mercedes-benz", "amg-gt"): ["AMG-GT", "GT"],
    ("mercedes-benz", "g-serisi"): ["G-Class"],
    ("mercedes-benz", "glc-coupe"): ["GLC"],
    ("mercedes-benz", "gle-coupe"): ["GLE"],
    ("volkswagen", "cc"): ["CC", "Passat-CC"],
    ("volkswagen", "t-roc"): ["T-Roc"],
    ("volkswagen", "t-cross"): ["T-Cross"],
    ("volkswagen", "tayron"): ["Tayron", "Tiguan"],
    ("volkswagen", "transporter"): ["Transporter", "Multivan", "Caravelle"],
    ("volkswagen", "caravelle"): ["Caravelle", "Transporter", "Multivan"],
    ("ford", "tourneo-courier"): ["Tourneo-Courier", "Transit-Courier"],
    ("ford", "tourneo-connect"): ["Tourneo-Connect", "Transit-Connect"],
    ("ford", "tourneo-custom"): ["Tourneo-Custom", "Transit-Custom"],
    ("ford", "transit-connect"): ["Transit-Connect", "Tourneo-Connect"],
    ("ford", "transit-custom"): ["Transit-Custom", "Tourneo-Custom"],
    ("peugeot", "partner-tepee"): ["Partner", "Partner-Tepee"],
    ("citroen", "c-elysee"): ["C-Elysee"],
    ("citroen", "c4-x"): ["C4-X", "C4"],
    ("dacia", "sandero-stepway"): ["Sandero"],
    ("hyundai", "i20-n"): ["i20"],
    ("kia", "ceed"): ["Ceed", "Cee-d"],
    ("kia", "xceed"): ["XCeed", "Ceed"],
    ("kia", "pro-ceed"): ["Ceed"],
    ("opel", "crossland"): ["Crossland", "Crossland-X"],
    ("opel", "grandland"): ["Grandland", "Grandland-X"],
    ("opel", "mokka"): ["Mokka", "Mokka-X"],
    ("opel", "combo"): ["Combo"],
    ("opel", "zafira"): ["Zafira"],
    ("audi", "a3-sedan"): ["A3"],
    ("audi", "a3-sportback"): ["A3"],
    ("audi", "a3-allstreet"): ["A3"],
    ("audi", "a5-sedan"): ["A5"],
    ("audi", "a5-avant"): ["A5"],
    ("audi", "a6-sedan"): ["A6"],
    ("audi", "a6-avant"): ["A6"],
    ("audi", "q3-sportback"): ["Q3"],
    ("audi", "q5-sportback"): ["Q5"],
    ("audi", "rs-3-sedan"): ["RS3", "A3"],
    ("audi", "rs-3-sportback"): ["RS3", "A3"],
    ("audi", "rs-5-sedan"): ["RS5", "A5"],
    ("audi", "rs-5-avant"): ["RS5", "A5"],
    ("audi", "rs-q8"): ["RS-Q8", "Q8"],
    ("audi", "s3-sedan"): ["S3", "A3"],
    ("audi", "s3-sportback"): ["S3", "A3"],
    ("audi", "s5-sedan"): ["S5", "A5"],
    ("audi", "s5-avant"): ["S5", "A5"],
    ("audi", "a8-l"): ["A8"],
    ("toyota", "c-hr"): ["C-HR"],
    ("toyota", "corolla-cross"): ["Corolla-Cross"],
    ("toyota", "corolla-hb"): ["Corolla"],
    ("toyota", "corolla-hatchback"): ["Corolla"],
    ("toyota", "yaris-cross"): ["Yaris-Cross"],
    ("toyota", "proace-city"): ["Proace-City", "Proace"],
    ("toyota", "proace-verso"): ["Proace"],
    ("toyota", "land-cruiser-prado"): ["Land-Cruiser"],
    ("toyota", "gr-yaris"): ["Yaris"],
    ("land-rover", "range-rover-evoque"): ["Range-Rover-Evoque"],
    ("land-rover", "range-rover-velar"): ["Range-Rover-Velar"],
    ("land-rover", "range-rover-sport"): ["Range-Rover-Sport"],
    ("land-rover", "discovery-sport"): ["Discovery-Sport"],
    ("ds-automobiles", "ds-4"): ["DS-4", "4"],
    ("ds-automobiles", "ds-7"): ["DS-7", "7"],
    ("ds-automobiles", "ds-3"): ["DS-3", "3"],
    ("ds-automobiles", "ds-9"): ["DS-9", "9"],
    ("alfa-romeo", "junior-ibrida"): ["Junior"],
    ("alfa-romeo", "tonale"): ["Tonale"],
    ("cupra", "formentor"): ["Formentor"],
    ("cupra", "leon"): ["Leon"],
    ("cupra", "terramar"): ["Terramar"],
    ("cupra", "ateca"): ["Ateca"],
    ("mini", "cooper-3-kapi"): ["Cooper", "Hatch", "Mini"],
    ("mini", "cooper-5-kapi"): ["Cooper", "Hatch", "Mini"],
    ("mini", "cooper-cabrio"): ["Cabrio", "Convertible", "Cooper"],
    ("mini", "countryman"): ["Countryman"],
    ("mini", "jcw-3-kapi"): ["Cooper", "Hatch", "Mini"],
    ("mini", "jcw-cabrio"): ["Cabrio", "Convertible", "Cooper"],
    ("mini", "jcw-countryman"): ["Countryman"],
    ("porsche", "911"): ["911"],
    ("porsche", "cayenne"): ["Cayenne"],
    ("porsche", "panamera"): ["Panamera"],
    ("porsche", "macan"): ["Macan"],
    ("suzuki", "s-cross"): ["SX4-S-Cross", "S-Cross", "SX4"],
    ("suzuki", "vitara"): ["Vitara"],
    ("suzuki", "swift"): ["Swift"],
    ("isuzu", "d-max"): ["D-Max"],
    ("mitsubishi", "l200"): ["L200"],
    ("honda", "hr-v"): ["HR-V"],
    ("honda", "cr-v"): ["CR-V"],
    ("honda", "zr-v"): ["ZR-V"],
    ("nissan", "x-trail"): ["X-Trail"],
    ("nissan", "juke"): ["Juke"],
    ("nissan", "qashqai"): ["Qashqai"],
    ("skoda", "kamiq"): ["Kamiq"],
    ("skoda", "karoq"): ["Karoq"],
    ("skoda", "kodiaq"): ["Kodiaq"],
    ("skoda", "scala"): ["Scala"],
    ("skoda", "fabia"): ["Fabia"],
    ("skoda", "octavia"): ["Octavia"],
    ("skoda", "superb"): ["Superb"],
    ("volvo", "xc40"): ["XC40"],
    ("volvo", "xc60"): ["XC60"],
    ("volvo", "xc90"): ["XC90"],
    ("volvo", "s60"): ["S60"],
    ("volvo", "s90"): ["S90"],
    ("volvo", "v60"): ["V60"],
    ("lexus", "lbx"): ["LBX"],
    ("lexus", "nx"): ["NX"],
    ("lexus", "rx"): ["RX"],
    ("lexus", "es"): ["ES"],
    ("lexus", "lm"): ["LM"],
    ("lexus", "ux"): ["UX"],
    ("mg", "hs"): ["HS"],
    ("mg", "zs"): ["ZS"],
    ("mg", "mg3"): ["3", "MG3"],
    ("jeep", "avenger"): ["Avenger"],
    ("jeep", "compass"): ["Compass"],
    ("jeep", "renegade"): ["Renegade"],
    ("jeep", "wrangler"): ["Wrangler"],
    ("subaru", "crosstrek"): ["Crosstrek", "XV"],
    ("subaru", "forester"): ["Forester"],
}


def slugify(text: str) -> str:
    s = text.replace("ı", "i").replace("İ", "i").replace("ğ", "g").replace("Ğ", "g")
    s = s.replace("ş", "s").replace("Ş", "s").replace("ç", "c").replace("Ç", "c")
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
    return s


def fetch_cached(url: str) -> str | None:
    key = hashlib.md5(url.encode("utf-8")).hexdigest()
    cp = CACHE_DIR / f"{key}.html"
    if cp.exists():
        txt = cp.read_text(encoding="utf-8", errors="ignore")
        return None if txt == "__404__" else txt
    for attempt in range(2):
        try:
            req = urllib.request.Request(url, headers=HDR)
            with urllib.request.urlopen(req, timeout=18) as r:
                body = r.read().decode("utf-8", "ignore")
            cp.write_text(body, encoding="utf-8")
            time.sleep(0.08)
            return body
        except urllib.error.HTTPError as e:
            if e.code in (404, 410):
                cp.write_text("__404__", encoding="utf-8")
                return None
            time.sleep(0.6)
        except Exception:
            time.sleep(0.6)
    return None


def get_brand_models(us_brand: str) -> list[tuple[str, str]]:
    """Returns list of (model_url_path, display_name) for an UltimateSpecs brand."""
    url = f"https://www.ultimatespecs.com/car-specs/{us_brand}-models"
    html = fetch_cached(url)
    if not html:
        return []
    found: dict[str, str] = {}
    pat = re.compile(rf'href="(/car-specs/{re.escape(us_brand)}-models/[^"]+)"[^>]*>(.*?)</a>', re.S | re.I)
    for m in pat.finditer(html):
        path = m.group(1)
        label = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", m.group(2))).strip()
        if path not in found or len(label) > len(found[path]):
            found[path] = label
    return list(found.items())


def find_model_page(us_brand: str, brand_slug: str, model_slug: str, model_name: str, brand_models: list[tuple[str, str]]) -> str | None:
    candidates = MODEL_ALIASES.get((brand_slug, model_slug), [])
    # Build candidate tokens
    cand_norm = [slugify(c) for c in candidates]
    # Also try base slug tokens
    base = slugify(model_slug)
    cand_norm.append(base)
    cand_norm.append(slugify(model_name))
    # Strip trailing suffixes like -sedan, -hb, -hatchback, -avant, -coupe, -cabrio, -hybrid, -e-hybrid, -t-hybrid
    stripped = re.sub(r"-(sedan|hb|hatchback|avant|sportback|coupe|cabrio|wagon|sw|touring|variant|hybrid|e-hybrid|phev|combi|cargo|van|panelvan|4x4|4matic|quattro|alltrack|cross|active-tourer|gran-coupe|yeni)$", "", base)
    if stripped and stripped != base:
        cand_norm.append(stripped)
    # Strip leading "yeni-"
    if base.startswith("yeni-"):
        cand_norm.append(base[5:])

    scored: list[tuple[int, str]] = []
    b_prefix = slugify(us_brand) + "-"
    for path, label in brand_models:
        tail = path.rsplit("/", 1)[-1]
        tail_slug = slugify(tail)
        if tail_slug.startswith(b_prefix):
            tail_short = tail_slug[len(b_prefix):]
        else:
            tail_short = tail_slug
        lbl_slug = slugify(label)
        if lbl_slug.startswith(b_prefix):
            lbl_short = lbl_slug[len(b_prefix):]
        else:
            lbl_short = lbl_slug

        best = 0
        for idx, c in enumerate(cand_norm):
            if not c:
                continue
            bonus = 20 if idx < len(candidates) else 0
            if tail_short == c or lbl_short == c:
                best = max(best, 100 + bonus)
            elif tail_short.startswith(c + "-") or c.startswith(tail_short + "-"):
                best = max(best, 75 + bonus)
            elif len(c) >= 3 and (c in tail_short or tail_short in c):
                best = max(best, 50 + bonus)
        if best > 0:
            scored.append((best, path))

    if not scored:
        return None
    scored.sort(key=lambda x: (-x[0], len(x[1])))
    return scored[0][1]


def get_generations(us_brand: str, model_path: str) -> list[tuple[str, str, int]]:
    """Returns list of (gen_path, label, m_id)."""
    html = fetch_cached("https://www.ultimatespecs.com" + model_path)
    if not html:
        return []
    found: dict[str, tuple[str, int]] = {}
    pat = re.compile(rf'href="(/car-specs/{re.escape(us_brand)}/M(\d+)/[^"]+)"[^>]*>(.*?)</a>', re.S | re.I)
    for m in pat.finditer(html):
        path = m.group(1)
        mid = int(m.group(2))
        lbl = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", m.group(3))).strip()
        if path not in found or len(lbl) > len(found[path][0]):
            found[path] = (lbl, mid)
    return [(p, v[0], v[1]) for p, v in found.items()]


ROMAN_MAP = {
    "mk1": ["1", "i", "mk1"],
    "mk2": ["2", "ii", "mk2"],
    "mk3": ["3", "iii", "mk3"],
    "mk4": ["4", "iv", "mk4"],
    "mk5": ["5", "v", "mk5"],
    "mk6": ["6", "vi", "mk6"],
    "mk7": ["7", "vii", "mk7"],
    "mk8": ["8", "viii", "mk8"],
}


def pick_best_generation(
    gens: list[tuple[str, str, int]],
    slug: str,
    generation: str | None,
    min_year: int | None,
    max_year: int | None,
    is_zero_km: bool,
) -> tuple[str, str] | None:
    if not gens:
        return None
    if len(gens) == 1:
        return gens[0][0], gens[0][1]

    # Build tokens from slug & generation string
    hint_text = f"{slug} {generation or ''}".lower()
    hint_tokens = set(re.findall(r"[a-z0-9]+", hint_text))

    # Extract specific chassis codes (b8, b7, e170, f30, w205, 8v, j11, etc.)
    chassis_codes = [
        t for t in hint_tokens
        if re.match(r"^([a-z]{1,2}\d{1,3}|[0-9][a-z]|mk\d|ae\d+|xp\d+|xa\d+)$", t)
        and t not in {"a3", "a4", "a5", "a6", "a8", "q3", "q5", "q7", "q8", "x1", "x3", "x5", "i10", "i20", "i30", "c3", "c4", "c5", "e200"}
    ]
    # Also handle numeric generation like clio-4, golf-7, megane-3, astra-j, corsa-d
    m_num = re.search(r"-(2|3|4|5|6|7|8|9)(?:-|$)", slug)
    if m_num:
        n = m_num.group(1)
        chassis_codes.extend(ROMAN_MAP.get(f"mk{n}", [n]))
    m_letter = re.search(r"(?:astra|corsa|insignia|vectra)-([a-k])(?:-|$)", slug)
    if m_letter:
        chassis_codes.append(m_letter.group(1))

    wants_wagon = any(w in hint_text for w in ["variant", "wagon", "sw", "avant", "touring", "estate", "sportstourer"])
    wants_sedan = "sedan" in hint_text
    wants_hb = any(w in hint_text for w in ["hb", "hatchback", "sportback"])
    wants_cross = "cross" in hint_text

    scored: list[tuple[float, int, str, str]] = []
    for path, lbl, mid in gens:
        gtext = f"{path} {lbl}".lower()
        gtoks = set(re.findall(r"[a-z0-9]+", gtext))
        score = 0.0

        if is_zero_km:
            # Prefer latest generation (highest M-id + recent year in label)
            years_in_lbl = [int(y) for y in re.findall(r"\b(20\d{2})\b", gtext)]
            if years_in_lbl:
                max_y = max(years_in_lbl)
                score += (max_y - 2000) * 3.0
            score += mid / 1000.0
            # Penalize pure electric generations when we are looking for ICE/Hybrid
            if any(e in gtoks for e in ["electric", "ev", "e-tron", "eq", "e-208", "e-2008", "e-c4"]):
                score -= 50.0
        else:
            # Match chassis codes strongly
            for cc in chassis_codes:
                if cc in gtoks:
                    score += 40.0
                elif len(cc) >= 2 and cc in gtext:
                    score += 20.0
            # Match years if present in generation label
            years_in_lbl = [int(y) for y in re.findall(r"\b(19\d{2}|20\d{2})\b", gtext)]
            if years_in_lbl and min_year and max_year:
                for y in years_in_lbl:
                    if min_year - 1 <= y <= max_year + 1:
                        score += 25.0
                    else:
                        score -= abs(y - (min_year + max_year) / 2) * 0.5
            # Tie-break mildly by M-id relative to target year
            if max_year and max_year >= 2018:
                score += mid / 5000.0
            elif max_year and max_year <= 2002:
                score -= mid / 8000.0

        # Body style alignment
        is_wagon = any(w in gtoks for w in ["variant", "wagon", "estate", "avant", "touring", "break", "sw", "sportstourer", "combi"])
        is_sedan = "sedan" in gtoks or "saloon" in gtoks
        is_hb = "hatchback" in gtoks or "sportback" in gtoks
        is_cross = "cross" in gtoks

        if wants_wagon and is_wagon:
            score += 20.0
        elif not wants_wagon and is_wagon and not is_zero_km:
            score -= 6.0
        if wants_sedan and is_sedan:
            score += 12.0
        if wants_hb and is_hb:
            score += 12.0
        if wants_cross and is_cross:
            score += 12.0

        # Avoid niche performance/commercial/alltrack trims unless explicitly requested
        if any(n in gtoks for n in ["alltrack", "cabrio", "convertible", "roadster", "cc", "cargo", "van"]) and not any(n in hint_tokens for n in ["alltrack", "cabrio", "cc", "cargo", "van", "transit", "ducato", "sprinter", "vito", "fiorino", "doblo", "caddy", "berlingo", "partner", "kangoo", "transporter", "rifter"]):
            score -= 10.0

        scored.append((score, mid, path, lbl))

    scored.sort(key=lambda x: (-x[0], -x[1]))
    return scored[0][2], scored[0][3]


def classify_fuel(fuel_str: str, trim_name: str) -> str:
    s = f"{fuel_str} {trim_name}".lower()
    if "electric" in s and "hybrid" not in s and "petrol" not in s and "diesel" not in s:
        return "elektrik"
    if "plug-in" in s or "phev" in s or "e-hybrid" in s or "gte" in s or "t8" in s or "dm-i" in s:
        return "phev"
    if "hybrid" in s or "e-tech" in s or "hevs" in s:
        return "hibrit"
    if "lpg" in s or "eco-g" in s or "bifuel" in s or "gpl" in s:
        return "lpg"
    if "diesel" in s or "tdi" in s or "dci" in s or "hdi" in s or "cdti" in s or "crdi" in s or "multijet" in s or "tdci" in s or "ecoblue" in s or "bluedci" in s or "bluehdi" in s or "d-4d" in s or "cdi" in s or re.search(r"\b\d{3}d\b", s):
        return "dizel"
    return "benzin"


def scrape_generation_tanks(us_brand: str, gen_path: str) -> dict:
    """Scrapes representative trims (max 1 per fuel bucket) strictly belonging to this generation."""
    html = fetch_cached("https://www.ultimatespecs.com" + gen_path)
    if not html:
        return {}
    raw_links = sorted(set(re.findall(rf'(/car-specs/{re.escape(us_brand)}/\d+/[^"\'\s<>]+\.html)', html)))
    if not raw_links:
        return {}

    # Strictly filter out sidebar/footer/related-car links by requiring the trim filename
    # to match this generation's own slug (e.g. /M14654/Picanto-2025 -> Kia-Picanto-2025-...)
    gen_tail = gen_path.rsplit("/", 1)[-1]
    expected_prefix = slugify(f"{us_brand}-{gen_tail}")
    gen_tokens = [t for t in re.findall(r"[a-z0-9]+", slugify(gen_tail)) if len(t) >= 2]

    trim_links = [
        tl for tl in raw_links
        if slugify(tl.rsplit("/", 1)[-1].replace(".html", "")).startswith(expected_prefix)
    ]
    if not trim_links and gen_tokens:
        trim_links = [
            tl for tl in raw_links
            if all(tok in slugify(tl.rsplit("/", 1)[-1]) for tok in gen_tokens)
        ]
    if not trim_links:
        return {}

    # Pick up to 1-2 trims per inferred fuel bucket from URL name so we stay super fast & cover petrol/diesel/hybrid/lpg
    buckets: dict[str, list[str]] = {}
    for tl in trim_links:
        tname = tl.rsplit("/", 1)[-1]
        fb = classify_fuel("", tname)
        if fb == "elektrik":
            continue
        buckets.setdefault(fb, []).append(tl)

    selected: list[str] = []
    for fb in ("benzin", "dizel", "hibrit", "phev", "lpg"):
        lst = buckets.get(fb, [])
        if lst:
            # pick middle-ish representative trim (avoid extreme AMG/RS/M-only if standard exists)
            non_perf = [x for x in lst if not re.search(r"(amg|gti|rs\d|type-r|opc|vrs|cupra-r|st-|m\d{3}|brabus)", x, re.I)]
            chosen_pool = non_perf or lst
            selected.append(chosen_pool[0])
            if len(chosen_pool) > 1 and fb in ("benzin", "dizel"):
                selected.append(chosen_pool[-1])

    selected = selected[:5]  # cap 5 HTTP requests per generation

    fuel_tanks: dict[str, list[float]] = {}
    samples: list[dict] = []
    for tl in selected:
        th = fetch_cached("https://www.ultimatespecs.com" + tl)
        if not th:
            continue
        m_tank = re.search(r"Fuel Tank Capacity\s*:.*?<td[^>]*>.*?(\d+(?:\.\d+)?)\s*L", th, re.S | re.I)
        if not m_tank:
            m_tank = re.search(r"Fuel Tank Capacity.*?(\d+(?:\.\d+)?)\s*L", th, re.S | re.I)
        if not m_tank:
            continue
        liters = float(m_tank.group(1))
        if not (24 <= liters <= 125):
            continue
        m_fuel = re.search(r"Fuel type\s*:.*?</td>\s*<td[^>]*>(.*?)</td>", th, re.S | re.I)
        fuel_raw = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", m_fuel.group(1))).strip() if m_fuel else ""
        fb = classify_fuel(fuel_raw, tl.rsplit("/", 1)[-1])
        if fb == "elektrik":
            continue
        fuel_tanks.setdefault(fb, []).append(liters)
        samples.append({"trim": tl.rsplit("/", 1)[-1], "fuel": fb, "fuelRaw": fuel_raw, "tankL": liters})

    if not fuel_tanks:
        return {}

    # Summarize per fuel type using median/mode
    tank_map: dict[str, float] = {}
    for fb, vals in fuel_tanks.items():
        vals_sorted = sorted(vals)
        med = vals_sorted[len(vals_sorted) // 2]
        tank_map[fb] = int(med) if med.is_integer() else round(med, 1)

    # Pick default: prefer benzin -> dizel -> hibrit -> phev -> lpg
    default_val = None
    for fb in ("benzin", "dizel", "hibrit", "phev", "lpg"):
        if fb in tank_map:
            default_val = tank_map[fb]
            break

    result = {"default": default_val}
    # Only include per-fuel keys if there are multiple distinct values or useful distinction
    for fb, v in tank_map.items():
        result[fb] = v

    return {"tankL": result, "samples": samples}


def main() -> None:
    # 1. Load 148 used vehicles
    used_items = json.loads(USED_MANIFEST.read_text(encoding="utf-8"))["items"]

    # 2. Load zero-km vehicles from scraped JSONs (normalized slugs!)
    zero_webps: dict[str, str] = {}
    for p in sorted(STUDIO_ROOT.rglob("*.webp")):
        rel = p.relative_to(STUDIO_ROOT).as_posix()
        if not rel.startswith("ikinci-el/"):
            zero_webps[rel[:-5]] = rel

    grouped: dict[tuple[str, str], dict] = {}
    for jf in sorted(DATA_ROOT.glob("*.json")):
        raw = json.loads(jf.read_text(encoding="utf-8"))
        rows = raw if isinstance(raw, list) else raw.get("vehicles", [])
        for r in rows:
            if not isinstance(r, dict):
                continue
            b_name = str(r.get("brand", "")).strip()
            m_name = str(r.get("model", "")).strip()
            if not b_name or not m_name:
                continue
            b_slug = slugify(b_name)
            m_slug = slugify(m_name)
            key = (b_slug, m_slug)
            if key not in grouped:
                grouped[key] = {
                    "brand": b_slug,
                    "brandName": b_name,
                    "slug": m_slug,
                    "modelName": m_name,
                    "fuels": set(),
                    "years": set(),
                }
            fuel = str(r.get("fuel", "")).strip()
            if fuel:
                grouped[key]["fuels"].add(fuel)
            yr = str(r.get("model_year", "")).strip()
            if yr.isdigit():
                grouped[key]["years"].add(int(yr))

    zero_items = []
    for (b_slug, m_slug), info in sorted(grouped.items()):
        fuels = sorted(info["fuels"])
        is_ev = bool(fuels) and all(f.lower() in {"elektrik", "electric", "ev", "elektrikli"} for f in fuels)
        zero_items.append(
            {
                "brand": b_slug,
                "brandName": info["brandName"],
                "slug": m_slug,
                "modelName": info["modelName"],
                "fuels": fuels,
                "isElectricOnly": is_ev,
                "image": zero_webps.get(f"{b_slug}/{m_slug}"),
                "years": sorted(info["years"]),
            }
        )

    # 3. Pre-fetch brand model lists in parallel
    all_brands = sorted({x["brand"] for x in used_items} | {x["brand"] for x in zero_items if not x["isElectricOnly"]})
    brand_models_cache: dict[str, list[tuple[str, str]]] = {}

    def load_brand(b: str) -> tuple[str, list[tuple[str, str]]]:
        us_b = BRAND_TO_US.get(b)
        if not us_b:
            return b, []
        return b, get_brand_models(us_b)

    with ThreadPoolExecutor(max_workers=6) as ex:
        for b, models in ex.map(load_brand, all_brands):
            brand_models_cache[b] = models

    print(f"Loaded UltimateSpecs model lists for {sum(1 for v in brand_models_cache.values() if v)}/{len(all_brands)} brands", flush=True)

    # 4. Build job list (148 used + non-EV zero-km)
    tasks: list[dict] = []
    for u in used_items:
        tasks.append(
            {
                "kind": "used",
                "key": f"used:{u['brand']}/{u['slug']}",
                "brand": u["brand"],
                "model": u["model"],
                "slug": u["slug"],
                "modelName": u["modelName"],
                "generation": u.get("generation"),
                "minYear": u.get("minYear"),
                "maxYear": u.get("maxYear"),
            }
        )
    for z in zero_items:
        if z["isElectricOnly"]:
            continue
        tasks.append(
            {
                "kind": "zero",
                "key": f"zero:{z['brand']}/{z['slug']}",
                "brand": z["brand"],
                "model": z["slug"],
                "slug": z["slug"],
                "modelName": z["modelName"],
                "generation": None,
                "minYear": min(z["years"]) if z["years"] else 2024,
                "maxYear": max(z["years"]) if z["years"] else 2026,
            }
        )

    def process_task(t: dict) -> dict:
        b = t["brand"]
        us_b = BRAND_TO_US.get(b)
        if not us_b or not brand_models_cache.get(b):
            return {**t, "status": "no_brand"}
        mp = find_model_page(us_b, b, t["model"], t["modelName"], brand_models_cache[b])
        if not mp:
            return {**t, "status": "no_model"}
        gens = get_generations(us_b, mp)
        if not gens:
            return {**t, "status": "no_gens", "modelPage": mp}
        picked = pick_best_generation(
            gens,
            t["slug"],
            t["generation"],
            t["minYear"],
            t["maxYear"],
            is_zero_km=(t["kind"] == "zero"),
        )
        if not picked:
            return {**t, "status": "no_gen_pick", "modelPage": mp}
        gen_path, gen_label = picked
        scraped = scrape_generation_tanks(us_b, gen_path)
        if not scraped:
            return {**t, "status": "no_tank", "modelPage": mp, "genPath": gen_path, "genLabel": gen_label}
        return {
            **t,
            "status": "ok",
            "modelPage": mp,
            "genPath": gen_path,
            "genLabel": gen_label,
            **scraped,
        }

    results: list[dict] = []
    done = 0
    with ThreadPoolExecutor(max_workers=6) as ex:
        futs = [ex.submit(process_task, t) for t in tasks]
        for f in as_completed(futs):
            results.append(f.result())
            done += 1
            if done % 50 == 0 or done == len(tasks):
                ok_so_far = sum(1 for r in results if r["status"] == "ok")
                print(f"PROGRESS {done}/{len(tasks)} | OK={ok_so_far}", flush=True)

    results.sort(key=lambda r: (r["kind"], r["brand"], r["slug"]))
    OUT_RAW.write_text(json.dumps({"results": results, "zeroItems": zero_items}, ensure_ascii=False, indent=2), encoding="utf-8")

    used_ok = [r for r in results if r["kind"] == "used" and r["status"] == "ok"]
    used_miss = [r for r in results if r["kind"] == "used" and r["status"] != "ok"]
    zero_ok = [r for r in results if r["kind"] == "zero" and r["status"] == "ok"]
    zero_miss = [r for r in results if r["kind"] == "zero" and r["status"] != "ok"]

    print(f"SUMMARY USED: {len(used_ok)}/{len(used_ok)+len(used_miss)} OK | MISS={len(used_miss)}")
    print(f"SUMMARY ZERO (ICE/HYB): {len(zero_ok)}/{len(zero_ok)+len(zero_miss)} OK | MISS={len(zero_miss)} | EV_ONLY={sum(1 for z in zero_items if z['isElectricOnly'])}")
    print("USED MISSES:", [(r["brand"], r["slug"], r["status"]) for r in used_miss])
    print("ZERO MISSES:", [(r["brand"], r["slug"], r["status"]) for r in zero_miss])


if __name__ == "__main__":
    main()
