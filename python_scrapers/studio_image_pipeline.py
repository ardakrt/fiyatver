"""
FiyatVer Studio Car Image Pipeline
----------------------------------
Resmi Türkiye marka sitelerinden ve OEM CDN'lerinden yüksek çözünürlüklü
stüdyo araç görsellerini toplar; şeffaf olmayanları modern `isnet-general-use`
segmentasyon modeli ile arkaplansız hale getirir, tüm araçları aynı tekerlek
taban çizgisinde (1200x675 şeffaf WebP) standartlaştırır ve Oracle sunucusundaki
yerel medya alanına (`/opt/fiyatver/media/models/{brandSlug}/{modelSlug}.webp`) yükler.
"""

import io
import json
import os
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.parse import unquote, urljoin, urlparse

import numpy as np
import requests
from bs4 import BeautifulSoup
from PIL import Image
from rembg import new_session, remove
from scipy import ndimage
from scrapling.fetchers import Fetcher

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent
CATALOG_FILE = ROOT / "db_models_catalog.txt"
OUT_DIR = ROOT / "studio_images"
MANIFEST_FILE = OUT_DIR / "manifest.json"
WEB_ENV_FILE = ROOT.parent / "fiyatver-web" / ".env"

CANVAS_W = 1200
CANVAS_H = 675
MAX_CAR_W = 1040
MAX_CAR_H = 540
FLOOR_Y = 608

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8",
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
}

_REMBG_SESSION = None


def get_rembg_session():
    global _REMBG_SESSION
    if _REMBG_SESSION is None:
        print(">> Modern segmentasyon modeli yükleniyor (isnet-general-use)...", flush=True)
        _REMBG_SESSION = new_session("isnet-general-use")
    return _REMBG_SESSION


def load_env(path: Path) -> dict[str, str]:
    env = {}
    if not path.exists():
        return env
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def load_db_catalog() -> dict[tuple[str, str], dict]:
    models = {}
    for line in CATALOG_FILE.read_text(encoding="utf-8-sig").splitlines():
        parts = line.strip().split("|")
        if len(parts) < 5:
            continue
        b_slug, b_name, m_slug, m_name, m_id = parts[:5]
        models[(b_slug.strip(), m_slug.strip())] = {
            "brand_slug": b_slug.strip(),
            "brand_name": b_name.strip(),
            "model_slug": m_slug.strip(),
            "model_name": m_name.strip(),
            "model_id": m_id.strip(),
        }
    return models


def fetch_html(url: str, timeout: int = 20) -> str:
    r = requests.get(url, headers=HEADERS, timeout=timeout)
    r.raise_for_status()
    return r.text


def collect_official_sources(catalog: dict[tuple[str, str], dict]) -> dict[tuple[str, str], str]:
    """
    26 markanın resmi TR sayfalarından / CDN'lerinden (brand_slug, model_slug) -> image_url eşlemesi toplar.
    """
    sources: dict[tuple[str, str], str] = {}

    def put(brand_slug: str, model_slug: str, url: str):
        key = (brand_slug, model_slug)
        if key in catalog and url and key not in sources:
            sources[key] = url

    # 1. BMW (24/24) + BorusanOto (MINI, Land Rover, Microlino, BMW iX)
    print(">> Kaynak toplanıyor: BMW, MINI, Land Rover, Microlino (Borusan)...", flush=True)
    try:
        html = fetch_html("https://www.borusanotomotiv.com/bmw/stage2/fiyat-listesi/static-fiyat-listesi-v2.aspx")
        bmw_imgs = sorted(set(re.findall(
            r'https?://[^\s"\'<>]+assets-bmw-model-grid/images/modeller/([^\s"\'<>]+)', html
        )))
        base_bmw = "https://www.borusanotomotiv.com/bmw/stage2/fiyat-listesi/assets-bmw-model-grid/images/modeller/"
        for fname in bmw_imgs:
            slug = re.sub(r"^bmw-", "", fname.rsplit(".", 1)[0])
            url = base_bmw + fname
            put("bmw", slug, url)
            if slug == "i5-sedan":
                put("bmw", "i5", url)
            if slug == "m3-touring-xdrive":
                put("bmw", "m-modelleri", url)
    except Exception as e:
        print(f"  [BMW price grid uyari] {e}")

    try:
        html = fetch_html("https://www.borusanoto.com/fiyat-listesi/bmw")
        soup = BeautifulSoup(html, "lxml")
        for img in soup.find_all("img"):
            src = img.get("data-src") or img.get("src") or ""
            alt = (img.get("alt") or "").strip().lower()
            if "/Uploads/Modeller/" not in src:
                continue
            full = urljoin("https://www.borusanoto.com", src)
            low_src = src.lower()

            # BMW iX fallback
            if "/bmw/" in low_src and "bmw-ix" in low_src:
                put("bmw", "ix", full)

            # MINI (11 models)
            if "/mini/" in low_src:
                if "countryman-c" in low_src:
                    put("mini", "countryman-c", full)
                    put("mini", "countryman-s-all4", full)
                elif "yeni-mini-countryman/" in low_src:
                    put("mini", "countryman-e", full)
                    put("mini", "countryman-se-all4", full)
                elif "5kapi" in low_src:
                    put("mini", "cooper-5-kapi", full)
                elif "3-kapi" in low_src:
                    put("mini", "cooper-3-kapi", full)
                    put("mini", "cooper-s-3-kapi", full)
                elif "cabrio" in low_src:
                    put("mini", "cooper-s-cabrio", full)
                    put("mini", "john-cooper-works-cabrio", full)
                elif "/jcw/" in low_src:
                    put("mini", "john-cooper-works", full)
                    put("mini", "john-cooper-works-countryman-all4", full)

            # Land Rover (8 models)
            if "/landrover/" in low_src:
                if "defender" in low_src:
                    put("land-rover", "defender-110", full)
                    put("land-rover", "defender-130", full)
                elif "evoque" in low_src:
                    put("land-rover", "range-rover-evoque", full)
                elif "velar" in low_src:
                    put("land-rover", "range-rover-velar", full)
                elif "roversport" in low_src:
                    put("land-rover", "range-rover-sport", full)
                elif "discoverysport" in low_src:
                    put("land-rover", "discovery-sport", full)
                elif "/discovery/" in low_src:
                    put("land-rover", "discovery", full)
                elif "/rangerover/" in low_src:
                    put("land-rover", "range-rover", full)

            # Microlino (2 models — microlino-car.com yüksek çözünürlüklü PNG)
            if "/microlino/" in low_src:
                if "/lite/" in low_src:
                    put("microlino", "lite", "https://microlino-car.com/media/lite1.png")
                else:
                    put("microlino", "microlino", "https://microlino-car.com/media/microlino1.png")
    except Exception as e:
        print(f"  [BorusanOto uyari] {e}")

    # 2. Volkswagen (11/11) — 864x432 native alpha webp
    print(">> Kaynak toplanıyor: Volkswagen...", flush=True)
    try:
        html = fetch_html("https://binekarac.vw.com.tr/tr/modeller.html")
        soup = BeautifulSoup(html, "lxml")
        vw_map = {
            "t-cross": "t-cross",
            "taigo": "taigo",
            "golf": "golf",
            "golf gti": "golf-gti",
            "golf r": "golf-r",
            "yeni t-roc": "yeni-t-roc",
            "tiguan": "tiguan",
            "id.4": "id-4",
            "tayron": "tayron",
            "passat": "passat",
            "touareg": "touareg",
        }
        for img in soup.find_all("img"):
            s = img.get("src") or img.get("data-src") or ""
            alt = (img.get("alt") or "").strip().lower()
            if "assets.volkswagen.com" in s and alt in vw_map:
                # VW Scene7 imzalı base64 parametresini koru (864x432 native alpha WebP)
                put("volkswagen", vw_map[alt], s)
    except Exception as e:
        print(f"  [VW uyari] {e}")

    # 3. Porsche (9/9) — native transparent sideshots
    print(">> Kaynak toplanıyor: Porsche...", flush=True)
    try:
        html = fetch_html("https://www.porsche.com.tr/fiyat-listesi")
        soup = BeautifulSoup(html, "lxml")
        porsche_alt_map = {
            "911 carrera sideshot": "911",
            "taycan sideshot": "taycan",
            "taycan 4 cross tursimo sideshot": "taycan-cross-turismo",
            "taycan 4 cross turismo sideshot": "taycan-cross-turismo",
            "panamera sideshot": "panamera",
            "macan electric sideshot": "macan",
            "cayenne sideshot": "cayenne",
            "cayenne coupé sideshot": "cayenne-coupe",
            "cayenne coupe sideshot": "cayenne-coupe",
            "cayenne electric sideshot": "cayenne-electric",
            "cayenne coupé electric sideshot": "cayenne-coupe-electric",
            "cayenne coupe electric sideshot": "cayenne-coupe-electric",
        }
        for img in soup.find_all("img"):
            ss = (img.get("srcset") or img.get("src") or "").strip()
            alt = (img.get("alt") or "").strip().lower()
            if "porsche.com.tr/assets" in ss and ".png" in ss and alt in porsche_alt_map:
                full = f"https:{ss}" if ss.startswith("//") else ss
                put("porsche", porsche_alt_map[alt], full)
    except Exception as e:
        print(f"  [Porsche uyari] {e}")

    # 4. Toyota (8/8) — native transparent Europe CCIS PNGs (upgraded to 960x540 q90)
    print(">> Kaynak toplanıyor: Toyota...", flush=True)
    try:
        r = requests.get("https://www.toyota.com.tr/araclar", headers=HEADERS, timeout=15)
        soup = BeautifulSoup(r.text, "lxml")
        toyota_map = {
            "toyota yaris": "yaris",
            "toyota gr yaris": "gr-yaris",
            "toyota yeni yaris cross": "yaris-cross",
            "toyota corolla hatchback": "corolla-hatchback-hybrid",
            "toyota corolla": "corolla",
            "toyota corolla cross": "corolla-cross",
            "toyota toyota c-hr": "c-hr",
            "toyota c-hr": "c-hr",
            "toyota land cruiser prado": "land-cruiser-prado",
        }
        for img in soup.find_all("img"):
            s = img.get("src") or ""
            alt = (img.get("alt") or "").strip().lower()
            if "img-optimize.toyota-europe.com" in s and alt in toyota_map:
                hi = re.sub(r"/width/\d+/height/\d+/", "/width/1280/height/720/", s)
                hi = re.sub(r"/image-quality/\d+/", "/image-quality/95/", hi)
                hi = re.sub(r"day-exterior-\d+", "day-exterior-32", hi)
                put("toyota", toyota_map[alt], hi)
    except Exception as e:
        print(f"  [Toyota uyari] {e}")

    # 5. Lexus (4/4) — official 1280x720 CCIS day-exterior-32 3/4 front-left studio renders
    print(">> Kaynak toplanıyor: Lexus...", flush=True)
    for lx_page, lx_slug in [("lbx", "lbx-hybrid"), ("nx", "nx-hybrid"), ("rx", "rx-hybrid"), ("lm", "lm-hybrid")]:
        try:
            html = fetch_html(f"https://www.lexus.com.tr/new-cars/{lx_page}")
            m = re.search(r"product-token/([0-9a-f-]{36})/vehicle/([0-9a-zA-Z-]+)", html)
            if m:
                tok, vid = m.group(1), m.group(2)
                ccis = (
                    f"https://kong-proxy-intranet.toyota-europe.com/l1-images/ccis/zip/tr/"
                    f"product-token/{tok}/vehicle/{vid}/width/1280/height/720/padding/0,0,0,0/"
                    f"image-quality/95/day-exterior-32.png"
                )
                put("lexus", lx_slug, ccis)
        except Exception as e:
            print(f"  [Lexus {lx_slug} uyari] {e}")

    # 6. Renault (9/9) & Dacia (5/5) — high-res 978x652 XLARGE_DENSITY2 3/4 front-left carPicker PNGs
    print(">> Kaynak toplanıyor: Renault & Dacia...", flush=True)
    renault_slug_map = {
        "renault-5-e-tech-elektrikli": "r5-e-tech",
        "yeni-clio": "clio",
        "captur": "captur",
        "duster": "duster",
        "scenic-e-tech": "scenic-e-tech",
        "yeni-austral": "austral",
        "boreal": "boreal",
        "megane-sedan": "megane-sedan",
        "rafale": "rafale",
    }
    try:
        html = fetch_html("https://www.renault.com.tr/modeller.html")
        soup = BeautifulSoup(html, "lxml")
        for img in soup.find_all("img"):
            s = img.get("src") or img.get("data-src") or ""
            if "carPicker" not in s:
                continue
            dec = unquote(s)
            m = re.search(r"/product/model/[^/]+/([^/]+)", dec)
            if m and m.group(1) in renault_slug_map:
                clean_s = (
                    s.replace("uri=%20https", "uri=https")
                    .replace("r_brandSite_carPicker_1.png", "d_brandSite_carPicker_1.png")
                    .replace("ONE_DACIA_PP_LARGE_DENSITY1", "ONE_DACIA_PP_XLARGE_DENSITY2")
                )
                put("renault", renault_slug_map[m.group(1)], urljoin("https://www.renault.com.tr", clean_s))
    except Exception as e:
        print(f"  [Renault uyari] {e}")

    try:
        html = fetch_html("https://www.dacia.com.tr/modeller.html")
        soup = BeautifulSoup(html, "lxml")
        for img in soup.find_all("img"):
            s = img.get("src") or img.get("data-src") or ""
            if "carPicker" not in s:
                continue
            dec = unquote(s)
            full = urljoin(
                "https://www.dacia.com.tr",
                s.replace("uri=%20https", "uri=https").replace(
                    "ONE_DACIA_PP_LARGE_DENSITY1", "ONE_DACIA_PP_XLARGE_DENSITY2"
                ),
            )
            low = dec.lower()
            if "/striker/" in low:
                put("dacia", "striker", full)
            elif "/yeni-logan" in low:
                put("dacia", "logan", full)
            elif "stepway" in low or ("/yeni-sandero" in low and "san713" not in low):
                put("dacia", "sandero-stepway", full)
            elif "san713" in low or "/yeni-sandero" in low:
                put("dacia", "sandero", full)
            elif "/yeni-jogger" in low:
                put("dacia", "jogger", full)
    except Exception as e:
        print(f"  [Dacia uyari] {e}")

    # 7. Kia (11/11) — official Kia TR 360° HD studio turntable 3/4 front-left frames (960–1920px)
    print(">> Kaynak toplanıyor: Kia (360° HD Studio)...", flush=True)
    kia_hd_360 = {
        "ev2": "https://www.kia.com/content/dam/kwcms/tr/tr/images/showroom/EV2/360/Frost-blue/ev2-earth-my27-ebu-frostblue-18_0016.png",
        "ev3": "https://www.kia.com/content/dam/kwcms/tr/tr/images/showroom/ev3/ozellikler/360/ag3-gtl/kia-ev3-my25-gtl-ag3-aventurinegreen-19_0016.png",
        "ev6": "https://www.kia.com/content/dam/kwcms/tr/tr/images/showroom/YeniEV6/ozelikler/360base/swp/EV6_SWP_017.png",
        "ev9": "https://www.kia.com/content/dam/kwcms/tr/tr/images/showroom/360vr/ev9/ext/2024/Iceberg-green/Iceberg_Green_IEG_16.png",
        "niro-ev": "https://www.kia.com/content/dam/kwcms/tr/tr/images/showroom/niro-ev/360/mineralmavi/960x438-_0055_kia-niro-ev-sx-my23-m4bmineralblue-17_0016.png",
        "picanto": "https://www.kia.com/content/dam/kwcms/tr/tr/images/showroom/picanto/2025/360/cool/kia-picanto-gls-my25-a2g-adventurous-green-14c_0005.jpg",
        "seltos": "https://www.kia.com/content/dam/kwcms/tr/tr/images/showroom/Seltos/360/x-line/TAM/kia-sp3xline-seltos-my27-tam-tanbeige-19_0016.png",
        "sorento": "https://www.kia.com/content/dam/kwcms/tr/tr/images/showroom/sorento/2024/360/CG/CG_00017.png",
        "sportage": "https://www.kia.com/content/dam/kwcms/tr/tr/images/showroom/NQ5_PE/360-2/kia-sportage-gtl-my26-b3lblueflame-19/kia-sportage-gtl-my26-b3lblueflame-19_0016.png",
        "stonic": "https://www.kia.com/content/dam/kwcms/tr/tr/images/showroom/Yeni-stonic/Ozellikler/360-TT/yachtblue/stonic-gls-my26-du3-yachtblue-17_0016.png",
        "xceed": "https://www.kia.com/content/dam/kwcms/tr/tr/images/showroom/xceed/2025/360/b3l/kia-xceed-ice-ex-my26-b3lblueflame-16_0005.png",
    }
    for m_slug, hd_url in kia_hd_360.items():
        put("kia", m_slug, hd_url)

    # 8. Skoda (10/10)
    print(">> Kaynak toplanıyor: Skoda...", flush=True)
    try:
        html = fetch_html("https://www.skoda.com.tr/fiyat-listesi")
        soup = BeautifulSoup(html, "lxml")
        for img in soup.find_all("img"):
            s = img.get("data-src") or img.get("src") or ""
            if "cdn.skoda.com.tr" not in s or not s.endswith(".webp"):
                continue
            low = s.lower()
            if "elroq" in low:
                put("skoda", "elroq", s)
            elif "enyaq_coupe" in low:
                put("skoda", "enyaq-coupe", s)
            elif "enyaq" in low:
                put("skoda", "enyaq", s)
            elif "fabia" in low:
                put("skoda", "fabia", s)
            elif "scala" in low:
                put("skoda", "scala", s)
            elif "octavia" in low:
                put("skoda", "octavia", s)
            elif "superb" in low:
                put("skoda", "superb", s)
            elif "kamiq" in low:
                put("skoda", "kamiq", s)
            elif "karoq" in low:
                put("skoda", "karoq", s)
            elif "kodiaq" in low:
                put("skoda", "kodiaq", s)
    except Exception as e:
        print(f"  [Skoda uyari] {e}")

    # 9. KGM (6/6)
    print(">> Kaynak toplanıyor: KGM...", flush=True)
    try:
        html = fetch_html("https://www.ssangyong.com.tr/fiyat-listesi")
        soup = BeautifulSoup(html, "lxml")
        kgm_map = {
            "musso ev": "musso-ev",
            "actyon": "actyon",
            "yeni musso grand": "musso-grand",
            "musso grand": "musso-grand",
            "torres evx": "torres-evx",
            "torres": "torres",
            "korando": "korando",
        }
        for img in soup.find_all("img"):
            s = img.get("data-src") or img.get("src") or ""
            if "/storage/images/modeller/" not in s:
                continue
            p = img.find_parent(["div", "section", "a"])
            label = (p.get_text(" ", strip=True) if p else "").strip().lower()
            if label in kgm_map:
                put("kgm", kgm_map[label], urljoin("https://www.ssangyong.com.tr", s))
    except Exception as e:
        print(f"  [KGM uyari] {e}")

    # 10. Ford (5/6), Seat (4/4), Cupra (3/3), Honda (4/4), Suzuki (3/3), Nissan (3/3)
    print(">> Kaynak toplanıyor: Ford, Seat, Cupra, Honda, Suzuki, Nissan...", flush=True)
    try:
        html = fetch_html("https://www.ford.com.tr/otomobiller")
        soup = BeautifulSoup(html, "lxml")
        for img in soup.find_all("img"):
            s = (img.get("data-src") or img.get("src") or "").split("~")[0]
            if "azureedge.net" not in s:
                continue
            low = s.lower()
            if "explorer" in low:
                put("ford", "explorer", s)
            elif "capri" in low:
                put("ford", "capri", s)
            elif "kuga" in low:
                put("ford", "kuga", s)
            elif "puma-gen-e" in low:
                put("ford", "puma-gen-e", s)
            elif "puma" in low:
                put("ford", "puma", s)
    except Exception as e:
        print(f"  [Ford uyari] {e}")

    try:
        html = fetch_html("https://www.seat.com.tr/modeller")
        soup = BeautifulSoup(html, "lxml")
        for img in soup.find_all("img"):
            s = img.get("data-src") or img.get("src") or ""
            if "fs.seat.com.tr" not in s or "Modeller" not in s:
                continue
            full = f"https:{s}" if s.startswith("//") else s
            full = full.replace(" ", "%20")
            low = full.lower()
            if "ibiza" in low and "new-ibiza" in low:
                put("seat", "ibiza", full)
            elif "ibiza.png" in low:
                put("seat", "ibiza", full)
            elif "arona" in low and "style-mini" not in low:
                put("seat", "arona", full)
            elif "leon.png" in low:
                put("seat", "leon", full)
            elif "ateca.png" in low:
                put("seat", "ateca", full)
    except Exception as e:
        print(f"  [Seat uyari] {e}")

    try:
        html = fetch_html("https://www.cupraofficial.com.tr/modeller")
        soup = BeautifulSoup(html, "lxml")
        for img in soup.find_all("img"):
            s = img.get("data-src") or img.get("src") or ""
            if "fs.cupraofficial.com.tr" not in s:
                continue
            full = f"https:{s}" if s.startswith("//") else s
            low = full.lower()
            if "formentor" in low:
                put("cupra", "formentor", full)
            elif "leon" in low:
                put("cupra", "leon", full)
            elif "terramar" in low:
                put("cupra", "terramar", full)
    except Exception as e:
        print(f"  [Cupra uyari] {e}")

    try:
        html = fetch_html("https://www.honda.com.tr/otomobil/modeller")
        soup = BeautifulSoup(html, "lxml")
        for img in soup.find_all("img"):
            s = img.get("data-src") or img.get("src") or ""
            if "/modelImg/" not in s:
                continue
            # Strip ?format=jpeg&quality=8&width=360 to get FULL-RES native transparent PNG!
            hi = s.split("?")[0]
            low = hi.lower()
            if "hrv" in low:
                put("honda", "hr-v", hi)
            elif "jazz" in low:
                put("honda", "jazz", hi)
            elif "prelude" in low:
                put("honda", "prelude", hi)
            elif "crv" in low:
                put("honda", "cr-v", hi)
    except Exception as e:
        print(f"  [Honda uyari] {e}")

    try:
        html = fetch_html("https://www.suzuki.com.tr/tr/otomobil")
        soup = BeautifulSoup(html, "lxml")
        for img in soup.find_all("img"):
            s = img.get("data-src") or img.get("src") or ""
            if "cdn.suzuki.com.tr" not in s:
                continue
            low = s.lower()
            if "swift" in low:
                put("suzuki", "swift-hibrit", s)
            elif "s-cross" in low:
                put("suzuki", "s-cross-hibrit", s)
            elif "vitara" in low:
                put("suzuki", "vitara-hibrit", s)
    except Exception as e:
        print(f"  [Suzuki uyari] {e}")

    try:
        r = requests.get("https://www.nissan.com.tr/araclar/yeni-araclar.html", headers=HEADERS, timeout=15)
        soup = BeautifulSoup(r.text, "lxml")
        for img in soup.find_all("img"):
            s = img.get("src") or img.get("data-src") or ""
            if "nissan-cdn.net" not in s:
                continue
            full = f"https:{s}" if s.startswith("//") else s
            # Strip .ximg.l_3_m.smart.jpg thumbnail suffix if possible, keep fallback
            low = full.lower()
            if "qashqai" in low:
                put("nissan", "qashqai", full)
                put("nissan", "qashqai-e-power", full)
            elif "juke" in low:
                put("nissan", "juke", full)
    except Exception as e:
        print(f"  [Nissan uyari] {e}")

    # 11. Chery (2), Omoda (2), Jaecoo (1), BYD (2), Subaru (2), Maxus (2), MG (2), Alpine (1)
    print(">> Kaynak toplanıyor: Chery, Omoda, Jaecoo, BYD, Subaru, Maxus, MG, Alpine...", flush=True)
    try:
        html = fetch_html("https://cherytr.com/fiyat-listesi/")
        for u in re.findall(r'https?://[^\s"\'<>]+chery-tiggo[78]-fiyat-listesi\.png', html):
            if "tiggo7" in u.lower():
                put("chery", "tiggo-7", u)
            elif "tiggo8" in u.lower():
                put("chery", "tiggo-8", u)
    except Exception as e:
        print(f"  [Chery uyari] {e}")

    try:
        html = fetch_html("https://www.omodajaecoo.com.tr/fiyat-listesi/")
        soup = BeautifulSoup(html, "lxml")
        for img in soup.find_all("img"):
            s = img.get("nitro-lazy-src") or img.get("data-src") or img.get("src") or ""
            if not s:
                continue
            low = s.lower()
            if "thumbnail-o5.png" in low:
                put("omoda", "5", s)
            elif "thumbnail-o7.png" in low:
                put("omoda", "7", s)
            elif "thumbnail-j7.png" in low:
                put("jaecoo", "7", s)
    except Exception as e:
        print(f"  [Omoda/Jaecoo uyari] {e}")

    try:
        html = fetch_html("https://www.bydauto.com.tr/fiyat-listesi")
        for u in sorted(set(re.findall(r'https://bydauto\.mncdn\.com/storage/model-menu/[^\s"\'<>]+', html))):
            low = u.lower()
            if "byd-seal.jpg" in low:
                put("byd", "seal", u)
            elif "/tang.jpg" in low:
                put("byd", "tang", u)
    except Exception as e:
        print(f"  [BYD uyari] {e}")

    try:
        html = fetch_html("https://www.subaru.com.tr/fiyat-listesi")
        soup = BeautifulSoup(html, "lxml")
        for img in soup.find_all("img"):
            s = img.get("data-src") or img.get("src") or ""
            full = urljoin("https://www.subaru.com.tr", s)
            low = full.lower()
            if "crosstrek.webp" in low:
                put("subaru", "crosstrek", full)
            elif "forester-25-2-fl2.webp" in low:
                put("subaru", "forester", full)
    except Exception as e:
        print(f"  [Subaru uyari] {e}")

    try:
        html = fetch_html("https://www.maxus-turkiye.com/tr/")
        soup = BeautifulSoup(html, "lxml")
        for img in soup.find_all("img"):
            s = img.get("data-src") or img.get("src") or ""
            low = s.lower()
            if "maxus-deliver-7.webp" in low:
                put("maxus", "deliver-7", s)
            elif "maxus-deliver-9.webp" in low:
                put("maxus", "deliver-9", s)
    except Exception as e:
        print(f"  [Maxus uyari] {e}")

    try:
        html = fetch_html("https://www.mg-turkey.com/tr/")
        soup = BeautifulSoup(html, "lxml")
        for img in soup.find_all("img"):
            s = img.get("data-src") or img.get("src") or ""
            low = s.lower()
            if "zs-hybrid" in low:
                put("mg", "zs", s)
            elif "hs-hybrid" in low:
                put("mg", "hs", s)
    except Exception as e:
        print(f"  [MG uyari] {e}")

    try:
        html = fetch_html("https://www.alpinecars.com.tr/elektrikli-modeler/a290.html")
        m = re.search(r'https://cdn\.group\.renault\.com/alp/[^\s"\'<>]+alpine-navigation-simulator-a290\.jpg[^\s"\'<>]*', html)
        if m:
            put("alpine", "a290", m.group(0))
    except Exception as e:
        print(f"  [Alpine uyari] {e}")

    return sources


def has_native_transparent_background(img: Image.Image) -> bool:
    """Görselin dış çerçevesinin halihazırda şeffaf olup olmadığını kontrol eder."""
    rgba = img.convert("RGBA")
    arr = np.asarray(rgba)
    alpha = arr[:, :, 3]
    h, w = alpha.shape
    if h < 20 or w < 20:
        return False

    border_px = np.concatenate([
        alpha[:3, :].ravel(),
        alpha[-3:, :].ravel(),
        alpha[:, :3].ravel(),
        alpha[:, -3:].ravel(),
    ])
    transparent_ratio = float(np.mean(border_px < 24))
    # Ayrıca araç piksellerinin var olduğunu doğrula (tamamen boş olmasın)
    opaque_ratio = float(np.mean(alpha > 180))
    return transparent_ratio >= 0.80 and opaque_ratio >= 0.04


def clean_cutout_alpha(img: Image.Image) -> Image.Image:
    """
    AI segmentasyonu sonrası kenar ve zemin gölgesi temizliği:
    - Alt %24 bantta yarı şeffaf zemin gölge lekelerini (alpha < 185) sıfırlar
    - İzole küçük piksel adacıklarını eler (yalnızca ana araç gövdesi + lastikler korunur)
    """
    rgba = img.convert("RGBA")
    arr = np.array(rgba, dtype=np.uint8)
    alpha = arr[:, :, 3]
    alpha[alpha < 24] = 0

    ys_op, _ = np.where(alpha >= 170)
    if len(ys_op) > 100:
        y_top, y_bot = int(ys_op.min()), int(ys_op.max())
        cut_line = y_top + int((y_bot - y_top) * 0.76)
        bot_a = alpha[cut_line:, :]
        bot_a[bot_a < 185] = 0
        alpha[cut_line:, :] = bot_a

    mask = alpha >= 28
    labeled, n = ndimage.label(mask)
    if n > 1:
        sizes = ndimage.sum(mask, labeled, range(1, n + 1))
        main_id = int(np.argmax(sizes)) + 1
        keep = ndimage.binary_dilation(labeled == main_id, iterations=1)
        alpha[~keep] = 0

    arr[:, :, 3] = alpha
    return Image.fromarray(arr, mode="RGBA")


def normalize_to_studio_canvas(img: Image.Image) -> Image.Image | None:
    """
    Şeffaf kenar boşluklarını kırpar, aracı 960x540 şeffaf tuvale yatay ortalayıp
    tekerlek taban çizgisini (FLOOR_Y = 486) tüm araçlarda aynı hizaya getirir.
    """
    rgba = img.convert("RGBA")
    arr = np.asarray(rgba)
    alpha = arr[:, :, 3]
    ys, xs = np.where(alpha >= 20)
    if len(xs) < 200 or len(ys) < 200:
        return None

    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    cropped = rgba.crop((x0, y0, x1, y1))
    cw, ch = cropped.size
    if cw < 120 or ch < 45:
        return None

    scale = min(MAX_CAR_W / cw, MAX_CAR_H / ch)
    # Çok küçük görselleri aşırı büyütüp bulanıklaştırma (max 1.8x)
    scale = min(scale, 1.8)
    new_w = max(1, int(round(cw * scale)))
    new_h = max(1, int(round(ch * scale)))

    resized = cropped.resize((new_w, new_h), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))

    paste_x = (CANVAS_W - new_w) // 2
    paste_y = FLOOR_Y - new_h
    if paste_y < 30:
        paste_y = (CANVAS_H - new_h) // 2

    canvas.paste(resized, (paste_x, paste_y), resized)
    return canvas


def download_image_bytes(url: str) -> bytes | None:
    parsed = urlparse(url)
    hdrs = {
        **HEADERS,
        "Referer": f"{parsed.scheme}://{parsed.netloc}/",
    }
    try:
        r = requests.get(url, headers=hdrs, timeout=25)
        if r.status_code == 200 and len(r.content) >= 1500:
            ctype = (r.headers.get("Content-Type") or "").lower()
            if not any(bad in ctype for bad in ("svg", "html", "text")):
                return r.content
    except Exception:
        pass

    # Fallback: Scrapling Fetcher (HTTP/2 curl_cffi — cdn.skoda.com.tr vb. için)
    try:
        pg = Fetcher.get(url, stealthy_headers=True, timeout=20)
        if pg.status == 200 and len(pg.body) >= 1500:
            if not pg.body[:50].lstrip().startswith((b"<", b"<!DOCTYPE")):
                return pg.body
    except Exception:
        pass
    return None


def upload_to_storage(
    webp_bytes: bytes,
    brand_slug: str,
    model_slug: str,
    storage_base: str,
    service_key: str,
) -> bool:
    obj_path = f"models/{brand_slug}/{model_slug}.webp"
    url = f"{storage_base}/media-api/{obj_path}"
    r = requests.put(
        url,
        headers={
            "X-Media-Secret": service_key,
            "Content-Type": "image/webp",
        },
        data=webp_bytes,
        timeout=25,
    )
    return r.status_code in (200, 201)


def main():
    missing_only = "--missing-only" in sys.argv
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    env = load_env(WEB_ENV_FILE)
    storage_base = env.get("ORACLE_MEDIA_INTERNAL_URL", "http://127.0.0.1:8000").rstrip("/")
    service_key = env.get("MEDIA_API_SECRET", "")
    if not service_key:
        raise RuntimeError("MEDIA_API_SECRET bulunamadı (.env)")

    catalog = load_db_catalog()
    print(f"DB katalog yüklendi: {len(catalog)} aktif model.", flush=True)

    existing_items: dict[tuple[str, str], dict] = {}
    if missing_only and MANIFEST_FILE.exists():
        prev = json.loads(MANIFEST_FILE.read_text(encoding="utf-8"))
        for it in prev.get("items", []):
            if it.get("uploaded"):
                existing_items[(it["brand_slug"], it["model_slug"])] = it
        print(f"Mevcut manifestten {len(existing_items)} yüklü görsel korunuyor.", flush=True)

    sources = collect_official_sources(catalog)
    if missing_only:
        sources = {k: v for k, v in sources.items() if k not in existing_items}
    print(f"\nToplam {len(sources)} model için resmi OEM kaynak URL'si işlenecek.", flush=True)

    # 1. Paralel indirme
    downloaded: dict[tuple[str, str], tuple[str, bytes]] = {}
    failed_dl: list[tuple[str, str, str]] = []

    def _dl(item):
        key, url = item
        try:
            data = download_image_bytes(url)
            if data:
                return key, url, data, None
            return key, url, None, "empty/non-image"
        except Exception as exc:
            return key, url, None, str(exc)[:80]

    print(">> Resmi OEM görselleri paralel indiriliyor...", flush=True)
    with ThreadPoolExecutor(max_workers=10) as ex:
        for key, url, data, err in ex.map(_dl, sorted(sources.items())):
            if data:
                downloaded[key] = (url, data)
            else:
                failed_dl.append((key[0], key[1], err or "error"))

    print(f"İndirilen: {len(downloaded)}/{len(sources)} | İndirilemeyen: {len(failed_dl)}", flush=True)

    # 2. Şeffaflık kontrolü, gerekirse modern isnet-general-use arkaplan temizleme, 960x540 hizalama, WebP kayıt & Oracle Storage yükleme
    manifest = []
    native_count = 0
    rembg_count = 0
    uploaded_count = 0
    failed_proc = []

    for idx, (key, (url, raw_bytes)) in enumerate(sorted(downloaded.items()), 1):
        b_slug, m_slug = key
        meta = catalog[key]
        try:
            img = Image.open(io.BytesIO(raw_bytes))
            img.load()
            orig_w, orig_h = img.size

            if has_native_transparent_background(img):
                mode = "native_alpha"
                cutout = img.convert("RGBA")
                native_count += 1
            else:
                mode = "rembg_isnet"
                session = get_rembg_session()
                cutout_raw = remove(img.convert("RGB"), session=session)
                cutout = clean_cutout_alpha(cutout_raw)
                rembg_count += 1

            studio = normalize_to_studio_canvas(cutout)
            if studio is None:
                failed_proc.append((b_slug, m_slug, "crop_too_small"))
                continue

            buf = io.BytesIO()
            studio.save(buf, format="WEBP", quality=90, method=6)
            webp_bytes = buf.getvalue()

            local_path = OUT_DIR / b_slug / f"{m_slug}.webp"
            local_path.parent.mkdir(parents=True, exist_ok=True)
            local_path.write_bytes(webp_bytes)

            ok_up = upload_to_storage(webp_bytes, b_slug, m_slug, storage_base, service_key)
            if ok_up:
                uploaded_count += 1

            public_url = f"/media/models/{b_slug}/{m_slug}.webp"
            manifest.append({
                "model_id": meta["model_id"],
                "brand_slug": b_slug,
                "brand_name": meta["brand_name"],
                "model_slug": m_slug,
                "model_name": meta["model_name"],
                "source_url": url,
                "orig_size": f"{orig_w}x{orig_h}",
                "mode": mode,
                "webp_kb": round(len(webp_bytes) / 1024, 1),
                "uploaded": ok_up,
                "image_url": public_url,
            })

            print(
                f"  [{idx:3d}/{len(downloaded)}] {b_slug:14s} / {m_slug:28s} | "
                f"{orig_w:4d}x{orig_h:<4d} | {mode:12s} | {len(webp_bytes)/1024:5.1f} KB | "
                f"storage={'OK' if ok_up else 'FAIL'}",
                flush=True,
            )
        except Exception as exc:
            failed_proc.append((b_slug, m_slug, str(exc)[:90]))
            print(f"  [HATA] {b_slug}/{m_slug}: {exc}", flush=True)

    merged_items = list(existing_items.values()) + manifest
    merged_items.sort(key=lambda x: (x["brand_slug"], x["model_slug"]))
    total_native = sum(1 for x in merged_items if x.get("mode") == "native_alpha")
    total_rembg = sum(1 for x in merged_items if x.get("mode") == "rembg_isnet")
    total_uploaded = sum(1 for x in merged_items if x.get("uploaded"))

    MANIFEST_FILE.write_text(
        json.dumps(
            {
                "total_processed": len(merged_items),
                "native_alpha": total_native,
                "rembg_isnet": total_rembg,
                "uploaded": total_uploaded,
                "failed_download": failed_dl,
                "failed_process": failed_proc,
                "items": merged_items,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    print("\n================ ÖZET ================", flush=True)
    print(f"Toplam stüdyo görsel  : {len(merged_items)}", flush=True)
    print(f"  - Yerel şeffaf OEM  : {total_native}", flush=True)
    print(f"  - isnet AI kesim    : {total_rembg}", flush=True)
    print(f"Oracle Storage yüklü  : {total_uploaded}", flush=True)
    print(f"Bu turda başarısız DL : {len(failed_dl)}", flush=True)
    print(f"Bu turda başarısız PR : {len(failed_proc)}", flush=True)
    print(f"Manifest              : {MANIFEST_FILE}", flush=True)


if __name__ == "__main__":
    main()
