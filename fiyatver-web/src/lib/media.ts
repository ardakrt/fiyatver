const ORACLE_MEDIA_BASE = (
  process.env.ORACLE_MEDIA_INTERNAL_URL || 'http://127.0.0.1:8000'
).replace(/\/+$/, '');

function getMediaApiSecret(): string {
  const secret = process.env.MEDIA_API_SECRET?.trim();
  if (!secret) {
    throw new Error('MEDIA_API_SECRET is not configured.');
  }
  return secret;
}

/**
 * Uploads binary media directly to the Oracle server's native /opt/fiyatver/media store.
 * Returns the public relative path (e.g. `/media/avatars/<id>/avatar.webp`).
 */
export async function uploadOracleMedia(
  relativePath: string,
  buffer: Buffer,
  contentType = 'image/webp'
): Promise<string> {
  const cleanRel = relativePath.replace(/^\/+/, '');
  const secret = getMediaApiSecret();

  const res = await fetch(`${ORACLE_MEDIA_BASE}/media-api/${cleanRel}`, {
    method: 'PUT',
    headers: {
      'X-Media-Secret': secret,
      'Content-Type': contentType,
      'Content-Length': String(buffer.byteLength),
    },
    body: new Uint8Array(buffer),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Oracle media upload failed (${res.status}): ${errText.slice(0, 160)}`);
  }

  return `/media/${cleanRel}`;
}

/** Deletes a media file from the Oracle server's native media store (best-effort). */
export async function deleteOracleMedia(relativePath: string): Promise<void> {
  const cleanRel = relativePath.replace(/^\/+/, '');
  const secret = process.env.MEDIA_API_SECRET?.trim();
  if (!secret) return;

  await fetch(`${ORACLE_MEDIA_BASE}/media-api/${cleanRel}`, {
    method: 'DELETE',
    headers: { 'X-Media-Secret': secret },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => {});
}
