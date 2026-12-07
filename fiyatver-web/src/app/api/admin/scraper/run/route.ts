import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { requireAdminUser } from '@/lib/admin-guard';
import { ensureSameOrigin } from '@/lib/request-origin';
import { finishScraperJob, startScraperJob, stopActiveScraperJob } from '@/lib/scraper-process';

export async function POST(request: NextRequest) {
    const csrfResponse = ensureSameOrigin(request);
    if (csrfResponse) {
        return csrfResponse;
    }

    const adminCheck = await requireAdminUser();
    if (!adminCheck.ok) {
        return adminCheck.response;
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
                emit('log', 'Sistem hazırlanıyor...');
                emit('log', 'Python tarama motoru başlatılıyor (Scrapling)...');

                const pythonDir = path.join(process.cwd(), '../python_scrapers');
                const venvPython = process.platform === 'win32'
                    ? path.join(pythonDir, '.venv', 'Scripts', 'python.exe')
                    : path.join(pythonDir, '.venv', 'bin', 'python');
                const pythonCmd = fs.existsSync(venvPython)
                    ? venvPython
                    : (process.platform === 'win32' ? 'python' : 'python3');

                // Pass only minimal runtime environment variables to Python scrapers
                // so sensitive web secrets (DATABASE_URL, MEDIA_API_SECRET, etc.) are never exposed.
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
                };

                const pythonProcess = spawn(pythonCmd, ['-u', 'run_all.py'], {
                    cwd: pythonDir,
                    detached: process.platform !== 'win32',
                    windowsHide: true,
                    env: minimalScraperEnv,
                });
                job.pythonProcess = pythonProcess;

                pythonProcess.stdout.on('data', (data: Buffer) => {
                    const lines = data.toString('utf-8').split(/\r?\n/).filter((l) => l.trim().length > 0);
                    for (const line of lines) {
                        emit('log', line);
                        if (line.includes('Toplam') && (line.includes('scraper bulundu') || line.includes('scraper'))) {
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

                if (pythonCode !== 0) {
                    emit('log', `Python tarama işlemi hata kodu ile sonlandı: ${pythonCode}`);
                    emit('error', 'Python tarama işlemi başarısız oldu, veritabanı aktarımına geçilmedi.');
                    return;
                }

                emit('log', 'Python tarama işlemi başarıyla tamamlandı!');
                emit('log', 'Veriler PostgreSQL / Prisma veritabanına aktarılıyor (Tarihsel Senkronizasyon)...');

                const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
                const importProcess = spawn(npxCmd, ['tsx', 'scripts/import-all.ts'], {
                    cwd: process.cwd(),
                    detached: process.platform !== 'win32',
                    windowsHide: true,
                });
                job.importProcess = importProcess;

                importProcess.stdout.on('data', (data: Buffer) => {
                    const lines = data.toString('utf-8').split(/\r?\n/).filter((l) => l.trim().length > 0);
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

                if (importCode !== 0) {
                    emit('error', `Veritabanı aktarımı hata kodu (${importCode}) ile başarısız oldu.`);
                    return;
                }

                revalidateTag('search', 'max');
                revalidateTag('models', 'max');
                revalidateTag('brands', 'max');
                revalidateTag('stats', 'max');
                revalidateTag('deals', 'max');
                revalidateTag('recommend', 'max');
                revalidateTag('seo-categories', 'max');
                revalidatePath('/');
                revalidatePath('/markalar');
                revalidatePath('/firsatlar');
                revalidatePath('/piyasa');
                revalidatePath('/arac-oner');
                revalidatePath('/maliyet');
                revalidatePath('/fiyatlar', 'layout');
                revalidatePath('/kategori', 'layout');
                revalidatePath('/sitemap.xml');
                revalidatePath('/admin', 'layout');

                emit('done', 'Tüm sistem işlemleri başarıyla tamamlandı!');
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
            'Connection': 'keep-alive',
        },
    });
}
