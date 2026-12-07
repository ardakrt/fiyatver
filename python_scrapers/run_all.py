"""Run brand price scrapers in parallel and record a machine-readable status.

Usage:
    python run_all.py                     # every *_scraper.py
    python run_all.py volvo_scraper.py    # only the given scraper(s)

Status is written to `_status/run_status.json` (latest result per scraper, merged
across runs) and `_status/history.json` (last 40 runs). The admin panel reads both.
`FIYATVER_SYNC_SOURCE` (timer | panel | manual) labels where a run came from.
"""

import json
import os
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

SCRAPER_DIR = Path(__file__).resolve().parent
STATUS_DIR = SCRAPER_DIR / "_status"
EXCLUDED_PREFIXES = ("image_scraper", "studio_image")
SAFE_NAME = re.compile(r"^[a-z0-9_]+_scraper\.py$")
SCRAPER_TIMEOUT_SECONDS = 240
HISTORY_LIMIT = 40


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def run_script(script_path: Path) -> dict:
    name = script_path.name
    print(f">> Başlatılıyor: {name}", flush=True)
    started = time.monotonic()
    result = {"ok": False, "error": "", "durationSec": 0.0, "finishedAt": ""}
    try:
        proc = subprocess.run(
            [sys.executable, str(script_path)],
            cwd=str(SCRAPER_DIR),
            timeout=SCRAPER_TIMEOUT_SECONDS,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        if proc.returncode == 0:
            print(f"[BAŞARILI] {name}", flush=True)
            result["ok"] = True
        else:
            err_lines = [l.strip() for l in (proc.stderr or proc.stdout or "").splitlines() if l.strip()]
            result["error"] = (err_lines[-1] if err_lines else f"exit code {proc.returncode}")[:400]
            print(f"[HATA] {name} (kod={proc.returncode}): {result['error']}", flush=True)
    except subprocess.TimeoutExpired:
        result["error"] = f"zaman aşımı ({SCRAPER_TIMEOUT_SECONDS} sn)"
        print(f"[HATA] {name}: {result['error']}", flush=True)
    except Exception as exc:  # noqa: BLE001
        result["error"] = str(exc)[:400]
        print(f"[HATA] {name}: {exc}", flush=True)
    result["durationSec"] = round(time.monotonic() - started, 1)
    result["finishedAt"] = now_iso()
    return result


def load_json(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        return default


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, path)


def select_scripts(args: list[str]) -> list[Path]:
    all_scripts = sorted(
        p for p in SCRAPER_DIR.glob("*_scraper.py")
        if not any(p.name.startswith(prefix) for prefix in EXCLUDED_PREFIXES)
    )
    if not args:
        return all_scripts
    wanted = {a for a in args if SAFE_NAME.match(a)}
    return [p for p in all_scripts if p.name in wanted]


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    scripts = select_scripts(sys.argv[1:])
    print(f"Toplam {len(scripts)} scraper bulundu.", flush=True)
    if not scripts:
        sys.exit(1)

    run_started = now_iso()
    results: dict[str, dict] = {}

    with ThreadPoolExecutor(max_workers=5) as executor:
        futures = {executor.submit(run_script, s): s.name for s in scripts}
        for fut in as_completed(futures):
            results[futures[fut]] = fut.result()

    # Transient failures (timeouts under parallel browser load) get one sequential retry
    retry_names = [n for n, r in results.items() if not r["ok"]]
    if retry_names:
        print(f"{len(retry_names)} scraper tekrar deneniyor (sıralı)...", flush=True)
        for name in retry_names:
            retried = run_script(SCRAPER_DIR / name)
            retried["retried"] = True
            results[name] = retried

    succeeded = sum(1 for r in results.values() if r["ok"])
    failed = [(n, r["error"]) for n, r in results.items() if not r["ok"]]

    # Persist status for the admin panel (never fatal)
    try:
        status = load_json(STATUS_DIR / "run_status.json", {"scrapers": {}})
        scrapers = status.get("scrapers", {})
        for name, r in results.items():
            prev = scrapers.get(name, {})
            entry = {**r}
            entry["lastSuccessAt"] = r["finishedAt"] if r["ok"] else prev.get("lastSuccessAt")
            scrapers[name] = entry
        status["scrapers"] = scrapers
        status["updatedAt"] = now_iso()
        write_json(STATUS_DIR / "run_status.json", status)

        history = load_json(STATUS_DIR / "history.json", [])
        if not isinstance(history, list):
            history = []
        history.insert(0, {
            "startedAt": run_started,
            "finishedAt": now_iso(),
            "source": os.environ.get("FIYATVER_SYNC_SOURCE", "manual"),
            "scope": "all" if not sys.argv[1:] else ",".join(sorted(results)),
            "total": len(scripts),
            "succeeded": succeeded,
            "failed": [{"name": n, "error": e} for n, e in failed],
        })
        write_json(STATUS_DIR / "history.json", history[:HISTORY_LIMIT])
    except Exception as exc:  # noqa: BLE001
        print(f"[UYARI] Durum dosyası yazılamadı: {exc}", flush=True)

    print(
        f"Tüm scraper işlemleri tamamlandı. Başarılı: {succeeded}/{len(scripts)}, Hatalı: {len(failed)}",
        flush=True,
    )
    for name, err in failed:
        print(f"  - {name}: {err}", flush=True)
    if succeeded == 0:
        sys.exit(1)
