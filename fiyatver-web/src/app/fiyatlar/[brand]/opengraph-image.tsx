import { ImageResponse } from 'next/og';
import { prisma } from '@/lib/prisma';
import { getSiteUrl } from '@/lib/seo';

export const revalidate = 3600;
export const alt = 'Marka Sıfır Araç Fiyat Listesi — FiyatVer';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const TL_FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

export default async function BrandOpenGraphImage({
  params,
}: {
  params: Promise<{ brand: string }>;
}) {
  const { brand: brandSlug } = await params;
  const year = new Date().getFullYear();

  const brand = await prisma.brand.findFirst({
    where: { slug: brandSlug, isActive: true },
    select: {
      name: true,
      models: {
        where: { isActive: true, vehicleCategory: { not: 'Motosiklet' } },
        select: {
          name: true,
          trims: {
            where: { isActive: true },
            select: {
              prices: {
                orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
                take: 1,
                select: { amount: true, campaignAmount: true },
              },
            },
          },
        },
      },
    },
  });

  if (!brand || brand.models.length === 0) {
    return new Response('Not Found', { status: 404 });
  }

  const host = getSiteUrl().replace(/^https?:\/\//, '');
  const brandName = brand.name;
  const modelCount = brand.models.length;
  let trimCount = 0;
  let minPrice = Infinity;

  for (const m of brand?.models ?? []) {
    for (const t of m.trims) {
      const p = t.prices[0];
      if (!p || !p.amount || p.amount <= 0) continue;
      trimCount++;
      const eff =
        p.campaignAmount && p.campaignAmount > 0 && p.campaignAmount < p.amount
          ? p.campaignAmount
          : p.amount;
      if (eff < minPrice) minPrice = eff;
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          backgroundColor: '#0b0b0d',
          backgroundImage:
            'radial-gradient(circle at 85% 20%, rgba(52, 211, 153, 0.16), transparent 55%)',
          color: '#fafafa',
          fontFamily: 'sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ fontSize: '28px', fontWeight: 800 }}>FiyatVer</span>
          <span
            style={{
              fontSize: '16px',
              fontWeight: 700,
              padding: '6px 14px',
              borderRadius: '999px',
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
              color: '#e4e4e7',
            }}
          >
            {year} Resmi Fiyat Listesi
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            style={{
              fontSize: '68px',
              fontWeight: 800,
              letterSpacing: '-0.035em',
              lineHeight: 1.08,
            }}
          >
            {brandName} Sıfır Araç Fiyatları
          </div>
          <div style={{ fontSize: '28px', color: '#a1a1aa' }}>
            {modelCount} aktif model · {trimCount} donanım paketi ve güncel kampanya listesi
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            borderTop: '1px solid rgba(255, 255, 255, 0.12)',
            paddingTop: '28px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '18px', color: '#a1a1aa' }}>Başlangıç Fiyatı</span>
            <span style={{ fontSize: '44px', fontWeight: 800, color: '#34d399' }}>
              {Number.isFinite(minPrice) ? TL_FMT.format(minPrice) : 'Güncel Liste'}
            </span>
          </div>
          <span style={{ fontSize: '20px', color: '#d4d4d8' }}>
            {host}/fiyatlar/{brandSlug}
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
