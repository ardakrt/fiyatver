#!/usr/bin/env bash
set -euo pipefail

WEB_DIR="/opt/fiyatver/web"
ROLLBACK_DIR="${WEB_DIR}/.next.rollback"

echo "=== [FiyatVer] Preparing permissions & SELinux contexts ==="
chown -R fiyatver:fiyatver "${WEB_DIR}/src" "${WEB_DIR}/prisma" "${WEB_DIR}/public" "${WEB_DIR}/scripts" 2>/dev/null || true
chmod -R go-w "${WEB_DIR}/src" "${WEB_DIR}/prisma" "${WEB_DIR}/public" "${WEB_DIR}/scripts" 2>/dev/null || true
restorecon -RF "${WEB_DIR}" 2>/dev/null || true

rm -rf "${ROLLBACK_DIR}"
if [ -d "${WEB_DIR}/.next" ]; then
  cp -a "${WEB_DIR}/.next" "${ROLLBACK_DIR}"
fi

restore_on_error() {
  echo "=== [FiyatVer] Build/deploy failed — restoring previous .next bundle ===" >&2
  if [ -d "${ROLLBACK_DIR}" ]; then
    rm -rf "${WEB_DIR}/.next"
    mv "${ROLLBACK_DIR}" "${WEB_DIR}/.next"
    chown -R fiyatver:fiyatver "${WEB_DIR}/.next"
    systemctl restart fiyatver-web.service || true
  fi
}
trap restore_on_error ERR

echo "=== [FiyatVer] Generating Prisma client & building Next.js production app on Oracle ==="
runuser -u fiyatver -- bash -lc '
  set -euo pipefail
  cd /opt/fiyatver/web
  npx prisma generate >/dev/null
  NODE_ENV=production npm run build
  # Pre-compress static JS/CSS/SVG assets at gzip -9 for zero-CPU Nginx gzip_static
  find .next/static -type f \( -name "*.js" -o -name "*.css" -o -name "*.svg" \) -size +512c -exec gzip -9 -k -f {} +
'

echo "=== [FiyatVer] Clearing Nginx HTML microcache & restarting fiyatver-web.service ==="
rm -rf /var/cache/nginx/fiyatver_html/* 2>/dev/null || true
systemctl restart fiyatver-web.service

READY=0
for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:3001/robots.txt >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 0.5
done
test "${READY}" = "1"

HTTP_CODE=$(curl -sS -o /dev/null -w "%{http_code}" https://fiyatver.ardakaratas.com.tr/)
echo "=== [FiyatVer] Live check https://fiyatver.ardakaratas.com.tr/ -> HTTP ${HTTP_CODE} ==="
test "${HTTP_CODE}" = "200"

trap - ERR
rm -rf "${ROLLBACK_DIR}"
echo "=== [FiyatVer] Deploy completed cleanly ==="
