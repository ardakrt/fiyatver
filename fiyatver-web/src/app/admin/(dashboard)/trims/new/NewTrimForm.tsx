'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, ChevronRight, Plus } from 'lucide-react';
import { CustomSelect } from '@/components/ui/custom-select';
import { createTrim } from '../../actions';
import { BrandMark } from '../../_components/BrandMark';
import { useAdminAction } from '../../_components/client';
import { Badge } from '../../_components/ui';
import { CATEGORY_LABEL, fmtNum } from '../../_lib/format';
import { TrimBasicFields, TrimTechFields } from '../TrimFields';

export interface BrandGroup {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  models: Array<{ id: string; name: string; isActive: boolean; category: string; activeTrims: number }>;
}

function findModel(groups: BrandGroup[], id: string) {
  for (const g of groups) {
    const m = g.models.find((x) => x.id === id);
    if (m) return { brand: g, model: m };
  }
  return null;
}

export function NewTrimForm({ groups, preselect }: { groups: BrandGroup[]; preselect: string }) {
  const router = useRouter();
  const { run, pending } = useAdminAction();
  const [modelId, setModelId] = useState(preselect);
  const [error, setError] = useState<string | null>(null);

  const selected = findModel(groups, modelId);

  return (
    <div className="fa-grid-form">
      <form
        className="fa-panel"
        onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const mid = String(fd.get('modelId') ?? '');
          setError(null);
          if (!mid) {
            setError('Paketin ekleneceği modeli seçin.');
            return;
          }
          const res = await run(() => createTrim(fd), {
            success: 'Paket eklendi',
            refresh: false,
            onSuccess: () => router.push(`/admin/trims?model=${encodeURIComponent(mid)}`),
          });
          if (res.error) setError(res.error);
        }}
      >
        <div className="fa-panel__head">
          <h2 className="fa-panel__title">Paket bilgileri</h2>
        </div>
        <div className="fa-panel__body">
          {error ? (
            <div className="fa-notice" data-tone="err" role="alert">
              {error}
            </div>
          ) : null}
          <div className="fa-form">
            <div className="fa-field">
              <label className="fa-field__label" htmlFor="new-trim-model">
                Model
              </label>
              <CustomSelect
                id="new-trim-model"
                name="modelId"
                variant="admin"
                fullWidth
                align="stretch"
                required
                searchable
                searchPlaceholder="Marka veya model ara..."
                ariaLabel="Model"
                value={modelId}
                onChange={(val) => setModelId(val)}
                options={[
                  { value: '', label: 'Model seçin…' },
                  ...groups.flatMap((g) => {
                    const groupName = g.isActive ? g.name : `${g.name} (yayında değil)`;
                    return g.models.map((m) => ({
                      value: m.id,
                      group: groupName,
                      label: `${g.name} ${m.name}${m.isActive ? '' : ' (yayında değil)'}`,
                    }));
                  }),
                ]}
              />
            </div>

            <TrimBasicFields idPrefix="new-trim" />

            <div className="fa-form__row">
              <div className="fa-field">
                <label className="fa-field__label" htmlFor="new-trim-amount">
                  İlk liste fiyatı (₺)
                </label>
                <input id="new-trim-amount" className="fa-input" name="amount" inputMode="numeric" autoComplete="off" placeholder="Örn. 1.845.000" />
                <span className="fa-field__hint">Boş bırakırsanız paket fiyatsız eklenir.</span>
              </div>
              <div className="fa-field">
                <label className="fa-field__label" htmlFor="new-trim-campaign">
                  Kampanyalı fiyat (₺)
                </label>
                <input id="new-trim-campaign" className="fa-input" name="campaignAmount" inputMode="numeric" autoComplete="off" placeholder="İsteğe bağlı" />
                <span className="fa-field__hint">Liste fiyatından düşük olmalı.</span>
              </div>
            </div>

            <details className="fa-disclosure">
              <summary>
                <ChevronRight aria-hidden="true" />
                Teknik bilgiler <small>Motor gücü, hacim, menzil, tüketim…</small>
              </summary>
              <div className="fa-disclosure__body">
                <TrimTechFields idPrefix="new-trim" />
              </div>
            </details>
          </div>
        </div>
        <div className="fa-panel__foot">
          <Link href={modelId ? `/admin/trims?model=${encodeURIComponent(modelId)}` : '/admin/trims'} className="fa-btn" aria-disabled={pending ? 'true' : undefined}>
            Vazgeç
          </Link>
          <button type="submit" className="fa-btn fa-btn--primary" disabled={pending} data-busy={pending ? 'true' : undefined}>
            <Plus aria-hidden="true" />
            {pending ? 'Ekleniyor…' : 'Paketi ekle'}
          </button>
        </div>
      </form>

      <aside className="fa-panel" aria-label="Seçili model">
        <div className="fa-panel__head">
          <h2 className="fa-panel__title">Seçili model</h2>
        </div>
        <div className="fa-panel__body">
          {selected ? (
            <>
              <span className="fa-cell-main">
                <BrandMark name={selected.brand.name} slug={selected.brand.slug} size={32} />
                <span className="fa-cell-copy">
                  <span className="fa-cell-title">
                    {selected.brand.name} {selected.model.name}
                  </span>
                  <span className="fa-cell-sub">{CATEGORY_LABEL[selected.model.category] ?? selected.model.category}</span>
                </span>
              </span>
              <dl className="fa-dl">
                <dt>Durum</dt>
                <dd>
                  {selected.model.isActive && selected.brand.isActive ? <Badge tone="ok">Yayında</Badge> : <Badge tone="outline">Yayında değil</Badge>}
                </dd>
                <dt>Satıştaki paket</dt>
                <dd>{fmtNum(selected.model.activeTrims)}</dd>
              </dl>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Link className="fa-link" href={`/admin/trims?model=${encodeURIComponent(selected.model.id)}&status=all`}>
                  Bu modelin paketleri <ArrowRight aria-hidden="true" />
                </Link>
                <Link className="fa-link" href={`/admin/models/${selected.model.id}`}>
                  Model sayfası <ArrowRight aria-hidden="true" />
                </Link>
              </div>
            </>
          ) : (
            <p className="fa-help">Bir model seçtiğinizde mevcut paket sayısı ve yayın durumu burada görünür. Aynı paketi iki kez eklememek için önce modelin paketlerine göz atın.</p>
          )}
        </div>
      </aside>
    </div>
  );
}
