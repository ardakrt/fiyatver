'use client';

import { useMemo } from 'react';
import { LogoLoop } from '@/components/LogoLoop';
import type { LogoItem } from '@/components/LogoLoop';
import { BrandLogo } from '@/components/BrandLogo';

interface Brand {
  id: string;
  name: string;
  slug: string;
}

const nameAliases: Record<string, string> = {
  'citroën ticari': 'citroen',
  'citroen ticari': 'citroen',
  'fiat professional': 'fiat',
  'ford trucks': 'ford',
  'ford otosan': 'ford',
  'mercedes-benz ticari': 'mercedes-benz',
  'volkswagen ticari': 'vw',
  'vw ticari': 'vw',
  'renault trucks': 'renault',
  'peugeot ticari': 'peugeot',
  'hyundai ticari': 'hyundai',
  'toyota ticari': 'toyota',
  'opel ticari': 'opel',
};

function getBaseKey(name: string, slug: string): string {
  const nameLower = name.toLowerCase().trim();
  if (nameAliases[nameLower]) return nameAliases[nameLower];
  return slug;
}

// Deduplicate commercial variants (e.g. "Ford" and "Ford Trucks" -> keep only "Ford")
function deduplicateBrands(brands: Brand[]): Brand[] {
  const seen = new Set<string>();
  return brands.filter(brand => {
    const key = getBaseKey(brand.name, brand.slug);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

interface BrandLogoStripProps {
  brands: Brand[];
}

export function BrandLogoStrip({ brands }: BrandLogoStripProps) {
  const logos = useMemo<LogoItem[]>(() => {
    const unique = deduplicateBrands(brands);
    return unique.map(brand => ({
      node: <BrandLogo name={brand.name} slug={brand.slug} />,
      title: brand.name,
      href: `/markalar?brand=${brand.slug}`,
    }));
  }, [brands]);

  if (logos.length === 0) return null;

  return (
    <section className="lp-brand-strip">
      <p className="lp-brand-strip__label">Markalar</p>
      <LogoLoop
        logos={logos}
        speed={40}
        direction="left"
        logoHeight={32}
        gap={48}
        pauseOnHover
        fadeOut
        ariaLabel="Sitemizdeki arac markalari"
      />
    </section>
  );
}
