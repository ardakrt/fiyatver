'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, Plus } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { createBrand } from '../../actions';

export default function NewBrandPage() {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');

  const slugify = (text: string) =>
    text
      .toLowerCase()
      .replace(/ş/g, 's')
      .replace(/ç/g, 'c')
      .replace(/ğ/g, 'g')
      .replace(/ü/g, 'u')
      .replace(/ö/g, 'o')
      .replace(/ı/g, 'i')
      .replace(/İ/g, 'i')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const formData = new FormData(e.currentTarget);
    const result = await createBrand(formData);
    if (result?.error) {
      setError(result.error);
      setLoading(false);
    }
  };

  return (
    <div className="adm-page adm-form-shell">
      <header className="adm-page-head">
        <div>
          <Link href="/admin/brands" className="adm-btn adm-btn--sm" style={{ marginBottom: '0.6rem' }}>
            <ArrowLeft size={14} /> Markalara Dön
          </Link>
          <h1 className="adm-title">Yeni Marka Tanımla</h1>
          <p className="adm-subtitle">
            Kataloğa yeni bir otomobil, hafif ticari veya motosiklet markası ekleyin.
          </p>
        </div>
      </header>

      {error && (
        <div className="adm-alert" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="adm-sheet">
        <div className="adm-sheet__body adm-form-grid">
          <div className="adm-field">
            <label htmlFor="brand-name" className="adm-label">
              Marka Adı
            </label>
            <input
              id="brand-name"
              name="name"
              type="text"
              className="adm-input"
              placeholder="Örn: Porsche"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSlug(slugify(e.target.value));
              }}
            />
            <span className="adm-hint">Sitede ve listelerde görünecek resmi marka adı</span>
          </div>

          <div className="adm-field">
            <label htmlFor="brand-slug" className="adm-label">
              Web Adresi Kısa Adı
            </label>
            <input
              id="brand-slug"
              name="slug"
              type="text"
              className="adm-input"
              placeholder="porsche"
              required
              value={slug}
              onChange={(e) => setSlug(slugify(e.target.value))}
            />
            <span className="adm-hint">
              Sayfa adresi: <strong>/fiyatlar/{slug || 'marka-adi'}</strong>
            </span>
          </div>

          {name && (
            <div className="adm-field adm-field--full">
              <span className="adm-label">Vitrin Kartı Önizlemesi</span>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  padding: '0.85rem 1rem',
                  borderRadius: '12px',
                  background: 'var(--adm-surface-2)',
                  border: '1px solid var(--adm-border)',
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    border: '1px solid var(--adm-border)',
                    background: 'var(--adm-surface)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <BrandLogo name={name} slug={slug || 'marka'} />
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>{name}</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--adm-ink-3)' }}>
                    fiyatver.com/fiyatlar/{slug || 'marka'}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div
          style={{
            padding: '0.9rem 1.25rem',
            borderTop: '1px solid var(--adm-border)',
            background: 'var(--adm-surface-2)',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '0.5rem',
          }}
        >
          <Link href="/admin/brands" className="adm-btn">
            Vazgeç
          </Link>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={loading}>
            <Plus size={15} />
            <span>{loading ? 'Kaydediliyor...' : 'Markayı Kaydet'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
