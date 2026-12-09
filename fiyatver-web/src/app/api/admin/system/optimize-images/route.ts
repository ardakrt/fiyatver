import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import dns from 'node:dns';
import dnsPromises from 'node:dns/promises';
import https from 'node:https';
import net from 'node:net';
import { prisma } from '@/lib/prisma';
import { uploadOracleMedia } from '@/lib/media';
import { requireAdminUser } from '@/lib/admin-guard';
import { ensureSameOrigin } from '@/lib/request-origin';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';
import sharp from 'sharp';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_RASTER_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
]);

function expandIpv6HexGroups(ip: string): number[] | null {
  const clean = ip.toLowerCase().split('%')[0];
  // Handle IPv4-embedded IPv6 suffix (e.g. ::ffff:127.0.0.1)
  const lastColon = clean.lastIndexOf(':');
  let working = clean;
  if (lastColon !== -1 && clean.slice(lastColon + 1).includes('.')) {
    const ipv4 = clean.slice(lastColon + 1);
    if (!net.isIPv4(ipv4)) return null;
    const octets = ipv4.split('.').map(Number);
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    working = `${clean.slice(0, lastColon)}:${hi}:${lo}`;
  }
  const halves = working.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - (left.length + right.length);
  if (missing < 0 || (halves.length === 1 && missing !== 0)) return null;
  const full = [...left, ...Array(missing).fill('0'), ...right];
  if (full.length !== 8) return null;
  const groups = full.map((g) => parseInt(g, 16));
  if (groups.some((n) => !Number.isInteger(n) || n < 0 || n > 0xffff)) return null;
  return groups;
}

function isPrivateOrReservedIpv4Octets(a: number, b: number, c: number): boolean {
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // Link-local / Cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast & Reserved
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b, c] = ip.split('.').map(Number);
    return isPrivateOrReservedIpv4Octets(a, b, c);
  }

  if (net.isIPv6(ip)) {
    const g = expandIpv6HexGroups(ip);
    if (!g) return true;
    const isAllZeroPrefix5 = g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0;
    // Unspecified ::/128, Loopback ::1/128, IPv4-compatible ::/96, IPv4-mapped ::ffff:0:0/96, IPv4-translated ::ffff:0:0:0/96
    if (isAllZeroPrefix5 && (g[5] === 0 || g[5] === 0xffff)) return true;
    if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0xffff && g[5] === 0) return true;
    // Discard-only 100::/64
    if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return true;
    // NAT64 64:ff9b::/96 & 64:ff9b:1::/48
    if (g[0] === 0x0064 && g[1] === 0xff9b) return true;
    // Teredo 2001:0000::/32 & Documentation 2001:db8::/32
    if (g[0] === 0x2001 && (g[1] === 0x0000 || g[1] === 0x0db8)) return true;
    // 6to4 2002::/16 (embeds IPv4 in g[1..2])
    if (g[0] === 0x2002) return true;
    // Unique local fc00::/7
    if ((g[0] & 0xfe00) === 0xfc00) return true;
    // Link-local fe80::/10
    if ((g[0] & 0xffc0) === 0xfe80) return true;
    // Multicast ff00::/8
    if ((g[0] & 0xff00) === 0xff00) return true;
    return false;
  }

  return true;
}

async function validateExternalImageUrl(rawUrl: string): Promise<URL | null> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    return null;
  }

  if (parsed.port && parsed.port !== '443') {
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
    const records = await dnsPromises.lookup(hostname, { all: true });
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

/**
 * Fetches an external HTTPS image using connect-time DNS IP validation to prevent
 * TOCTOU DNS rebinding attacks, refusing redirects and capping body size to MAX_IMAGE_BYTES.
 */
function fetchSafeExternalImage(
  safeUrl: URL,
  maxBytes: number,
  timeoutMs = 10_000
): Promise<{ statusCode: number; contentType: string; buffer: Buffer } | null> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val: { statusCode: number; contentType: string; buffer: Buffer } | null) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };

    const req = https.get(
      safeUrl,
      {
        timeout: timeoutMs,
        headers: { Accept: 'image/webp,image/png,image/jpeg,image/avif,*/*;q=0.5' },
        lookup(hostname, options, cb) {
          dns.lookup(hostname, { ...options, all: false }, (err, address, family) => {
            if (err) {
              cb(err, '', 4);
              return;
            }
            if (typeof address !== 'string' || isPrivateOrReservedIp(address)) {
              cb(new Error('Blocked private/reserved IP during connect'), '', 4);
              return;
            }
            cb(null, address, family);
          });
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        // Refuse redirects (3xx) and non-200 responses
        if (status !== 200) {
          res.resume();
          done(null);
          return;
        }

        const rawMime = String(res.headers['content-type'] ?? '')
          .split(';')[0]
          .trim()
          .toLowerCase();
        if (!ALLOWED_RASTER_MIMES.has(rawMime)) {
          res.resume();
          done(null);
          return;
        }

        const contentLength = Number(res.headers['content-length'] ?? '0');
        if (Number.isFinite(contentLength) && contentLength > maxBytes) {
          res.resume();
          done(null);
          return;
        }

        const chunks: Buffer[] = [];
        let total = 0;
        res.on('data', (chunk: Buffer) => {
          total += chunk.byteLength;
          if (total > maxBytes) {
            req.destroy();
            done(null);
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          if (total <= 0) {
            done(null);
            return;
          }
          done({ statusCode: status, contentType: rawMime, buffer: Buffer.concat(chunks, total) });
        });
        res.on('error', () => done(null));
      }
    );

    req.on('timeout', () => {
      req.destroy();
      done(null);
    });
    req.on('error', () => done(null));
  });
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

  const ip = getClientIp(request);
  if (!rateLimit.check(ip, 10, 'api:admin:optimize-images', 5 * 60 * 1000)) {
    return NextResponse.json({ error: 'Çok fazla optimizasyon isteği yapıldı.' }, { status: 429 });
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
      select: {
        id: true,
        name: true,
        slug: true,
        imageUrl: true,
        brand: { select: { slug: true } },
      },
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
        const fetched = await fetchSafeExternalImage(safeUrl, MAX_IMAGE_BYTES, 10_000);
        if (!fetched) {
          failCount++;
          continue;
        }

        const optimizedBuffer = await sharp(fetched.buffer, { limitInputPixels: 25_000_000 })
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

    if (successCount > 0) {
      const immediate = { expire: 0 } as const;
      revalidateTag('models', immediate);
      revalidateTag('motos', immediate);
      revalidateTag('brands', immediate);
      revalidatePath('/');
      revalidatePath('/markalar');
      revalidatePath('/motosiklet', 'layout');
      revalidatePath('/fiyatlar', 'layout');
    }

    return NextResponse.json(
      {
        message: 'Image optimization job finished.',
        stats: {
          checked: modelsToOptimize.length,
          optimized: successCount,
          failed: failCount,
        },
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error: unknown) {
    console.error('Optimize images internal error:', error);
    return NextResponse.json({ error: 'Görsel optimizasyonu sırasında bir hata oluştu.' }, { status: 500 });
  }
}
