#!/usr/bin/env python3
"""FiyatVer -> Telegram (Linkten Ops Bot) compact sync & anomaly notifier."""

from __future__ import annotations

import argparse
import html
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ENV_CANDIDATES = [
    Path("/opt/fiyatver/web/.env"),
    Path("/etc/jellypanel/telegram-alerts.env"),
]
CAR_RUN_SUMMARY = Path("/opt/fiyatver/python_scrapers/_status/last_run_summary.json")
CAR_IMPORT_SUMMARY = Path("/opt/fiyatver/python_scrapers/_status/last_import_summary.json")
MOTO_IMPORT_SUMMARY = Path("/opt/fiyatver/python_scrapers/moto/data/_last_import_summary.json")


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


def tr_now_str() -> str:
    tz = timezone(timedelta(hours=3))
    return datetime.now(tz).strftime("%d.%m.%Y %H:%M")


def fmt_tl(val: int | float) -> str:
    return f"₺{int(round(val)):,}".replace(",", ".")


def build_cars_message(status: str, duration: int, error_msg: str) -> str:
    run = load_json(CAR_RUN_SUMMARY)
    imp = load_json(CAR_IMPORT_SUMMARY)

    total = run.get("total", 0)
    succeeded = run.get("succeeded", 0)
    failed_list = run.get("failed") or []
    quarantined_list = imp.get("quarantinedBrandList") or []
    drop_warnings = imp.get("dropWarningBrands") or []
    quarantined_prices = imp.get("quarantinedPrices", 0)
    new_prices = imp.get("newPricesAdded", 0)
    total_trims = imp.get("totalTrims", 0)
    alerts_triggered = imp.get("alertsTriggered", 0)

    has_issues = (
        status != "ok"
        or bool(failed_list)
        or bool(quarantined_list)
        or bool(drop_warnings)
        or quarantined_prices > 0
        or bool(error_msg)
    )

    if status == "error" or (total > 0 and succeeded == 0):
        icon = "🚨"
        headline = "FiyatVer Otomobil Senkronu HATA"
    elif has_issues:
        icon = "⚠️"
        headline = "FiyatVer Otomobil Senkronu (Uyarı / Kalkan)"
    else:
        icon = "✅"
        headline = "FiyatVer Otomobil Senkronu"

    lines = [
        f"{icon} <b>{headline}</b> · <code>{tr_now_str()}</code>",
    ]
    if total:
        lines.append(
            f"🚗 Marka: <b>{succeeded}/{total}</b> · Paket: <b>{total_trims}</b> · Yeni fiyat: <b>+{new_prices}</b>"
            + (f" · Alarm: <b>{alerts_triggered}</b>" if alerts_triggered else "")
            + (f" · {duration} sn" if duration > 0 else "")
        )
    elif duration > 0:
        lines.append(f"⏱️ Süre: {duration} sn")

    if error_msg:
        lines.append(f"🛑 Hata: <code>{html.escape(error_msg[:260])}</code>")

    if failed_list:
        lines.append(f"\n<b>Başarısız Scraperlar ({len(failed_list)}):</b>")
        for item in failed_list[:8]:
            name = html.escape(str(item.get("name", "?")).replace("_scraper.py", ""))
            err = html.escape(str(item.get("error", ""))[:95])
            lines.append(f"• <code>{name}</code>: {err}")
        if len(failed_list) > 8:
            lines.append(f"• … ve {len(failed_list) - 8} marka daha")

    if quarantined_list:
        lines.append(f"\n<b>Karantinaya Alınan Markalar ({len(quarantined_list)}):</b>")
        for q in quarantined_list[:6]:
            lines.append(
                f"• <code>{html.escape(str(q.get('file', '?')))}</code> — {html.escape(str(q.get('reason', ''))[:100])}"
            )

    if drop_warnings:
        lines.append(f"\n<b>Drop Kalkanı Devrede ({len(drop_warnings)}):</b>")
        for d in drop_warnings[:6]:
            lines.append(
                f"• <code>{html.escape(str(d.get('brand', '?')))}</code>: {d.get('prev')} → {d.get('next')} paket (eski kayıtlar korundu)"
            )

    if quarantined_prices > 0:
        lines.append(f"🛡️ Fiyat karantinası: <b>{quarantined_prices}</b> anormal fiyat engellendi")

    return "\n".join(lines)


def build_motos_message(status: str, duration: int, error_msg: str) -> str:
    imp = load_json(MOTO_IMPORT_SUMMARY)

    total_files = imp.get("totalBrandFiles", 0)
    synced_brands = imp.get("syncedBrands", 0)
    total_models = imp.get("totalModels", 0)
    total_trims = imp.get("totalTrims", 0)
    new_prices = imp.get("newPrices", 0)
    zero_brands = imp.get("zeroBrands") or []
    shielded = imp.get("shieldedBrands") or []
    q_prices = imp.get("quarantinedPrices") or []

    has_issues = (
        status != "ok"
        or bool(zero_brands)
        or bool(shielded)
        or bool(q_prices)
        or bool(error_msg)
    )

    if status == "error":
        icon = "🚨"
        headline = "FiyatVer Motosiklet Senkronu HATA"
    elif has_issues:
        icon = "⚠️"
        headline = "FiyatVer Motosiklet Senkronu (Kalkan Devrede)"
    else:
        icon = "✅"
        headline = "FiyatVer Motosiklet Senkronu"

    lines = [
        f"{icon} <b>{headline}</b> · <code>{tr_now_str()}</code>",
    ]
    if total_files:
        lines.append(
            f"🏍️ Marka: <b>{synced_brands}/{total_files}</b> · Model: <b>{total_models}</b> · Versiyon: <b>{total_trims}</b> · Yeni fiyat: <b>+{new_prices}</b>"
            + (f" · {duration} sn" if duration > 0 else "")
        )

    if error_msg:
        lines.append(f"🛑 Hata: <code>{html.escape(error_msg[:260])}</code>")

    if zero_brands:
        names = ", ".join(html.escape(str(b)) for b in zero_brands[:10])
        lines.append(f"\n<b>0 Kayıt Dönen Markalar (Korundu):</b> {names}")

    if shielded:
        lines.append(f"\n<b>Drop Kalkanı (Modeller Korundu):</b>")
        for s in shielded[:8]:
            lines.append(
                f"• <code>{html.escape(str(s.get('brand', '?')))}</code>: {s.get('previousModels')} → {s.get('incomingModels')} model (-%{s.get('dropPct')})"
            )

    if q_prices:
        lines.append(f"\n<b>Fiyat Karantinası ({len(q_prices)}):</b>")
        for qp in q_prices[:5]:
            lines.append(
                f"• <code>{html.escape(str(qp.get('brand')))} {html.escape(str(qp.get('model')))}</code>: "
                f"{fmt_tl(qp.get('prevPrice', 0))} → {fmt_tl(qp.get('incomingPrice', 0))} (%{qp.get('changePct')})"
            )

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
    parser.add_argument("--status", choices=["ok", "partial", "error"], default="ok")
    parser.add_argument("--duration", type=int, default=0)
    parser.add_argument("--error", default="")
    parser.add_argument("--title", default="")
    parser.add_argument("--body", default="")
    args = parser.parse_args()

    token, chat_id = resolve_telegram_creds()
    if not token or not chat_id:
        print("[telegram] TELEGRAM_BOT_TOKEN veya TELEGRAM_CHAT_ID tanımlı değil, atlandı.", file=sys.stderr)
        return 0

    if args.mode == "cars":
        msg = build_cars_message(args.status, args.duration, args.error)
    elif args.mode == "motos":
        msg = build_motos_message(args.status, args.duration, args.error)
    else:
        msg = f"ℹ️ <b>{html.escape(args.title or 'FiyatVer')}</b>\n{html.escape(args.body)}"

    ok = send_telegram(token, chat_id, msg)
    print(f"[telegram] mode={args.mode} status={args.status} sent={ok}")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
