import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/admin-guard';
import { ensureSameOrigin } from '@/lib/request-origin';
import { stopActiveScraperJob } from '@/lib/scraper-process';

export async function POST(request: NextRequest): Promise<Response> {
    const csrfResponse = ensureSameOrigin(request);
    if (csrfResponse) {
        return csrfResponse;
    }

    const adminCheck = await requireAdminUser();
    if (!adminCheck.ok) {
        return adminCheck.response;
    }

    const stopped = await stopActiveScraperJob();
    return NextResponse.json({
        stopped,
        message: stopped
            ? 'Aktif tarama işlemi başarıyla durduruldu.'
            : 'Şu anda çalışan aktif bir tarama işlemi bulunmuyor.',
    });
}
