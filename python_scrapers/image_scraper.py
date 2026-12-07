"""
Araç Fotoğraf Scraper - Tüm markalardan araç model fotoğraflarını çeker.
Scrapling kullanarak her markanın sitesinden model ismi + fotoğraf URL'si alır,
fotoğrafları indirir ve JSON olarak kaydeder.

Kullanım: python image_scraper.py
Çıktı: 
  - arac_fotolari/ klasörüne marka/model bazlı fotoğraflar
  - arac_fotolari/arac_fotolari.json metadata dosyası
"""

import json
import os
import re
import sys
import time
import urllib.request
import ssl
from urllib.parse import urljoin, urlparse

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from scrapling.fetchers import Fetcher, StealthyFetcher

ssl_ctx = ssl.create_default_context()

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "arac_fotolari")
JSON_OUTPUT = os.path.join(OUTPUT_DIR, "arac_fotolari.json")


def slugify(text):
    tr_map = str.maketrans("çğıöşüÇĞİÖŞÜ", "cgiosuCGIOSU")
    text = text.translate(tr_map)
    text = re.sub(r'[^a-zA-Z0-9\s\-]', '', text)
    text = re.sub(r'\s+', '-', text.strip())
    return text.lower().strip('-')


def clean_model_name(raw_name):
    remove_words = [
        'yeni', 'new', 'fiyat', 'listesi', 'price', 'list',
        'kampanya', 'detay', 'incele', 'keşfet', 'discover',
        'sıfır', 'araç', 'otomobil', 'binek', 'ticari',
    ]
    name = raw_name.strip()
    for w in remove_words:
        name = re.sub(rf'\b{w}\b', '', name, flags=re.IGNORECASE)
    name = re.sub(r'\s+', ' ', name).strip()
    if len(name) < 2 or len(name) > 60:
        return None
    return name


def is_junk_model(name):
    """Araç modeli olmayan sonuçları filtrele."""
    junk = [
        '404', 'sayfa bulunamadı', 'not found', 'hata', 'error',
        'kampanya', 'bayi', 'bayileri', 'servis', 'satış sonrası',
        'leasing', 'finansman', 'spoticar', 'ikinci el',
        'sorunuz', 'soru', 'telefon', 'email', 'instagram',
        'facebook', 'twitter', 'youtube', 'blindlook',
        'çağrı merkezi', 'yol yardım', 'en yakın',
        'gönüllü', 'geri çağırma', 'recall',
        'pozitif enerji', 'teknoloji', 'program',
        'entegre', 'google', 'openr', 'link',
        'msg_vehicle', 'dropdown', 'menü', 'ikon',
        'find available', 'mb-star', 'star',
        'découvrez', 'véhicules', 'professionnels',
        'le nouveau', 'visage',
        'permission', 'imagealt',
        'sport range', 'service',
        'başlayan fiyat', "tl'den",
        'senin tarzın', 'senin enerjin',
        'şehrin rengi', 'koç stellantis',
        'kaliteli', 'güvenilir adres',
        'avantajlı fiyat',
    ]
    name_lower = name.lower()
    return any(j in name_lower for j in junk)


def download_image(url, filepath):
    try:
        parsed = urlparse(url)
        referer = parsed.scheme + '://' + parsed.netloc + '/'
        req = urllib.request.Request(url, headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
            'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
            'Referer': referer,
            'Origin': parsed.scheme + '://' + parsed.netloc,
        })
        with urllib.request.urlopen(req, context=ssl_ctx, timeout=30) as resp:
            data = resp.read()
            if len(data) < 500:
                return False
            with open(filepath, 'wb') as f:
                f.write(data)
            return True
    except Exception as e:
        # VW gibi 403 veren siteler için Scrapling ile dene
        if '403' in str(e) or 'Forbidden' in str(e):
            try:
                page = Fetcher.get(url, stealthy_headers=True, follow_redirects=True, timeout=15)
                if page.status == 200 and len(page.body) > 500:
                    with open(filepath, 'wb') as f:
                        f.write(page.body)
                    return True
            except:
                pass
        print(f"    [İndirme Hatası] {url}: {e}")
        return False


def get_image_extension(url):
    path = urlparse(url).path.lower()
    for ext in ['.webp', '.png', '.jpg', '.jpeg', '.svg', '.avif']:
        if ext in path:
            return ext
    return '.jpg'


def ensure_dir(path):
    os.makedirs(path, exist_ok=True)


def fetch_page(url, use_stealth=False, timeout=30):
    try:
        if use_stealth:
            StealthyFetcher.adaptive = True
            return StealthyFetcher.fetch(url, headless=True, timeout=60000, network_idle=True)
        else:
            return Fetcher.get(url, stealthy_headers=True, follow_redirects=True, timeout=timeout)
    except Exception as e:
        print(f"  [Fetch Hatası] {url}: {e}")
        return None


def is_vehicle_image(src, alt_text=''):
    src_lower = src.lower()
    alt_lower = alt_text.lower()
    skip_src = [
        'icon', 'logo', 'favicon', 'sprite', 'arrow', 'button',
        'banner', 'social', 'facebook', 'twitter', 'instagram',
        'youtube', 'linkedin', 'whatsapp', 'cookie', 'gdpr',
        'pixel', 'tracking', 'analytics', 'badge', 'flag',
        'placeholder', '1x1', 'spacer', 'blank', 'loading',
        'svg+xml', 'base64', 'data:image', 'close', 'menu',
        'search', 'brochure', 'e-mag', 'btn_', 'btn-',
        'header/', 'footer/', 'common/', 'ico-', 'ico_',
        'top.png', 'bg-', 'background', 'pattern',
        'reservation', 'rezervasyon', 'online-re',
        'test-surus', 'canli-', 'chat', 'yetkili',
        'servis', 'destek', 'form',
    ]
    if any(p in src_lower for p in skip_src):
        return False
    ui_words = [
        'close', 'menu', 'search', 'brochure', 'vision', 'content top',
        'online', 'rezervasyon', 'reservation', 'download', 'indir',
        'test sürüşü', 'canlı destek', 'yetkili satıcı', 'servis',
    ]
    if any(w in alt_lower for w in ui_words):
        return False
    return True


def extract_models_generic(page, base_url, brand_name):
    """Genel amaçlı model+fotoğraf çıkarıcı."""
    results = []
    seen_urls = set()
    seen_models = set()

    images = page.css('img')
    for img in images:
        src = (img.attrib.get('src', '')
               or img.attrib.get('data-src', '')
               or img.attrib.get('data-lazy-src', '')
               or img.attrib.get('data-original', ''))
        
        # srcset fallback
        if not src:
            srcset = img.attrib.get('srcset', '')
            if srcset:
                src = srcset.split(',')[0].split(' ')[0]
        
        if not src or src.startswith('data:'):
            continue

        src = urljoin(base_url, src.strip())
        alt = img.attrib.get('alt', '').strip()
        title = img.attrib.get('title', '').strip()
        raw_name = alt or title or ''

        if not is_vehicle_image(src, raw_name):
            continue
        if not raw_name or len(raw_name) < 3:
            continue
        if src in seen_urls:
            continue
        seen_urls.add(src)

        model_name = clean_model_name(raw_name)
        if not model_name:
            continue

        model_name = re.sub(r'\bthumbnail\b', '', model_name, flags=re.IGNORECASE).strip()
        if len(model_name) < 2:
            continue

        # Araç modeli olmayan sonuçları filtrele
        if is_junk_model(model_name):
            continue

        # Marka ismini çıkar
        model_clean = re.sub(rf'\b{re.escape(brand_name)}\b', '', model_name, flags=re.IGNORECASE).strip()
        model_clean = re.sub(r'^[\s\-]+', '', model_clean).strip()
        if len(model_clean) < 2:
            model_clean = model_name

        model_key = slugify(model_clean)
        if model_key in seen_models:
            continue
        seen_models.add(model_key)

        results.append({
            'brand': brand_name,
            'model': model_clean,
            'image_url': src,
            'alt_text': raw_name,
        })

    return results


# ============================================================
# MARKA SCRAPER'LARI
# ============================================================

def scrape_hyundai():
    print("\n🚗 Hyundai taranıyor...")
    url = 'https://www.hyundai.com/tr/tr/arac-satis/arac-fiyat-listesi'
    page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = []
    seen = set()
    for img in page.css('img'):
        src = img.attrib.get('src', '') or img.attrib.get('data-src', '')
        if not src or 'vehicle-thumbnail' not in src:
            continue
        src = urljoin(url, src)
        alt = img.attrib.get('alt', '').strip()
        if not alt or len(alt) < 2:
            continue
        name = re.sub(r'\b(thumbnail|Hyundai)\b', '', alt, flags=re.IGNORECASE).strip()
        name = clean_model_name(name)
        if not name:
            continue
        key = slugify(name)
        if key in seen:
            continue
        seen.add(key)
        results.append({'brand': 'Hyundai', 'model': name, 'image_url': src, 'alt_text': alt})
    print(f"  Hyundai: {len(results)} model")
    return results


def scrape_kia():
    print("\n🚗 Kia taranıyor...")
    url = 'https://www.kia.com/tr/modeller.html'
    page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Kia')
    print(f"  Kia: {len(results)} model")
    return results


def scrape_toyota():
    print("\n🚗 Toyota taranıyor...")
    url = 'https://turkiye.toyota.com.tr/new-cars/'
    page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Toyota')
    print(f"  Toyota: {len(results)} model")
    return results


def scrape_volkswagen():
    print("\n🚗 Volkswagen taranıyor...")
    url = 'https://binekarac.vw.com.tr/tr/modeller.html'
    page = fetch_page(url, use_stealth=True)
    if not page:
        # Fallback
        url = 'https://binekarac.vw.com.tr/tr/modeller-fiyatlar/volkswagen-fiyat-listesi.html'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Volkswagen')
    print(f"  Volkswagen: {len(results)} model")
    return results


def scrape_bmw():
    print("\n🚗 BMW taranıyor...")
    url = 'https://www.bmw.com.tr/tr/all-models.html'
    page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'BMW')
    print(f"  BMW: {len(results)} model")
    return results


def scrape_mercedes():
    print("\n🚗 Mercedes-Benz taranıyor...")
    url = 'https://www.mercedes-benz.com.tr/passengercars/models.html'
    page = fetch_page(url, use_stealth=True)
    if not page:
        url = 'https://fiyat.mercedes-benz.com.tr/model'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Mercedes-Benz')
    print(f"  Mercedes-Benz: {len(results)} model")
    return results


def scrape_renault():
    print("\n🚗 Renault taranıyor...")
    url = 'https://www.renault.com.tr/araclarimiz.html'
    page = fetch_page(url, use_stealth=True)
    if not page or not extract_models_generic(page, url, 'Renault'):
        url = 'https://best.renault.com.tr/fiyat-listesi/?kat=all'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Renault')
    print(f"  Renault: {len(results)} model")
    return results


def scrape_dacia():
    print("\n🚗 Dacia taranıyor...")
    url = 'https://www.dacia.com.tr/araclarimiz.html'
    page = fetch_page(url, use_stealth=True)
    if not page or not extract_models_generic(page, url, 'Dacia'):
        url = 'https://best.renault.com.tr/dacia/fiyat-listesi/?kat=all'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Dacia')
    print(f"  Dacia: {len(results)} model")
    return results


def scrape_fiat():
    print("\n🚗 Fiat taranıyor...")
    url = 'https://www.fiat.com.tr/modeller.html'
    page = fetch_page(url, use_stealth=True)
    if not page or not extract_models_generic(page, url, 'Fiat'):
        url = 'https://fiatfiyat.tofas.com.tr/fiyatlar'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Fiat')
    print(f"  Fiat: {len(results)} model")
    return results


def scrape_ford():
    print("\n🚗 Ford taranıyor...")
    for url in ['https://www.ford.com.tr/araclar', 'https://www.ford.com.tr/fiyat-listesi/otomobil']:
        page = fetch_page(url, use_stealth=True)
        if page:
            results = extract_models_generic(page, url, 'Ford')
            if results:
                print(f"  Ford: {len(results)} model")
                return results
    print(f"  Ford: 0 model")
    return []


def scrape_honda():
    print("\n🚗 Honda taranıyor...")
    url = 'https://www.honda.com.tr/otomobil'
    page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Honda')
    print(f"  Honda: {len(results)} model")
    return results


def scrape_peugeot():
    print("\n🚗 Peugeot taranıyor...")
    url = 'https://www.peugeot.com.tr/araclarimiz.html'
    page = fetch_page(url, use_stealth=True)
    if not page or not extract_models_generic(page, url, 'Peugeot'):
        url = 'https://kampanya.peugeot.com.tr/fiyat-listesi/'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Peugeot')
    print(f"  Peugeot: {len(results)} model")
    return results


def scrape_citroen():
    print("\n🚗 Citroën taranıyor...")
    url = 'https://www.citroen.com.tr/araclarimiz.html'
    page = fetch_page(url, use_stealth=True)
    if not page or not extract_models_generic(page, url, 'Citroen'):
        url = 'https://talep.citroen.com.tr/fiyat-listesi'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Citroen')
    print(f"  Citroën: {len(results)} model")
    return results


def scrape_opel():
    print("\n🚗 Opel taranıyor...")
    url = 'https://www.opel.com.tr/araclar.html'
    page = fetch_page(url, use_stealth=True)
    if not page or not extract_models_generic(page, url, 'Opel'):
        url = 'https://fiyatlisteleri.opel.com.tr/tum-araclar'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Opel')
    print(f"  Opel: {len(results)} model")
    return results


def scrape_skoda():
    print("\n🚗 Skoda taranıyor...")
    url = 'https://www.skoda.com.tr/modeller'
    page = fetch_page(url, use_stealth=True)
    if not page or not extract_models_generic(page, url, 'Skoda'):
        url = 'https://www.skoda.com.tr/fiyat-listesi'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Skoda')
    print(f"  Skoda: {len(results)} model")
    return results


def scrape_volvo():
    print("\n🚗 Volvo taranıyor...")
    url = 'https://www.volvocars.com/tr/l/fiyat-listesi/'
    page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Volvo')
    print(f"  Volvo: {len(results)} model")
    return results


def scrape_nissan():
    print("\n🚗 Nissan taranıyor...")
    url = 'https://www.nissan.com.tr/araclar.html'
    page = fetch_page(url, use_stealth=True)
    if not page or not extract_models_generic(page, url, 'Nissan'):
        url = 'https://www.nissan.com.tr/fiyat-listesi/2026-price-list.html'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Nissan')
    print(f"  Nissan: {len(results)} model")
    return results


def scrape_audi():
    print("\n🚗 Audi taranıyor...")
    url = 'https://www.audi.com.tr/tr/web/tr/modeller.html'
    page = fetch_page(url, use_stealth=True)
    if not page or not extract_models_generic(page, url, 'Audi'):
        url = 'https://fiyatlistesi.audi.com.tr/2026'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Audi')
    print(f"  Audi: {len(results)} model")
    return results


def scrape_seat():
    print("\n🚗 Seat taranıyor...")
    url = 'https://www.seat.com.tr/modeller.html'
    page = fetch_page(url, use_stealth=True)
    if not page or not extract_models_generic(page, url, 'Seat'):
        url = 'https://www.seat.com.tr/firsatlar/fiyat-listesi'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Seat')
    print(f"  Seat: {len(results)} model")
    return results


def scrape_cupra():
    print("\n🚗 Cupra taranıyor...")
    url = 'https://www.cupraofficial.com.tr/modeller.html'
    page = fetch_page(url, use_stealth=True)
    if not page or not extract_models_generic(page, url, 'Cupra'):
        url = 'https://www.cupraofficial.com.tr/cupra-sahipleri/fiyat-listesi'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Cupra')
    print(f"  Cupra: {len(results)} model")
    return results


def scrape_suzuki():
    print("\n🚗 Suzuki taranıyor...")
    url = 'https://www.suzuki.com.tr/tr/otomobil.html'
    page = fetch_page(url, use_stealth=True)
    if not page or not extract_models_generic(page, url, 'Suzuki'):
        url = 'https://www.suzuki.com.tr/tr/otomobil/fiyat-listesi.html'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Suzuki')
    print(f"  Suzuki: {len(results)} model")
    return results


def scrape_mg():
    print("\n🚗 MG taranıyor...")
    url = 'https://www.mg-turkey.com/tr/fiyat-listesi.html'
    page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'MG')
    print(f"  MG: {len(results)} model")
    return results


def scrape_byd():
    print("\n🚗 BYD taranıyor...")
    url = 'https://www.bydauto.com.tr/fiyat-listesi'
    page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'BYD')
    print(f"  BYD: {len(results)} model")
    return results


def scrape_chery():
    print("\n🚗 Chery taranıyor...")
    url = 'https://chery.com.tr/sifir-arac-fiyatlari/'
    page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Chery')
    print(f"  Chery: {len(results)} model")
    return results


def scrape_togg():
    print("\n🚗 Togg taranıyor...")
    results = []
    for url in ['https://www.togg.com.tr/price-list', 'https://www.togg.com.tr/t10f-price-list']:
        page = fetch_page(url, use_stealth=True)
        if page:
            results += extract_models_generic(page, url, 'Togg')
    print(f"  Togg: {len(results)} model")
    return results


def scrape_tesla():
    print("\n🚗 Tesla taranıyor...")
    url = 'https://www.tesla.com/tr_tr/models'
    page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Tesla')
    print(f"  Tesla: {len(results)} model")
    return results


def scrape_lexus():
    print("\n🚗 Lexus taranıyor...")
    url = 'https://turkiye.lexus.com.tr/lexus_fiyat_listesi/lexus-fiyatlistesi.html'
    page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Lexus')
    print(f"  Lexus: {len(results)} model")
    return results


def scrape_mini():
    print("\n🚗 Mini taranıyor...")
    url = 'https://www.mini.com.tr/tr_TR/home/range.html'
    page = fetch_page(url, use_stealth=True)
    if not page:
        url = 'https://www.borusanotomotiv.com/mini/stage2/fiyatListesi/FiyatListesi.aspx'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Mini')
    print(f"  Mini: {len(results)} model")
    return results


def scrape_ds():
    print("\n🚗 DS Automobiles taranıyor...")
    url = 'https://www.dsautomobiles.com.tr/araclarimiz.html'
    page = fetch_page(url, use_stealth=True)
    if not page or not extract_models_generic(page, url, 'DS'):
        url = 'https://talep.dsautomobiles.com.tr/fiyat-listesi'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'DS')
    print(f"  DS: {len(results)} model")
    return results


def scrape_alfa_romeo():
    print("\n🚗 Alfa Romeo taranıyor...")
    url = 'https://www.alfaromeo.com.tr/modeller'
    page = fetch_page(url, use_stealth=True)
    if not page or not extract_models_generic(page, url, 'Alfa Romeo'):
        url = 'https://arjfiyat.tofas.com.tr/pricelists?brand=alfa-romeo'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Alfa Romeo')
    print(f"  Alfa Romeo: {len(results)} model")
    return results


def scrape_jeep():
    print("\n🚗 Jeep taranıyor...")
    url = 'https://www.jeep.com.tr/modeller'
    page = fetch_page(url, use_stealth=True)
    if not page or not extract_models_generic(page, url, 'Jeep'):
        url = 'https://arjfiyat.tofas.com.tr/pricelists?brand=jeep'
        page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Jeep')
    print(f"  Jeep: {len(results)} model")
    return results


def scrape_jaecoo():
    print("\n🚗 Jaecoo & Omoda taranıyor...")
    url = 'https://www.omodajaecoo.com.tr/fiyat-listesi/'
    page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'Jaecoo')
    print(f"  Jaecoo/Omoda: {len(results)} model")
    return results


def scrape_swm():
    print("\n🚗 SWM taranıyor...")
    url = 'https://swmtr.com/fiyat-listesi/'
    page = fetch_page(url, use_stealth=True)
    if not page:
        return []
    results = extract_models_generic(page, url, 'SWM')
    print(f"  SWM: {len(results)} model")
    return results


# ============================================================
# ANA ÇALIŞTIRICI
# ============================================================

ALL_SCRAPERS = [
    scrape_hyundai, scrape_kia, scrape_toyota, scrape_volkswagen,
    scrape_bmw, scrape_mercedes, scrape_renault, scrape_dacia,
    scrape_fiat, scrape_ford, scrape_honda, scrape_peugeot,
    scrape_citroen, scrape_opel, scrape_skoda, scrape_volvo,
    scrape_nissan, scrape_audi, scrape_seat, scrape_cupra,
    scrape_suzuki, scrape_mg, scrape_byd, scrape_chery,
    scrape_togg, scrape_tesla, scrape_lexus, scrape_mini,
    scrape_ds, scrape_alfa_romeo, scrape_jeep, scrape_jaecoo,
    scrape_swm,
]


def deduplicate_results(results):
    seen = set()
    unique = []
    for r in results:
        key = (r['brand'].lower(), slugify(r['model']))
        if key not in seen:
            seen.add(key)
            unique.append(r)
    return unique


def main():
    print("=" * 60)
    print("🚗 ARAÇ FOTOĞRAF SCRAPER BAŞLIYOR")
    print("=" * 60)

    ensure_dir(OUTPUT_DIR)
    all_results = []

    for scraper_fn in ALL_SCRAPERS:
        try:
            results = scraper_fn()
            if results:
                all_results.extend(results)
        except Exception as e:
            print(f"  [HATA] {scraper_fn.__name__}: {e}")
            import traceback
            traceback.print_exc()

    all_results = deduplicate_results(all_results)

    print(f"\n{'=' * 60}")
    print(f"📊 TOPLAM {len(all_results)} benzersiz araç modeli bulundu")
    print(f"{'=' * 60}")

    downloaded = []
    failed = []

    for i, item in enumerate(all_results, 1):
        brand_slug = slugify(item['brand'])
        model_slug = slugify(item['model']) or f"model-{i}"
        model_dir = os.path.join(OUTPUT_DIR, brand_slug, model_slug)
        ensure_dir(model_dir)

        ext = get_image_extension(item['image_url'])
        filename = f"{model_slug}{ext}"
        filepath = os.path.join(model_dir, filename)

        print(f"  [{i}/{len(all_results)}] {item['brand']} {item['model']}")

        success = download_image(item['image_url'], filepath)
        if success:
            size = os.path.getsize(filepath)
            item['local_path'] = os.path.relpath(filepath, OUTPUT_DIR)
            item['file_size'] = size
            item['downloaded'] = True
            downloaded.append(item)
            print(f"    ✅ {size:,} bytes")
        else:
            item['local_path'] = None
            item['downloaded'] = False
            failed.append(item)
            print(f"    ❌ İndirilemedi")

        time.sleep(0.3)

    json_data = {
        'scrape_date': time.strftime('%Y-%m-%d %H:%M:%S'),
        'total_found': len(all_results),
        'total_downloaded': len(downloaded),
        'total_failed': len(failed),
        'vehicles': all_results,
    }

    with open(JSON_OUTPUT, 'w', encoding='utf-8') as f:
        json.dump(json_data, f, ensure_ascii=False, indent=2)

    print(f"\n{'=' * 60}")
    print(f"✅ TAMAMLANDI!")
    print(f"   İndirilen: {len(downloaded)}")
    print(f"   Başarısız: {len(failed)}")
    print(f"   JSON: {JSON_OUTPUT}")
    print(f"   Klasör: {OUTPUT_DIR}")
    print(f"{'=' * 60}")

    if failed:
        print("\n⚠️ İndirilemeyen fotoğraflar:")
        for f_item in failed:
            print(f"   - {f_item['brand']} {f_item['model']}: {f_item['image_url']}")


if __name__ == '__main__':
    main()
