#!/usr/bin/python3
"""Encrypted, deduplicated FiyatVer backup (PostgreSQL + media + configs) to local disk & Google Drive via restic."""
from __future__ import annotations

import datetime as dt
import fcntl
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

BACKUP_ROOT = Path("/opt/backups/fiyatver")
LOCAL_DIR = BACKUP_ROOT / "local"
CACHE_DIR = BACKUP_ROOT / "restic-cache"
LOCK_FILE = BACKUP_ROOT / ".backup.lock"
STATUS_FILE = BACKUP_ROOT / "latest.json"

PASS_FILE = Path("/etc/fiyatver-backup.pass")
RCLONE_CONF = Path("/root/.config/rclone/rclone.conf")
REPOSITORY = "rclone:gdrive:ServerBackups/fiyatver-restic"
HOST_TAG = "oracle-ardak"
LOCAL_KEEP = 7
MIN_FREE_BYTES = 5 * 1024**3
RETENTION = ["--keep-daily", "14", "--keep-weekly", "8", "--keep-monthly", "6"]

ENV_FILE = Path("/opt/fiyatver/.env")
MEDIA_DIR = Path("/opt/fiyatver/media")
BIN_DIR = Path("/opt/fiyatver/bin")
NOTIFY_SCRIPT = Path("/opt/fiyatver/bin/notify-telegram.py")


def parse_env(path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    if not path.is_file():
        return out
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        out[k.strip()] = v.strip().strip('"').strip("'")
    return out


def run(
    cmd: list[str],
    *,
    env: dict[str, str] | None = None,
    stdin=None,
    stdout=subprocess.PIPE,
    timeout: int = 1800,
) -> subprocess.CompletedProcess:
    return subprocess.run(
        cmd,
        env=env,
        stdin=stdin,
        stdout=stdout,
        stderr=subprocess.PIPE,
        timeout=timeout,
        check=True,
    )


def notify_backup_failure(err_text: str) -> None:
    if not NOTIFY_SCRIPT.is_file():
        return
    try:
        subprocess.run(
            [
                "/usr/bin/python3",
                str(NOTIFY_SCRIPT),
                "--mode",
                "custom",
                "--status",
                "error",
                "--title",
                "FiyatVer Yedekleme HATASI",
                "--body",
                f"Günlük şifreli yedekleme başarısız oldu:\n{err_text[:600]}",
            ],
            timeout=20,
            check=False,
        )
    except Exception:
        pass


def restic_env() -> dict[str, str]:
    env = os.environ.copy()
    env["PATH"] = "/usr/local/bin:/usr/bin:/bin"
    env["RESTIC_REPOSITORY"] = REPOSITORY
    env["RESTIC_PASSWORD_FILE"] = str(PASS_FILE)
    env["RESTIC_CACHE_DIR"] = str(CACHE_DIR)
    env["RCLONE_CONFIG"] = str(RCLONE_CONF)
    return env


def ensure_restic_repo(env: dict[str, str]) -> None:
    check = subprocess.run(
        ["/usr/local/bin/restic", "cat", "config"],
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        timeout=120,
    )
    if check.returncode != 0:
        print("[backup] Initializing new encrypted restic repository on Google Drive...", flush=True)
        run(["/usr/local/bin/restic", "init"], env=env, timeout=180)


def copy_if_exists(src: Path, dst_dir: Path, name: str | None = None) -> bool:
    if not src.exists():
        return False
    dst_dir.mkdir(parents=True, exist_ok=True)
    target = dst_dir / (name or src.name)
    if src.is_dir():
        shutil.copytree(src, target, symlinks=True, ignore=shutil.ignore_patterns("__pycache__", "*.pyc", "data"))
    else:
        shutil.copy2(src, target)
    return True


def main() -> None:
    os.umask(0o077)
    BACKUP_ROOT.mkdir(parents=True, exist_ok=True)
    os.chmod(BACKUP_ROOT, 0o700)
    LOCAL_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    lock_fd = open(LOCK_FILE, "w")
    try:
        fcntl.flock(lock_fd.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("[backup] Another fiyatver backup is already running; exiting.", flush=True)
        sys.exit(0)

    try:
        free = shutil.disk_usage(BACKUP_ROOT).free
        if free < MIN_FREE_BYTES:
            raise RuntimeError(f"Insufficient free disk space: {free / (1024**3):.2f} GiB < 5 GiB")

        if not PASS_FILE.is_file():
            raise RuntimeError(f"Missing restic password file: {PASS_FILE}")

        env_cfg = parse_env(ENV_FILE)
        db_user = env_cfg.get("POSTGRES_USER", "fiyatver")
        db_name = env_cfg.get("POSTGRES_DB", "fiyatver")
        now_utc = dt.datetime.now(dt.timezone.utc)
        stamp = now_utc.strftime("%Y%m%dT%H%M%SZ")
        is_weekly_maint = now_utc.weekday() == 6  # Sunday: prune + check + cache cleanup

        # 1. Online PostgreSQL custom-format dump
        dump_tmp = LOCAL_DIR / f".fiyatver-db-{stamp}.dump.tmp"
        dump_final = LOCAL_DIR / f"fiyatver-db-{stamp}.dump"
        print(f"[backup] Dumping PostgreSQL database '{db_name}'...", flush=True)
        try:
            with open(dump_tmp, "wb") as out_f:
                run(
                    [
                        "/usr/bin/podman", "exec", "fiyatver-postgres",
                        "pg_dump", "-U", db_user, "-Fc", "--compress=9",
                        "--no-owner", "--no-acl", db_name,
                    ],
                    stdout=out_f,
                    timeout=300,
                )
            os.chmod(dump_tmp, 0o600)

            dump_size = dump_tmp.stat().st_size
            if dump_size < 1024:
                raise RuntimeError(f"PostgreSQL dump suspiciously small: {dump_size} bytes")

            # 2. Stream dump directly to pg_restore --list (zero RAM buffering, prevents OOM/broken-pipe)
            with open(dump_tmp, "rb") as in_f:
                toc = run(
                    ["/usr/bin/podman", "exec", "-i", "fiyatver-postgres", "pg_restore", "--list"],
                    stdin=in_f,
                    timeout=120,
                ).stdout.decode("utf-8", errors="replace")
            table_count = sum(1 for line in toc.splitlines() if " TABLE DATA " in line)
            if table_count < 5:
                raise RuntimeError(f"Unexpected pg_restore TOC table count: {table_count}")

            os.replace(dump_tmp, dump_final)
            print(f"[backup] Verified DB dump: {dump_final.name} ({dump_size} bytes, {table_count} tables)", flush=True)
        finally:
            if dump_tmp.exists():
                dump_tmp.unlink()

        # Rotate local dumps
        old_dumps = sorted(LOCAL_DIR.glob("fiyatver-db-*.dump"))[:-LOCAL_KEEP]
        for old in old_dumps:
            old.unlink(missing_ok=True)

        # 3. Stage snapshot tree in a stable path for fast restic parent matching & deduplication
        stage = BACKUP_ROOT / "staging"
        if stage.exists():
            shutil.rmtree(stage)
        stage.mkdir(parents=True, exist_ok=True)
        os.chmod(stage, 0o700)
        try:
            # Hardlink DB dump when on same filesystem (fallback to copy2)
            stage_dump = stage / "fiyatver-db.dump"
            try:
                os.link(dump_final, stage_dump)
            except OSError:
                shutil.copy2(dump_final, stage_dump)

            # Configs, secrets & server-only scraper scripts (encrypted inside restic)
            cfg_dir = stage / "config"
            copy_if_exists(ENV_FILE, cfg_dir, "root.env")
            copy_if_exists(Path("/opt/fiyatver/web/.env"), cfg_dir, "web.env")
            copy_if_exists(Path("/opt/fiyatver/media-server/.env"), cfg_dir, "media-server.env")
            copy_if_exists(Path("/opt/fiyatver/media-server/server.py"), cfg_dir, "media-server.py")
            copy_if_exists(BIN_DIR, cfg_dir / "bin")
            copy_if_exists(Path("/opt/fiyatver/python_scrapers/catalog_fields.py"), cfg_dir / "scrapers")
            copy_if_exists(Path("/opt/fiyatver/python_scrapers/moto"), cfg_dir / "scrapers")
            for p in sorted(Path("/etc/nginx/conf.d").glob("fiyatver-*.conf")):
                copy_if_exists(p, cfg_dir / "nginx")
            for p in sorted(Path("/etc/systemd/system").glob("fiyatver-*")):
                if p.is_file():
                    copy_if_exists(p, cfg_dir / "systemd")

            renv = restic_env()
            ensure_restic_repo(renv)

            backup_paths = [str(stage)]
            if MEDIA_DIR.is_dir():
                backup_paths.append(str(MEDIA_DIR))

            print("[backup] Uploading encrypted restic snapshot to Google Drive...", flush=True)
            res = run(
                [
                    "/usr/local/bin/restic", "backup",
                    "--host", HOST_TAG,
                    "--tag", "fiyatver",
                    "--json",
                    *backup_paths,
                ],
                env=renv,
                timeout=1800,
            )
            snapshot_id = ""
            for line in res.stdout.decode("utf-8", errors="replace").splitlines():
                line = line.strip()
                if not line.startswith("{"):
                    continue
                try:
                    obj = json.loads(line)
                    if obj.get("message_type") == "summary":
                        snapshot_id = obj.get("snapshot_id", "")
                except json.JSONDecodeError:
                    pass

            print(f"[backup] Restic snapshot created: {snapshot_id}", flush=True)

            # Apply retention policy daily, heavy prune + check + cache cleanup weekly (Sundays)
            forget_cmd = [
                "/usr/local/bin/restic", "forget",
                "--host", HOST_TAG,
                "--tag", "fiyatver",
                *RETENTION,
            ]
            if is_weekly_maint:
                forget_cmd.append("--prune")
            run(forget_cmd, env=renv, timeout=900)

            if is_weekly_maint:
                print("[backup] Running weekly restic check & cache cleanup...", flush=True)
                run(["/usr/local/bin/restic", "check"], env=renv, timeout=600)
                run(["/usr/local/bin/restic", "cache", "--cleanup"], env=renv, timeout=180)
        finally:
            if stage.exists():
                shutil.rmtree(stage, ignore_errors=True)

        manifest = {
            "snapshot_utc": stamp,
            "completed_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
            "status": "ok",
            "local_db_dump": str(dump_final),
            "db_dump_bytes": dump_final.stat().st_size,
            "db_tables_verified": table_count,
            "restic_repository": REPOSITORY,
            "restic_snapshot_id": snapshot_id,
            "weekly_prune_and_check": is_weekly_maint,
            "local_retention_count": LOCAL_KEEP,
        }
        tmp_status = STATUS_FILE.with_suffix(".json.tmp")
        tmp_status.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        os.chmod(tmp_status, 0o600)
        os.replace(tmp_status, STATUS_FILE)
        print(f"[backup] Completed cleanly: {STATUS_FILE}", flush=True)
    except Exception as exc:
        err_detail = str(exc)
        if isinstance(exc, subprocess.CalledProcessError) and exc.stderr:
            err_detail += "\n" + exc.stderr.decode("utf-8", errors="replace")[-400:]
        print(f"[backup] FAILED: {err_detail}", file=sys.stderr, flush=True)
        notify_backup_failure(err_detail)
        raise
    finally:
        fcntl.flock(lock_fd.fileno(), fcntl.LOCK_UN)
        lock_fd.close()


if __name__ == "__main__":
    main()
