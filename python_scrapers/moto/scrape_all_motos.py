#!/usr/bin/env python3
"""
FiyatVer — Türkiye Resmi Motosiklet Fiyat Listesi & Distribütör Görsel Pipeline (20 Marka)
Tamamen otomobil scraper'larından izole çalışır (/opt/fiyatver/python_scrapers/moto/).
Görselleri /opt/fiyatver/media/motosiklet/<marka>/<model>.webp altına indirir.
"""

import concurrent.futures
import json
import os
import re
import sys
import threading
import time
import urllib.parse
from typing import Any, Dict, List, Optional, Tuple

from bs4 import BeautifulSoup

from common import (
    build_image_url,
    clean_ws,
    download_and_optimize_image,
    fetch_json,
    fetch_text,
    find_existing_local_image,
    infer_body_type,
    infer_cc,
    infer_fuel,
    infer_gear,
    infer_power_hp,
    match_image,
    parse_tl_price,
    save_brand_payload,
    slugify,
)

PLAYWRIGHT_SEM = threading.Semaphore(1)
REFRESH_IMAGES = False


def _missing_image_slugs(brand_slug: str, records: List[Dict[str, Any]]) -> set[str]:
    unique_slugs = {r["model_slug"] for r in records if r.get("model_slug")}
    if REFRESH_IMAGES:
        return unique_slugs
    return {s for s in unique_slugs if not find_existing_local_image(brand_slug, s)}


def _attach_catalog_images(
    brand_slug: str,
    records: List[Dict[str, Any]],
    fetch_catalog_fn,
) -> None:
    missing = _missing_image_slugs(brand_slug, records)
    if not missing:
        return
    catalog = fetch_catalog_fn()
    if not catalog:
        return
    for r in records:
        if r["model_slug"] in missing and not r.get("remote_image_url"):
            r["remote_image_url"] = match_image(r["model"], catalog)


def make_record(
    brand_slug: str,
    model_name: str,
    trim_name: str,
    list_price: int,
    campaign_price: Optional[int] = None,
    category_hint: str = "",
    explicit_cc: Optional[int] = None,
    explicit_gear: Optional[str] = None,
    image_url: Optional[str] = None,
) -> Dict[str, Any]:
    model_name = clean_ws(model_name)
    trim_name = clean_ws(trim_name) or "Standart"
    # Clean stray Unicode stars / 'Yeni' badges from model names
    model_name = re.sub(r"[✦★•]+", " ", model_name)
    model_name = re.sub(r"\(\s*yeni\s*\)|\byeni\b", "", model_name, flags=re.I)
    model_name = clean_ws(model_name)

    fuel = infer_fuel(f"{model_name} {trim_name}", category_hint)
    body_type = infer_body_type(brand_slug, f"{model_name} {trim_name}", category_hint)
    cc = explicit_cc or infer_cc(model_name, trim_name, category_hint)
    gear = explicit_gear or infer_gear(body_type, f"{model_name} {trim_name}", fuel, category_hint)
    hp = infer_power_hp(cc, body_type, fuel, f"{model_name} {trim_name}")
    engine_label = f"{cc} cc" if cc else ("Elektrikli" if fuel == "Elektrik" else None)

    if campaign_price and campaign_price >= list_price:
        campaign_price = None

    return {
        "model": model_name,
        "model_slug": slugify(model_name),
        "trim": trim_name,
        "list_price": int(list_price),
        "campaign_price": int(campaign_price) if campaign_price else None,
        "engine": engine_label,
        "engine_cc": cc,
        "power_hp": hp,
        "fuel": fuel,
        "gear": gear,
        "body_type": body_type,
        "remote_image_url": image_url,
        "image_url": None,
    }


def collect_page_images(url: str, skip_keywords: Tuple[str, ...] = ()) -> List[Tuple[str, str]]:
    try:
        html = fetch_text(url, timeout=14)
    except Exception:
        return []
    soup = BeautifulSoup(html, "html.parser")
    out: List[Tuple[str, str]] = []
    seen = set()
    default_skip = (
        "logo",
        "icon",
        "flag",
        "favicon",
        "facebook",
        "instagram",
        "youtube",
        "twitter",
        "linkedin",
        "whatsapp",
        "pixel",
        "loader",
        "banner",
        "5yil",
        "garanti",
        "euro5",
        "menu-d",
        "menu-m",
        "scooter-d",
        "scooter-m",
    ) + skip_keywords

    for img in soup.find_all("img"):
        src = img.get("data-src") or img.get("data-lazy-src") or img.get("src") or ""
        full = build_image_url(url, src)
        if not full or full in seen:
            continue
        low = full.lower()
        if any(k in low for k in default_skip):
            continue
        alt = clean_ws(img.get("alt") or img.get("title") or "")
        # Also peek at nearest heading/link text
        parent_a = img.find_parent("a")
        if not alt and parent_a:
            alt = clean_ws(parent_a.get("title") or parent_a.get_text(" ", strip=True))[:60]
        seen.add(full)
        out.append((alt, full))
    return out


# ==============================================================================
# 1. HONDA MOTOSİKLET (honda.com.tr/motosiklet/motosiklet-fiyat-listesi-2026)
# ==============================================================================
def scrape_honda_moto() -> Tuple[str, str, str, List[Dict[str, Any]]]:
    url = "https://www.honda.com.tr/motosiklet/motosiklet-fiyat-listesi-2026"
    html = fetch_text(url)
    soup = BeautifulSoup(html, "html.parser")
    records: List[Dict[str, Any]] = []
    model_links: Dict[str, str] = {}

    for cat_li in soup.select("li.table-price-list"):
        cat_name = clean_ws(cat_li.select_one(".tpl__head .md-title").get_text(" ", strip=True)) if cat_li.select_one(".tpl__head .md-title") else ""
        for block in cat_li.select("ul.tpl__block"):
            # Extract model detail link if present
            detail_a = block.find("a", href=re.compile(r"/motosiklet/modeller/"))
            detail_href = urllib.parse.urljoin("https://www.honda.com.tr", detail_a["href"]) if detail_a else None

            # Find each price item inside block
            items = block.select("li.tpl__item")
            if not items:
                items = [block]
            wrapper = block.find_parent(class_="tpl__cycle-model-wrapper")
            wrapper_title_el = wrapper.select_one(".tpl__model-name") if wrapper else None
            block_title_el = block.select_one(".tpl__model-name, h3, h4, .model-name") or wrapper_title_el
            block_title = clean_ws(block_title_el.get_text(" ", strip=True)) if block_title_el else ""
            if not block_title and wrapper:
                prev_t = block.find_previous_sibling(class_="tpl__model-name")
                if prev_t:
                    block_title = clean_ws(prev_t.get_text(" ", strip=True))

            for item in items:
                txt = clean_ws(item.get_text(" | ", strip=True))
                after_lbl = txt.split("Tavsiye edilen satış fiyatı")[-1] if "Tavsiye edilen satış fiyatı" in txt else txt
                after_lbl = after_lbl.split("Modeli İnceleyin")[0].split("vade farksız")[0]
                price = parse_tl_price(after_lbl) or parse_tl_price(txt)
                if not price:
                    continue
                head = txt.split("Tavsiye edilen")[0]
                parts = [clean_ws(p) for p in head.split("|") if clean_ws(p)]
                parts = [p for p in parts if not re.match(r"^(yeni|202\d|taksit|keşfedin|modeli inceleyin)$", p, re.I)]
                raw_name = parts[0] if parts else block_title
                if not raw_name:
                    raw_name = block.get("id", "").replace("honda-", "").replace("-", " ").upper()

                raw_name = re.sub(r"^Honda\s+", "", raw_name, flags=re.I)
                block_title_clean = re.sub(r"^Honda\s+", "", block_title, flags=re.I)
                model_name = block_title_clean if block_title_clean else raw_name
                trim_name = raw_name if raw_name.lower() != model_name.lower() else "2026 Model"
                if detail_href:
                    model_links[slugify(model_name)] = detail_href

                records.append(
                    make_record(
                        "honda",
                        model_name=model_name,
                        trim_name=trim_name,
                        list_price=price,
                        category_hint=cat_name,
                    )
                )

    # Fetch Honda official 360 studio cutouts from each unique model detail page (in parallel)
    def fetch_honda_img(slug_href: Tuple[str, str]) -> Tuple[str, Optional[str]]:
        mslug, href = slug_href
        try:
            mh = fetch_text(href, timeout=12, retries=1)
            # Prefer high-res 360 transparent PNG/WebP
            cands = re.findall(
                r'https://cdn\.v5\.honda\.com\.tr/img/motosiklet/[^"\'\\<>\s]+?/360/[^"\'\\<>\s]+?\.(?:png|webp)(?:\?[^"\'\\<>\s]*)?',
                mh,
                re.I,
            )
            best = None
            for c in cands:
                if "width=948" in c or "width=1160" in c or "width=580" in c:
                    best = c
                    break
            if not best and cands:
                # Strip tiny quality=8 query params
                best = re.sub(r"\?.*$", "?format=webp&quality=82&width=948", cands[0])
            if not best:
                # Fallback to any non-icon, non-acc model photo on Honda CDN
                others = re.findall(
                    r'https://cdn\.v5\.honda\.com\.tr/img/motosiklet/[^"\'\\<>\s]+?\.(?:png|webp|jpg)',
                    mh,
                    re.I,
                )
                for o in others:
                    if not any(k in o.lower() for k in ["icon", "logo", "/acc/", "banner"]):
                        best = o + "?format=webp&quality=82&width=948"
                        break
            return mslug, best
        except Exception:
            return mslug, None

    missing_honda = _missing_image_slugs("honda", records)
    needed_links = [(s, h) for s, h in model_links.items() if s in missing_honda]
    img_map: Dict[str, Optional[str]] = {}
    if needed_links:
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
            for mslug, img_url in ex.map(fetch_honda_img, needed_links):
                if img_url:
                    img_map[mslug] = img_url

    for r in records:
        if r["model_slug"] in img_map:
            r["remote_image_url"] = img_map[r["model_slug"]]

    return "Honda", "honda", url, records


# ==============================================================================
# 2. YAMAHA TÜRKİYE (tr-yamaha-motor.com/fiyat-listesi/ — Pure HTTP + lazy Playwright images)
# ==============================================================================
def scrape_yamaha_moto() -> Tuple[str, str, str, List[Dict[str, Any]]]:
    urls = [
        ("Road", "https://tr-yamaha-motor.com/fiyat-listesi/road-price-list.html?price"),
        ("Off-Road", "https://tr-yamaha-motor.com/fiyat-listesi/off-road-price-list.html?price"),
        ("ATV", "https://tr-yamaha-motor.com/fiyat-listesi/atv-price-list.html?price"),
    ]
    records: List[Dict[str, Any]] = []

    for fallback_cat, url in urls:
        try:
            html = fetch_text(url, timeout=14)
        except Exception:
            continue
        soup = BeautifulSoup(html, "html.parser")
        for tbl in soup.select("div.table"):
            h2 = tbl.find(["h2", "h3"])
            cat = clean_ws(h2.get_text(" ", strip=True)) if h2 else fallback_cat
            for row in tbl.select("div.table-row"):
                m_el = row.select_one(".model")
                y_el = row.select_one(".year")
                p_el = row.select_one(".price")
                if not m_el or not p_el:
                    continue
                model_raw = clean_ws(m_el.get_text(" ", strip=True))
                year = clean_ws(y_el.get_text(" ", strip=True)) if y_el else ""
                prices = [p for p in (parse_tl_price(x) for x in re.findall(r"[\d.]+\s*(?:₺|TL)", p_el.get_text(" ", strip=True))) if p]
                if not prices:
                    p1 = parse_tl_price(p_el.get_text(" ", strip=True))
                    if p1:
                        prices = [p1]
                if not model_raw or not prices:
                    continue
                list_p = max(prices) if len(prices) > 1 else prices[0]
                camp_p = min(prices) if len(prices) > 1 and min(prices) < list_p else None
                # Clean parenthetical EU5+ / year tags into trim so NMAX 125 groups cleanly
                base_model = re.sub(r"\s*\([^)]*EU5[^)]*\)", "", model_raw, flags=re.I).strip()
                trim_name = f"{year} Model" if re.match(r"^202\d$", year) else "Standart"
                records.append(
                    make_record(
                        "yamaha",
                        model_name=base_model,
                        trim_name=trim_name,
                        list_price=list_p,
                        campaign_price=camp_p,
                        category_hint=cat,
                        image_url=None,
                    )
                )

    # Launch Playwright across yamaha-motor.eu ONLY if new models lack local images (or --refresh-images)
    missing_yamaha = _missing_image_slugs("yamaha", records)
    if missing_yamaha:
        img_catalog: List[Tuple[str, str]] = []
        try:
            os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/opt/fiyatver/browsers")
            from playwright.sync_api import sync_playwright

            yamaha_cats = [
                "https://www.yamaha-motor.eu/tr/tr/scooters/urban-mobility/",
                "https://www.yamaha-motor.eu/tr/tr/scooters/sport/",
                "https://www.yamaha-motor.eu/tr/tr/motorcycles/hyper-naked/",
                "https://www.yamaha-motor.eu/tr/tr/motorcycles/supersport/",
                "https://www.yamaha-motor.eu/tr/tr/motorcycles/sport-touring/",
                "https://www.yamaha-motor.eu/tr/tr/motorcycles/adventure/",
                "https://www.yamaha-motor.eu/tr/tr/motorcycles/sport-heritage/",
                "https://www.yamaha-motor.eu/tr/tr/motorcycles/competition/",
                "https://www.yamaha-motor.eu/tr/tr/atv-side-by-side/utility/",
            ]
            seen_u = set()
            with PLAYWRIGHT_SEM:
                with sync_playwright() as pw:
                    br = pw.chromium.launch(headless=True)
                    try:
                        pg = br.new_page(locale="tr-TR")
                        for cu in yamaha_cats:
                            try:
                                pg.goto(cu, wait_until="networkidle", timeout=22000)
                                pg.wait_for_timeout(1200)
                                pairs = pg.eval_on_selector_all(
                                    "img",
                                    "els => els.map(e => [e.alt || '', e.currentSrc || e.src || '']).filter(x => (x[1]||'').includes('product-assets'))",
                                )
                                for alt, src in pairs:
                                    if src not in seen_u:
                                        seen_u.add(src)
                                        clean_alt = re.sub(r"\b(Yamaha|motorcycles|scooters|atv)\b", "", alt, flags=re.I)
                                        img_catalog.append((clean_ws(clean_alt), src))
                            except Exception:
                                pass
                    finally:
                        br.close()
        except Exception as exc:
            print(f"  [WARN] Yamaha image PW: {exc}")

        if img_catalog:
            for r in records:
                if r["model_slug"] in missing_yamaha:
                    r["remote_image_url"] = match_image(r["model"], img_catalog)

    return "Yamaha", "yamaha", urls[0][1], records


# ==============================================================================
# 3. DOĞAN TREND GRUBU (6 Marka: Suzuki, Vespa, Aprilia, Kymco, Piaggio, Moto Guzzi)
# ==============================================================================
DOGAN_TREND_BRANDS = [
    ("Suzuki", "suzuki", "https://www.suzuki.com.tr/tr/motosiklet/fiyat-listesi.html", "https://www.suzuki.com.tr/tr/motosiklet/modeller.html"),
    ("Vespa", "vespa", "https://www.vespa.com.tr/tr/fiyat-listesi.html", "https://www.vespa.com.tr/tr/modeller.html"),
    ("Aprilia", "aprilia", "https://www.aprilia.com.tr/tr/fiyat-listesi.html", "https://www.aprilia.com.tr/tr/modeller.html"),
    ("Kymco", "kymco", "https://www.kymco.com.tr/tr/fiyat-listesi.html", "https://www.kymco.com.tr/tr/modeller.html"),
    ("Piaggio", "piaggio", "https://www.piaggio.com.tr/tr/fiyat-listesi.html", "https://www.piaggio.com.tr/tr/modeller.html"),
    ("Moto Guzzi", "moto-guzzi", "https://www.motoguzzi.com.tr/tr/fiyat-listesi.html", "https://www.motoguzzi.com.tr/tr/modeller.html"),
]


def scrape_dogan_trend_brand(brand_name: str, brand_slug: str, price_url: str, models_url: str) -> Tuple[str, str, str, List[Dict[str, Any]]]:
    html = fetch_text(price_url)
    soup = BeautifulSoup(html, "html.parser")

    records: List[Dict[str, Any]] = []
    for table in soup.select("table"):
        rows = table.select("tr")
        if not rows:
            continue
        headers = [clean_ws(c.get_text(" ", strip=True)) for c in rows[0].find_all(["th", "td"])]
        header_str = " ".join(headers).lower()
        # Check if columns represent years (Vespa pattern: ['Model', '2025 Model...', '2026 Model...'])
        col_years = [re.search(r"(202\d)", h).group(1) if re.search(r"(202\d)", h) else None for h in headers]
        is_multi_year_cols = sum(1 for y in col_years[1:] if y) >= 2

        for tr in rows[1:]:
            cols = [clean_ws(c.get_text(" ", strip=True)) for c in tr.find_all(["th", "td"])]
            if len(cols) < 2 or not cols[0]:
                continue
            model_raw = cols[0]
            if model_raw.lower() in {"model", "modeller"}:
                continue

            if is_multi_year_cols:
                for idx in range(1, min(len(cols), len(col_years))):
                    p = parse_tl_price(cols[idx])
                    if not p:
                        continue
                    yr = col_years[idx] or "Standart"
                    records.append(
                        make_record(
                            brand_slug,
                            model_name=model_raw,
                            trim_name=f"{yr} Model",
                            list_price=p,
                        )
                    )
            else:
                year = cols[1] if len(cols) >= 3 and re.match(r"^202\d$", cols[1]) else ""
                price_cells = cols[2:] if year else cols[1:]
                prices = [p for p in (parse_tl_price(c) for c in price_cells) if p]
                if not prices:
                    continue
                list_price = prices[0]
                camp_price = None
                if len(prices) > 1 and prices[1] < list_price:
                    camp_price = prices[1]
                elif "fırsat" in header_str and len(prices) > 1:
                    camp_price = min(prices)
                    list_price = max(prices)

                records.append(
                    make_record(
                        brand_slug,
                        model_name=model_raw,
                        trim_name=f"{year} Model" if year else "Standart",
                        list_price=list_price,
                        campaign_price=camp_price,
                    )
                )

    def _fetch_dt_imgs() -> List[Tuple[str, str]]:
        imgs = collect_page_images(models_url)
        if len(imgs) < 5:
            imgs.extend(collect_page_images(urllib.parse.urljoin(price_url, "/tr/")))
        return imgs

    _attach_catalog_images(brand_slug, records, _fetch_dt_imgs)
    return brand_name, brand_slug, price_url, records


# ==============================================================================
# 4. SPORMOTO GRUBU (3 Marka: KTM, Husqvarna, GASGAS)
# ==============================================================================
SPORMOTO_BRANDS = [
    ("KTM", "ktm", "https://www.spormoto.com/ktm/ktm-fiyat-listesi/", "https://www.spormoto.com/ktm/"),
    ("Husqvarna", "husqvarna", "https://www.spormoto.com/husqvarna/fiyat-listesi/", "https://www.spormoto.com/husqvarna/"),
    ("GASGAS", "gasgas", "https://www.spormoto.com/gasgas/fiyat-listesi/", "https://www.spormoto.com/gasgas/"),
]


def scrape_spormoto_brand(brand_name: str, brand_slug: str, price_url: str, home_url: str) -> Tuple[str, str, str, List[Dict[str, Any]]]:
    html = fetch_text(price_url)
    soup = BeautifulSoup(html, "html.parser")
    records: List[Dict[str, Any]] = []
    current_cat = ""

    for tr in soup.select("table tr"):
        cols = [clean_ws(c.get_text(" ", strip=True)) for c in tr.find_all(["th", "td"])]
        if not cols or not cols[0]:
            continue
        if cols[0].lower() == "model":
            continue
        # Section divider row like ['CADDE', '', '', ''] or ['ENDURO']
        if len(cols) == 1 or all(not c for c in cols[1:]):
            current_cat = cols[0]
            continue

        model_raw = cols[0]
        year = cols[1] if len(cols) >= 3 and re.match(r"^202\d$", cols[1]) else ""
        list_p = parse_tl_price(cols[2]) if len(cols) >= 3 else parse_tl_price(cols[1])
        camp_p = parse_tl_price(cols[3]) if len(cols) >= 4 else None
        if not list_p:
            if camp_p:
                list_p, camp_p = camp_p, None
            else:
                continue

        records.append(
            make_record(
                brand_slug,
                model_name=model_raw,
                trim_name=f"{year} Model" if year else "Standart",
                list_price=list_p,
                campaign_price=camp_p,
                category_hint=current_cat,
            )
        )

    _attach_catalog_images(brand_slug, records, lambda: collect_page_images(home_url))
    return brand_name, brand_slug, price_url, records


# ==============================================================================
# 5. eKURALKAN GRUBU (2 Marka: Bajaj, Kanuni)
# ==============================================================================
def scrape_ekuralkan_brand(brand_name: str, brand_slug: str, url: str) -> Tuple[str, str, str, List[Dict[str, Any]]]:
    html = fetch_text(url)
    soup = BeautifulSoup(html, "html.parser")
    records: List[Dict[str, Any]] = []
    seen_models = set()

    # Walk from each price text up to its card element containing title + image
    for price_node in soup.find_all(string=re.compile(r"\d{2,3}\.\d{3}\s*TL")):
        price = parse_tl_price(str(price_node))
        if not price:
            continue
        card = price_node.parent
        for _ in range(7):
            if card and card.find("img") and card.find(["h2", "h3", "h4", "a"]):
                # Stop at the smallest container holding 1 product image and 1 price
                price_hits = len(re.findall(r"\d{2,3}\.\d{3}\s*TL", card.get_text(" ", strip=True)))
                if price_hits <= 2:
                    break
            card = card.parent if card else None
        if not card:
            continue

        txt = clean_ws(card.get_text(" | ", strip=True))
        if len(txt) > 350:
            continue

        # Extract model title
        heading = card.find(["h2", "h3", "h4"])
        model_raw = clean_ws(heading.get_text(" ", strip=True)) if heading else ""
        if not model_raw:
            # Look for brand prefix inside card tokens
            for part in txt.split("|"):
                p = clean_ws(part)
                if p.lower().startswith(brand_name.lower() + " "):
                    model_raw = p
                    break
        if not model_raw:
            continue

        model_clean = re.sub(rf"^{re.escape(brand_name)}\s+", "", model_raw, flags=re.I)
        if not model_clean or model_clean.lower() in seen_models:
            continue
        seen_models.add(model_clean.lower())

        img_el = card.find("img")
        img_url = build_image_url(url, img_el.get("src") or img_el.get("data-src") or "") if img_el else None
        gear = "Otomatik" if "otomatik" in txt.lower() else ("Manuel" if "manuel" in txt.lower() else None)

        records.append(
            make_record(
                brand_slug,
                model_name=model_clean,
                trim_name="Standart",
                list_price=price,
                category_hint=txt,
                explicit_gear=gear,
                image_url=img_url,
            )
        )

    return brand_name, brand_slug, url, records


# ==============================================================================
# 6. CFMOTO TÜRKİYE (cfmoto.com.tr/fiyat-listesi)
# ==============================================================================
def scrape_cfmoto() -> Tuple[str, str, str, List[Dict[str, Any]]]:
    url = "https://www.cfmoto.com.tr/fiyat-listesi"
    html = fetch_text(url)
    soup = BeautifulSoup(html, "html.parser")
    records: List[Dict[str, Any]] = []

    for tr in soup.select("table tr"):
        cols = [clean_ws(c.get_text(" ", strip=True)) for c in tr.find_all(["th", "td"])]
        if len(cols) < 3:
            continue
        if "model" in cols[1].lower() or "fiyat" in cols[2].lower():
            continue
        cat_hint = cols[0]
        model_raw = cols[1]
        price = parse_tl_price(cols[2])
        if not model_raw or not price:
            continue
        records.append(
            make_record(
                "cfmoto",
                model_name=model_raw,
                trim_name="2026 Model",
                list_price=price,
                category_hint=cat_hint,
            )
        )

    _attach_catalog_images("cfmoto", records, lambda: collect_page_images("https://www.cfmoto.com.tr/"))
    return "CFMOTO", "cfmoto", url, records


# ==============================================================================
# 7. MONDIAL TÜRKİYE (mondialmotor.com.tr/fiyat-listesi — Playwright)
# ==============================================================================
def scrape_mondial() -> Tuple[str, str, str, List[Dict[str, Any]]]:
    url = "https://www.mondialmotor.com.tr/fiyat-listesi"
    os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/opt/fiyatver/browsers")
    records: List[Dict[str, Any]] = []
    img_catalog: List[Tuple[str, str]] = []

    try:
        from playwright.sync_api import sync_playwright

        with PLAYWRIGHT_SEM:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                try:
                    page = browser.new_page(locale="tr-TR")
                    page.goto(url, wait_until="networkidle", timeout=25000)
                    page.wait_for_timeout(2000)
                    rows = page.eval_on_selector_all(
                        "table tr",
                        """trs => trs.map(tr => ({
                            cols: Array.from(tr.querySelectorAll('th,td')).map(c => c.innerText.trim()),
                            href: tr.querySelector('a')?.href || ''
                        }))""",
                    )

                    seen = set()
                    for row in rows:
                        cols = [clean_ws(c) for c in row["cols"]]
                        if len(cols) < 4:
                            continue
                        if "model" in cols[1].lower() or "fiyat" in " ".join(cols).lower():
                            continue
                        cat_hint = cols[0]
                        model_raw = re.sub(r"[✦★•]+|yeni", "", cols[1], flags=re.I)
                        model_raw = clean_ws(model_raw)
                        price = parse_tl_price(cols[3]) or parse_tl_price(cols[2])
                        if not model_raw or not price:
                            continue
                        key = slugify(model_raw)
                        if key in seen:
                            continue
                        seen.add(key)
                        records.append(
                            make_record(
                                "mondial",
                                model_name=model_raw,
                                trim_name="2026 Model",
                                list_price=price,
                                category_hint=cat_hint,
                            )
                        )

                    # Only visit homepage for images if any model lacks a local WebP
                    missing_mondial = _missing_image_slugs("mondial", records)
                    if missing_mondial:
                        try:
                            page.goto("https://www.mondialmotor.com.tr/", wait_until="domcontentloaded", timeout=18000)
                            page.wait_for_timeout(1200)
                            home_imgs = page.eval_on_selector_all(
                                "img",
                                "imgs => imgs.map(i => [i.alt || i.title || '', i.currentSrc || i.src || i.dataset.src || ''])",
                            )
                            for alt, src in home_imgs:
                                if src and "logo" not in src.lower() and not src.endswith(".svg"):
                                    img_catalog.append((clean_ws(alt), src))
                            if img_catalog:
                                for r in records:
                                    if r["model_slug"] in missing_mondial:
                                        r["remote_image_url"] = match_image(r["model"], img_catalog)
                        except Exception:
                            pass
                finally:
                    browser.close()
    except Exception as exc:
        print(f"  [WARN] Mondial PW failed: {exc}")

    return "Mondial", "mondial", url, records


# ==============================================================================
# 8. RKS & KUBA & BENELLI (Aynı tablo & ürün görsel şablonu!)
# ==============================================================================
def scrape_rks_kuba_benelli(
    brand_name: str, brand_slug: str, price_url: str, home_url: str
) -> Tuple[str, str, str, List[Dict[str, Any]]]:
    html = fetch_text(price_url)
    soup = BeautifulSoup(html, "html.parser")
    records: List[Dict[str, Any]] = []
    seen = set()
    current_cat = ""

    for table in soup.select("table"):
        # Check preceding heading for category hint
        prev_h = table.find_previous(["h1", "h2", "h3", "h4", "h5"])
        if prev_h:
            ht = clean_ws(prev_h.get_text(" ", strip=True))
            if len(ht) < 50:
                current_cat = ht

        for tr in table.select("tr"):
            # Only consider top-level rows, not nested sub-table rows like ['Nakit', '109.470 ₺']
            if tr.find_parent("table") != table:
                continue
            direct_cells = tr.find_all(["th", "td"], recursive=False)
            cols = [clean_ws(c.get_text(" ", strip=True)) for c in direct_cells]
            if len(cols) < 2:
                continue
            first_low = cols[0].lower()
            if first_low in {"model", "nakit", "taksitli", "çantalı nakit", "çantalı taksitli", "peşin"}:
                continue
            if "tavsiye edilen" in " ".join(cols).lower() or "perakende satış" in " ".join(cols).lower():
                if cols[0] and cols[0].lower() != "model":
                    current_cat = cols[0]
                continue

            # Kuba has 3 columns: ['', 'ÇİTA 50RX', 'Nakit 58.056 ₺ Taksitli 65.023 ₺']
            if not cols[0] and len(cols) >= 3:
                model_raw = cols[1]
                price_blob = cols[2]
            else:
                model_raw = cols[0]
                price_blob = cols[1]

            if not model_raw or model_raw.lower() in {"nakit", "taksitli"}:
                continue

            # Prefer explicit Nakit price, fallback to first TL price
            nakit_m = re.search(r"Nakit\s*[:\-]?\s*([\d.,]+\s*(?:₺|TL))", price_blob, re.I)
            price = parse_tl_price(nakit_m.group(1)) if nakit_m else parse_tl_price(price_blob)
            if not price:
                continue

            mslug = slugify(model_raw)
            if not mslug or mslug in seen:
                continue
            seen.add(mslug)

            records.append(
                make_record(
                    brand_slug,
                    model_name=model_raw,
                    trim_name="Nakit Fiyat" if nakit_m else "Standart",
                    list_price=price,
                    category_hint=current_cat,
                )
            )

    _attach_catalog_images(brand_slug, records, lambda: collect_page_images(home_url))
    return brand_name, brand_slug, price_url, records


# ==============================================================================
# 9. SYM TÜRKİYE (sym-tr.com/fiyat-listesi/)
# ==============================================================================
def scrape_sym() -> Tuple[str, str, str, List[Dict[str, Any]]]:
    url = "https://www.sym-tr.com/fiyat-listesi/"
    html = fetch_text(url)
    soup = BeautifulSoup(html, "html.parser")
    records: List[Dict[str, Any]] = []
    seen = set()

    for price_node in soup.find_all(string=re.compile(r"\d{2,3}\.\d{3}\s*(?:₺|TL)")):
        price = parse_tl_price(str(price_node))
        if not price:
            continue
        box = price_node.parent
        for _ in range(7):
            if box and box.find("img") and box.find(["h2", "h3", "h4", "h5", "strong"]):
                break
            box = box.parent if box else None
        if not box:
            continue
        heading = box.find(["h2", "h3", "h4", "h5"])
        if not heading:
            continue
        model_raw = clean_ws(heading.get_text(" ", strip=True))
        if not model_raw or len(model_raw) > 70 or "fiyat listesi" in model_raw.lower():
            continue
        mslug = slugify(model_raw)
        if mslug in seen:
            continue
        seen.add(mslug)

        img = box.find("img")
        img_url = build_image_url(url, img.get("data-src") or img.get("src") or "") if img else None

        records.append(
            make_record(
                "sym",
                model_name=model_raw,
                trim_name="2026 Model",
                list_price=price,
                category_hint="Scooter",
                image_url=img_url,
            )
        )

    return "SYM", "sym", url, records


# ==============================================================================
# 10. HERO TÜRKİYE (heromotor.com.tr/fiyatlistesi)
# ==============================================================================
def scrape_hero() -> Tuple[str, str, str, List[Dict[str, Any]]]:
    url = "https://www.heromotor.com.tr/fiyatlistesi"
    html = fetch_text(url)
    soup = BeautifulSoup(html, "html.parser")
    records: List[Dict[str, Any]] = []

    panels = soup.select("article.hp-panel") or [soup]
    for panel in panels:
        yr_el = panel.select_one(".hp-year")
        year = clean_ws(yr_el.get_text(" ", strip=True)) if yr_el else "2026"
        for row in panel.select(".hp-product-row"):
            name_el = row.select_one(".hp-product-name")
            type_el = row.select_one(".hp-product-type")
            spec_el = row.select_one(".hp-product-spec")
            val_el = row.select_one(".hp-price-value")
            if not name_el or not val_el:
                continue
            model_raw = clean_ws(name_el.get_text(" ", strip=True))
            price = parse_tl_price(val_el.get_text(" ", strip=True))
            if not model_raw or not price:
                continue
            spec = clean_ws(spec_el.get_text(" ", strip=True)) if spec_el else ""
            cat = clean_ws(type_el.get_text(" ", strip=True)) if type_el else ""
            trim_name = f"{year} {spec}".strip()

            records.append(
                make_record(
                    "hero",
                    model_name=model_raw,
                    trim_name=trim_name,
                    list_price=price,
                    category_hint=cat,
                )
            )

    _attach_catalog_images("hero", records, lambda: collect_page_images("https://www.heromotor.com.tr/"))
    return "Hero", "hero", url, records




VOGE_MODEL_SPECS: Dict[str, Tuple[int, int, str]] = {
    "sr1": (125, 12, "Scooter"),
    "sr1-adv": (125, 12, "Scooter"),
    "sr16-200": (174, 17, "Scooter"),
    "sr3": (244, 26, "Scooter"),
    "sr3-se": (244, 26, "Scooter"),
    "sr4": (350, 34, "Scooter"),
    "sr450x": (398, 42, "Scooter"),
    "250rr": (248, 29, "Supersport"),
    "rr525": (494, 55, "Supersport"),
    "250gy": (249, 24, "Enduro"),
    "ds625x": (581, 64, "Touring"),
    "ds800x": (798, 95, "Touring"),
    "ds900x": (895, 94, "Touring"),
    "r125": (125, 15, "Naked"),
    "r250": (248, 29, "Naked"),
    "ac525x": (494, 48, "Commuter"),
}


def scrape_voge() -> Tuple[str, str, str, List[Dict[str, Any]]]:
    home_url = "https://www.vogeturkiye.com.tr/"
    price_url = "https://www.vogeturkiye.com.tr/fiyat-listesi"

    soup = BeautifulSoup(fetch_text(price_url, timeout=18), "html.parser")
    records: List[Dict[str, Any]] = []

    cat_map = {
        "scooter": "Scooter",
        "sport": "Supersport",
        "adventure": "Touring",
        "naked": "Naked",
        "classic": "Commuter",
    }

    for tbl in soup.find_all("table"):
        # Detect category heading right above this table
        cat_label = ""
        cur = tbl
        for _ in range(5):
            if not cur:
                break
            prev = cur.find_previous_sibling()
            while prev:
                txt = clean_ws(prev.get_text(" ", strip=True))
                if txt and len(txt) < 60:
                    cat_label = txt
                    break
                prev = prev.find_previous_sibling()
            if cat_label:
                break
            cur = cur.parent

        default_body = cat_map.get(cat_label.lower().strip(), "Commuter")

        for tr in tbl.find_all("tr"):
            cells = [clean_ws(td.get_text(" ", strip=True)) for td in tr.find_all("td")]
            if len(cells) < 3:
                continue
            model_raw, year_raw, price_cell = cells[0], cells[1], cells[2]
            if not model_raw or model_raw.upper() == "MODEL":
                continue

            # Extract TL price directly before currency symbol (avoid year digits like [ŞUBAT 2027 TESLİM])
            m_price = re.search(r"(\d{1,3}(?:\.\d{3})+)\s*(?:₺|TL)", price_cell, re.I)
            price = int(m_price.group(1).replace(".", "")) if m_price else parse_tl_price(price_cell)
            if not price or price < 40_000:
                continue

            # Normalize accessory note from model name into trim label
            has_aks = bool(re.search(r"\(\s*aks\.?\s*\)", model_raw, re.I))
            model_name = clean_ws(re.sub(r"\(\s*aks\.?\s*\)", "", model_raw, flags=re.I))
            model_slug = slugify(model_name)

            trim_parts: List[str] = []
            if re.match(r"^20\d{2}$", year_raw):
                trim_parts.append(f"{year_raw} Model")
            elif year_raw:
                trim_parts.append(year_raw)
            if has_aks:
                trim_parts.append("Aksesuarlı")
            if "çanta hediyeli" in price_cell.lower():
                trim_parts.append("Çanta Hediyeli")
            trim_name = " · ".join(trim_parts) if trim_parts else "Standart"

            spec = VOGE_MODEL_SPECS.get(model_slug)
            explicit_cc = spec[0] if spec else None
            explicit_hp = spec[1] if spec else None
            explicit_body = spec[2] if spec else default_body
            explicit_gear = "Otomatik" if explicit_body == "Scooter" else "Manuel"

            rec = make_record(
                "voge",
                model_name=model_name,
                trim_name=trim_name,
                list_price=price,
                category_hint=cat_label,
                explicit_cc=explicit_cc,
                explicit_gear=explicit_gear,
                image_url=None,
            )
            rec["body_type"] = explicit_body
            if explicit_hp:
                rec["power_hp"] = explicit_hp
            records.append(rec)

    missing_voge = _missing_image_slugs("voge", records)
    if missing_voge:
        img_catalog: List[Tuple[str, str]] = []
        seen_img_keys = set()
        try:
            home_soup = BeautifulSoup(fetch_text(home_url, timeout=16), "html.parser")
            for a in home_soup.find_all("a", href=True):
                href = a["href"]
                if "/modeller/" not in href:
                    continue
                img = a.find("img")
                if not img:
                    continue
                raw_src = img.get("data-src") or img.get("src") or ""
                full_src = build_image_url(home_url, raw_src)
                if not full_src or "logo" in full_src.lower():
                    continue
                full_src = re.sub(r"-\d{2,4}x\d{2,4}(\.[a-zA-Z0-9]+)$", r"\1", full_src)
                alt = clean_ws(img.get("alt") or "")
                slug_part = href.rstrip("/").split("/")[-1]
                label = alt or slug_part.replace("-", " ")
                key = slugify(label)
                if key and key not in seen_img_keys:
                    seen_img_keys.add(key)
                    img_catalog.append((label, full_src))
        except Exception:
            pass
        if img_catalog:
            for rec in records:
                if rec["model_slug"] in missing_voge:
                    img_url = match_image(rec["model"], img_catalog)
                    if not img_url and rec["model_slug"] == "250gy":
                        img_url = match_image("250 GY", img_catalog)
                    rec["remote_image_url"] = img_url

    return "Voge", "voge", price_url, records


def _run_brand_job(label: str, fn) -> Tuple[str, bool, int, int, str]:
    t0 = time.time()
    try:
        bname, bslug, src_url, recs = fn()
        local_map: Dict[str, str] = {}
        unique_img_jobs: Dict[str, str] = {}

        for r in recs:
            mslug = r["model_slug"]
            if mslug in local_map or mslug in unique_img_jobs:
                continue
            existing = None if REFRESH_IMAGES else find_existing_local_image(bslug, mslug)
            if existing:
                local_map[mslug] = existing
            elif r.get("remote_image_url"):
                unique_img_jobs[mslug] = r["remote_image_url"]

        if unique_img_jobs:
            with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
                futs = {
                    ex.submit(download_and_optimize_image, u, bslug, mslug, REFRESH_IMAGES): mslug
                    for mslug, u in unique_img_jobs.items()
                }
                for fut in concurrent.futures.as_completed(futs):
                    mslug = futs[fut]
                    res = fut.result()
                    if res:
                        local_map[mslug] = res

        for r in recs:
            r["image_url"] = local_map.get(r["model_slug"])

        save_brand_payload(bname, bslug, src_url, recs)
        models_cnt = len({r["model_slug"] for r in recs})
        imgs_cnt = len(local_map)
        elapsed = time.time() - t0
        if recs:
            msg = (
                f"  [OK] {bname:12s} | {models_cnt:3d} model | {len(recs):3d} versiyon | "
                f"{imgs_cnt:3d}/{models_cnt:<3d} görsel | {elapsed:4.1f}s"
            )
            return bname, True, len(recs), imgs_cnt, msg
        return bname, False, 0, 0, f"  [ERR] {bname:12s} | 0 kayıt ({elapsed:4.1f}s)"
    except Exception as exc:
        return label, False, 0, 0, f"  [ERR] {label:12s} | {exc}"


def run_all() -> int:
    global REFRESH_IMAGES
    jobs = [
        ("Honda", scrape_honda_moto),
        ("Yamaha", scrape_yamaha_moto),
        *[
            (b[0], lambda b=b: scrape_dogan_trend_brand(*b))
            for b in DOGAN_TREND_BRANDS
        ],
        *[
            (b[0], lambda b=b: scrape_spormoto_brand(*b))
            for b in SPORMOTO_BRANDS
        ],
        ("Bajaj", lambda: scrape_ekuralkan_brand("Bajaj", "bajaj", "https://www.ekuralkan.com/bajaj")),
        ("Kanuni", lambda: scrape_ekuralkan_brand("Kanuni", "kanuni", "https://www.ekuralkan.com/kanuni")),
        ("CFMOTO", scrape_cfmoto),
        ("Mondial", scrape_mondial),
        ("RKS", lambda: scrape_rks_kuba_benelli("RKS", "rks", "https://www.rksmotor.com.tr/fiyatlistesi.html", "https://www.rksmotor.com.tr/")),
        ("Kuba", lambda: scrape_rks_kuba_benelli("Kuba", "kuba", "https://www.kubamotor.com.tr/price_list", "https://www.kubamotor.com.tr/")),
        ("Benelli", lambda: scrape_rks_kuba_benelli("Benelli", "benelli", "https://www.benelliturkiye.com/fiyat-listesi.html", "https://www.benelliturkiye.com/")),
        ("SYM", scrape_sym),
        ("Hero", scrape_hero),
        ("Voge", scrape_voge),
    ]

    raw_args = sys.argv[1:]
    if "--refresh-images" in raw_args:
        REFRESH_IMAGES = True
        raw_args = [a for a in raw_args if a != "--refresh-images"]
    only_filter = set(a.lower() for a in raw_args) if raw_args else None

    selected_jobs = [
        (label, fn)
        for label, fn in jobs
        if not only_filter or slugify(label) in only_filter or label.lower() in only_filter
    ]
    if not selected_jobs:
        print("Eşleşen motosiklet markası bulunamadı.")
        return 1

    total_records = 0
    total_images = 0
    brand_ok = 0
    failed_brands: List[str] = []
    t_all = time.time()

    print(f"=== FiyatVer Motosiklet Scraper ({len(selected_jobs)} resmi marka, 6 paralel worker) ===", flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=min(6, len(selected_jobs))) as pool:
        futs = {pool.submit(_run_brand_job, label, fn): label for label, fn in selected_jobs}
        for fut in concurrent.futures.as_completed(futs):
            bname, ok, recs_cnt, imgs_cnt, msg = fut.result()
            print(msg, flush=True)
            if ok:
                brand_ok += 1
                total_records += recs_cnt
                total_images += imgs_cnt
            else:
                failed_brands.append(bname)

    elapsed_all = time.time() - t_all
    print(
        f"\n=== ÖZET: {brand_ok}/{len(selected_jobs)} marka | {total_records} versiyon | "
        f"{total_images} yerel WebP görsel | {elapsed_all:.1f}s ===",
        flush=True,
    )
    if brand_ok == 0:
        return 1
    if failed_brands:
        print(f"Hatalı markalar: {', '.join(sorted(failed_brands))}", flush=True)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(run_all())
