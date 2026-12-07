import json
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BRAND = "Isuzu"
DMAX_URL = "https://www.isuzu.com.tr/satis/fiyat-listesi/d-max"
BIGE_URL = "https://www.isuzu.com.tr/satis/fiyat-listesi/big-e"


def _parse_price(text: str) -> float | None:
    if not text:
        return None
    clean = re.sub(r"[,.]00\s*(?:TL|₺)?$", "", text.strip())
    digits = re.sub(r"[^\d]", "", clean)
    if len(digits) >= 6:
        val = float(digits)
        if 300000 <= val <= 50000000:
            return val
    return None


def _extract_year(text: str) -> str:
    years = re.findall(r"\b(202[5-9])\b", text)
    return max(years) if years else "2026"


def _parse_dmax_lines(text: str) -> list[dict]:
    results = []
    year = _extract_year(text)
    lines = [re.sub(r"\s+", " ", l).strip() for l in text.splitlines() if l.strip()]

    for i, line in enumerate(lines):
        if line.upper().startswith("D-MAX") and i + 1 < len(lines):
            price_val = _parse_price(lines[i + 1])
            if not price_val:
                continue

            trim_name = re.sub(r"^D-MAX\s*", "", line, flags=re.IGNORECASE).strip() or "Standart"
            gear = "Manuel" if re.search(r"\bMT\b|MANUEL", trim_name, re.IGNORECASE) else "Otomatik"
            raw_price = f"{int(price_val):,}".replace(",", ".") + " TL"
            results.append({
                "brand": BRAND,
                "model": "D-Max",
                "type": "trim",
                "model_year": year,
                "raw_name": f"Isuzu {line}",
                "trim_name": trim_name,
                "engine": "1.9 Dizel 164 bg",
                "gear": gear,
                "fuel": "Dizel",
                "price": price_val,
                "currency": "TRY",
                "raw_price": raw_price,
            })

    return results


def _parse_bige_lines(text: str) -> list[dict]:
    results = []
    year = _extract_year(text)
    lines = [re.sub(r"\s+", " ", l).strip() for l in text.splitlines() if l.strip()]

    for i, line in enumerate(lines):
        if line.upper().startswith("BIG.E") and i + 1 < len(lines):
            price_val = _parse_price(lines[i + 1])
            if not price_val:
                continue

            trim_name = re.sub(r"^BIG\.e\s*", "", line, flags=re.IGNORECASE).strip()
            trim_name = trim_name[:1].upper() + trim_name[1:] if trim_name else "Standart"
            bat_m = re.search(r"(\d+(?:[.,]\d+)?\s*kWh)", line, re.IGNORECASE)
            engine = f"Elektrikli {bat_m.group(1)}" if bat_m else "Elektrikli"

            raw_price = f"{int(price_val):,}".replace(",", ".") + " TL"
            results.append({
                "brand": BRAND,
                "model": "BIG.e",
                "type": "trim",
                "model_year": year,
                "raw_name": f"Isuzu {line}",
                "trim_name": trim_name,
                "engine": engine,
                "gear": "Otomatik",
                "fuel": "Elektrik",
                "price": price_val,
                "currency": "TRY",
                "raw_price": raw_price,
            })

    return results


def scrape_isuzu():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"=== {BRAND} Scraper Başlıyor ===")

    results = []
    seen = set()

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                locale="tr-TR",
                user_agent=(
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/131.0.0.0 Safari/537.36"
                ),
            )
            page = context.new_page()

            # 1. D-MAX
            print(f"  Yükleniyor: {DMAX_URL}")
            page.goto(DMAX_URL, wait_until="networkidle", timeout=35000)
            page.wait_for_timeout(1500)
            for item in _parse_dmax_lines(page.inner_text("body")):
                key = (item["model"], item["trim_name"], int(item["price"]))
                if key not in seen:
                    seen.add(key)
                    results.append(item)
                    print(f"  [{item['model']}] ({item['model_year']}) {item['trim_name']} | {item['fuel']} | {item['raw_price']}")

            # 2. BIG.e (tüm batarya sekmeleri: 10,5 kWh, 15,7 kWh, 21 kWh)
            print(f"  Yükleniyor: {BIGE_URL}")
            page.goto(BIGE_URL, wait_until="networkidle", timeout=35000)
            page.wait_for_timeout(1500)

            tab_labels = page.evaluate("""() => {
                return Array.from(document.querySelectorAll('a, button'))
                    .map(e => (e.innerText || '').trim())
                    .filter(t => /^\\d+(?:[.,]\\d+)?\\s*kWh$/i.test(t));
            }""")
            if not tab_labels:
                tab_labels = ["10,5 kWh", "15,7 kWh", "21 kWh"]

            for label in dict.fromkeys(tab_labels):
                loc = page.get_by_text(label, exact=True).first
                if loc.count():
                    try:
                        loc.click()
                        page.wait_for_timeout(800)
                    except Exception:
                        pass
                for item in _parse_bige_lines(page.inner_text("body")):
                    key = (item["model"], item["trim_name"], int(item["price"]))
                    if key not in seen:
                        seen.add(key)
                        results.append(item)
                        print(f"  [{item['model']}] ({item['model_year']}) {item['trim_name']} | {item['fuel']} | {item['raw_price']}")

            browser.close()

        out_path = Path(__file__).resolve().parent / "data" / "isuzu_data.json"
        out_path.parent.mkdir(parents=True, exist_ok=True)
        if results:
            with open(out_path, "w", encoding="utf-8") as f:
                json.dump(results, f, ensure_ascii=False, indent=2)
            print(f"\n[{BRAND}] Toplam {len(results)} fiyat kaydı bulundu.")
        else:
            print(f"[{BRAND}] Hiçbir fiyat kaydı bulunamadı!")

    except Exception as e:
        print(f"[{BRAND}] Hata: {e}")


if __name__ == "__main__":
    scrape_isuzu()
