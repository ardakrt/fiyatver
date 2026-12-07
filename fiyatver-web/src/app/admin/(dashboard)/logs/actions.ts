'use server';

import { verifyAdminAction } from '@/lib/admin-guard';
import fs from 'fs';
import path from 'path';

async function verifyAdmin() {
    const admin = await verifyAdminAction();
    return Boolean(admin);
}

const ALLOWED_LOG_TYPES = new Set<'error' | 'combined'>(['error', 'combined']);

function resolveSafeLogPath(type: unknown): string | null {
    if (typeof type !== 'string' || !ALLOWED_LOG_TYPES.has(type as 'error' | 'combined')) {
        return null;
    }
    const logsDir = path.resolve(process.cwd(), 'logs');
    const target = path.resolve(logsDir, `${type}.log`);
    if (!target.startsWith(logsDir + path.sep)) {
        return null;
    }
    return target;
}

export async function fetchLogs(type: 'error' | 'combined' = 'combined', lines: number = 100) {
    const isAdmin = await verifyAdmin();
    if (!isAdmin) {
        return { error: 'Yetkisiz erişim.' };
    }

    const logFilePath = resolveSafeLogPath(type);
    if (!logFilePath) {
        return { error: 'Geçersiz log türü.' };
    }

    const safeLines = Math.min(Math.max(Math.trunc(Number(lines)) || 100, 1), 2000);

    if (!fs.existsSync(logFilePath)) {
        return { data: [] };
    }

    try {
        const fileContent = fs.readFileSync(logFilePath, 'utf-8');
        const allLines = fileContent.split('\n').filter(line => line.trim() !== '');

        // Sadece son "safeLines" kadar logu döndür ve en yeni logları en üste al
        const recentLines = allLines.slice(-safeLines).reverse();
        return { data: recentLines };
    } catch {
        return { error: 'Log dosyası okunurken hata oluştu.' };
    }
}

export async function clearLogs(type: 'error' | 'combined') {
    const isAdmin = await verifyAdmin();
    if (!isAdmin) {
        return { error: 'Yetkisiz erişim.' };
    }

    const logFilePath = resolveSafeLogPath(type);
    if (!logFilePath) {
        return { error: 'Geçersiz log türü.' };
    }

    try {
        if (fs.existsSync(logFilePath)) {
            fs.writeFileSync(logFilePath, '');
        }
        return { success: true };
    } catch {
        return { error: 'Loglar temizlenemedi.' };
    }
}
