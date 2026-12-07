'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUp, ArrowUpRight, Search } from 'lucide-react';

const PLATFORM_LINKS = [
  { href: '/', label: 'Ana Sayfa' },
  { href: '/markalar', label: 'Markalar Kataloğu' },
  { href: '/markalar?category=Ticari', label: 'Hafif Ticari Araçlar' },
  { href: '/fiyat-degisimleri', label: 'Canlı Zam & İndirimler' },
  { href: '/firsatlar', label: 'Tüm Fırsat Arşivi' },
  { href: '/piyasa', label: 'Piyasa Endeksi' },
  { href: '/favorilerim', label: 'Favorilerim' },
] as const;

const TOOL_LINKS = [
  { href: '/karsilastir', label: 'Araç Karşılaştır' },
  { href: '/maliyet', label: '2026 MTV & TCO Maliyet' },
  { href: '/arac-oner', label: 'Bana Araç Öner' },
  { href: '/kategori/otv-muafiyetli-araclar', label: '2026 ÖTV Muafiyetli Araçlar' },
  { href: '/kategori/suv-arac-fiyatlari', label: '2026 SUV Araç Fiyatları' },
  { href: '/kategori/hafif-ticari-arac-fiyatlari', label: 'Hafif Ticari Fiyat Listesi' },
  { href: '/kategori/elektrikli-arac-fiyatlari', label: 'Elektrikli Araç Fiyatları' },
  { href: '/kategori/en-ucuz-otomatik-araclar', label: 'En Ucuz Otomatik Araçlar' },
] as const;

const POPULAR_BRANDS = [
  { slug: 'togg', name: 'Togg' },
  { slug: 'renault', name: 'Renault' },
  { slug: 'fiat', name: 'Fiat' },
  { slug: 'toyota', name: 'Toyota' },
  { slug: 'volkswagen', name: 'Volkswagen' },
  { slug: 'hyundai', name: 'Hyundai' },
  { slug: 'bmw', name: 'BMW' },
  { slug: 'mercedes-benz', name: 'Mercedes-Benz' },
  { slug: 'audi', name: 'Audi' },
  { slug: 'tesla', name: 'Tesla' },
] as const;

export default function Footer() {
  const pathname = usePathname();
  if (pathname?.startsWith('/admin')) return null;

  const openQuickSearch = () => {
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'k',
        ctrlKey: true,
        bubbles: true,
      })
    );
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="gf" aria-label="Site alt bilgisi">
      <div className="gf__inner">
        <div className="gf__grid">
          {/* Brand & Live Scope */}
          <div className="gf__col gf__col--brand">
            <div className="gf__brand-row">
              <Link href="/" className="gf__wordmark">
                FiyatVer
              </Link>
              <span className="gf__status" title="Günlük resmi fiyat listesi takibi">
                <span className="gf__status-dot" aria-hidden="true" />
                42 Marka · 325 Model
              </span>
            </div>

            <p className="gf__desc">
              Türkiye&apos;deki yetkili distribütörlerin sıfır kilometre anahtar teslim fiyat
              listelerini, kampanyaları ve 2026 ÖTV/MTV maliyetlerini sade ve doğrulanmış
              verilerle takip edin.
            </p>

            <button
              type="button"
              onClick={openQuickSearch}
              className="gf__search-btn"
              aria-label="Hızlı araç veya marka araması aç"
            >
              <Search size={14} className="gf__search-icon" aria-hidden="true" />
              <span>Marka veya model ara…</span>
              <kbd className="gf__kbd">Ctrl K</kbd>
            </button>
          </div>

          {/* Platform */}
          <nav className="gf__col" aria-label="Platform">
            <h2 className="gf__heading">Platform</h2>
            <ul className="gf__list">
              {PLATFORM_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`gf__link${pathname === item.href ? ' gf__link--active' : ''}`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Tools */}
          <nav className="gf__col" aria-label="Hesaplama ve Analiz">
            <h2 className="gf__heading">Hesaplama &amp; Analiz</h2>
            <ul className="gf__list">
              {TOOL_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`gf__link${pathname === item.href ? ' gf__link--active' : ''}`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Popular Brands */}
          <nav className="gf__col" aria-label="Popüler Markalar">
            <h2 className="gf__heading">Popüler Markalar</h2>
            <ul className="gf__brands">
              {POPULAR_BRANDS.map((b) => (
                <li key={b.slug}>
                  <Link href={`/fiyatlar/${b.slug}`} className="gf__brand-link">
                    {b.name}
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/markalar" className="gf__all-brands">
              <span>Tüm 42 markayı gör</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </nav>
        </div>

        {/* Bottom Legal & Utility Bar */}
        <div className="gf__bottom">
          <div className="gf__meta">
            <span className="gf__copy">&copy; {new Date().getFullYear()} FiyatVer</span>
            <span className="gf__sep" aria-hidden="true">·</span>
            <Link href="/gizlilik" className="gf__link">Gizlilik</Link>
            <span className="gf__sep" aria-hidden="true">·</span>
            <Link href="/kullanim-kosullari" className="gf__link">Kullanım Koşulları</Link>
            <span className="gf__sep" aria-hidden="true">·</span>
            <p className="gf__disclaimer">
              Veriler resmi distribütörlerin kamuya açık tavsiye edilen fiyat listelerinden derlenir; bilgi amaçlıdır.
            </p>
          </div>

          <button
            type="button"
            onClick={scrollToTop}
            className="gf__top-btn"
            aria-label="Sayfanın başına dön"
          >
            <span>Başa dön</span>
            <ArrowUp size={13} aria-hidden="true" />
          </button>
        </div>
      </div>
    </footer>
  );
}
