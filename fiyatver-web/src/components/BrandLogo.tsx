'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  BRAND_VISUAL_THEMES,
  getBrandTheme,
  resolveBrandLogoSlug,
} from '@/lib/brand-colors';

interface BrandLogoProps {
  name: string;
  slug: string;
  priority?: boolean;
}

export function BrandLogo({ name, slug, priority = false }: BrandLogoProps) {
  const [failedSlug, setFailedSlug] = useState<string | null>(null);
  const effectiveSlug = resolveBrandLogoSlug(name, slug);
  const theme = getBrandTheme(name, slug);
  const hasLocalLogo = Boolean(BRAND_VISUAL_THEMES[effectiveSlug]);
  const failed = failedSlug === effectiveSlug;

  if (!hasLocalLogo || failed) {
    const initial = (name || slug || '?').trim().charAt(0).toUpperCase();
    return (
      <div
        className="card-icon fallback"
        style={{
          color: theme.primary,
          border: `1px solid ${theme.primary}44`,
          background: `${theme.primary}18`,
        }}
      >
        {initial}
      </div>
    );
  }

  return (
    <div
      className={`card-icon brand-logo-box${theme.isWide ? ' brand-logo-box--wide' : ''}${theme.adaptiveMono ? ' brand-logo-box--mono' : ''}`}
      data-brand={effectiveSlug}
    >
      <Image
        src={`/logos/${effectiveSlug}.webp?v=4`}
        alt={`${name} Logo`}
        width={64}
        height={64}
        unoptimized
        className="brand-logo-img"
        priority={priority}
        loading={priority ? undefined : 'lazy'}
        decoding="async"
        onError={() => setFailedSlug(effectiveSlug)}
      />
    </div>
  );
}
