#!/usr/bin/env bash
set -euo pipefail

# Prevent overlapping motorcycle sync runs
exec 9>/run/fiyatver-moto-sync.lock
if ! flock -n 9; then
  echo "[sync-motos] Başka bir motosiklet senkronizasyonu zaten çalışıyor; çıkılıyor."
  exit 0
fi

START_TS=$(date +%s)

on_error() {
  local exit_code=$?
  local elapsed=$(( $(date +%s) - START_TS ))
  if [ -x /opt/fiyatver/bin/notify-telegram.py ]; then
    /usr/bin/python3 /opt/fiyatver/bin/notify-telegram.py \
      --mode motos \
      --status error \
      --duration "${elapsed}" \
      --error "sync-motos.sh hata kodu ${exit_code} ile sonlandı" || true
  fi
  exit "${exit_code}"
}
trap on_error ERR

echo "=== [FiyatVer] Scraping 21 official Turkish motorcycle brands ==="
SCRAPE_EXIT=0
runuser -u fiyatver -- env PLAYWRIGHT_BROWSERS_PATH=/opt/fiyatver/browsers \
  /opt/fiyatver/python_scrapers/.venv/bin/python /opt/fiyatver/python_scrapers/moto/scrape_all_motos.py || SCRAPE_EXIT=$?
if [ "${SCRAPE_EXIT}" -ne 0 ] && [ "${SCRAPE_EXIT}" -ne 2 ]; then
  echo "[sync-motos] Kritik scraper hatası (kod=${SCRAPE_EXIT})" >&2
  exit "${SCRAPE_EXIT}"
fi

restorecon -RF /opt/fiyatver/media/motosiklet 2>/dev/null || true

echo "=== [FiyatVer] Importing motorcycle prices to PostgreSQL ==="
runuser -u fiyatver -- bash -lc 'cd /opt/fiyatver/web && npx tsx scripts/import-motos.ts'

echo "=== [FiyatVer] Revalidating Next.js ISR cache & Nginx microcache ==="
rm -rf /var/cache/nginx/fiyatver_html/* 2>/dev/null || true
SECRET=$(grep -E '^CRON_SECRET=' /opt/fiyatver/web/.env | head -n1 | cut -d= -f2- | tr -d '"' | tr -d "'" || true)
if [ -n "$SECRET" ]; then
  curl -sf -X POST "http://127.0.0.1:3001/api/internal/revalidate" \
    -H "Authorization: Bearer $SECRET" \
    -H "Content-Type: application/json" || true
fi
echo ""

ELAPSED=$(( $(date +%s) - START_TS ))
NOTIFY_STATUS="ok"
if [ "${SCRAPE_EXIT}" -eq 2 ]; then
  NOTIFY_STATUS="warn"
fi
if [ -x /opt/fiyatver/bin/notify-telegram.py ]; then
  /usr/bin/python3 /opt/fiyatver/bin/notify-telegram.py \
    --mode motos \
    --status "${NOTIFY_STATUS}" \
    --duration "${ELAPSED}" || true
fi

echo "=== [FiyatVer] Motorcycle sync finished (${ELAPSED}s, scrape_exit=${SCRAPE_EXIT}) ==="
exit "${SCRAPE_EXIT}"
