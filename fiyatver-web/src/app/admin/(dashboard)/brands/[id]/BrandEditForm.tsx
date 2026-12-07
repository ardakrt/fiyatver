'use client';

import { useState, useTransition } from 'react';
import { updateBrand } from '@/app/admin/(dashboard)/actions';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Save, Building2 } from 'lucide-react';
import Link from 'next/link';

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
    <div className="bf">
      <div className="bf-header">
        <Link href="/admin/brands" className="bf-back">
          <ArrowLeft size={16} />
        </Link>
        <div>
          <h1 className="bf-title">Marka Düzenle</h1>
          <p className="bf-sub">{brand.name} markasını düzenliyorsunuz</p>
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
              required
              value={name}
              onChange={e => setName(e.target.value)}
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
                required
                value={slug}
                onChange={e => setSlug(e.target.value)}
              />
            </div>
            <span className="bf-hint">URL&apos;de görünecek isim</span>
          </div>

          <div className="bf-actions">
            <Link href="/admin/brands" className="bf-btn bf-btn--ghost">İptal</Link>
            <button type="submit" className="bf-btn bf-btn--primary" disabled={isPending}>
              <Save size={15} />
              {isPending ? 'Kaydediliyor...' : 'Kaydet'}
            </button>
          </div>
        </form>
      </div>

    </div>
  );
}
