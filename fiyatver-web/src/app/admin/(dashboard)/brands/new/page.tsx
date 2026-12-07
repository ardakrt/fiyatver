'use client';

import { useState } from 'react';
import { createBrand } from '../../actions';
import { ArrowLeft, Building2 } from 'lucide-react';
import Link from 'next/link';

export default function NewBrandPage() {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');

  const slugify = (text: string) =>
    text.toLowerCase().replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g')
      .replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ı/g, 'i').replace(/İ/g, 'i')
      .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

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
    <div className="bf">
      <div className="bf-header">
        <Link href="/admin/brands" className="bf-back">
          <ArrowLeft size={16} />
        </Link>
        <div>
          <h1 className="bf-title">Yeni Marka</h1>
          <p className="bf-sub">Sisteme yeni bir araç markası ekleyin</p>
        </div>
      </div>

      <div className="bf-card">
        <div className="bf-card__icon">
          <Building2 size={20} />
        </div>

        {error && <div className="bf-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="bf-field">
            <label className="bf-label">Marka Adı</label>
            <input aria-label='Girdi alanı'
              name="name"
              type="text"
              className="bf-input"
              placeholder="Örn: Toyota"
              required
              value={name}
              onChange={e => {
                setName(e.target.value);
                setSlug(slugify(e.target.value));
              }}
            />
          </div>
          <div className="bf-field">
            <label className="bf-label">Slug</label>
            <div className="bf-slug-wrap">
              <span className="bf-slug-prefix">/</span>
              <input aria-label='Girdi alanı'
                name="slug"
                type="text"
                className="bf-input bf-input--slug"
                placeholder="toyota"
                required
                value={slug}
                onChange={e => setSlug(e.target.value)}
              />
            </div>
            <span className="bf-hint">URL&apos;de görünecek isim, otomatik oluşturulur</span>
          </div>

          {name && (
            <div className="bf-preview">
              <span className="bf-preview__label">Önizleme</span>
              <div className="bf-preview__card">
                <div className="bf-preview__avatar">{name[0]}</div>
                <div>
                  <div className="bf-preview__name">{name}</div>
                  <div className="bf-preview__slug">/{slug}</div>
                </div>
              </div>
            </div>
          )}

          <div className="bf-actions">
            <Link href="/admin/brands" className="bf-btn bf-btn--ghost">İptal</Link>
            <button type="submit" className="bf-btn bf-btn--primary" disabled={loading}>
              {loading ? 'Kaydediliyor...' : 'Marka Oluştur'}
            </button>
          </div>
        </form>
      </div>

    </div>
  );
}
