import { ImageResponse } from 'next/og';
import { prisma } from '@/lib/prisma';
import { getSiteUrl } from '@/lib/seo';
import { isOtvExemptEligible2026 } from '@/lib/turkey-tax';

export const revalidate = 3600;
export const alt = 'Model Sıfır Araç Fiyat Listesi — FiyatVer';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const TL_FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

export default async function ModelOpenGraphImage({
  params,
}: {
  params: Promise<{ brand: string; model: string }>;
}) {
  const { brand: brandSlug, model: modelSlug } = await params;
  const year = new Date().getFullYear();

  const model = await prisma.model.findFirst({
    where: {
      slug: modelSlug,
      isActive: true,
      vehicleCategory: { not: 'Motosiklet' },
      brand: { slug: brandSlug, isActive: true },
    },
    select: {
      name: true,
      slug: true,
      brand: { select: { name: true, slug: true } },
      trims: {
        where: { isActive: true },
        select: {
          name: true,
          prices: {
            orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
            take: 1,
            select: { amount: true, campaignAmount: true },
          },
        },
      },
    },
  });

  if (!model) {
    return new Response('Not Found', { status: 404 });
  }

  const host = getSiteUrl().replace(/^https?:\/\//, '');
  const brandName = model.brand.name;
  const modelName = model.name;
  let minPrice = Infinity;
  let maxSavings = 0;
  let trimCount = 0;

  for (const t of model?.trims ?? []) {
    const p = t.prices[0];
    if (!p || !p.amount || p.amount <= 0) continue;
    trimCount++;
    const hasCamp =
      p.campaignAmount && p.campaignAmount > 0 && p.campaignAmount < p.amount;
    const eff = hasCamp ? p.campaignAmount! : p.amount;
    if (eff < minPrice) minPrice = eff;
    if (hasCamp && p.amount - p.campaignAmount! > maxSavings) {
      maxSavings = p.amount - p.campaignAmount!;
    }
  }

  const otvEligible =
    Number.isFinite(minPrice) &&
    isOtvExemptEligible2026(minPrice, brandSlug, modelSlug);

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
            'radial-gradient(circle at 85% 20%, rgba(52, 211, 153, 0.18), transparent 55%)',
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
          <div style={{ display: 'flex', gap: '12px' }}>
            {maxSavings > 0 && (
              <span
                style={{
                  fontSize: '16px',
                  fontWeight: 700,
                  padding: '6px 14px',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(52, 211, 153, 0.16)',
                  color: '#34d399',
                  border: '1px solid rgba(52, 211, 153, 0.35)',
                }}
              >
                -{TL_FMT.format(maxSavings)} Kampanya İndirimi
              </span>
            )}
            {otvEligible && (
              <span
                style={{
                  fontSize: '16px',
                  fontWeight: 700,
                  padding: '6px 14px',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(59, 130, 246, 0.18)',
                  color: '#60a5fa',
                  border: '1px solid rgba(59, 130, 246, 0.35)',
                }}
              >
                2026 ÖTV Muafiyeti Uygun
              </span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <span style={{ fontSize: '24px', color: '#a1a1aa', fontWeight: 600 }}>
            {year} Anahtar Teslim Fiyat Listesi · {trimCount} Donanım Paketi
          </span>
          <div
            style={{
              fontSize: '72px',
              fontWeight: 800,
              letterSpacing: '-0.035em',
              lineHeight: 1.06,
            }}
          >
            {brandName} {modelName}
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
            <span style={{ fontSize: '48px', fontWeight: 800, color: '#34d399' }}>
              {Number.isFinite(minPrice) ? TL_FMT.format(minPrice) : 'Güncel Liste'}
            </span>
          </div>
          <span style={{ fontSize: '20px', color: '#d4d4d8' }}>
            {host}/fiyatlar/{brandSlug}/{modelSlug}
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
