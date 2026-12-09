'use client';

/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AlertCircle, ImageOff, Trash2 } from 'lucide-react';
import { CustomSelect } from '@/components/ui/custom-select';
import { createModel, deleteModel, setModelActive, updateModel } from '../actions';
import { ActiveSwitch, ConfirmButton, useAdminAction } from '../_components/client';
import { BODY_LABEL, CATEGORY_LABEL } from '../_lib/format';
import { CATEGORY_ORDER, SITE_HOST, bodiesFor, slugify } from '../brands/_lib';

export function ModelActiveSwitch({ id, name, checked }: { id: string; name: string; checked: boolean }) {
  const { run } = useAdminAction();
  return (
    <ActiveSwitch
      checked={checked}
      label={`${name} sitede yayında`}
      onChange={(next) => run(() => setModelActive(id, next), { success: next ? `${name} yayına alındı` : `${name} yayından kaldırıldı` })}
    />
  );
}

export interface ModelValues {
  brandId: string;
  vehicleCategory: string;
  name: string;
  slug: string;
  bodyType: string;
  trunkVolumeL: string;
  imageUrl: string;
  isActive: boolean;
}

export interface BrandOption {
  id: string;
  name: string;
  slug: string;
}

function sameValues(a: ModelValues, b: ModelValues) {
  return (Object.keys(a) as Array<keyof ModelValues>).every((k) => a[k] === b[k]);
}

export function ModelForm({
  id,
  initial,
  brands,
  brandName,
}: {
  /** Present in edit mode. */
  id?: string;
  initial: ModelValues;
  /** Brand choices (create mode) or the single fixed brand (edit mode). */
  brands: BrandOption[];
  brandName?: string;
}) {
  const router = useRouter();
  const { run, pending } = useAdminAction();
  const [values, setValues] = useState<ModelValues>(initial);
  const [error, setError] = useState<string | null>(null);
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const isEdit = Boolean(id);
  const dirty = !sameValues(values, initial);
  const isMoto = values.vehicleCategory === 'Motosiklet';
  const brand = brands.find((b) => b.id === values.brandId);
  const effectiveSlug = values.slug.trim() || slugify(values.name);
  const imageUrl = values.imageUrl.trim();

  const set = <K extends keyof ModelValues>(key: K, value: ModelValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setError(null);
  };

  const onCategory = (next: string) => {
    setValues((v) => ({ ...v, vehicleCategory: next, bodyType: bodiesFor(next).includes(v.bodyType) ? v.bodyType : '' }));
    setError(null);
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(null);
    const r = id
      ? await run(() => updateModel(id, fd), {
          success: 'Model kaydedildi',
          onSuccess: () =>
            setValues((v) => ({ ...v, name: v.name.trim(), slug: v.slug.trim() || slugify(v.name), imageUrl: v.imageUrl.trim(), trunkVolumeL: v.trunkVolumeL.trim() })),
        })
      : await run(() => createModel(fd), {
          success: 'Model eklendi',
          refresh: false,
          onSuccess: (res) => router.push(`/admin/models/${res.id}`),
        });
    if (r.error) setError(r.error);
  };

  return (
    <form className="fa-panel" onSubmit={onSubmit} noValidate>
      <div className="fa-panel__head">
        <h2 className="fa-panel__title">{isEdit ? 'Model bilgileri' : 'Yeni model'}</h2>
      </div>
      <div className="fa-panel__body fa-form">
        {error ? (
          <div className="fa-notice" data-tone="err" role="alert">
            <AlertCircle aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="fa-form__row">
          {isEdit ? (
            <div className="fa-field">
              <span className="fa-field__label">Marka</span>
              <input className="fa-input" value={brandName ?? brand?.name ?? ''} readOnly aria-readonly="true" tabIndex={-1} aria-label="Marka" />
            </div>
          ) : (
            <div className="fa-field">
              <label className="fa-field__label" htmlFor="model-brand-select">
                Marka
              </label>
              <CustomSelect
                id="model-brand-select"
                name="brandId"
                variant="admin"
                fullWidth
                align="stretch"
                required
                searchable="auto"
                searchPlaceholder="Marka ara..."
                ariaLabel="Marka"
                value={values.brandId}
                onChange={(val) => set('brandId', val)}
                options={[
                  { value: '', label: 'Marka seçin' },
                  ...brands.map((b) => ({ value: b.id, label: b.name })),
                ]}
              />
            </div>
          )}
          <div className="fa-field">
            <label className="fa-field__label" htmlFor="model-category-select">
              Araç sınıfı
            </label>
            <CustomSelect
              id="model-category-select"
              name="vehicleCategory"
              variant="admin"
              fullWidth
              align="stretch"
              searchable={false}
              ariaLabel="Araç sınıfı"
              value={values.vehicleCategory}
              onChange={(val) => onCategory(val)}
              options={CATEGORY_ORDER.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))}
            />
          </div>
        </div>

        <div className="fa-form__row">
          <label className="fa-field">
            <span className="fa-field__label">Model adı</span>
            <input
              className="fa-input"
              name="name"
              value={values.name}
              onChange={(e) => set('name', e.target.value)}
              maxLength={120}
              required
              autoComplete="off"
              placeholder={isMoto ? 'Örn. MT-07' : 'Örn. Corolla'}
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
              placeholder={slugify(values.name) || (isMoto ? 'mt-07' : 'corolla')}
            />
            <span className="fa-field__hint">Boş bırakırsanız addan üretilir</span>
          </label>
        </div>

        <p className="fa-bm-slug" aria-live="polite">
          Sitedeki adresi:{' '}
          <span>
            {SITE_HOST}/{isMoto ? 'motosiklet' : 'fiyatlar'}/{brand?.slug ?? '…'}/{effectiveSlug || '…'}
          </span>
        </p>

        <div className="fa-form__row">
          <div className="fa-field">
            <label className="fa-field__label" htmlFor="model-body-select">
              Gövde tipi
            </label>
            <CustomSelect
              id="model-body-select"
              name="bodyType"
              variant="admin"
              fullWidth
              align="stretch"
              searchable="auto"
              searchPlaceholder="Gövde tipi ara..."
              ariaLabel="Gövde tipi"
              value={values.bodyType}
              onChange={(val) => set('bodyType', val)}
              options={[
                { value: '', label: 'Belirtilmemiş' },
                ...bodiesFor(values.vehicleCategory).map((b) => ({
                  value: b,
                  label: BODY_LABEL[b] ?? b,
                })),
              ]}
            />
          </div>
          {isMoto ? (
            <input type="hidden" name="trunkVolumeL" value={values.trunkVolumeL} />
          ) : (
            <label className="fa-field">
              <span className="fa-field__label">{values.vehicleCategory === 'Ticari' ? 'Yük hacmi (litre)' : 'Bagaj hacmi (litre)'}</span>
              <input
                className="fa-input"
                name="trunkVolumeL"
                inputMode="numeric"
                value={values.trunkVolumeL}
                onChange={(e) => set('trunkVolumeL', e.target.value.replace(/[^\d]/g, ''))}
                placeholder="Örn. 470"
                autoComplete="off"
              />
            </label>
          )}
        </div>

        <label className="fa-field">
          <span className="fa-field__label">Stüdyo görseli adresi</span>
          <input
            className="fa-input"
            name="imageUrl"
            type="url"
            inputMode="url"
            value={values.imageUrl}
            onChange={(e) => set('imageUrl', e.target.value)}
            maxLength={500}
            spellCheck={false}
            autoComplete="off"
            placeholder="https://… veya /images/…"
          />
          <span className="fa-field__hint">Arka planı sade, aracı yandan gösteren bir görsel tercih edin.</span>
        </label>
        <div className="fa-preview" aria-label="Görsel önizleme">
          {!imageUrl ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <ImageOff size={16} aria-hidden="true" />
              Görsel yok
            </span>
          ) : brokenSrc === imageUrl ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--fa-up)' }}>
              <ImageOff size={16} aria-hidden="true" />
              Görsel yüklenemedi. Adresi kontrol edin.
            </span>
          ) : (
            <img key={imageUrl} src={imageUrl} alt="Stüdyo görseli önizlemesi" onError={() => setBrokenSrc(imageUrl)} />
          )}
        </div>

        {isEdit ? (
          <div className="fa-field">
            <span className="fa-field__label" id="model-active-label">
              Yayında
            </span>
            <div className="fa-bm-switch">
              <button
                type="button"
                role="switch"
                className="fa-switch"
                aria-checked={values.isActive}
                aria-labelledby="model-active-label"
                onClick={() => set('isActive', !values.isActive)}
              />
              <span className="fa-field__hint">
                {values.isActive ? 'Model ve satıştaki paketleri sitede görünür.' : 'Model sitede gizlenir; paketleri ve fiyat geçmişi korunur.'}
              </span>
            </div>
            <input type="hidden" name="isActive" value={values.isActive ? 'true' : 'false'} />
          </div>
        ) : null}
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
          <Link href="/admin/models" className="fa-btn">
            Vazgeç
          </Link>
        )}
        <button type="submit" className="fa-btn fa-btn--primary" disabled={pending || (isEdit && !dirty)}>
          {pending ? 'Kaydediliyor…' : isEdit ? 'Değişiklikleri kaydet' : 'Modeli ekle'}
        </button>
      </div>
    </form>
  );
}

export function ModelDangerZone({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const { run } = useAdminAction();
  return (
    <div className="fa-danger">
      <div className="fa-danger__copy">
        <strong>Modeli sil</strong>
        <span>Tüm paketleri, fiyat geçmişi, favorileri ve fiyat alarmları kalıcı olarak silinir. Geçici olarak gizlemek için yayından kaldırın.</span>
      </div>
      <ConfirmButton
        title={`${name} silinsin mi?`}
        confirmLabel="Modeli kalıcı olarak sil"
        description={
          <>
            <p style={{ margin: 0 }}>
              <strong style={{ color: 'var(--fa-ink)' }}>{name}</strong> modeline ait tüm paketler, fiyat geçmişi, üyelerin favorileri ve fiyat alarmları
              kalıcı olarak silinir. Bu işlem geri alınamaz.
            </p>
            <p style={{ margin: 0 }}>Modeli yalnızca sitede gizlemek istiyorsanız silmek yerine yayından kaldırın.</p>
          </>
        }
        onConfirm={() =>
          run(() => deleteModel(id), { success: `${name} silindi`, refresh: false, onSuccess: () => router.push('/admin/models') })
        }
      >
        <Trash2 aria-hidden="true" />
        Sil
      </ConfirmButton>
    </div>
  );
}
