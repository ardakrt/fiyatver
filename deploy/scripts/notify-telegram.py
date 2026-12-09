#!/usr/bin/env python3
"""FiyatVer -> Telegram (Linkten Ops Bot) minimal plain-language sync notifier."""

from __future__ import annotations

import argparse
import html
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ENV_CANDIDATES = [
    Path("/opt/fiyatver/web/.env"),
    Path("/etc/jellypanel/telegram-alerts.env"),
]
CAR_RUN_SUMMARY = Path("/opt/fiyatver/python_scrapers/_status/last_run_summary.json")
CAR_IMPORT_SUMMARY = Path("/opt/fiyatver/python_scrapers/_status/last_import_summary.json")
MOTO_IMPORT_SUMMARY = Path("/opt/fiyatver/python_scrapers/moto/data/_last_import_summary.json")

UPPER_BRANDS = {
    "bmw": "BMW",
    "byd": "BYD",
    "ds": "DS Automobiles",
    "ds_automobiles": "DS Automobiles",
    "kgm": "KGM",
    "ktm": "KTM",
    "mg": "MG",
    "rks": "RKS",
    "swm": "SWM",
    "sym": "SYM",
}


def parse_env_file(path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    try:
        if not path.is_file():
            return out
        for raw in path.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            out[k.strip()] = v.strip().strip('"').strip("'")
    except OSError:
        pass
    return out


def resolve_telegram_creds() -> tuple[str, str]:
    merged: dict[str, str] = {}
    for p in reversed(ENV_CANDIDATES):
        merged.update(parse_env_file(p))
    merged.update({k: v for k, v in os.environ.items() if k.startswith("TELEGRAM_") and v})
    token = merged.get("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = (
        merged.get("TELEGRAM_ADMIN_CHAT_ID")
        or merged.get("TELEGRAM_CHAT_ID")
        or ""
    ).strip()
    return token, chat_id


def load_json(path: Path) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return {}


def human_brand_name(raw: object) -> str:
    text = str(raw or "").strip()
    for suffix in ("_scraper.py", ".json", ".py"):
        if text.endswith(suffix):
            text = text[: -len(suffix)]
    key = text.lower().replace("-", "_").strip()
    if key in UPPER_BRANDS:
        return UPPER_BRANDS[key]
    if "_" in text or text.islower():
        return " ".join(part.capitalize() for part in text.replace("-", "_").split("_") if part)
    return text or "?"


def join_tr(items: list[str], limit: int = 5) -> str:
    clean = [html.escape(x) for x in items if x]
    if not clean:
        return ""
    if len(clean) > limit:
        shown = ", ".join(clean[:limit])
        return f"{shown} ve {len(clean) - limit} marka daha"
    if len(clean) == 1:
        return clean[0]
    if len(clean) == 2:
        return f"{clean[0]} ve {clean[1]}"
    return f"{', '.join(clean[:-1])} ve {clean[-1]}"


def build_cars_message(status: str, _duration: int, error_msg: str) -> str:
    run = load_json(CAR_RUN_SUMMARY)
    imp = load_json(CAR_IMPORT_SUMMARY)

    total = int(run.get("total") or imp.get("totalFiles") or 0)
    succeeded = int(run.get("succeeded") or (total if total and not run else 0))
    failed_list = run.get("failed") or []
    quarantined_list = imp.get("quarantinedBrandList") or []
    drop_warnings = imp.get("dropWarningBrands") or []
    quarantined_prices = int(imp.get("quarantinedPrices") or 0)
    new_prices = int(imp.get("newPricesAdded") or 0)

    is_error = status == "error" or (total > 0 and succeeded == 0)
    title = "FiyatVer · Otomobil Hatası" if is_error else "FiyatVer · Otomobil"
    lines = [f"<b>{title}</b>"]

    if total > 0:
        checked = f"{total} marka" if succeeded >= total else f"{succeeded}/{total} marka"
        price_part = f"<b>{new_prices}</b> fiyat güncellendi." if new_prices > 0 else "Yeni fiyat yok."
        lines.append(f"{checked} kontrol edildi · {price_part}")

    notes: list[str] = []

    if failed_list:
        failed_names = [human_brand_name(item.get("name", "?")) for item in failed_list]
        notes.append(f"Liste alınamadı: {join_tr(failed_names)}.")

    protected_brands: list[str] = []
    for d in drop_warnings:
        b = human_brand_name(d.get("brand", "?"))
        if b not in protected_brands:
            protected_brands.append(b)
    for q in quarantined_list:
        b = human_brand_name(q.get("brand") or q.get("file") or "?")
        if b not in protected_brands:
            protected_brands.append(b)

    if protected_brands:
        noun = "listesi" if len(protected_brands) == 1 else "listeleri"
        notes.append(f"{join_tr(protected_brands)} {noun} eksik geldiği için mevcut fiyatları korundu.")

    if quarantined_prices > 0:
        notes.append(f"Olağan dışı görünen {quarantined_prices} fiyat değişikliği uygulanmadı.")

    if error_msg and not failed_list:
        notes.append(html.escape(error_msg.strip()[:220]))

    for idx, note in enumerate(notes):
        prefix = "<i>Not:</i> " if idx == 0 and not is_error else ""
        lines.append(f"{prefix}{note}")

    return "\n".join(lines)


def build_motos_message(status: str, _duration: int, error_msg: str) -> str:
    imp = load_json(MOTO_IMPORT_SUMMARY)

    total_files = int(imp.get("totalBrandFiles") or 0)
    synced_brands = int(imp.get("syncedBrands") or 0)
    new_prices = int(imp.get("newPrices") or 0)
    zero_brands = imp.get("zeroBrands") or []
    shielded = imp.get("shieldedBrands") or []
    q_prices = imp.get("quarantinedPrices") or []

    is_error = status == "error" or (total_files > 0 and synced_brands == 0)
    title = "FiyatVer · Motosiklet Hatası" if is_error else "FiyatVer · Motosiklet"
    lines = [f"<b>{title}</b>"]

    if total_files > 0:
        checked = f"{total_files} marka" if synced_brands >= total_files else f"{synced_brands}/{total_files} marka"
        price_part = f"<b>{new_prices}</b> fiyat güncellendi." if new_prices > 0 else "Yeni fiyat yok."
        lines.append(f"{checked} kontrol edildi · {price_part}")

    notes: list[str] = []

    zero_names = [human_brand_name(b) for b in zero_brands]
    if zero_names:
        noun = "listesi" if len(zero_names) == 1 else "listeleri"
        notes.append(f"{join_tr(zero_names)} {noun} boş geldiği için mevcut fiyatları korundu.")

    shield_names: list[str] = []
    for s in shielded:
        b = human_brand_name(s.get("brand", "?"))
        if b not in shield_names and b not in zero_names:
            shield_names.append(b)
    if shield_names:
        noun = "listesi" if len(shield_names) == 1 else "listeleri"
        notes.append(f"{join_tr(shield_names)} {noun} eksik geldiği için mevcut fiyatları korundu.")

    if q_prices:
        notes.append(f"Olağan dışı görünen {len(q_prices)} fiyat değişikliği uygulanmadı.")

    if error_msg:
        notes.append(html.escape(error_msg.strip()[:220]))

    for idx, note in enumerate(notes):
        prefix = "<i>Not:</i> " if idx == 0 and not is_error else ""
        lines.append(f"{prefix}{note}")

    return "\n".join(lines)


def send_telegram(token: str, chat_id: str, html_text: str) -> bool:
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    payload = json.dumps(
        {
            "chat_id": chat_id,
            "text": html_text[:4000],
            "parse_mode": "HTML",
            "disable_web_page_preview": True,
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            return 200 <= resp.status < 300
    except urllib.error.URLError as exc:
        print(f"[telegram] gönderim hatası: {exc}", file=sys.stderr)
        return False


def main() -> int:
    parser = argparse.ArgumentParser(description="Send FiyatVer Telegram sync summary")
    parser.add_argument("--mode", choices=["cars", "motos", "custom"], required=True)
    parser.add_argument("--status", choices=["ok", "warn", "partial", "error"], default="ok")
    parser.add_argument("--duration", type=int, default=0)
    parser.add_argument("--error", default="")
    parser.add_argument("--title", default="")
    parser.add_argument("--body", default="")
    parser.add_argument("--dry-run", action="store_true", help="Print rendered message instead of sending")
    args = parser.parse_args()

    if args.mode == "cars":
        msg = build_cars_message(args.status, args.duration, args.error)
    elif args.mode == "motos":
        msg = build_motos_message(args.status, args.duration, args.error)
    else:
        title = html.escape(args.title.strip() or "FiyatVer")
        body = html.escape(args.body.strip())
        msg = f"<b>{title}</b>" + (f"\n{body}" if body else "")

    if args.dry_run:
        print(msg)
        return 0

    token, chat_id = resolve_telegram_creds()
    if not token or not chat_id:
        print("[telegram] TELEGRAM_BOT_TOKEN veya TELEGRAM_CHAT_ID tanımlı değil, atlandı.", file=sys.stderr)
        return 0

    ok = send_telegram(token, chat_id, msg)
    print(f"[telegram] mode={args.mode} status={args.status} sent={ok}")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
