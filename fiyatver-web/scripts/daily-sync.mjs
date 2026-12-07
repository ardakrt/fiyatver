#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, '..');
const pythonDir = path.resolve(webDir, '../python_scrapers');
const PARTIAL_FAILURE = 2;

function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return {};
  const parsed = {};
  for (const rawLine of fs.readFileSync(envPath, 'utf-8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const idx = line.indexOf('=');
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    parsed[key] = val;
  }
  return parsed;
}

function runCommand(cmd, args, cwd, env) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd,
      env,
      stdio: 'inherit',
      windowsHide: true,
    });
    child.on('error', (err) => {
      console.error(`[daily-sync] Spawn error (${cmd}):`, err.message);
      resolve(-1);
    });
    child.on('close', (code) => resolve(code ?? -1));
  });
}

async function main() {
  const startedAt = Date.now();
  const fileEnv = loadDotEnv(path.join(webDir, '.env'));
  const mergedEnv = { ...fileEnv, ...process.env };

  console.log(`\n=== [FiyatVer Daily Sync] Başlangıç: ${new Date().toISOString()} ===`);

  const venvPython =
    process.platform === 'win32'
      ? path.join(pythonDir, '.venv', 'Scripts', 'python.exe')
      : path.join(pythonDir, '.venv', 'bin', 'python');
  const pythonCmd = fs.existsSync(venvPython)
    ? venvPython
    : process.platform === 'win32'
      ? 'python'
      : 'python3';

  // Isolated minimal environment for untrusted external web scraping
  const minimalScraperEnv = {
    NODE_ENV: mergedEnv.NODE_ENV || 'production',
    PATH: process.env.PATH,
    SYSTEMROOT: process.env.SYSTEMROOT,
    COMSPEC: process.env.COMSPEC,
    TEMP: process.env.TEMP,
    TMP: process.env.TMP,
    HOME: process.env.HOME,
    USERPROFILE: process.env.USERPROFILE,
    LOCALAPPDATA: process.env.LOCALAPPDATA,
    APPDATA: process.env.APPDATA,
    LANG: process.env.LANG || 'C.UTF-8',
    PLAYWRIGHT_BROWSERS_PATH: mergedEnv.PLAYWRIGHT_BROWSERS_PATH,
    FIYATVER_SYNC_SOURCE: mergedEnv.FIYATVER_SYNC_SOURCE || 'timer',
    PYTHONIOENCODING: 'utf-8',
    PYTHONUTF8: '1',
  };

  const freshDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fiyatver-sync-'));
  let scrapeExit;
  let importExit;
  try {
    console.log('1/3 Python 42-marka tarama havuzu başlatılıyor...');
    scrapeExit = await runCommand(
      pythonCmd, ['-u', 'run_all.py', '--fresh-dir', freshDir], pythonDir, minimalScraperEnv
    );
    if (scrapeExit !== 0 && scrapeExit !== PARTIAL_FAILURE) {
      throw new Error(`Python tarama süreci hata kodu (${scrapeExit}) ile sonlandı.`);
    }

    console.log('2/3 PostgreSQL tarihsel içe aktarım ve alarm kontrolü çalıştırılıyor...');
    const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
    importExit = await runCommand(
      npxCmd,
      ['tsx', 'scripts/import-all.ts', '--reconcile-stale', '--fresh-dir', freshDir],
      webDir,
      mergedEnv
    );
    if (importExit !== 0 && importExit !== PARTIAL_FAILURE) {
      throw new Error(`Veritabanı aktarımı hata kodu (${importExit}) ile sonlandı.`);
    }
  } finally {
    fs.rmSync(freshDir, { recursive: true, force: true });
  }

  const cronSecret = (mergedEnv.CRON_SECRET || '').trim();
  const appBase = (
    mergedEnv.INTERNAL_APP_URL ||
    mergedEnv.NEXT_PUBLIC_SITE_URL ||
    'http://127.0.0.1:3001'
  ).replace(/\/+$/, '');

  if (cronSecret.length >= 16) {
    console.log('3/3 Next.js ISR ve veri önbellekleri temizleniyor...');
    try {
      const res = await fetch(`${appBase}/api/internal/revalidate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${cronSecret}` },
        signal: AbortSignal.timeout(10_000),
      });
      console.log(`[daily-sync] Önbellek yenileme durumu: HTTP ${res.status}`);
    } catch (err) {
      console.warn(
        '[daily-sync] Web sunucusuna ulaşılamadı, önbellek TTL süresi sonunda yenilenecek:',
        err instanceof Error ? err.message : String(err)
      );
    }
  } else {
    console.log('3/3 CRON_SECRET tanımlı olmadığı için uzaktan önbellek temizleme atlandı.');
  }

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  if (scrapeExit === PARTIAL_FAILURE || importExit === PARTIAL_FAILURE) {
    console.error(`=== [FiyatVer Daily Sync] KISMİ HATA: Bazı markalar güncellenemedi (${elapsedSec}s) ===\n`);
    process.exitCode = PARTIAL_FAILURE;
  } else {
    console.log(`=== [FiyatVer Daily Sync] Tamamlandı (${elapsedSec}s) ===\n`);
  }
}

main().catch((err) => {
  console.error('[daily-sync] Beklenmeyen hata:', err);
  process.exit(1);
});
