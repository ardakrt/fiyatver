'use client';

import Image from 'next/image';
import { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, Car, Plus } from 'lucide-react';
import { BODY_TYPE_LABELS, VEHICLE_CATEGORY_LABELS } from '@/lib/vehicle-specs';
import { createModel } from '../../actions';

interface Brand {
  id: string;
  name: string;
}

export default function NewModelClient({ brands }: { brands: Brand[] }) {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imgBroken, setImgBroken] = useState(false);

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
    const result = await createModel(formData);
    if (result?.error) {
      setError(result.error);
      setLoading(false);
    }
  };

  return (
    <div className="adm-page adm-form-shell">
      <header className="adm-page-head">
        <div>
          <Link href="/admin/models" className="adm-btn adm-btn--sm" style={{ marginBottom: '0.6rem' }}>
            <ArrowLeft size={14} /> Modellere Dön
          </Link>
          <h1 className="adm-title">Yeni Araç Modeli Ekle</h1>
          <p className="adm-subtitle">
            Seçtiğiniz markanın altına yeni bir binek otomobil, hafif ticari veya motosiklet modeli tanımlayın.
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
            <label htmlFor="new-model-brand" className="adm-label">
              Marka
            </label>
            <select id="new-model-brand" name="brandId" className="adm-select" required>
              <option value="">Marka seçin...</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="adm-field">
            <label htmlFor="new-model-cat" className="adm-label">
              Araç Sınıfı
            </label>
            <select id="new-model-cat" name="vehicleCategory" defaultValue="Binek" className="adm-select">
              {Object.entries(VEHICLE_CATEGORY_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="adm-field">
            <label htmlFor="new-model-name" className="adm-label">
              Model Adı
            </label>
            <input
              id="new-model-name"
              name="name"
              type="text"
              className="adm-input"
              placeholder="Örn: Corolla Cross"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSlug(slugify(e.target.value));
              }}
            />
          </div>

          <div className="adm-field">
            <label htmlFor="new-model-slug" className="adm-label">
              Web Adresi Kısa Adı
            </label>
            <input
              id="new-model-slug"
              name="slug"
              type="text"
              className="adm-input"
              placeholder="corolla-cross"
              required
              value={slug}
              onChange={(e) => setSlug(slugify(e.target.value))}
            />
            <span className="adm-hint">Model sayfa adresinde kullanılır</span>
          </div>

          <div className="adm-field">
            <label htmlFor="new-model-body" className="adm-label">
              Gövde Tipi
            </label>
            <select id="new-model-body" name="bodyType" defaultValue="" className="adm-select">
              <option value="">Model adından otomatik algıla</option>
              {Object.entries(BODY_TYPE_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="adm-field">
            <label htmlFor="new-model-trunk" className="adm-label">
              Bagaj / Yükleme Hacmi (Litre)
            </label>
            <input
              id="new-model-trunk"
              name="trunkVolumeL"
              type="number"
              min={0}
              max={20000}
              className="adm-input"
              placeholder="Örn: 487"
            />
          </div>

          <div className="adm-field adm-field--full">
            <label htmlFor="new-model-img" className="adm-label">
              Stüdyo Araç Görseli Adresi (Opsiyonel)
            </label>
            <input
              id="new-model-img"
              name="imageUrl"
              type="url"
              className="adm-input"
              placeholder="https://..."
              value={imageUrl}
              onChange={(e) => {
                setImageUrl(e.target.value);
                setImgBroken(false);
              }}
            />
            <span className="adm-hint">Şeffaf arka planlı PNG veya WEBP stüdyo fotoğrafı önerilir</span>
          </div>

          {imageUrl.trim() && (
            <div className="adm-field adm-field--full">
              <span className="adm-label">Görsel Önizlemesi</span>
              <div className="adm-car-thumb" style={{ width: '100%', height: 170 }}>
                {!imgBroken ? (
                  <Image
                    src={imageUrl}
                    alt={name || 'Araç önizleme'}
                    fill
                    sizes="640px"
                    style={{ objectFit: 'contain', padding: '12px' }}
                    unoptimized
                    onError={() => setImgBroken(true)}
                  />
                ) : (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem' }}>
                    <Car size={16} /> Görsel adresi yüklenemedi
                  </span>
                )}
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
          <Link href="/admin/models" className="adm-btn">
            Vazgeç
          </Link>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={loading}>
            <Plus size={15} />
            <span>{loading ? 'Oluşturuluyor...' : 'Modeli Oluştur'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
