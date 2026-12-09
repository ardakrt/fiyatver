import io
import json
import os
import re
import ssl
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from PIL import Image

MEDIA_MOTO_ROOT = Path("/opt/fiyatver/media/motosiklet")
DATA_MOTO_ROOT = Path("/opt/fiyatver/python_scrapers/moto/data")

UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

_SSL_CTX = ssl.create_default_context()


def fetch_text(url: str, timeout: int = 18, retries: int = 2) -> str:
    last_err: Optional[Exception] = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": UA,
                    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                    "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
                },
            )
            with urllib.request.urlopen(req, timeout=timeout, context=_SSL_CTX) as resp:
                raw = resp.read()
                charset = resp.headers.get_content_charset() or "utf-8"
                try:
                    return raw.decode(charset, errors="replace")
                except LookupError:
                    return raw.decode("utf-8", errors="replace")
        except Exception as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(1.0)
    raise RuntimeError(f"Failed fetching {url}: {last_err}")


def fetch_json(url: str, timeout: int = 18) -> Any:
    return json.loads(fetch_text(url, timeout=timeout))


def slugify(text: str) -> str:
    tr_map = str.maketrans(
        {
            "ç": "c",
            "Ç": "c",
            "ğ": "g",
            "Ğ": "g",
            "ı": "i",
            "İ": "i",
            "I": "i",
            "ö": "o",
            "Ö": "o",
            "ş": "s",
            "Ş": "s",
            "ü": "u",
            "Ü": "u",
            "é": "e",
            "É": "e",
            "è": "e",
            "ê": "e",
            "ë": "e",
            "á": "a",
            "â": "a",
            "ó": "o",
            "ú": "u",
            "’": "",
            "'": "",
        }
    )
    s = (text or "").translate(tr_map).lower()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")


def normalize_token(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", slugify(text))


def clean_ws(text: str) -> str:
    return " ".join((text or "").replace("\xa0", " ").split()).strip()


def parse_tl_price(raw: str) -> Optional[int]:
    """Parse Turkish TL price strings such as:
    - '207.000 TL'
    - '1.899.000 ₺'
    - '313,900 ₺'
    - '1.180,900 ₺'
    - '₺281.000'
    - '367.101,00 TL'
    """
    if not raw:
        return None
    s = clean_ws(raw)
    if not s or s in {"-", "—", "N/A", "Stok Yok", "Yakında"}:
        return None

    # Prefer numbers explicitly paired with currency or large integer groups
    matches = re.findall(r"(?<![0-9.,])(?:₺\s*)?(\d{1,3}(?:[.,]\d{3})+)(?:[.,](\d{2}))?(?:\s*(?:TL|₺))?", s)
    candidates: List[int] = []
    for whole, _cents in matches:
        digits = re.sub(r"[.,]", "", whole)
        try:
            val = int(digits)
        except ValueError:
            continue
        # Valid Turkish zero-km motorcycle / scooter / moped price range: 25,000 TL - 6,500,000 TL
        if 25_000 <= val <= 6_500_000:
            candidates.append(val)

    if not candidates:
        # Fallback: plain 5-7 digit integer
        for m in re.findall(r"\b(\d{5,7})\b", s):
            val = int(m)
            if 25_000 <= val <= 6_500_000:
                candidates.append(val)

    return candidates[0] if candidates else None


KNOWN_MODEL_CC_OVERRIDES: List[Tuple[str, int]] = [
    ("hayabusa", 1340),
    ("katana", 999),
    ("v-strom 1050", 1037),
    ("v-strom 800", 776),
    ("v-strom 650", 645),
    ("v-strom 250", 249),
    ("africa twin", 1084),
    ("transalp", 755),
    ("hornet 750", 755),
    ("hornet 1000", 1000),
    ("hornet 500", 471),
    ("gold wing", 1833),
    ("goldwing", 1833),
    ("rebel 1100", 1084),
    ("rebel 500", 471),
    ("rebel 250", 249),
    ("x-adv", 745),
    ("forza 750", 745),
    ("forza 350", 330),
    ("forza 250", 249),
    ("adv 350", 330),
    ("adv350", 330),
    ("pcx", 125),
    ("dio", 109),
    ("activa", 124),
    ("sh125", 125),
    ("sh 125", 125),
    ("spacy", 108),
    ("monkey", 124),
    ("dax", 124),
    ("super cub", 124),
    ("nmax 125", 125),
    ("nmax 155", 155),
    ("nmax", 155),
    ("xmax 250", 250),
    ("xmax 300", 292),
    ("xmax", 250),
    ("tmax", 562),
    ("tricity 300", 292),
    ("tricity 125", 125),
    ("rayzr", 125),
    ("delight", 125),
    ("d'elight", 125),
    ("tenere 700", 689),
    ("ténéré 700", 689),
    ("mt-07", 689),
    ("mt-09", 890),
    ("mt-10", 998),
    ("mt-125", 125),
    ("mt-25", 250),
    ("mt-03", 321),
    ("r125", 125),
    ("r25", 250),
    ("r3", 321),
    ("r7", 689),
    ("r9", 890),
    ("r1", 998),
    ("tracer 7", 689),
    ("tracer 9", 890),
    ("xsr125", 125),
    ("xsr700", 689),
    ("xsr900", 890),
    ("burgman 400", 400),
    ("burgman street", 124),
    ("avenis", 124),
    ("address", 124),
    ("svartpilen 250", 249),
    ("svartpilen 401", 399),
    ("svartpilen 801", 799),
    ("vitpilen 250", 249),
    ("vitpilen 401", 399),
    ("vitpilen 801", 799),
    ("norden 901", 889),
    ("dominar 250", 249),
    ("dominar d 250", 249),
    ("dominar 400", 373),
    ("dominar d 400", 373),
    ("pulsar rs 200", 199),
    ("pulsar ns 200", 199),
    ("pulsar n 250", 249),
    ("pulsar f 250", 249),
    ("pulsar ns 400", 373),
    ("tuareg 660", 659),
    ("rs 660", 659),
    ("tuono 660", 659),
    ("rs 457", 457),
    ("tuono 457", 457),
    ("rsv4", 1099),
    ("tuono v4", 1077),
    ("v7", 853),
    ("v85", 853),
    ("v100", 1042),
    ("stelvio", 1042),
    ("mp3 530", 530),
    ("mp3 400", 399),
    ("mp3 300", 278),
    ("beverly 400", 399),
    ("beverly 300", 278),
    ("medley 150", 155),
    ("liberty 150", 155),
    ("liberty 125", 124),
    ("liberty 50", 49),
    ("gts 300", 278),
    ("gts 310", 310),
    ("gts super 300", 278),
    ("gts super 310", 310),
    ("gts 125", 125),
    ("primavera 150", 155),
    ("primavera 125", 125),
    ("primavera 50", 49),
    ("sprint 150", 155),
    ("sprint 125", 125),
    ("sprint 50", 49),
    ("trk 502", 500),
    ("trk502", 500),
    ("trk 702", 698),
    ("trk702", 698),
    ("trk251", 249),
    ("trk 251", 249),
    ("502-c", 500),
    ("502c", 500),
    ("752-s", 754),
    ("752s", 754),
    ("leoncino 250", 249),
    ("leoncino 500", 500),
    ("xpulse 200", 200),
    ("xoom 110", 110),
    ("dash 125", 125),
    ("dash 110", 110),
]


def infer_cc(model_name: str, trim_name: str = "", category_hint: str = "") -> Optional[int]:
    text = f"{model_name} {trim_name}".lower()
    if infer_fuel(model_name, category_hint) == "Elektrik":
        return None

    for key, cc in KNOWN_MODEL_CC_OVERRIDES:
        if key in text:
            return cc

    # Explicit "250 cc" / "125cc"
    m = re.search(r"\b(\d{2,4})\s*cc\b", text)
    if m:
        val = int(m.group(1))
        if 45 <= val <= 2500:
            return val

    # Remove model years & euro/abs/v4/4v tags before numeric scan
    cleaned = re.sub(r"\b20[12]\d\b", " ", text)
    cleaned = re.sub(r"\beuro\s*5\+?\b|\be5\+?\b|\b4v\b|\bv4\b|\bv2\b|\b80\.\s*y[ıi]l\b|\b12\s*taksit\b", " ", cleaned)

    # Common motorcycle displacement numbers attached or standalone
    nums = [int(n) for n in re.findall(r"(?<![a-z0-9])(\d{2,4})(?=[a-z\s\-/+]|$)|(?<=[a-z])(\d{2,4})(?=[a-z\s\-/+]|$)", cleaned) for n in n if n]
    # Prefer realistic cc numbers
    valid_exact = {
        49, 50, 65, 80, 85, 100, 110, 115, 124, 125, 135, 150, 155, 160, 175,
        180, 200, 220, 249, 250, 251, 278, 300, 310, 320, 321, 330, 350, 373,
        390, 400, 401, 450, 457, 471, 500, 502, 520, 530, 550, 560, 600, 650,
        660, 675, 690, 700, 701, 702, 750, 752, 755, 765, 790, 800, 801, 850,
        890, 900, 901, 950, 990, 1000, 1050, 1090, 1100, 1150, 1200, 1250,
        1290, 1300, 1390, 1400, 1600, 1800,
    }
    for v in nums:
        if v in valid_exact:
            return v
    for v in nums:
        if 49 <= v <= 1850 and v not in {360}:
            return v
    return None


def infer_fuel(model_name: str, category_hint: str = "") -> str:
    txt = f"{model_name} {category_hint}".lower()
    if any(
        k in txt
        for k in [
            "elektrik",
            "electric",
            "elettrica",
            "neo's",
            "neo’s",
            "neos",
            "e-bike",
            "ebike",
            "ee 2",
            "ee 3",
            "ee 5",
            "sx-e",
            "mc-e",
            "freeride e",
            "e-b",
            "em1",
            "cuv e",
            "icon e",
            "ionex",
            "akü",
            "batarya",
            "1000w",
            "1500w",
            "2000w",
            "3000w",
            "4000w",
            "5000w",
            "250w",
            "500w",
        ]
    ):
        return "Elektrik"
    return "Benzin"


def infer_body_type(brand_slug: str, model_name: str, category_hint: str = "") -> str:
    txt = f"{category_hint} {model_name}".lower()

    if any(k in txt for k in ["atv", "utv", "cforce", "uforce", "zforce", "traktör", "traktor", "quad", "mxu", "kodiak", "grizzly", "yfm", "wolverine", "raptor"]):
        return "ATV"

    if any(k in txt for k in ["supersport", "super sport", "sport racing", "racing", "hayabusa", "gsx-r", "gsx r", "cbr", "rsv4", "rs 660", "rs 457", "rs 125", "rc 125", "rc 390", "rc 990", "yzf", "r125", "r25", "r3", "r7", "r9", "r1 ", "250sr", "450sr", "675 sr", "sr-r", "daytona", "panigale", "ninja", "rs 200", "rs200"]):
        return "Supersport"

    if any(k in txt for k in ["cross", "motocross", "motokros", "sx-f", "sx ", "fc ", "tc ", "mc ", "yz1", "yz2", "yz4", "yz6", "yz8", "crf450r", "crf250r", "kx", "rm-z"]):
        return "Cross"

    if any(k in txt for k in ["enduro", "dual", "rally", "exc", "te ", "fe ", "ec ", "es 700", "crf250l", "crf250", "crf300", "tenere", "ténéré", "tuareg", "xpulse", "wr250", "wr450", "klx", "dr-z", "450mt", "800mt", "700mt", "650mt", "450 mt", "800 mt"]):
        return "Enduro"

    if any(k in txt for k in ["adventure", "touring", "multi touring", "travel", "africa twin", "transalp", "v-strom", "vstrom", "tracer", "nc750", "nt1100", "gold wing", "goldwing", "norden", "stelvio", "v85", "v100", "trk", "versys", "tiger", "dominar", "gt ", "gx "]):
        return "Touring"

    if any(k in txt for k in ["cruiser", "chopper", "bobber", "rebel", "cl-c", "clc", "cl250", "cl500", "502-c", "502c", "v7", "v9", "vulcan", "eliminator", "superlight", "nevada", "srv"]):
        return "Cruiser"

    if any(k in txt for k in ["cub", "moped", "cg50", "cg 50", "cg100", "cg 100", "çita", "cita", "cup", "sniper", "super cub", "dax", "monkey", "e-bike", "ebike", "bisiklet", "elektrikli bisiklet"]):
        return "Moped"

    if brand_slug in {"vespa", "piaggio", "sym", "kymco"}:
        return "Scooter"

    if any(k in txt for k in ["scooter", "maxi", "urban mobility", "pcx", "forza", "adv350", "adv 350", "x-adv", "dio", "activa", "sh125", "sh 125", "nmax", "xmax", "tmax", "tricity", "rayzr", "delight", "d'elight", "burgman", "avenis", "address", "vespa", "primavera", "sprint", "gts", "mp3", "beverly", "medley", "liberty", "sr gt", "srgt", "sxr", "dash", "xoom", "jet", "adx", "symphony", "joymax", "cruisym", "fiddle", "orbit", "sky town", "agility", "downtown", "ak 550", "xciting", "dt x", "people", "dink", "newlight", "spontini", "grace", "freccia", "pesaro", "valencia", "blizzard", "vieste", "aria", "mat", "seha", "trodon", "resital", "viento", "argent", "rio", "jetmax", "fury", "travix", "arven", "velomax", "lungo", "fuzion", "lavinia", "exon", "wing", "turismo", "srx", "rosa", "icon", "wildcat", "bitter", "neva", "reale", "vRS", "vrs", "brazzer", "next", "blueshark", "gt250", "gt125"]):
        return "Scooter"

    if any(k in txt for k in ["naked", "hyper naked", "duke", "mt-", "hornet", "cb125", "cb250", "cb500", "cb650", "cb750", "cb1000", "gsx-s", "gsx-8s", "katana", "tuono", "svartpilen", "vitpilen", "nk", "pulsar", "ns ", "n 125", "n 160", "n 250", "125s", "752-s", "tnt", "leoncino", "xsr", "z650", "z900", "smc", "supermoto"]):
        return "Naked"

    return "Commuter"


def infer_gear(body_type: str, model_name: str, fuel: str = "Benzin", hint: str = "") -> str:
    txt = f"{model_name} {hint}".lower()
    if fuel == "Elektrik":
        return "Otomatik"
    if body_type in {"Scooter", "ATV", "Moped"}:
        return "Otomatik"
    if any(k in txt for k in ["otomatik", "cvt", "dct", "e-clutch", "y-amt", "amt", "asa", "automatic"]):
        return "Otomatik"
    return "Manuel"


def infer_power_hp(cc: Optional[int], body_type: str, fuel: str = "Benzin", model_name: str = "") -> Optional[int]:
    if fuel == "Elektrik":
        m = re.search(r"(\d+(?:[.,]\d+)?)\s*kw", model_name.lower())
        if m:
            return max(2, round(float(m.group(1).replace(",", ".")) * 1.36))
        return 4 if body_type == "Moped" else 9
    if not cc:
        return None
    if cc <= 50:
        return 3
    if cc <= 115:
        return 8
    if cc <= 125:
        return 14 if body_type in {"Naked", "Supersport", "Enduro"} else 12
    if cc <= 160:
        return 15
    if cc <= 200:
        return 20 if body_type in {"Naked", "Supersport"} else 18
    if cc <= 255:
        return 27 if body_type in {"Naked", "Supersport", "Touring"} else 23
    if cc <= 350:
        return 34 if body_type == "Scooter" else 38
    if cc <= 410:
        return 43
    if cc <= 505:
        return 47
    if cc <= 680:
        return 75 if body_type in {"Naked", "Supersport", "Touring"} else 65
    if cc <= 800:
        return 85
    if cc <= 950:
        return 115
    if cc <= 1150:
        return 140
    return 175


def build_image_url(base_url: str, raw_src: str) -> Optional[str]:
    if not raw_src:
        return None
    src = raw_src.strip()
    if src.startswith("data:") or src.lower().endswith(".svg"):
        return None
    return urllib.parse.urljoin(base_url, src)


def match_image(model_name: str, catalog: List[Tuple[str, str]]) -> Optional[str]:
    """Match a motorcycle model name against a list of (label_or_filename, image_url)."""
    if not catalog:
        return None
    m_slug = slugify(model_name)
    m_norm = normalize_token(model_name)
    # Remove trailing edition words for fuzzy match
    core = re.sub(
        r"\b(abs|cbs|tcs|e5\+?|euro\s*5\+?|yeni|new|pro|plus|special|edition|factory|sport|super|limited|cantali|çantalı|kargo|nakit|2024|2025|2026|2027|my\d{2}|std|standart|s|r|se|gt|dx|tech\s*max|travel|tributo)\b",
        " ",
        model_name.lower(),
    )
    m_core = normalize_token(core)
    m_tokens = [t for t in re.split(r"[^a-z0-9]+", m_slug) if len(t) >= 2 and t not in {"2024", "2025", "2026", "2027", "abs", "cbs", "e5", "euro5", "yeni", "model"}]

    best_score = 0
    best_url: Optional[str] = None
    for label, url in catalog:
        # Combine alt label + filename stem
        stem = Path(urllib.parse.urlparse(url).path).stem
        cand_raw = f"{label} {stem}"
        c_norm = normalize_token(cand_raw)
        c_slug = slugify(cand_raw)
        c_tokens = set(t for t in re.split(r"[^a-z0-9]+", c_slug) if len(t) >= 2)

        score = 0
        if m_norm and (m_norm == normalize_token(label) or m_norm == normalize_token(stem)):
            score = 100
        elif m_norm and len(m_norm) >= 4 and m_norm in c_norm:
            score = 88
        elif m_core and len(m_core) >= 4 and m_core in c_norm:
            score = 78
        elif m_tokens:
            overlap = sum(1 for t in m_tokens if t in c_tokens or (len(t) >= 3 and t in c_norm))
            ratio = overlap / len(m_tokens)
            # Boost if numeric cc token matches exactly
            m_nums = set(re.findall(r"\d{2,4}", m_slug))
            c_nums = set(re.findall(r"\d{2,4}", c_slug))
            if m_nums and c_nums and not (m_nums & c_nums):
                ratio *= 0.35
            if ratio >= 0.5:
                score = int(48 + ratio * 38)
            else:
                # Family-name fallback (e.g. 'PRIMAVERA 125 80. YIL' -> 'primavera', 'GTS SUPERTECH 125' -> 'gts-super')
                alpha_tokens = [t for t in m_tokens if t.isalpha() and len(t) >= 3]
                if alpha_tokens and any(t in c_tokens or t in c_norm for t in alpha_tokens[:2]):
                    score = max(score, 56)

        if score > best_score:
            best_score = score
            best_url = url

    return best_url if best_score >= 55 else None


def _ensure_thumb(src_webp: Path) -> None:
    """Generate a 480w card thumbnail next to src_webp if missing or stale."""
    try:
        if not src_webp.exists() or src_webp.name.endswith("-thumb.webp"):
            return
        thumb = src_webp.with_name(src_webp.stem + "-thumb.webp")
        if thumb.exists() and thumb.stat().st_size > 512 and thumb.stat().st_mtime >= src_webp.stat().st_mtime:
            return
        with Image.open(src_webp) as im:
            if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
                im = im.convert("RGBA")
            else:
                im = im.convert("RGB")
            if im.width > 480:
                new_h = max(1, round(im.height * (480 / im.width)))
                im = im.resize((480, new_h), Image.Resampling.LANCZOS)
            tmp_thumb = thumb.with_suffix(".webp.tmp")
            im.save(tmp_thumb, format="WEBP", quality=78, method=4)
            os.replace(tmp_thumb, thumb)
    except Exception:
        pass


def find_existing_local_image(brand_slug: str, model_slug: str) -> Optional[str]:
    """Return existing local WebP URL (preferring curated -fiyatver-hd6) without network I/O."""
    dest_dir = MEDIA_MOTO_ROOT / brand_slug
    hd6 = dest_dir / f"{model_slug}-fiyatver-hd6.webp"
    if hd6.exists() and hd6.stat().st_size > 2048:
        _ensure_thumb(hd6)
        return f"/media/motosiklet/{brand_slug}/{model_slug}-fiyatver-hd6.webp"
    dest = dest_dir / f"{model_slug}.webp"
    if dest.exists() and dest.stat().st_size > 2048:
        _ensure_thumb(dest)
        return f"/media/motosiklet/{brand_slug}/{model_slug}.webp"
    return None


def download_and_optimize_image(
    url: str,
    brand_slug: str,
    model_slug: str,
    force: bool = False,
) -> Optional[str]:
    """Download an official distributor motorcycle image and save as optimized local WebP
    under /opt/fiyatver/media/motosiklet/<brand_slug>/<model_slug>.webp (plus 480w thumb).
    Returns public URL '/media/motosiklet/<brand_slug>/<model_slug>.webp' or None."""
    if not force:
        existing = find_existing_local_image(brand_slug, model_slug)
        if existing:
            return existing
    if not url:
        return None
    dest_dir = MEDIA_MOTO_ROOT / brand_slug
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / f"{model_slug}.webp"
    public_url = f"/media/motosiklet/{brand_slug}/{model_slug}.webp"

    try:
        # Handle non-ASCII characters in distributor image URLs
        parsed = urllib.parse.urlsplit(url)
        safe_path = urllib.parse.quote(urllib.parse.unquote(parsed.path), safe="/:@!$&'()*+,;=-._~")
        safe_url = urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, safe_path, parsed.query, parsed.fragment))

        req = urllib.request.Request(
            safe_url,
            headers={
                "User-Agent": UA,
                "Accept": "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8",
                "Referer": f"{parsed.scheme}://{parsed.netloc}/",
            },
        )
        with urllib.request.urlopen(req, timeout=15, context=_SSL_CTX) as resp:
            raw = resp.read(8_000_000)

        if len(raw) < 1024:
            return None

        im = Image.open(io.BytesIO(raw))
        if im.width < 120 or im.height < 80:
            return None

        # Preserve transparency for PNG/WebP cutouts
        if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
            im = im.convert("RGBA")
        else:
            im = im.convert("RGB")

        im.thumbnail((960, 640), Image.Resampling.LANCZOS)
        tmp_dest = dest.with_suffix(".webp.tmp")
        im.save(tmp_dest, format="WEBP", quality=84, method=4)
        os.replace(tmp_dest, dest)
        _ensure_thumb(dest)
        return public_url
    except Exception:
        return None


def save_brand_payload(
    brand_name: str,
    brand_slug: str,
    source_url: str,
    records: List[Dict[str, Any]],
) -> Path:
    DATA_MOTO_ROOT.mkdir(parents=True, exist_ok=True)
    out_path = DATA_MOTO_ROOT / f"{brand_slug}.json"
    if not records and out_path.exists() and out_path.stat().st_size > 100:
        # Preserve previous valid snapshot on transient empty scrape
        return out_path
    payload = {
        "brand": brand_name,
        "brand_slug": brand_slug,
        "vehicle_category": "Motosiklet",
        "source_url": source_url,
        "scraped_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "count": len(records),
        "records": records,
    }
    tmp_path = out_path.with_suffix(".json.tmp")
    tmp_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp_path, out_path)
    return out_path
