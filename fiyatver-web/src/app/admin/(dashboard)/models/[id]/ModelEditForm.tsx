'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { AlertCircle, ArrowLeft, ArrowUpRight, Car, Save } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { updateModel } from '@/app/admin/(dashboard)/actions';
import { BODY_TYPE_LABELS, VEHICLE_CATEGORY_LABELS } from '@/lib/vehicle-specs';

interface EditableModel {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  vehicleCategory: string;
  bodyType: string | null;
  trunkVolumeL: number | null;
  brand: {
    name: string;
    slug: string;
  };
}

export default function ModelEditForm({ model }: { model: EditableModel }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string>(model.imageUrl ?? '');
  const [previewBroken, setPreviewBroken] = useState(false);

  const handleSubmit = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        const result = await updateModel(model.id, formData);
        if (result?.error) {
          setError(result.error);
          return;
        }
        router.push('/admin/models');
        router.refresh();
      } catch {
        setError('Güncelleme başarısız oldu.');
      }
    });
  };

  const liveHref =
    model.vehicleCategory === 'Motosiklet'
      ? `/motosiklet/${model.brand.slug}/${model.slug}`
      : `/fiyatlar/${model.brand.slug}/${model.slug}`;

  return (
    <div className="adm-page adm-form-shell">
      <header className="adm-page-head">
        <div>
          <Link href="/admin/models" className="adm-btn adm-btn--sm" style={{ marginBottom: '0.6rem' }}>
            <ArrowLeft size={14} /> Modellere Dön
          </Link>
          <h1 className="adm-title">
            {model.brand.name} {model.name}
          </h1>
          <p className="adm-subtitle">
            Model sınıfını, gövde tipini, bagaj hacmini ve vitrin fotoğrafını güncelleyin.
          </p>
        </div>

        <div className="adm-head-actions">
          <Link
            href={`/admin/trims?q=${encodeURIComponent(`${model.brand.name} ${model.name}`)}`}
            className="adm-btn"
          >
            Paket &amp; Fiyatlarını Yönet
          </Link>
          <Link href={liveHref} target="_blank" className="adm-btn">
            <span>Sitede Görüntüle</span>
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

      <form action={handleSubmit} className="adm-sheet">
        <div className="adm-sheet__head">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{ width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <BrandLogo name={model.brand.name} slug={model.brand.slug} />
            </div>
            <span className="adm-sheet__title">
              {model.brand.name} {model.name}
            </span>
          </div>
        </div>

        <div className="adm-sheet__body adm-form-grid">
          <div className="adm-field">
            <label htmlFor="edit-model-brand" className="adm-label">
              Marka
            </label>
            <input
              id="edit-model-brand"
              type="text"
              defaultValue={model.brand.name}
              className="adm-input"
              disabled
              style={{ opacity: 0.65, cursor: 'not-allowed' }}
            />
          </div>

          <div className="adm-field">
            <label htmlFor="edit-model-cat" className="adm-label">
              Araç Sınıfı
            </label>
            <select
              id="edit-model-cat"
              name="vehicleCategory"
              defaultValue={model.vehicleCategory || 'Binek'}
              className="adm-select"
            >
              {Object.entries(VEHICLE_CATEGORY_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="adm-field">
            <label htmlFor="edit-model-name" className="adm-label">
              Model Adı
            </label>
            <input
              id="edit-model-name"
              name="name"
              type="text"
              defaultValue={model.name}
              className="adm-input"
              required
            />
          </div>

          <div className="adm-field">
            <label htmlFor="edit-model-slug" className="adm-label">
              Web Adresi Kısa Adı
            </label>
            <input
              id="edit-model-slug"
              name="slug"
              type="text"
              defaultValue={model.slug}
              className="adm-input"
              required
            />
          </div>

          <div className="adm-field">
            <label htmlFor="edit-model-body" className="adm-label">
              Gövde Tipi
            </label>
            <select
              id="edit-model-body"
              name="bodyType"
              defaultValue={model.bodyType ?? ''}
              className="adm-select"
            >
              <option value="">Belirtilmedi</option>
              {Object.entries(BODY_TYPE_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="adm-field">
            <label htmlFor="edit-model-trunk" className="adm-label">
              Bagaj / Yükleme Hacmi (Litre)
            </label>
            <input
              id="edit-model-trunk"
              name="trunkVolumeL"
              type="number"
              min={0}
              max={20000}
              defaultValue={model.trunkVolumeL ?? ''}
              className="adm-input"
              placeholder="Örn: 520"
            />
          </div>

          <div className="adm-field adm-field--full">
            <label htmlFor="edit-model-img" className="adm-label">
              Stüdyo Araç Görseli Adresi
            </label>
            <input
              id="edit-model-img"
              name="imageUrl"
              type="text"
              value={imagePreviewUrl}
              onChange={(e) => {
                setImagePreviewUrl(e.target.value);
                setPreviewBroken(false);
              }}
              className="adm-input"
              placeholder="https://... veya /cars/..."
            />
          </div>

          <div className="adm-field adm-field--full">
            <span className="adm-label">Canlı Görsel Önizlemesi</span>
            <div className="adm-car-thumb" style={{ width: '100%', height: 180 }}>
              {imagePreviewUrl.trim() && !previewBroken ? (
                <Image
                  src={imagePreviewUrl}
                  alt={`${model.brand.name} ${model.name}`}
                  fill
                  sizes="640px"
                  style={{ objectFit: 'contain', padding: '12px' }}
                  unoptimized
                  onError={() => setPreviewBroken(true)}
                />
              ) : (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem' }}>
                  <Car size={18} />
                  {imagePreviewUrl.trim() ? 'Görsel yüklenemedi' : 'Henüz stüdyo görseli tanımlanmamış'}
                </span>
              )}
            </div>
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
          <Link href="/admin/models" className="adm-btn">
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
