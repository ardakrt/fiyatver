'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  BatteryCharging,
  Fuel,
  Gauge,
  Plus,
  Search,
  Settings2,
  Zap,
} from 'lucide-react';
import { createTrim } from '@/app/admin/(dashboard)/actions';

interface ModelOption {
  id: string;
  name: string;
  brand: { name: string };
}

const FUEL_OPTIONS = [
  { value: 'Benzin', label: 'Benzin', Icon: Fuel },
  { value: 'Hibrit', label: 'Hibrit', Icon: BatteryCharging },
  { value: 'Elektrik', label: 'Elektrik', Icon: Zap },
  { value: 'Dizel', label: 'Dizel', Icon: Gauge },
] as const;

const GEAR_OPTIONS = [
  { value: 'Otomatik', label: 'Otomatik' },
  { value: 'Manuel', label: 'Manuel' },
] as const;

export default function NewTrimClient({ models }: { models: ModelOption[] }) {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [modelId, setModelId] = useState('');
  const [fuel, setFuel] = useState('Benzin');
  const [gear, setGear] = useState('Otomatik');
  const [modelSearch, setModelSearch] = useState('');

  const selectedModel = useMemo(
    () => models.find((m) => m.id === modelId),
    [models, modelId]
  );

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return models.slice(0, 80);
    return models
      .filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.brand.name.toLowerCase().includes(q) ||
          `${m.brand.name} ${m.name}`.toLowerCase().includes(q)
      )
      .slice(0, 80);
  }, [models, modelSearch]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!modelId) {
      setError('Lütfen paketin bağlı olacağı aracı seçin.');
      return;
    }
    setLoading(true);
    setError('');
    const formData = new FormData(e.currentTarget);
    formData.set('fuel', fuel);
    formData.set('gear', gear);
    formData.set('modelId', modelId);
    const result = await createTrim(formData);
    if (result?.error) {
      setError(result.error);
      setLoading(false);
    }
  };

  return (
    <div className="adm-page adm-form-shell">
      <header className="adm-page-head">
        <div>
          <Link href="/admin/trims" className="adm-btn adm-btn--sm" style={{ marginBottom: '0.6rem' }}>
            <ArrowLeft size={14} /> Paketlere Dön
          </Link>
          <h1 className="adm-title">Yeni Donanım Paketi &amp; Fiyat Ekle</h1>
          <p className="adm-subtitle">
            Mevcut bir modele yeni motor/donanım versiyonu ve başlangıç anahtar teslim fiyatını tek adımda ekleyin.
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
          {/* Searchable Model Picker */}
          <div className="adm-field adm-field--full">
            <label htmlFor="trim-model-search" className="adm-label">
              1. Araç Modeli Seçin
            </label>
            <div className="adm-search" style={{ maxWidth: '100%' }}>
              <Search size={15} />
              <input
                id="trim-model-search"
                type="text"
                className="adm-search__input"
                placeholder="Marka veya model yazarak filtreleyin (örn. Renault Clio)..."
                value={modelSearch}
                onChange={(e) => setModelSearch(e.target.value)}
              />
            </div>

            <select
              aria-label="Araç modeli seçimi"
              className="adm-select"
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              required
              style={{ marginTop: '0.4rem' }}
            >
              <option value="">
                Listeden model seçin ({filteredModels.length} eşleşen)...
              </option>
              {filteredModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.brand.name} — {m.name}
                </option>
              ))}
            </select>
            {selectedModel && (
              <span className="adm-hint">
                Seçilen araç: <strong>{selectedModel.brand.name} {selectedModel.name}</strong>
              </span>
            )}
          </div>

          <div className="adm-field">
            <label htmlFor="new-trim-name" className="adm-label">
              Donanım Paketi Adı
            </label>
            <input
              id="new-trim-name"
              name="name"
              type="text"
              className="adm-input"
              placeholder="Örn: Techno Esprit Alpine"
              required
            />
          </div>

          <div className="adm-field">
            <label htmlFor="new-trim-engine" className="adm-label">
              Motor Tanımı
            </label>
            <input
              id="new-trim-engine"
              name="engine"
              type="text"
              className="adm-input"
              placeholder="Örn: 1.2 E-Tech Full Hybrid"
            />
          </div>

          {/* Fuel Selector */}
          <div className="adm-field">
            <span className="adm-label">Yakıt Tipi</span>
            <div className="adm-tabs" style={{ width: '100%' }}>
              {FUEL_OPTIONS.map(({ value, label, Icon }) => (
                <button
                  key={value}
                  type="button"
                  className={`adm-tab${fuel === value ? ' adm-tab--active' : ''}`}
                  onClick={() => setFuel(value)}
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  <Icon size={13} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Gear Selector */}
          <div className="adm-field">
            <span className="adm-label">Şanzıman</span>
            <div className="adm-tabs" style={{ width: '100%' }}>
              {GEAR_OPTIONS.map((g) => (
                <button
                  key={g.value}
                  type="button"
                  className={`adm-tab${gear === g.value ? ' adm-tab--active' : ''}`}
                  onClick={() => setGear(g.value)}
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  <Settings2 size={13} />
                  <span>{g.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="adm-field">
            <label htmlFor="new-trim-hp" className="adm-label">
              Motor Gücü (BG, Opsiyonel)
            </label>
            <input
              id="new-trim-hp"
              name="powerHp"
              type="number"
              min={1}
              max={2500}
              className="adm-input"
              placeholder="Örn: 145"
            />
          </div>

          <div className="adm-field">
            <label htmlFor="new-trim-range" className="adm-label">
              WLTP Menzil (km, Elektrikli İse)
            </label>
            <input
              id="new-trim-range"
              name="wltpRangeKm"
              type="number"
              min={1}
              max={2000}
              className="adm-input"
              placeholder="Örn: 523"
            />
          </div>

          <div className="adm-field">
            <label htmlFor="new-trim-amount" className="adm-label">
              Anahtar Teslim Liste Fiyatı (₺)
            </label>
            <input
              id="new-trim-amount"
              name="amount"
              type="number"
              min={1}
              step="1"
              className="adm-input"
              placeholder="Örn: 1795000"
            />
            <span className="adm-hint">Girildiğinde paketin ilk fiyat kaydı da otomatik oluşturulur</span>
          </div>

          <div className="adm-field">
            <label htmlFor="new-trim-campaign" className="adm-label">
              Kampanyalı Fiyat (₺, Opsiyonel)
            </label>
            <input
              id="new-trim-campaign"
              name="campaignAmount"
              type="number"
              min={1}
              step="1"
              className="adm-input"
              placeholder="İndirim yoksa boş bırakın"
            />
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
          <Link href="/admin/trims" className="adm-btn">
            Vazgeç
          </Link>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={loading}>
            <Plus size={15} />
            <span>{loading ? 'Kaydediliyor...' : 'Paketi ve Fiyatı Kaydet'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
