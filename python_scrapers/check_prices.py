import json
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent / "data"

for file_path in sorted(DATA_DIR.glob("*_data.json")):
    try:
        with file_path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, list) and len(data) > 0:
            print(f"\n--- {file_path.name} ({len(data)} kayıt) ---")
            for item in data[:5]:
                model = str(item.get("model", ""))[:30]
                price = item.get("price")
                orig = item.get("raw_price")
                print(f"Model: {model} | Price: {price} | Orig: {orig}")
    except Exception as e:
        print(f"Error reading {file_path.name}: {e}")
