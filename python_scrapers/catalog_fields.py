"""Normalize technical fields before JSON publication and historical import."""
import json
import re
import sys


def normalize(row):
    if not isinstance(row, dict) or row.get("type", "trim") != "trim":
        return row
    row = row.copy()
    brand = row.get("brand", "")
    model = row.get("model", "")
    raw = row.get("raw_name") or ""
    engine = row.get("engine") or ""
    year = str(row.get("model_year") or "")
    engine = re.sub(r"(?<=\d)\s*cm(?:[³3]+)?(?=\s|$)", " cm³", engine)
    engine = re.sub(r"^-\s*cm[³3]*\s*", "", engine)
    engine = re.sub(r"\s*\((?:Tek|Çift) Renk\)|\s*[-–]?\s*\b\d+\s+Koltuk(?:lu)?\b|\s+Cam Tavan\b", "", engine, flags=re.I).strip()

    # The manufacturer's technical sheets list system power for the hybrid variants.
    if brand == "MG" and (not engine or engine == row.get("trim_name") or engine == "Standart Motor"):
        engine = ""
        if year in {"2025", "2026"}:
            if model == "ZS" and "Hybrid+" in raw:
                engine = "197 PS"
            elif model == "HS" and "Hybrid+" in raw:
                engine = "224 PS"
            elif model in {"MG7", "HS"} and row.get("fuel") == "Benzin":
                engine = "170 PS"

    if brand == "Audi" and re.search(r"\bTDI\b", raw, re.I) and row.get("fuel") == "Elektrik":
        row["fuel"] = "Dizel"
    if brand == "Jeep" and model == "Avenger Elektrikli":
        row.update(fuel="Elektrik", gear="Otomatik")
        if engine.upper() in {"AVENGER %100", "STANDART MOTOR", ""}:
            engine = "115 kW 156 bg" if year == "2026" and row.get("trim_name", "").lower() == "summit" else "Elektrik motoru"
        if engine == "115 kW 156 bg":
            row["battery_kwh"] = 54
    if brand == "Jeep" and model == "Compass E-Hybrid" and engine.upper() == "COMPASS":
        engine = "1.2 e-Hybrid 145 bg" if year == "2026" else "e-Hybrid"
    if brand == "Renault" and model == "Master Minibüs" and engine == "16+1":
        engine = "2.0 Blue dCi 170 bg" if year == "2026" else "Dizel motor"
    if brand == "Opel" and model == "Frontera Elektrik":
        capacity = re.search(r"\b(44|54)\s*kWh\s+Batarya", raw + " " + engine, re.I)
        if capacity:
            row["battery_kwh"] = int(capacity[1])
            if re.search(r"kWh\s+Batarya", engine, re.I):
                engine = "83 kW 113 bg" if year in {"2025", "2026"} else "Elektrik motoru"

    # Read explicit transmission codes before a scraper's generic default.
    if brand in {"Nissan", "Toyota"}:
        if re.search(r"\b(?:\d+AT|A/T)\b", raw, re.I):
            row["gear"] = "Otomatik"
        elif re.search(r"\b(?:\d+MT|M/T)\b", raw, re.I):
            row["gear"] = "Manuel"
    if brand == "Nissan":
        # Older exports assigned the following specific rows to the preceding Juke table.
        if model == "Juke" and "1.5 VC-T Mild Hybrid 163PS" in raw:
            row["model"] = "X-Trail"
        if model == "Juke" and "2.0 Blue dCi" in raw:
            if raw.startswith(("Panelvan ", "5+1 Combi Van ")):
                row["model"] = "Primastar Van"
            elif raw.startswith("8+1 Combi "):
                row["model"] = "Primastar Combi"
        if row["model"] == "X-Trail" and raw.startswith("1.5 VC-T Mild Hybrid 163PS Auto "):
            engine = "1.5 VC-T Mild Hybrid 163 PS"
            row["trim_name"] = raw.split(" Auto ", 1)[1]
        if row["model"].startswith("Primastar") and "2.0 Blue dCi" in raw:
            match = re.search(r"(2\.0 Blue dCi \d+PS)\s+\d+(?:AT|MT)\s+L\d+\s+(.+)$", raw)
            if match:
                engine, row["trim_name"] = match.groups()
        if row["model"].startswith("Primastar"):
            row["vehicle_category"] = "Ticari"

    if "engine" in row or engine:
        row["engine"] = engine or None
    return row


def normalize_rows(rows):
    return [normalize(row) for row in rows] if isinstance(rows, list) else rows


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8-sig") as source:
        print(json.dumps(normalize_rows(json.load(source)), ensure_ascii=True))

