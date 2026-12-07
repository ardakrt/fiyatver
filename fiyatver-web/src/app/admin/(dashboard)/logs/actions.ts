'use server';

import fs from 'node:fs/promises';
import path from 'node:path';
import { verifyAdminAction } from '@/lib/admin-guard';

export type LogKind = 'combined' | 'error';

export interface LogResult {
  lines?: string[];
  /** true when the log file does not exist yet */
  missing?: boolean;
  /** total non-empty lines in the file */
  total?: number;
  sizeBytes?: number;
  updatedAt?: string;
  error?: string;
}

const ALLOWED: ReadonlySet<string> = new Set<LogKind>(['combined', 'error']);
const ALLOWED_LINES: readonly number[] = [100, 300, 1000];
const MAX_READ_BYTES = 8 * 1024 * 1024;

/** Only `logs/combined.log` and `logs/error.log` under the app directory can ever be touched. */
function resolveSafeLogPath(kind: unknown): string | null {
  if (typeof kind !== 'string' || !ALLOWED.has(kind)) return null;
  const logsDir = path.resolve(process.cwd(), 'logs');
  const target = path.resolve(logsDir, `${kind}.log`);
  if (!target.startsWith(logsDir + path.sep)) return null;
  return target;
}

/** Returns the newest `lines` log lines, newest first. */
export async function fetchServerLogs(kind: LogKind, lines: number): Promise<LogResult> {
  const admin = await verifyAdminAction();
  if (!admin) return { error: 'Bu işlem için yönetici oturumu gerekiyor.' };

  const file = resolveSafeLogPath(kind);
  if (!file) return { error: 'Geçersiz kayıt türü.' };
  const limit = ALLOWED_LINES.includes(Number(lines)) ? Number(lines) : 300;

  let stat;
  try {
    stat = await fs.stat(file);
  } catch {
    return { lines: [], missing: true, total: 0 };
  }

  try {
    let content: string;
    if (stat.size > MAX_READ_BYTES) {
      // Read only the tail of very large files.
      const handle = await fs.open(file, 'r');
      try {
        const buf = Buffer.alloc(MAX_READ_BYTES);
        await handle.read(buf, 0, MAX_READ_BYTES, stat.size - MAX_READ_BYTES);
        content = buf.toString('utf-8');
        content = content.slice(content.indexOf('\n') + 1);
      } finally {
        await handle.close();
      }
    } else {
      content = await fs.readFile(file, 'utf-8');
    }
    const all = content.split(/\r?\n/).filter((l) => l.trim() !== '');
    return {
      lines: all.slice(-limit).reverse(),
      total: all.length,
      sizeBytes: stat.size,
      updatedAt: stat.mtime.toISOString(),
    };
  } catch {
    return { error: 'Kayıt dosyası okunamadı.' };
  }
}

export async function clearServerLogs(kind: LogKind): Promise<{ ok?: boolean; error?: string }> {
  const admin = await verifyAdminAction();
  if (!admin) return { error: 'Bu işlem için yönetici oturumu gerekiyor.' };

  const file = resolveSafeLogPath(kind);
  if (!file) return { error: 'Geçersiz kayıt türü.' };

  try {
    await fs.access(file);
  } catch {
    return { ok: true };
  }

  try {
    await fs.writeFile(file, '');
    return { ok: true };
  } catch {
    return { error: 'Kayıtlar temizlenemedi.' };
  }
}
