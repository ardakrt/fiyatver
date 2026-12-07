'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AlertCircle, Trash2 } from 'lucide-react';
import { createBrand, deleteBrand, setBrandActive, updateBrand } from '../actions';
import { ActiveSwitch, ConfirmButton, useAdminAction } from '../_components/client';
import { SITE_HOST, slugify } from './_lib';

export function BrandActiveSwitch({ id, name, checked }: { id: string; name: string; checked: boolean }) {
  const { run } = useAdminAction();
  return (
    <ActiveSwitch
      checked={checked}
      label={`${name} sitede yayında`}
      onChange={(next) => run(() => setBrandActive(id, next), { success: next ? `${name} yayına alındı` : `${name} yayından kaldırıldı` })}
    />
  );
}

interface BrandValues {
  name: string;
  slug: string;
  isActive: boolean;
}

export function BrandForm({
  id,
  initial,
  section = 'fiyatlar',
}: {
  id?: string;
  initial: BrandValues;
  section?: 'fiyatlar' | 'motosiklet';
}) {
  const router = useRouter();
  const { run, pending } = useAdminAction();
  const [values, setValues] = useState<BrandValues>(initial);
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(id);
  const dirty = values.name !== initial.name || values.slug !== initial.slug || values.isActive !== initial.isActive;
  const effectiveSlug = values.slug.trim() || slugify(values.name);

  const set = <K extends keyof BrandValues>(key: K, value: BrandValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setError(null);
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(null);
    const r = id
      ? await run(() => updateBrand(id, fd), {
          success: 'Marka kaydedildi',
          onSuccess: () => setValues((v) => ({ ...v, name: v.name.trim(), slug: v.slug.trim() || slugify(v.name) })),
        })
      : await run(() => createBrand(fd), {
          success: 'Marka eklendi',
          refresh: false,
          onSuccess: (res) => router.push(`/admin/brands/${res.id}`),
        });
    if (r.error) setError(r.error);
  };

  return (
    <form className="fa-panel" onSubmit={onSubmit} noValidate>
      <div className="fa-panel__head">
        <h2 className="fa-panel__title">{isEdit ? 'Marka bilgileri' : 'Yeni marka'}</h2>
      </div>
      <div className="fa-panel__body fa-form">
        {error ? (
          <div className="fa-notice" data-tone="err" role="alert">
            <AlertCircle aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="fa-form__row">
          <label className="fa-field">
            <span className="fa-field__label">Marka adı</span>
            <input
              className="fa-input"
              name="name"
              value={values.name}
              onChange={(e) => set('name', e.target.value)}
              maxLength={80}
              required
              autoComplete="off"
              placeholder="Örn. Toyota"
            />
          </label>
          <label className="fa-field">
            <span className="fa-field__label">Web adresi</span>
            <input
              className="fa-input"
              name="slug"
              value={values.slug}
              onChange={(e) => set('slug', e.target.value.toLowerCase())}
              maxLength={80}
              autoComplete="off"
              spellCheck={false}
              placeholder={slugify(values.name) || 'toyota'}
            />
            <span className="fa-field__hint">Boş bırakırsanız addan üretilir</span>
          </label>
        </div>

        <p className="fa-bm-slug" aria-live="polite">
          Sitedeki adresi:{' '}
          <span>
            {SITE_HOST}/{section}/{effectiveSlug || '…'}
          </span>
        </p>

        <div className="fa-field">
          <span className="fa-field__label" id="brand-active-label">
            Yayında
          </span>
          <div className="fa-bm-switch">
            <button
              type="button"
              role="switch"
              className="fa-switch"
              aria-checked={values.isActive}
              aria-labelledby="brand-active-label"
              onClick={() => set('isActive', !values.isActive)}
            />
            <span className="fa-field__hint">
              {values.isActive ? 'Marka ve yayındaki modelleri sitede görünür.' : 'Marka sitede gizlenir; verileri korunur.'}
            </span>
          </div>
          <input type="hidden" name="isActive" value={values.isActive ? 'true' : 'false'} />
        </div>
      </div>
      <div className="fa-panel__foot">
        {isEdit ? (
          <button
            type="button"
            className="fa-btn"
            disabled={!dirty || pending}
            onClick={() => {
              setValues(initial);
              setError(null);
            }}
          >
            Vazgeç
          </button>
        ) : (
          <Link href="/admin/brands" className="fa-btn">
            Vazgeç
          </Link>
        )}
        <button type="submit" className="fa-btn fa-btn--primary" disabled={pending || (isEdit && !dirty)}>
          {pending ? 'Kaydediliyor…' : isEdit ? 'Değişiklikleri kaydet' : 'Markayı ekle'}
        </button>
      </div>
    </form>
  );
}

export function BrandDangerZone({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const { run } = useAdminAction();
  return (
    <div className="fa-danger">
      <div className="fa-danger__copy">
        <strong>Markayı sil</strong>
        <span>Tüm modelleri, paketleri ve fiyat geçmişi kalıcı olarak silinir. Geçici olarak gizlemek için yayından kaldırın.</span>
      </div>
      <ConfirmButton
        title={`${name} silinsin mi?`}
        confirmLabel="Markayı kalıcı olarak sil"
        description={
          <>
            <p style={{ margin: 0 }}>
              <strong style={{ color: 'var(--fa-ink)' }}>{name}</strong> markasına ait tüm modeller, paketler ve fiyat geçmişi kalıcı olarak silinir. Bu
              işlem geri alınamaz.
            </p>
            <p style={{ margin: 0 }}>Markayı yalnızca sitede gizlemek istiyorsanız silmek yerine yayından kaldırın.</p>
          </>
        }
        onConfirm={() =>
          run(() => deleteBrand(id), { success: `${name} silindi`, refresh: false, onSuccess: () => router.push('/admin/brands') })
        }
      >
        <Trash2 aria-hidden="true" />
        Sil
      </ConfirmButton>
    </div>
  );
}
