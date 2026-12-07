from scrapling.fetchers import StealthyFetcher
import json
import re
import time
from utils import parse_trim_data

def scrape_tesla():
    print(f"=== Tesla Scraper Başlıyor ===")
    StealthyFetcher.adaptive = True
    
    url = 'https://www.arabam.com/blog/otomobil-inceleme/fiyat-listeleri/tesla-fiyat-listesi/'
    
    max_retries = 3
    for attempt in range(max_retries):
        try:
            page = StealthyFetcher.fetch(url, headless=True, timeout=60000)
            tables = page.css('table')
            results = []
            
            page_title = page.xpath('//title/text()').get(default="").strip()
            
            for table in tables:
                header_nodes = table.xpath('preceding::h2 | preceding::h3 | preceding::h1 | preceding::h4')
                model_name = ""
                if header_nodes:
                    for node in reversed(header_nodes):
                        txt = node.xpath('text()').get(default="").strip()
                        if len(txt) > 2 and "Tesla".upper() in txt.upper() or len(txt) > 3:
                            model_name = txt
                            break
                
                if not model_name or "Fiyat" in model_name:
                    caption = table.css('caption::text').get(default="").strip()
                    if len(caption) > 2:
                        model_name = caption
                    else:
                        th_texts = " ".join(table.css('th::text').getall())
                        if len(th_texts) > 2:
                            model_name = th_texts.split("\n")[0][:50]
                
                # SAKINCALI KELİMELER CONTROLU (Tesla, Nissan, Kia, Toyota)
                bad_kws = ["fiyat", "specification", "kampanya", "sıfır", "fırsat", "aylık", "listesi", "özellikler"]
                if any(kw in model_name.lower() for kw in bad_kws):
                     model_name = ""

                if not model_name or len(model_name) < 2:
                    model_name = page_title if not any(kw in page_title.lower() for kw in bad_kws) else ""
                    
                model_year = "2026"  # Default
                table_text = " ".join(table.css('th::text, td::text').getall()).upper()
                if "2025" in table_text.upper():
                    model_year = "2025"
                elif "2024" in table_text.upper():
                    model_year = "2024"
                
                rows = table.css('tr')
                for row in rows:
                    # BAZI SİTELERDE İLK SÜTUN <th> OLUR
                    cells = row.xpath('.//td | .//th')
                    if len(cells) < 2:
                        continue
                        
                    raw_name = cells[0].text.replace("\n", " ").strip() if getattr(cells[0], 'text', None) else ""
                    if not raw_name and hasattr(cells[0], 'xpath'):
                        raw_name = " ".join(cells[0].xpath('.//text()').getall()).strip()
                        
                    if not raw_name or len(raw_name) < 4:
                        continue
                        
                    # JUNK ROW SKIPS
                    junk_phrases = ["specification", "kampanya tutarı", "fiyatları belirtilmiş", "detaylı bilgi", "hakkında", "resmi", "ilgili", "satış", "fiyatlar"]
                    if any(j in raw_name.lower() for j in junk_phrases):
                        continue
                        
                    # Model name smart fallback for missing ones
                    temp_model_name = model_name
                    if not temp_model_name or "Bilinmeyen" in temp_model_name:
                        if "Tesla" == "Tesla" and "Model" in raw_name:
                            m = re.search(r'Model\s+[A-Z0-9]', raw_name)
                            temp_model_name = m.group(0) if m else "Tesla"
                        else:
                            temp_model_name = " ".join(raw_name.split()[:2])
                            
                    clean_model = temp_model_name.replace('Sıfır Araç', '').replace('Türkiye', '').replace('*', '').strip()
                    if "Tesla" == "Tesla" and "Fiyat" in clean_model: clean_model = "Model Y"
                    if "Tesla" == "Kia" and "Kampanya" in clean_model: clean_model = " ".join(raw_name.split()[:2])
                    if "Tesla" == "Toyota" and "Corolla" in raw_name: clean_model = "Corolla" 
                    if "Tesla" == "Nissan" and "Juke" in raw_name.title(): clean_model = "Juke"
                    if "Tesla" == "Nissan" and ("Qashqai" in raw_name.title() or "Qashqaı" in raw_name.title()): clean_model = "Qashqai"
                    if "Tesla" == "Nissan" and "X-Trail" in raw_name.title(): clean_model = "X-Trail"
                    if not clean_model: clean_model = "Tesla"
                    
                    if "Tesla" == "Kia": print("DEBUG ROW raw_name:", raw_name, " cells len:", len(cells))
                    
                    price_str = None
                    for td in cells:
                        text = td.text.replace("\n", "").strip() if getattr(td, 'text', None) else ""
                        if not text and hasattr(td, 'xpath'):
                            text = " ".join(td.xpath('.//text()').getall()).strip()
                            
                        # Eğer fiyat bariz şekilde para formatındaysa dikkate al
                        if "TL" in text.upper() or "₺" in text:
                            # Önce sondaki gereksiz kuruşları (örn: ,00 veya .00) silelim
                            clean_text = re.sub(r'[,.]00\D*$', '', text)
                            digits = re.sub(r'[^\d]', '', clean_text)

                            if len(digits) >= 6 and int(digits) > 100000:
                                price_str = clean_text
                                
                    if price_str:
                        # Satırdaki tüm hücreleri toplayıp zenginleştirilmiş raw_name oluşturalım (Sütunlara bölünmüş donanımları yakalamak için)
                        rich_raw_name = []
                        for td in cells:
                            t = td.text.replace("\n", " ").strip() if getattr(td, 'text', None) else ""
                            if not t and hasattr(td, 'xpath'):
                                t = " ".join(td.xpath('.//text()').getall()).strip()
                            if t and t != price_str and len(t) > 1:
                                rich_raw_name.append(t)
                        
                        full_raw_name = " ".join(rich_raw_name)
                        if not full_raw_name:
                            full_raw_name = raw_name

                        clean_price_str = re.sub(r'[,.]00\D*$', '', price_str)
                        digits = re.sub(r'[^\d]', '', clean_price_str)
                        try:
                            price_val = float(digits)
                            parsed = parse_trim_data(full_raw_name, clean_model)
                            
                            if parsed['engine'].lower() in ["benzin", "hibrit", "elektrikli", "standart motor"]: 
                                parsed['engine'] = ""
                            
                            results.append({
                                "brand": "Tesla",
                                "model": clean_model,
                                "type": "trim",
                                "model_year": model_year,
                                "raw_name": full_raw_name[:100],
                                "trim_name": parsed['trim_name'],
                                "engine": parsed['engine'] if parsed['engine'] else "Standart Motor",
                                "gear": parsed['gear'],
                                "fuel": parsed['fuel'],
                                "price": price_val,
                                "currency": "TRY",
                                "raw_price": price_str
                            })
                        except Exception as e:
                            print("Satır Hatası:", e, "Model:", clean_model, "Raw:", full_raw_name)
            
            if results:
                print(f"[Tesla] Toplam {len(results)} fiyat kaydı bulundu.")
                with open(f'data/{str("tesla")}_data.json', 'w', encoding='utf-8') as f:
                    json.dump(results, f, ensure_ascii=False, indent=2)
                break
                
        except Exception as e:
            print(f"[Tesla] Deneme {attempt+1} başarısız: {e}")
            time.sleep(5)
    else:
        print(f"[Tesla] 3 deneme de başarısız oldu!")

if __name__ == '__main__':
    scrape_tesla()
