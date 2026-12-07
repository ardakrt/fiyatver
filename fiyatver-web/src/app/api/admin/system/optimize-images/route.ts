import { NextRequest, NextResponse } from 'next/server';
import dns from 'node:dns/promises';
import net from 'node:net';
import { prisma } from '@/lib/prisma';
import { uploadOracleMedia } from '@/lib/media';
import { requireAdminUser } from '@/lib/admin-guard';
import { ensureSameOrigin } from '@/lib/request-origin';
import sharp from 'sharp';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_RASTER_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
]);

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (
      normalized === '::1' ||
      normalized === '::' ||
      normalized === '0:0:0:0:0:0:0:1' ||
      normalized === '0:0:0:0:0:0:0:0'
    ) {
      return true;
    }
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (/^fe[89ab]/.test(normalized)) return true; // link-local fe80::/10
    if (normalized.startsWith('ff')) return true; // multicast
    if (normalized.startsWith('64:ff9b:')) return true; // NAT64
    if (normalized.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(normalized.slice(7));
    }
    return false;
  }

  return true;
}

async function readBoundedResponseBuffer(
  response: Response,
  maxBytes: number
): Promise<Buffer | null> {
  if (!response.body) {
    const buf = Buffer.from(await response.arrayBuffer());
    return buf.byteLength > 0 && buf.byteLength <= maxBytes ? buf : null;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (total === 0) return null;
  return Buffer.concat(chunks, total);
}

async function validateExternalImageUrl(rawUrl: string): Promise<URL | null> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') {
    return null;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    return null;
  }

  if (net.isIP(hostname)) {
    return isPrivateOrReservedIp(hostname) ? null : parsed;
  }

  try {
    const records = await dns.lookup(hostname, { all: true });
    if (records.length === 0) return null;
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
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

  try {
    const modelsToOptimize = await prisma.model.findMany({
      where: {
        isActive: true,
        imageUrl: { not: null },
        AND: [
          { NOT: { imageUrl: { contains: '.webp' } } },
          { NOT: { imageUrl: { startsWith: '/media/' } } },
        ],
      },
      include: { brand: { select: { slug: true } } },
      orderBy: { id: 'asc' },
      take: 5,
    });

    let successCount = 0;
    let failCount = 0;

    for (const model of modelsToOptimize) {
      if (
        !model.imageUrl ||
        model.imageUrl.includes('.webp') ||
        model.imageUrl.startsWith('/media/')
      ) {
        continue;
      }

      const safeUrl = await validateExternalImageUrl(model.imageUrl);
      if (!safeUrl) {
        console.warn(`Blocked unsafe image URL for model ${model.id}`);
        failCount++;
        continue;
      }

      try {
        const response = await fetch(safeUrl.toString(), {
          redirect: 'error',
          signal: AbortSignal.timeout(10000),
        });

        if (!response.ok) {
          failCount++;
          continue;
        }

        const rawMime = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
        if (!ALLOWED_RASTER_MIMES.has(rawMime)) {
          failCount++;
          continue;
        }

        const contentLength = Number(response.headers.get('content-length') ?? '0');
        if (contentLength > MAX_IMAGE_BYTES) {
          failCount++;
          continue;
        }

        const buffer = await readBoundedResponseBuffer(response, MAX_IMAGE_BYTES);
        if (!buffer) {
          failCount++;
          continue;
        }

        const optimizedBuffer = await sharp(buffer, { limitInputPixels: 25_000_000 })
          .resize(800)
          .webp({ quality: 80 })
          .toBuffer();

        const relPath = `models/${model.brand.slug}/${model.slug}.webp`;
        const publicPath = await uploadOracleMedia(relPath, optimizedBuffer, 'image/webp');
        const finalUrl = `${publicPath}?v=${Date.now()}`;
        await prisma.model.update({
          where: { id: model.id },
          data: { imageUrl: finalUrl },
        });
        successCount++;
      } catch (err: unknown) {
        console.error(`Error optimizing image for model ${model.name}:`, err);
        failCount++;
      }
    }

    return NextResponse.json({
      message: 'Image optimization job finished.',
      stats: {
        checked: modelsToOptimize.length,
        optimized: successCount,
        failed: failCount,
      },
    });
  } catch (error: unknown) {
    console.error('Optimize images internal error:', error);
    return NextResponse.json({ error: 'Görsel optimizasyonu sırasında bir hata oluştu.' }, { status: 500 });
  }
}
