import { ImageResponse } from 'next/og';
import { getSiteUrl } from '@/lib/seo';

export const alt = 'FiyatVer — 2026 Sıfır Araç ve Motosiklet Fiyat Listesi';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  const host = getSiteUrl().replace(/^https?:\/\//, '');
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
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              fontSize: '30px',
              fontWeight: 800,
              letterSpacing: '-0.03em',
            }}
          >
            <span>FiyatVer</span>
            <span
              style={{
                fontSize: '15px',
                fontWeight: 700,
                padding: '6px 14px',
                borderRadius: '999px',
                backgroundColor: 'rgba(52, 211, 153, 0.14)',
                color: '#34d399',
                border: '1px solid rgba(52, 211, 153, 0.35)',
              }}
            >
              42 Otomobil · 21 Motosiklet · Günlük Takip
            </span>
          </div>
          <span style={{ fontSize: '18px', color: '#a1a1aa' }}>{host}</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '940px' }}>
          <div
            style={{
              fontSize: '64px',
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: '-0.035em',
              color: '#ffffff',
            }}
          >
            Sıfır araç fiyatları, resmi kampanyalar ve 2026 ÖTV hesabı
          </div>
          <div style={{ fontSize: '26px', lineHeight: 1.45, color: '#a1a1aa' }}>
            670+ model ve 1.300+ versiyonun güncel anahtar teslim liste fiyatları, indirim
            radarı ve BDDK kredi simülasyonu tek ekranda.
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            gap: '24px',
            borderTop: '1px solid rgba(255, 255, 255, 0.1)',
            paddingTop: '28px',
            fontSize: '20px',
            color: '#d4d4d8',
          }}
        >
          <span>• Resmi Distribütör Verisi</span>
          <span>• %40 Yerli ÖTV Muafiyeti</span>
          <span>• 5 Yıllık MTV &amp; TCO Analizi</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
