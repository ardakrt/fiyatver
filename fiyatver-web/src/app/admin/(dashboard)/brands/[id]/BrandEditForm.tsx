'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, ArrowUpRight, Save } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { updateBrand } from '@/app/admin/(dashboard)/actions';

interface Brand {
  id: string;
  name: string;
  slug: string;
}

export default function BrandEditForm({ brand }: { brand: Brand }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(brand.name);
  const [slug, setSlug] = useState(brand.slug);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      try {
        const result = await updateBrand(brand.id, formData);
        if (result?.error) {
          setError(result.error);
          return;
        }
        router.push('/admin/brands');
        router.refresh();
      } catch {
        setError('Güncelleme başarısız oldu.');
      }
    });
  };

  return (
    <div className="adm-page adm-form-shell">
      <header className="adm-page-head">
        <div>
          <Link href="/admin/brands" className="adm-btn adm-btn--sm" style={{ marginBottom: '0.6rem' }}>
            <ArrowLeft size={14} /> Markalara Dön
          </Link>
          <h1 className="adm-title">{brand.name} — Marka Ayarları</h1>
          <p className="adm-subtitle">
            Marka adını ve web adresi yapısını güncelleyebilirsiniz.
          </p>
        </div>

        <div className="adm-head-actions">
          <Link href={`/admin/models?brand=${encodeURIComponent(brand.slug)}`} className="adm-btn">
            Modellerini Gör
          </Link>
          <Link href={`/fiyatlar/${brand.slug}`} target="_blank" className="adm-btn">
            <span>Sitede Aç</span>
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </header>

      {error && (
        <div className="adm-alert" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="adm-sheet">
        <div className="adm-sheet__head">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{ width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <BrandLogo name={name || brand.name} slug={slug || brand.slug} />
            </div>
            <span className="adm-sheet__title">{name || brand.name}</span>
          </div>
        </div>

        <div className="adm-sheet__body adm-form-grid">
          <div className="adm-field">
            <label htmlFor="edit-brand-name" className="adm-label">
              Marka Adı
            </label>
            <input
              id="edit-brand-name"
              name="name"
              type="text"
              className="adm-input"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="adm-field">
            <label htmlFor="edit-brand-slug" className="adm-label">
              Web Adresi Kısa Adı
            </label>
            <input
              id="edit-brand-slug"
              name="slug"
              type="text"
              className="adm-input"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
            />
            <span className="adm-hint">
              Canlı sayfa adresi: <strong>/fiyatlar/{slug}</strong>
            </span>
          </div>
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
          <button type="submit" className="adm-btn adm-btn--primary" disabled={isPending}>
            <Save size={15} />
            <span>{isPending ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
