import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { uploadOracleMedia } from '@/lib/media';
import { ensureSameOrigin } from '@/lib/request-origin';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const MAX_MULTIPART_BYTES = Math.floor(2.5 * 1024 * 1024);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_SHARP_FORMATS = new Set(['jpeg', 'png', 'webp']);

function hasValidImageMagicBytes(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return true;
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return true;
  }
  return false;
}

export async function POST(req: NextRequest) {
  const csrf = ensureSameOrigin(req);
  if (csrf) return csrf;

  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 15, 'api:profile:avatar')) {
    return NextResponse.json({ error: 'Çok fazla istek yapıldı. Lütfen biraz bekleyin.' }, { status: 429 });
  }

  const contentLength = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_MULTIPART_BYTES) {
    return NextResponse.json({ error: 'Profil resmi en fazla 2 MB olabilir.' }, { status: 413 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Oturum açmanız gerekiyor.' }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Geçerli bir dosya seçin.' }, { status: 400 });
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: 'Yalnızca JPG, PNG veya WEBP dosyaları yükleyebilirsiniz.' },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_AVATAR_BYTES) {
      return NextResponse.json({ error: 'Profil resmi en fazla 2 MB olabilir.' }, { status: 400 });
    }

    const inputBuf = Buffer.from(await file.arrayBuffer());
    if (!hasValidImageMagicBytes(inputBuf)) {
      return NextResponse.json(
        { error: 'Geçersiz veya bozuk görsel dosyası. Yalnızca JPG, PNG veya WEBP yükleyin.' },
        { status: 400 }
      );
    }

    const meta = await sharp(inputBuf, { limitInputPixels: 16_000_000 }).metadata();
    if (!meta.format || !ALLOWED_SHARP_FORMATS.has(meta.format)) {
      return NextResponse.json(
        { error: 'Yalnızca JPG, PNG veya WEBP dosyaları yükleyebilirsiniz.' },
        { status: 400 }
      );
    }

    const webpBuf = await sharp(inputBuf, { limitInputPixels: 16_000_000 })
      .rotate()
      .resize(256, 256, { fit: 'cover' })
      .webp({ quality: 84 })
      .toBuffer();

    const relPath = `avatars/${user.id}/avatar.webp`;
    const publicPath = await uploadOracleMedia(relPath, webpBuf, 'image/webp');
    const avatarUrl = `${publicPath}?t=${Date.now()}`;

    await prisma.profile.update({
      where: { id: user.id },
      data: { avatarUrl },
    });

    return NextResponse.json(
      { ok: true, avatarUrl },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (err) {
    console.error('[api/profile/avatar] upload error:', err);
    return NextResponse.json({ error: 'Profil resmi yüklenirken bir hata oluştu.' }, { status: 500 });
  }
}
