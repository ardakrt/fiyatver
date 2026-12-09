/**
 * Rewrites local Oracle `/media/(models|motosiklet)/.../*.webp` URLs to lightweight
 * `480w` card thumbnails (`*-thumb.webp`) for catalog grids & list cards.
 * Nginx automatically falls back to the full `.webp` if a thumbnail hasn't been generated yet.
 */
export function toCardThumbUrl(imageUrl: string | null | undefined): string | null {
  if (!imageUrl) return null;
  const trimmed = imageUrl.trim();
  if (!trimmed) return null;

  const qIdx = trimmed.indexOf('?');
  const pathPart = qIdx >= 0 ? trimmed.slice(0, qIdx) : trimmed;
  const queryPart = qIdx >= 0 ? trimmed.slice(qIdx) : '';

  if (
    /^\/media\/(?:models|motosiklet)\/.+\.webp$/i.test(pathPart) &&
    !pathPart.toLowerCase().endsWith('-thumb.webp')
  ) {
    return `${pathPart.slice(0, -5)}-thumb.webp${queryPart}`;
  }
  return trimmed;
}

/**
 * Returns true when a vehicle image is a transparent HD6 studio cutout (`-fiyatver-hd6.webp` / `?v=hd6`),
 * which should sit directly on dark/theme-adaptive glass surfaces instead of a white OEM box.
 */
export function isTransparentStudioImage(imageUrl: string | null | undefined): boolean {
  if (!imageUrl) return false;
  return imageUrl.includes('-fiyatver-hd6') || imageUrl.includes('v=hd6');
}
