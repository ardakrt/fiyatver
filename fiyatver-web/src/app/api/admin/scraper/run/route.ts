import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { requireAdminUser } from '@/lib/admin-guard';
import { ensureSameOrigin } from '@/lib/request-origin';
import { finishScraperJob, startScraperJob, stopActiveScraperJob } from '@/lib/scraper-process';

const EXCLUDED_SCRAPER_PREFIXES = ['image_scraper', 'studio_image'];
const SAFE_SCRIPT_PATTERN = /^[a-z0-9_]+_scraper\.py$/;
const PARTIAL_FAILURE_EXIT = 2;

function formatScraperLabel(filename: string): string {
  const base = filename.replace(/_scraper\.py$/, '');
  return base
    .split('_')
    .map((part) => (part.length <= 3 && /^(?:bmw|byd|kgm|mg|swm|ds)$/i.test(part) ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(' ');
}

function listAvailableScraperScripts(pythonDir: string): Array<{ file: string; label: string }> {
  try {
    const entries = fs.readdirSync(pythonDir);
    return entries
      .filter(
        (name) =>
          SAFE_SCRIPT_PATTERN.test(name) &&
          !EXCLUDED_SCRAPER_PREFIXES.some((prefix) => name.startsWith(prefix))
      )
      .sort((a, b) => a.localeCompare(b))
      .map((file) => ({ file, label: formatScraperLabel(file) }));
  } catch {
    return [];
  }
}

export async function GET() {
  const adminCheck = await requireAdminUser();
  if (!adminCheck.ok) {
    return adminCheck.response;
  }

  const pythonDir = path.join(process.cwd(), '../python_scrapers');
  const scripts = listAvailableScraperScripts(pythonDir);
  return NextResponse.json(
    { scripts, count: scripts.length },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

interface RunRequestBody {
  mode?: 'all' | 'single' | 'import_only';
  script?: string;
}

export async function POST(request: NextRequest) {
  const csrfResponse = ensureSameOrigin(request);
  if (csrfResponse) {
    return csrfResponse;
  }

  const adminCheck = await requireAdminUser();
  if (!adminCheck.ok) {
    return adminCheck.response;
  }

  let body: RunRequestBody = {};
  try {
    const text = await request.text();
    if (text.trim()) {
      body = JSON.parse(text) as RunRequestBody;
    }
  } catch {
    return NextResponse.json({ error: 'Geçersiz istek gövdesi.' }, { status: 400 });
  }

  const mode =
    body.mode === 'single' || body.mode === 'import_only' ? body.mode : 'all';
  const pythonDir = path.join(process.cwd(), '../python_scrapers');

  let singleScriptFile: string | null = null;
  if (mode === 'single') {
    const candidate = (body.script ?? '').trim();
    if (
      !SAFE_SCRIPT_PATTERN.test(candidate) ||
      path.basename(candidate) !== candidate ||
      EXCLUDED_SCRAPER_PREFIXES.some((p) => candidate.startsWith(p))
    ) {
      return NextResponse.json({ error: 'Geçersiz tarayıcı dosyası seçildi.' }, { status: 400 });
    }
    const resolvedPath = path.join(pythonDir, candidate);
    if (!fs.existsSync(resolvedPath)) {
      return NextResponse.json({ error: 'Seçilen tarayıcı dosyası bulunamadı.' }, { status: 404 });
    }
    singleScriptFile = candidate;
  }

  const job = startScraperJob();
  if (!job) {
    return NextResponse.json(
      { error: 'Zaten çalışan bir tarama veya aktarım işlemi var.' },
      { status: 409 }
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const emit = (event: string, data: string) => {
        if (closed) return;
        const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        try {
          controller.enqueue(encoder.encode(payload));
        } catch {
          closed = true;
        }
      };

      const closeStream = () => {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // ignore
          }
        }
      };

      const onAbort = () => {
        void stopActiveScraperJob();
        closeStream();
      };
      request.signal.addEventListener('abort', onAbort, { once: true });

      try {
        if (mode !== 'import_only') {
          const venvPython =
            process.platform === 'win32'
              ? path.join(pythonDir, '.venv', 'Scripts', 'python.exe')
              : path.join(pythonDir, '.venv', 'bin', 'python');
          const pythonCmd = fs.existsSync(venvPython)
            ? venvPython
            : process.platform === 'win32'
              ? 'python'
              : 'python3';

          const minimalScraperEnv: NodeJS.ProcessEnv = {
            NODE_ENV: process.env.NODE_ENV,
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
            PYTHONIOENCODING: 'utf-8',
            PYTHONUTF8: '1',
            PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH,
            FIYATVER_SYNC_SOURCE: 'panel',
          };

          // Always go through run_all.py so the run is recorded in _status/ for the admin panel
          const pythonArgs =
            mode === 'single' && singleScriptFile ? ['-u', 'run_all.py', singleScriptFile] : ['-u', 'run_all.py'];
          if (mode === 'single' && singleScriptFile) {
            emit('total', '1');
            emit('log', `Tek marka taraması başlatılıyor: ${singleScriptFile}`);
          } else {
            emit('log', 'Tüm marka tarayıcıları başlatılıyor (run_all.py)...');
          }

          const pythonProcess = spawn(pythonCmd, pythonArgs, {
            cwd: pythonDir,
            detached: process.platform !== 'win32',
            windowsHide: true,
            env: minimalScraperEnv,
          });
          job.pythonProcess = pythonProcess;

          pythonProcess.stdout.on('data', (data: Buffer) => {
            const lines = data
              .toString('utf-8')
              .split(/\r?\n/)
              .filter((l) => l.trim().length > 0);
            for (const line of lines) {
              emit('log', line);
              if (
                mode === 'all' &&
                line.includes('Toplam') &&
                line.includes('scraper bulundu')
              ) {
                const match = line.match(/\d+/);
                if (match) {
                  emit('total', match[0]);
                }
              } else if (line.includes('[BAŞARILI]')) {
                emit('progress', line);
              }
            }
          });

          pythonProcess.stderr.on('data', (data: Buffer) => {
            const text = data.toString('utf-8').trim();
            if (text) {
              console.error('[Scraper Python stderr]:', text);
              emit('log', 'Python tarama sürecinden uyarı/hata alındı.');
            }
          });

          const pythonCode = await new Promise<number | null>((resolve) => {
            pythonProcess.on('error', (err) => {
              console.error('[Scraper Python spawn error]:', err);
              resolve(-1);
            });
            pythonProcess.on('close', (code) => resolve(code));
          });

          if (job.aborted) {
            emit('error', 'İşlem kullanıcı tarafından iptal edildi.');
            return;
          }

          if (pythonCode !== 0 && pythonCode !== PARTIAL_FAILURE_EXIT) {
            emit('log', `Python tarama işlemi hata kodu ile sonlandı: ${pythonCode}`);
            emit('error', 'Python tarama işlemi başarısız oldu, veritabanı aktarımına geçilmedi.');
            return;
          }

          if (pythonCode === PARTIAL_FAILURE_EXIT) {
            emit('log', 'Bazı markalarda kısmi tarama hatası oluştu; başarılı markalar veritabanına aktarılıyor...');
          } else {
            emit('log', 'Tarama tamamlandı. PostgreSQL veritabanı senkronizasyonuna geçiliyor...');
          }
        } else {
          emit('total', '1');
          emit('progress', 'Tarama adımı atlandı (Sadece DB Aktarım modu)');
          emit('log', 'Mevcut JSON verileri PostgreSQL veritabanına aktarılıyor...');
        }

        const minimalImportEnv: NodeJS.ProcessEnv = {
          NODE_ENV: process.env.NODE_ENV,
          PATH: process.env.PATH,
          SYSTEMROOT: process.env.SYSTEMROOT,
          COMSPEC: process.env.COMSPEC,
          TEMP: process.env.TEMP,
          TMP: process.env.TMP,
          HOME: process.env.HOME,
          DATABASE_URL: process.env.DATABASE_URL,
          DIRECT_URL: process.env.DIRECT_URL,
          RESEND_API_KEY: process.env.RESEND_API_KEY,
          EMAIL_FROM: process.env.EMAIL_FROM,
          TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
          TELEGRAM_CHAT_ID: process.env.TELEGRAM_CHAT_ID,
          TELEGRAM_ADMIN_CHAT_ID: process.env.TELEGRAM_ADMIN_CHAT_ID,
          ALERT_WEBHOOK_URL: process.env.ALERT_WEBHOOK_URL,
          SITE_URL: process.env.SITE_URL,
          NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
        };
        const tsxCliPath = path.join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
        const importProcess = fs.existsSync(tsxCliPath)
          ? spawn(process.execPath, [tsxCliPath, 'scripts/import-all.ts'], {
              cwd: process.cwd(),
              detached: process.platform !== 'win32',
              windowsHide: true,
              env: minimalImportEnv,
            })
          : spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['tsx', 'scripts/import-all.ts'], {
              cwd: process.cwd(),
              detached: process.platform !== 'win32',
              windowsHide: true,
              env: minimalImportEnv,
            });
        job.importProcess = importProcess;

        importProcess.stdout.on('data', (data: Buffer) => {
          const lines = data
            .toString('utf-8')
            .split(/\r?\n/)
            .filter((l) => l.trim().length > 0);
          for (const line of lines) {
            emit('import_log', line);
            if (line.includes('AKTARIMI TAMAMLANDI') || line.includes('AKTARIM TAMAMLANDI')) {
              emit('import_done', 'true');
            }
          }
        });

        importProcess.stderr.on('data', (data: Buffer) => {
          const out = data.toString('utf-8').trim();
          if (out && !out.includes('MODULE_TYPELESS_PACKAGE_JSON')) {
            console.error('[Scraper Import stderr]:', out);
            emit('import_log', 'Aktarım sürecinde uyarı oluştu.');
          }
        });

        const importCode = await new Promise<number | null>((resolve) => {
          importProcess.on('error', (err) => {
            console.error('[Scraper Import spawn error]:', err);
            resolve(-1);
          });
          importProcess.on('close', (code) => resolve(code));
        });

        if (job.aborted) {
          emit('error', 'Aktarım işlemi iptal edildi.');
          return;
        }

        emit('log', `Aktarım komutu kod: ${importCode} ile bitti.`);

        if (importCode !== 0 && importCode !== PARTIAL_FAILURE_EXIT) {
          emit('error', `Veritabanı aktarımı hata kodu (${importCode}) ile başarısız oldu.`);
          return;
        }

        if (importCode === PARTIAL_FAILURE_EXIT) {
          emit('log', 'Bazı markalar anomali kalkanı tarafından korundu; güncellenen veriler yayına alınıyor...');
        }

        const immediate = { expire: 0 } as const;
        revalidateTag('search', immediate);
        revalidateTag('models', immediate);
        revalidateTag('brands', immediate);
        revalidateTag('motos', immediate);
        revalidateTag('stats', immediate);
        revalidateTag('deals', immediate);
        revalidateTag('recommend', immediate);
        revalidateTag('seo-categories', immediate);
        revalidateTag('price-changes', immediate);
        revalidatePath('/');
        revalidatePath('/markalar');
        revalidatePath('/fiyat-degisimleri');
        revalidatePath('/firsatlar');
        revalidatePath('/piyasa');
        revalidatePath('/arac-oner');
        revalidatePath('/maliyet');
        revalidatePath('/karsilastir');
        revalidatePath('/motosiklet', 'layout');
        revalidatePath('/fiyatlar', 'layout');
        revalidatePath('/kategori', 'layout');
        revalidatePath('/sitemap.xml');
        revalidatePath('/admin', 'layout');

        emit('done', 'Tüm tarama ve veritabanı senkronizasyon işlemleri tamamlandı!');
      } catch (error: unknown) {
        console.error('[Scraper Route Error]:', error);
        emit('error', 'Tarama işlemi sırasında beklenmeyen bir sistem hatası oluştu.');
      } finally {
        request.signal.removeEventListener('abort', onAbort);
        finishScraperJob(job);
        closeStream();
      }
    },
    cancel() {
      void stopActiveScraperJob();
    },
  });

  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
