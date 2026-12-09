"""Run brand price scrapers in parallel and record a machine-readable status.

Usage:
    python run_all.py                                     # every *_scraper.py
    python run_all.py --fresh-dir /tmp/fiyatver-sync-xxx  # copy fresh JSON outputs
    python run_all.py volvo_scraper.py                    # only the given scraper(s)

Exit codes:
    0 -> all selected scrapers succeeded
    2 -> partial failure (some succeeded, some failed)
    1 -> fatal failure (0 scripts matched or 0 succeeded)

Status is written to `_status/run_status.json`, `_status/history.json`, and
`_status/last_run_summary.json`.
"""

import argparse
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

SCRAPER_DIR = Path(__file__).resolve().parent
DATA_DIR = SCRAPER_DIR / "data"
STATUS_DIR = SCRAPER_DIR / "_status"
EXCLUDED_PREFIXES = ("image_scraper", "studio_image")
SAFE_NAME = re.compile(r"^[a-z0-9_]+_scraper\.py$")
SCRAPER_TIMEOUT_SECONDS = 240
HISTORY_LIMIT = 40
PARTIAL_FAILURE_EXIT = 2
MAX_RETRY_COUNT = 6

# Headless Chromium scrapers stay capped at <= 2 concurrent instances so RAM stays flat
# while the 39 pure-HTTP scrapers fly at 8 concurrent workers.
BROWSER_SCRAPERS = {"fiat_scraper.py", "land_rover_scraper.py", "volvo_scraper.py"}
BROWSER_SEM = threading.Semaphore(2)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def file_fingerprint(path: Path) -> tuple[int, int, int] | None:
    try:
        st = path.stat()
        return (st.st_ino, st.st_mtime_ns, st.st_size)
    except OSError:
        return None


def validate_data_json(path: Path) -> tuple[bool, int, str]:
    try:
        rows = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        return False, 0, f"Geçersiz JSON çıktısı ({exc})"
    if not isinstance(rows, list) or not rows or not all(isinstance(r, dict) for r in rows):
        return False, 0, "Fiyat dosyası boş veya geçersiz (0 kayıt)"
    return True, len(rows), ""


def _exec_with_group_kill(cmd: list[str], cwd: Path, timeout: int) -> tuple[int, str, str]:
    """Run subprocess in its own process group and SIGKILL the whole tree on timeout."""
    popen_kwargs: dict = {
        "cwd": str(cwd),
        "stdout": subprocess.PIPE,
        "stderr": subprocess.PIPE,
        "text": True,
        "encoding": "utf-8",
        "errors": "replace",
    }
    if os.name == "posix":
        popen_kwargs["start_new_session"] = True

    proc = subprocess.Popen(cmd, **popen_kwargs)
    try:
        stdout, stderr = proc.communicate(timeout=timeout)
        return proc.returncode, stdout or "", stderr or ""
    except subprocess.TimeoutExpired:
        try:
            if os.name == "posix":
                os.killpg(proc.pid, signal.SIGKILL)
            else:
                proc.kill()
        except OSError:
            pass
        try:
            proc.communicate(timeout=5)
        except Exception:  # noqa: BLE001
            pass
        raise


def run_script(script_path: Path) -> dict:
    name = script_path.name
    brand = script_path.stem.removesuffix("_scraper")
    output_path = DATA_DIR / f"{brand}_data.json"
    is_browser = name in BROWSER_SCRAPERS
    result = {"ok": False, "error": "", "rowCount": 0, "durationSec": 0.0, "finishedAt": ""}

    if is_browser:
        BROWSER_SEM.acquire()
    try:
        before_fp = file_fingerprint(output_path)
        print(f">> Başlatılıyor: {name}", flush=True)
        started = time.monotonic()
        try:
            returncode, stdout, stderr = _exec_with_group_kill(
                [sys.executable, str(script_path)],
                cwd=SCRAPER_DIR,
                timeout=SCRAPER_TIMEOUT_SECONDS,
            )
            if returncode == 0:
                after_fp = file_fingerprint(output_path)
                if after_fp is None or after_fp == before_fp:
                    result["error"] = "Bu çalışmada yeni fiyat dosyası üretilmedi"
                    print(f"[HATA] {name}: {result['error']}", flush=True)
                else:
                    valid, row_count, validation_err = validate_data_json(output_path)
                    if not valid:
                        result["error"] = validation_err
                        print(f"[HATA] {name}: {result['error']}", flush=True)
                    else:
                        result["ok"] = True
                        result["rowCount"] = row_count
                        print(f"[BAŞARILI] {name} ({row_count} kayıt)", flush=True)
            else:
                err_lines = [l.strip() for l in (stderr or stdout or "").splitlines() if l.strip()]
                result["error"] = (err_lines[-1] if err_lines else f"exit code {returncode}")[:400]
                print(f"[HATA] {name} (kod={returncode}): {result['error']}", flush=True)
        except subprocess.TimeoutExpired:
            result["error"] = f"zaman aşımı ({SCRAPER_TIMEOUT_SECONDS} sn)"
            print(f"[HATA] {name}: {result['error']}", flush=True)
        except Exception as exc:  # noqa: BLE001
            result["error"] = str(exc)[:400]
            print(f"[HATA] {name}: {exc}", flush=True)
        result["durationSec"] = round(time.monotonic() - started, 1)
        result["finishedAt"] = now_iso()
        return result
    finally:
        if is_browser:
            BROWSER_SEM.release()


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


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="FiyatVer brand scraper runner")
    parser.add_argument(
        "--fresh-dir",
        dest="fresh_dir",
        default=None,
        help="Optional directory where freshly written brand JSON files will be copied",
    )
    parser.add_argument(
        "scrapers",
        nargs="*",
        help="Optional list of specific *_scraper.py filenames to execute",
    )
    return parser.parse_args(argv)


def copy_fresh_outputs(
    fresh_dir: Path,
    before_mtimes: dict[str, int],
    succeeded_scripts: set[str],
) -> list[str]:
    fresh_dir.mkdir(parents=True, exist_ok=True)
    copied: list[str] = []
    if not DATA_DIR.is_dir():
        return copied

    succeeded_prefixes = {
        s.replace("_scraper.py", "") for s in succeeded_scripts
    }

    for json_path in sorted(DATA_DIR.glob("*.json")):
        try:
            st = json_path.stat()
        except OSError:
            continue
        prev_mtime = before_mtimes.get(json_path.name, -1)
        is_updated = st.st_mtime_ns > prev_mtime
        stem = json_path.stem
        brand_prefix = stem[:-5] if stem.endswith("_data") else stem
        if is_updated and brand_prefix in succeeded_prefixes:
            valid, _, _ = validate_data_json(json_path)
            if valid:
                shutil.copy2(json_path, fresh_dir / json_path.name)
                copied.append(json_path.name)

    return copied


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    cli = parse_args(sys.argv[1:])
    scripts = select_scripts(cli.scrapers)
    print(f"Toplam {len(scripts)} scraper bulundu.", flush=True)
    if not scripts:
        sys.exit(1)

    before_mtimes: dict[str, int] = {}
    if DATA_DIR.is_dir():
        for p in DATA_DIR.glob("*.json"):
            try:
                before_mtimes[p.name] = p.stat().st_mtime_ns
            except OSError:
                pass

    # Launch slowest / browser scrapers first so they finish inside the parallel envelope
    priority_first = sorted(
        scripts,
        key=lambda p: (0 if p.name in BROWSER_SCRAPERS or p.name in {"audi_scraper.py", "mercedes_benz_scraper.py"} else 1, p.name),
    )

    run_started = now_iso()
    run_t0 = time.monotonic()
    results: dict[str, dict] = {}

    with ThreadPoolExecutor(max_workers=8) as executor:
        futures = {executor.submit(run_script, s): s.name for s in priority_first}
        for fut in as_completed(futures):
            results[futures[fut]] = fut.result()

    # Transient failures get one sequential retry, capped to avoid cascading wall-time spikes
    retry_names = [n for n, r in results.items() if not r["ok"]]
    if retry_names:
        to_retry = retry_names[:MAX_RETRY_COUNT]
        if len(retry_names) > MAX_RETRY_COUNT:
            print(
                f"{len(retry_names)} scraper başarısız oldu; yalnızca ilk {MAX_RETRY_COUNT} tanesi tekrar deneniyor...",
                flush=True,
            )
        else:
            print(f"{len(to_retry)} scraper tekrar deneniyor (sıralı)...", flush=True)
        for name in to_retry:
            retried = run_script(SCRAPER_DIR / name)
            retried["retried"] = True
            results[name] = retried

    succeeded_names = {n for n, r in results.items() if r["ok"]}
    succeeded = len(succeeded_names)
    failed = sorted([(n, r["error"]) for n, r in results.items() if not r["ok"]])

    fresh_copied: list[str] = []
    if cli.fresh_dir:
        fresh_copied = copy_fresh_outputs(Path(cli.fresh_dir), before_mtimes, succeeded_names)
        print(f"Taze JSON çıktısı kopyalandı: {len(fresh_copied)} dosya -> {cli.fresh_dir}", flush=True)

    run_finished = now_iso()
    duration_sec = round(time.monotonic() - run_t0, 1)

    # Persist status for the admin panel & Telegram notifier (never fatal)
    try:
        status = load_json(STATUS_DIR / "run_status.json", {"scrapers": {}})
        scrapers = status.get("scrapers", {})
        for name, r in results.items():
            prev = scrapers.get(name, {})
            entry = {**r}
            entry["lastSuccessAt"] = r["finishedAt"] if r["ok"] else prev.get("lastSuccessAt")
            scrapers[name] = entry
        status["scrapers"] = scrapers
        status["updatedAt"] = run_finished
        write_json(STATUS_DIR / "run_status.json", status)

        summary = {
            "startedAt": run_started,
            "finishedAt": run_finished,
            "durationSec": duration_sec,
            "source": os.environ.get("FIYATVER_SYNC_SOURCE", "manual"),
            "scope": "all" if not cli.scrapers else ",".join(sorted(results)),
            "total": len(scripts),
            "succeeded": succeeded,
            "freshFiles": len(fresh_copied),
            "failed": [{"name": n, "error": e} for n, e in failed],
        }
        write_json(STATUS_DIR / "last_run_summary.json", summary)

        history = load_json(STATUS_DIR / "history.json", [])
        if not isinstance(history, list):
            history = []
        history.insert(0, summary)
        write_json(STATUS_DIR / "history.json", history[:HISTORY_LIMIT])
    except Exception as exc:  # noqa: BLE001
        print(f"[UYARI] Durum dosyası yazılamadı: {exc}", flush=True)

    print(
        f"Tüm scraper işlemleri tamamlandı. Başarılı: {succeeded}/{len(scripts)}, Hatalı: {len(failed)} ({duration_sec} sn)",
        flush=True,
    )
    for name, err in failed:
        print(f"  - {name}: {err}", flush=True)
    if succeeded == 0:
        sys.exit(1)
    if failed:
        sys.exit(PARTIAL_FAILURE_EXIT)
