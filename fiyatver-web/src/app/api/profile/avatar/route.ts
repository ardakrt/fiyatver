import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { uploadOracleMedia } from '@/lib/media';
import { ensureSameOrigin } from '@/lib/request-origin';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function POST(req: NextRequest) {
  const csrf = ensureSameOrigin(req);
  if (csrf) return csrf;

  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 15, 'api:profile:avatar')) {
    return NextResponse.json({ error: 'Çok fazla istek yapıldı. Lütfen biraz bekleyin.' }, { status: 429 });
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
