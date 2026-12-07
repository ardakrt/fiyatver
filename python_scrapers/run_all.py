import sys
import subprocess
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

SCRAPER_DIR = Path(__file__).resolve().parent
EXCLUDED_PREFIXES = ("image_scraper", "studio_image")
SCRAPER_TIMEOUT_SECONDS = 240


def run_script(script_path: Path) -> tuple[str, bool, str]:
    name = script_path.name
    print(f">> Başlatılıyor: {name}", flush=True)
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
            return name, True, ""
        err_lines = [l.strip() for l in (proc.stderr or proc.stdout or "").splitlines() if l.strip()]
        err_msg = err_lines[-1] if err_lines else f"exit code {proc.returncode}"
        print(f"[HATA] {name} (kod={proc.returncode}): {err_msg}", flush=True)
        return name, False, err_msg
    except subprocess.TimeoutExpired:
        print(f"[HATA] {name}: zaman aşımı ({SCRAPER_TIMEOUT_SECONDS}s)", flush=True)
        return name, False, "timeout"
    except Exception as exc:
        print(f"[HATA] {name}: {exc}", flush=True)
        return name, False, str(exc)


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    scripts = sorted(
        p for p in SCRAPER_DIR.glob("*_scraper.py")
        if not any(p.name.startswith(prefix) for prefix in EXCLUDED_PREFIXES)
    )
    print(f"Toplam {len(scripts)} scraper bulundu.", flush=True)

    succeeded = 0
    failed = []

    with ThreadPoolExecutor(max_workers=5) as executor:
        futures = [executor.submit(run_script, s) for s in scripts]
        for fut in as_completed(futures):
            name, ok, err = fut.result()
            if ok:
                succeeded += 1
            else:
                failed.append((name, err))

    # Transient failures (timeouts under parallel browser load) get one sequential retry
    if failed:
        print(f"{len(failed)} scraper tekrar deneniyor (sıralı)...", flush=True)
        retry_names = [name for name, _ in failed]
        failed = []
        for name in retry_names:
            _, ok, err = run_script(SCRAPER_DIR / name)
            if ok:
                succeeded += 1
            else:
                failed.append((name, err))

    print(
        f"Tüm scraper işlemleri tamamlandı. Başarılı: {succeeded}/{len(scripts)}, Hatalı: {len(failed)}",
        flush=True,
    )
    if failed:
        for name, err in failed:
            print(f"  - {name}: {err}", flush=True)
    if succeeded == 0 and len(scripts) > 0:
        sys.exit(1)
