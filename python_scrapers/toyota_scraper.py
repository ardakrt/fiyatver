import sys
sys.stdout.reconfigure(encoding='utf-8')

from scrapling.fetchers import Fetcher
import json
import re

def scrape_toyota():
    print("=== Toyota Scraper Başlıyor ===")
    
    url = 'https://turkiye.toyota.com.tr/middle/fiyat-listesi/fiyat_v3.xml'
    
    try:
        page = Fetcher.get(url, stealthy_headers=True, timeout=30)
        print(f"[Toyota] HTTP {page.status}")
        
        body = page.body.decode('utf-8', errors='replace')
        
        # XML yorumlarını temizle (eski/pasif kayıtlar yorum içinde)
        clean = re.sub(r'<!--.*?-->', '', body, flags=re.DOTALL)
        
        # Model bilgilerini çek (professional=1 → ticari araç)
        model_info = {}
        for m in re.finditer(r'<Model\s+([^>]+)>', clean):
            attrs = m.group(1)
            name_m = re.search(r'name="([^"]+)"', attrs)
            prof_m = re.search(r'professional="([^"]+)"', attrs)
            if name_m:
                model_info[name_m.group(1).strip()] = {
                    'professional': prof_m.group(1) if prof_m else '0'
                }
        
        # Ticari model isimleri (professional=1)
        commercial_models = set()
        for name, info in model_info.items():
            if info['professional'] == '1':
                commercial_models.add(name.upper())
        
        print(f"  Toplam model: {len(model_info)}")
        print(f"  Ticari modeller (dahil): {', '.join(sorted(commercial_models))}")
        
        # ModelFiyat kayıtlarını parse et
        fiyatlar = re.findall(r'<ModelFiyat[^>]*>(.*?)</ModelFiyat>', clean, re.DOTALL)
        print(f"  Aktif ModelFiyat sayısı: {len(fiyatlar)}")
        
        results = []
        
        for entry in fiyatlar:
            govde = _xml_field(entry, 'Govde')
            model_name = _xml_field(entry, 'Model')
            liste1 = _xml_field(entry, 'ListeFiyati1')
            liste2 = _xml_field(entry, 'ListeFiyati2')
            kamp1 = _xml_field(entry, 'KampanyaliFiyati1')
            kamp2 = _xml_field(entry, 'KampanyaliFiyati2')
            otv1 = _xml_field(entry, 'OTVTesvikli1')
            otv_muaf = _xml_field(entry, 'OTVMuafiyet')
            vites_raw = _xml_field(entry, 'VitesTipi')
            motor_raw = _xml_field(entry, 'MotorTipi')
            motor_hacmi = _xml_field(entry, 'MotorHacmi')
            arac_tipi = _xml_field(entry, 'AracTipi')
            
            # --- FİLTRELEME ---
            
            # 1. Ticari araç kontrolü (Hilux, Proace, vb.)
            govde_upper = govde.upper().strip()
            is_commercial = False
            for cm in commercial_models:
                if cm in govde_upper or govde_upper in cm:
                    is_commercial = True
                    break
            if any(k in govde_upper for k in ('HILUX', 'PROACE')):
                is_commercial = True
            vehicle_category = "Ticari" if is_commercial else "Binek"

            # 2. "Metalik" renk farkı satırlarını opsiyon olarak kaydet
            model_upper = model_name.upper()
            if 'METALİK' in model_upper or 'METALIK' in model_upper:
                opt_price = _parse_price(kamp2, 2500) or _parse_price(kamp1, 2500) or _parse_price(liste1, 2500)
                if opt_price and 2500 <= opt_price <= 250000:
                    clean_opt_govde = re.sub(r'^(?:YENİ|TOYOTA)\s+', '', govde.strip(), flags=re.IGNORECASE).strip()
                    if clean_opt_govde.isupper():
                        clean_opt_govde = clean_opt_govde.title()
                        clean_opt_govde = re.sub(r'C-Hr\b', 'C-HR', clean_opt_govde)
                        clean_opt_govde = re.sub(r'\bGr\b', 'GR', clean_opt_govde)
                    opt_label = re.sub(r'\*+', '', model_name).strip() or "Metalik / Sedefli Renk"
                    results.append({
                        "brand": "Toyota",
                        "model": clean_opt_govde,
                        "vehicle_category": vehicle_category,
                        "type": "option",
                        "name": opt_label[:90],
                        "category": "Renk",
                        "price": opt_price,
                        "currency": "TRY",
                    })
                continue

            # 3. ÖTV açıklama satırlarını atla ("ÖTV'li versiyonlarda", "ÖTV Hariç")
            if 'ÖTV' in model_upper or 'OTV' in model_upper:
                continue
            
            # 4. Fiyat belirle — tercih sırası: Kampanya > OTV Teşvikli > Liste
            # Kampanya2 > Kampanya1 > OTV Teşvikli > Liste1
            price = _parse_price(kamp2) or _parse_price(kamp1) or _parse_price(otv1) or _parse_price(liste1)
            
            if not price or price < 100000:
                continue
            
            # --- VERİ DÖNÜŞÜMÜ ---
            
            # Model ismi temizle
            clean_govde = govde.strip()
            # "TOYOTA" ve "YENİ" öneklerini çıkar
            clean_govde = re.sub(r'^YENİ\s+', '', clean_govde, flags=re.IGNORECASE).strip()
            clean_govde = re.sub(r'^TOYOTA\s+', '', clean_govde, flags=re.IGNORECASE).strip()
            # Title case yap (COROLLA → Corolla, COROLLA CROSS → Corolla Cross)
            # Ama C-HR gibi kısaltmaları koru
            if clean_govde.isupper():
                clean_govde = clean_govde.title()
                # C-Hr → C-HR düzelt
                clean_govde = re.sub(r'C-Hr\b', 'C-HR', clean_govde)
                clean_govde = re.sub(r'\bGr\b', 'GR', clean_govde)
            
            # Vites — model_name'de de kontrol et (Multidrive S = otomatik CVT)
            vites_lower = vites_raw.lower().strip()
            model_lower = model_name.lower()
            if any(k in vites_lower for k in ['otomatik', 'cvt', 'e-cvt']):
                gear = 'Otomatik'
            elif any(k in model_lower for k in ['multidrive', 'e-cvt', 'a/t', 'cvt']):
                gear = 'Otomatik'
            elif any(k in vites_lower for k in ['düz', 'manuel', 'manual']):
                gear = 'Manuel'
            else:
                gear = 'Otomatik'  # Hybrid/EV varsayılan
            
            # Yakıt
            motor_lower = motor_raw.lower().strip()
            if 'hybrid' in motor_lower or 'hibrit' in motor_lower:
                fuel = 'Hybrid'
                gear = 'Otomatik'  # Hybrid her zaman otomatik (e-CVT)
            elif 'elektrik' in motor_lower or 'ev' in motor_lower:
                fuel = 'Elektrik'
                gear = 'Otomatik'
            elif 'dizel' in motor_lower or 'diesel' in motor_lower:
                fuel = 'Dizel'
            else:
                fuel = 'Benzin'
            
            # Motor bilgisi (model_name zaten "1.5 Dream Multidrive S" gibi detaylı)
            # Yıldızları temizle
            engine = re.sub(r'\*+', '', model_name).strip()
            # Govde ismini engine'den çıkar (Land Cruiser Prado gibi tekrar eden isimler)
            engine = re.sub(re.escape(clean_govde), '', engine, flags=re.IGNORECASE).strip()
            engine = re.sub(r'^[\s\-]+', '', engine).strip()  # Baştaki tire/boşluk
            
            # Trim tespiti
            trim_name = _detect_trim(engine)
            
            # Model year — XML'de açık model yılı yok, Label'lardan çıkarabiliriz
            # Genel olarak 2026 MY (Mart 2026 kampanyaları)
            model_year = "2026"
            
            results.append({
                "brand": "Toyota",
                "model": clean_govde,
                "vehicle_category": vehicle_category,
                "type": "trim",
                "model_year": model_year,
                "raw_name": f"{govde} {model_name}",
                "trim_name": trim_name,
                "engine": engine,
                "gear": gear,
                "fuel": fuel,
                "price": price,
                "currency": "TRY",
                "raw_price": f"{price:,.0f} TL".replace(",", ".")
            })
        
        # Duplikat kontrol — aynı model + engine/name + fiyat olanları kaldır
        seen = set()
        unique_results = []
        for r in results:
            key = (r.get('type', 'trim'), r['model'], r.get('engine') or r.get('name'), r['price'])
            if key not in seen:
                seen.add(key)
                unique_results.append(r)
        
        results = unique_results
        
        if results:
            print(f"\n[Toyota] Toplam {len(results)} fiyat kaydı bulundu.")
            for r in results:
                if r.get('type') == 'option':
                    print(f"  [OPSIYON] {r['model']:15s} | {r.get('name', ''):45s} | {r['price']:>12,.0f} TL")
                else:
                    print(f"  {r['model']:25s} | {r.get('engine', ''):45s} | {r.get('gear', ''):10s} | {r.get('fuel', ''):8s} | {r['price']:>12,.0f} TL")
            
            with open('data/toyota_data.json', 'w', encoding='utf-8') as f:
                json.dump(results, f, ensure_ascii=False, indent=2)
        else:
            print("[Toyota] Hiç fiyat kaydı bulunamadı!")
            
    except Exception as e:
        print(f"[Toyota] Hata: {e}")
        import traceback
        traceback.print_exc()


def _xml_field(entry: str, tag: str) -> str:
    """XML tag'inden değer çek."""
    m = re.search(rf'<{tag}>(.*?)</{tag}>', entry, re.DOTALL)
    return m.group(1).strip() if m else ''


def _parse_price(val: str, min_price: float = 100000) -> float | None:
    """Fiyat string'inden sayısal değer çıkar."""
    if not val:
        return None
    digits = re.sub(r'[^\d]', '', val)
    if not digits:
        return None
    price = float(digits)
    return price if price >= min_price else None


def _detect_trim(engine: str) -> str:
    """Engine/model metninden trim (donanım paketi) tespit et."""
    trims = [
        'GR SPORT', 'GR Sport',
        'Passion X-Pack', 'Passion X-Sport', 'Passion',
        'Flame X-Pack', 'Flame',
        'Dream X-Pack', 'Dream',
        'Vision Plus', 'Vision',
        'Hi-Cruiser', 'Invincible', 'Adventure',
    ]
    text = engine
    for t in trims:
        if t.lower() in text.lower():
            return t
    return 'Standart'


if __name__ == '__main__':
    scrape_toyota()
