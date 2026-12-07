import json
import re
import sys
import time
from datetime import datetime
import requests
from scrapling.fetchers import Fetcher

BASE_URL = "https://fiyatlistesi.audi.com.tr"

# Model class code -> clean model name
CLASS_MODEL_MAP = {
    "8Y": "A3",
    "3A": "A3",
    "FU": "A5",
    "GH": "A6 e-tron",
    "FN": "A6",
    "4N": "A8",
    "GA": "Q2",
    "FJ": "Q3",
    "F4": "Q4 e-tron",
    "GU": "Q5",
    "GF": "Q6 e-tron",
    "4M": "Q7",
    "G8": "Q7",
    "E4": "Q8",
    "F8": "e-tron GT",
}


def detect_fuel(definition, engine_text):
    """Tanım ve motor bilgisinden yakıt tipini tespit et."""
    d = definition.lower()
    e = engine_text.lower()
    if "e-tron" in d and "tfsi" not in d and "tdi" not in d:
        return "Elektrik"
    if "hybrid" in d or "phev" in d or "e-hybrid" in d:
        return "Hybrid"
    if "tdi" in d or "tdi" in e:
        return "Dizel"
    if "tfsi" in d or "tsi" in d or "turbo fsi" in e:
        return "Benzin"
    return "Benzin"


def detect_gear(definition):
    """Tanımdan vites tipini tespit et."""
    d = definition.lower()
    if "s tronic" in d or "tiptronic" in d or "e-tron" in d:
        return "Otomatik"
    return "Otomatik"


def infer_base_model_from_definition(definition, class_code):
    """CLASS_MODEL_MAP'te olmayan yeni bir kasa kodu gelirse tanımdan temel modeli çıkar."""
    if class_code in CLASS_MODEL_MAP:
        return CLASS_MODEL_MAP[class_code]
    d = re.sub(r"^Audi\s+", "", definition.strip(), flags=re.IGNORECASE)
    if "e-tron gt" in d.lower():
        return "e-tron GT"
    m = re.match(r"^(?:RS\s+|S)?(A\d|Q\d)\b", d, flags=re.IGNORECASE)
    if m:
        model_code = m.group(1).upper()
        if "e-tron" in d.lower():
            return f"{model_code} e-tron"
        return model_code
    return class_code


def extract_model_name(definition, class_code):
    """Tanımdan temiz model adını çıkar."""
    d = definition.strip()
    base_model = infer_base_model_from_definition(d, class_code)

    if d.startswith("Audi "):
        d = d[5:].strip()

    body_type = ""
    for bt in ["Sportback", "Sedan", "Avant", "Coupe", "Cabriolet", "allstreet"]:
        if bt.lower() in d.lower():
            body_type = bt
            break

    if base_model == "e-tron GT":
        if d.startswith("RS "):
            return "RS e-tron GT"
        if d.startswith("S "):
            return "S e-tron GT"
        return "e-tron GT"

    rs_match = re.match(r"^RS\s+(\w+)", d)
    if rs_match:
        rs_model = rs_match.group(1)
        result = f"RS {rs_model}"
        if body_type:
            result = f"RS {rs_model} {body_type}"
        return result

    s_match = re.match(r"^S(\d+|Q\d+)\b", d)
    if s_match:
        s_model = f"S{s_match.group(1)}"
        if body_type:
            return f"{s_model} {body_type}"
        return s_model

    if "e-tron" in base_model:
        model_prefix = base_model.split(" ")[0]
        etron_suffix = " ".join(base_model.split(" ")[1:])
        if body_type:
            return f"{model_prefix} {body_type} {etron_suffix}"
        return base_model

    if base_model == "A8" and "A8 L" in d:
        return "A8 L"

    if body_type:
        return f"{base_model} {body_type}"
    return base_model


def extract_trim(definition):
    """Tanımdan trim/donanım bilgisini çıkar."""
    d = definition.strip()
    trim_patterns = [
        "Advanced", "S line", "Design", "Business",
        "performance", "Pure", "Pro S",
    ]
    found_trims = []
    for t in trim_patterns:
        if t.lower() in d.lower():
            found_trims.append(t)

    if d.startswith("RS ") or d.startswith("S ") or d.startswith("RS3") or d.startswith("S3"):
        return d.split("TFSI")[0].split("TDI")[0].split("e-tron")[0].strip()

    return " ".join(found_trims) if found_trims else "Standart"


def get_model_classes(year):
    """Ana sayfadan model class kodlarını çek."""
    page = Fetcher.get(f"{BASE_URL}/{year}", stealthy_headers=True, follow_redirects=True, timeout=25)
    body = page.body.decode("utf-8", errors="replace")

    pattern = (
        r'href=["\']' + str(year) + r'/([A-Z0-9]+)["\'].*?'
        r'class=["\']price_list__box["\'].*?'
        r'(\d+)\s+Model'
    )
    matches = re.findall(pattern, body, re.DOTALL)
    return [(code, int(count)) for code, count in matches]


def get_submodels_from_page(session, year, class_code):
    """Detay sayfasından tüm sub-model ID, isim ve token'ları çek."""
    resp = session.get(f"{BASE_URL}/{year}/{class_code}", timeout=25)
    body = resp.text

    token_match = re.findall(
        r'name=["\']__RequestVerificationToken["\'][^>]*value=["\']([^"\'>]+)',
        body,
    )
    token = token_match[0] if token_match else ""

    motor_options = re.findall(
        r'data-value=["\'](\d+)["\'][^>]*>(.*?)</div>',
        body,
        re.DOTALL,
    )
    submodels = [(sm_id, sm_name.strip()) for sm_id, sm_name in motor_options]
    return token, submodels


def fetch_submodel_data(session, year, class_code, submodel_id, token):
    """API'den tek bir sub-model'in detaylarını çek."""
    post_data = {
        "modelYear": str(year),
        "classCode": class_code,
        "subModelId": str(submodel_id),
        "__RequestVerificationToken": token,
    }
    resp = session.post(f"{BASE_URL}/Home/SubModel", data=post_data, timeout=25)
    if resp.status_code != 200:
        return None
    return resp.json()


def scrape_audi():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    print("=== Audi Scraper Başlıyor ===")

    session = requests.Session()
    session.headers.update({
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept": "application/json, text/html, */*",
        "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
    })

    results = []
    seen_keys = set()
    current_year = datetime.now().year
    years = [str(current_year - 1), str(current_year)]

    for year in years:
        print(f"\n--- {year} Model Yılı ---")

        try:
            model_classes = get_model_classes(year)
        except Exception as e:
            print(f"  [WARN] {year} sınıfları çekilemedi: {e}")
            continue
        print(f"  {len(model_classes)} model sınıfı bulundu")

        for class_code, model_count in model_classes:
            class_name = CLASS_MODEL_MAP.get(class_code, class_code)
            print(f"\n  [{class_code}] {class_name} ({model_count} model)")

            try:
                token, submodels = get_submodels_from_page(session, year, class_code)
            except Exception as e:
                print(f"    [WARN] {class_code} sayfası hatası: {e}")
                continue

            if not token:
                print("    [WARN] Token bulunamadı, atlanıyor")
                continue

            for sm_id, sm_name in submodels:
                try:
                    data = fetch_submodel_data(session, year, class_code, sm_id, token)
                    if not data:
                        print(f"    [WARN] {sm_id} ({sm_name}): API hatası")
                        continue

                    definition = data.get("definition", "").strip()
                    mrsp = data.get("mrsp", "").strip()
                    engine_text = data.get("engine", "").strip()
                    engine_volume = data.get("engineVolume", "").strip()

                    if not mrsp or "₺" not in mrsp:
                        continue

                    clean_price = re.sub(r"[,.]00\s*₺?\s*$", "", mrsp)
                    digits = re.sub(r"[^\d]", "", clean_price)
                    if len(digits) < 6:
                        continue
                    price_val = float(digits)
                    if price_val < 100000:
                        continue

                    fuel = detect_fuel(definition, engine_text)
                    gear = detect_gear(definition)

                    engine_display = engine_text
                    if engine_volume and engine_volume != "00 cm":
                        engine_display = f"{engine_text} {engine_volume}"
                    if not engine_display or engine_display.strip() in ("", "00 cm"):
                        engine_display = "Elektrik Motor"

                    model_name = extract_model_name(definition, class_code)
                    trim_name = extract_trim(definition)
                    raw_name = definition[:100]

                    dedup_key = (model_name, raw_name, year, price_val)
                    if dedup_key in seen_keys:
                        continue
                    seen_keys.add(dedup_key)

                    results.append({
                        "brand": "Audi",
                        "model": model_name,
                        "type": "trim",
                        "model_year": year,
                        "raw_name": raw_name,
                        "trim_name": trim_name,
                        "engine": engine_display.strip()[:50],
                        "gear": gear,
                        "fuel": fuel,
                        "price": price_val,
                        "currency": "TRY",
                        "raw_price": mrsp,
                    })

                    print(f"    {model_name} | {definition} | {mrsp} | {fuel}/{gear}")

                except Exception as e:
                    print(f"    [HATA] {sm_id}: {e}")

                time.sleep(0.15)

    if results:
        print(f"\n[Audi] Toplam {len(results)} benzersiz fiyat kaydı bulundu.")
        with open("data/audi_data.json", "w", encoding="utf-8") as f:
            json.dump(results, f, ensure_ascii=False, indent=2)
    else:
        print("[Audi] Hiçbir fiyat kaydı bulunamadı!")


if __name__ == "__main__":
    scrape_audi()
