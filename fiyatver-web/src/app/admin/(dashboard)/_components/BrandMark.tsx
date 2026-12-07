/* eslint-disable @next/next/no-img-element */
import { BRAND_VISUAL_THEMES, getBrandTheme, resolveBrandLogoSlug } from '@/lib/brand-colors';
import { initials } from '../_lib/format';

interface BrandMarkProps {
  name: string;
  slug: string;
  size?: number;
}

/**
 * Brand logo in a fixed square. Logos are always `object-fit: contain`, so wide
 * wordmarks (Aprilia, Kia, BYD…) scale down instead of spilling over the name.
 */
export function BrandMark({ name, slug, size = 28 }: BrandMarkProps) {
  const logoSlug = resolveBrandLogoSlug(name, slug);
  const theme = getBrandTheme(name, slug);
  const hasLogo = Boolean(BRAND_VISUAL_THEMES[logoSlug]);
  const style = { ['--fa-mark' as string]: `${size}px` } as React.CSSProperties;

  if (!hasLogo) {
    return (
      <span className="fa-mark" style={style} aria-hidden="true">
        <span className="fa-mark__initial">{initials(name)}</span>
      </span>
    );
  }

  return (
    <span
      className="fa-mark"
      style={style}
      data-wide={theme.isWide ? 'true' : undefined}
      data-mono={theme.adaptiveMono ? 'true' : undefined}
      aria-hidden="true"
    >
      <img src={`/logos/${logoSlug}.webp?v=3`} alt="" loading="lazy" decoding="async" />
    </span>
  );
}
