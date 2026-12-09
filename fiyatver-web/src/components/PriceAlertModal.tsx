'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Bell, BellRing, Trash2, X, Check, LogIn } from 'lucide-react';
import { upsertPriceAlert, deletePriceAlert } from '@/actions/alerts';
import { useToast } from '@/components/Toast';
import { mutate } from 'swr';

export interface ExistingAlertInfo {
  modelId: string;
  targetPrice: number | null;
  baselinePrice: number;
}

interface PriceAlertModalProps {
  open: boolean;
  onClose: () => void;
  modelId: string;
  modelLabel: string;
  currentPrice: number;
  existingAlert?: ExistingAlertInfo | null;
  isAuthenticated: boolean;
}

const FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

export default function PriceAlertModal({
  open,
  onClose,
  modelId,
  modelLabel,
  currentPrice,
  existingAlert,
  isAuthenticated,
}: PriceAlertModalProps) {
  const { showToast } = useToast();
  const [mode, setMode] = useState<'any' | 'target'>(
    existingAlert?.targetPrice ? 'target' : 'any'
  );
  const [targetInput, setTargetInput] = useState<string>(
    existingAlert?.targetPrice
      ? String(Math.round(existingAlert.targetPrice))
      : String(Math.round(currentPrice * 0.95))
  );
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      const numericTarget =
        mode === 'target' ? Number(targetInput.replace(/[^\d]/g, '')) : null;
      if (mode === 'target' && (!numericTarget || numericTarget <= 0)) {
        showToast('Lütfen geçerli bir hedef fiyat girin.', 'error');
        setSaving(false);
        return;
      }

      const res = await upsertPriceAlert(modelId, numericTarget);
      if (res.error) {
        showToast(res.error, 'error');
        return;
      }
      await mutate('/api/alerts');
      showToast(res.message || 'Fiyat alarmı kaydedildi!', 'success');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setSaving(true);
    try {
      const res = await deletePriceAlert(modelId);
      if (res.error) {
        showToast(res.error, 'error');
        return;
      }
      await mutate('/api/alerts');
      showToast('Fiyat alarmı kaldırıldı.', 'info');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const applyDiscountPreset = (pct: number) => {
    setMode('target');
    setTargetInput(String(Math.round((currentPrice * (1 - pct)) / 1000) * 1000));
  };

  return (
    <div className="pam-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="pam-box" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="pam-close" onClick={onClose} aria-label="Kapat">
          <X size={18} />
        </button>

        <div className="pam-head">
          <div className="pam-icon">
            {existingAlert ? <BellRing size={22} /> : <Bell size={22} />}
          </div>
          <div>
            <h3>Fiyat Alarmı</h3>
            <p>{modelLabel}</p>
          </div>
        </div>

        <div className="pam-current">
          <span>Güncel Başlangıç Fiyatı</span>
          <strong>{currentPrice > 0 ? FMT.format(currentPrice) : '-'}</strong>
        </div>

        {!isAuthenticated ? (
          <div className="pam-auth">
            <p>
              Fiyat düştüğünde veya hedef fiyatına ulaştığında anında bildirim almak için
              ücretsiz hesabına giriş yap.
            </p>
            <div className="pam-auth-btns">
              <Link href="/login" className="pam-btn pam-btn--primary" onClick={onClose}>
                <LogIn size={15} /> Giriş Yap
              </Link>
              <Link href="/register" className="pam-btn pam-btn--ghost" onClick={onClose}>
                Kayıt Ol
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="pam-modes">
              <button
                type="button"
                className={`pam-mode${mode === 'any' ? ' pam-mode--on' : ''}`}
                onClick={() => setMode('any')}
              >
                <strong>Her Fiyat Düşüşünde</strong>
                <span>Resmi liste veya kampanya fiyatı düştüğünde uyar</span>
              </button>
              <button
                type="button"
                className={`pam-mode${mode === 'target' ? ' pam-mode--on' : ''}`}
                onClick={() => setMode('target')}
              >
                <strong>Hedef Fiyat Belirle</strong>
                <span>İstediğin TL seviyesinin altına inince uyar</span>
              </button>
            </div>

            {mode === 'target' && (
              <div className="pam-target">
                <label htmlFor="pam-target-input">Hedef Fiyat (TL)</label>
                <input
                  id="pam-target-input"
                  type="number"
                  min={100000}
                  step={10000}
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  placeholder="Örn: 2100000"
                />
                {currentPrice > 0 && (
                  <div className="pam-presets">
                    <button type="button" onClick={() => applyDiscountPreset(0.05)}>
                      -%5 ({FMT.format(Math.round((currentPrice * 0.95) / 1000) * 1000)})
                    </button>
                    <button type="button" onClick={() => applyDiscountPreset(0.10)}>
                      -%10 ({FMT.format(Math.round((currentPrice * 0.90) / 1000) * 1000)})
                    </button>
                    <button type="button" onClick={() => applyDiscountPreset(0.15)}>
                      -%15 ({FMT.format(Math.round((currentPrice * 0.85) / 1000) * 1000)})
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="pam-actions">
              {existingAlert && (
                <button
                  type="button"
                  className="pam-btn pam-btn--danger"
                  onClick={handleRemove}
                  disabled={saving}
                >
                  <Trash2 size={15} /> Kaldır
                </button>
              )}
              <button
                type="button"
                className="pam-btn pam-btn--primary"
                onClick={handleSave}
                disabled={saving}
              >
                <Check size={15} /> {saving ? 'Kaydediliyor...' : existingAlert ? 'Alarmı Güncelle' : 'Alarmı Kur'}
              </button>
            </div>
          </>
        )}
      </div>

      <style jsx global>{`
        .pam-backdrop {
          position: fixed;
          inset: 0;
          z-index: 1200;
          background: rgba(0, 0, 0, 0.65);
          backdrop-filter: blur(10px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 1rem;
        }
        .pam-box {
          position: relative;
          width: 100%;
          max-width: 440px;
          padding: 1.65rem;
          border-radius: 24px;
          background: var(--bg-card);
          border: 1px solid var(--border-highlight);
          box-shadow: var(--shadow-xl);
        }
        .pam-close {
          position: absolute;
          top: 1rem;
          right: 1rem;
          width: 34px;
          height: 34px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-subtle);
          color: var(--fg-secondary);
          cursor: pointer;
        }
        .pam-head {
          display: flex;
          align-items: center;
          gap: 0.85rem;
          margin-bottom: 1.15rem;
        }
        .pam-icon {
          width: 46px;
          height: 46px;
          border-radius: 14px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(16, 185, 129, 0.14);
          color: #10b981;
          border: 1px solid rgba(16, 185, 129, 0.28);
          flex-shrink: 0;
        }
        .pam-head h3 {
          font-size: 1.15rem;
          font-weight: 800;
          color: var(--fg-primary);
        }
        .pam-head p {
          font-size: 0.86rem;
          color: var(--fg-secondary);
        }
        .pam-current {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 0.75rem 1rem;
          border-radius: 14px;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-subtle);
          margin-bottom: 1rem;
          font-size: 0.84rem;
          color: var(--fg-secondary);
        }
        .pam-current strong {
          font-size: 1.02rem;
          font-weight: 800;
          color: var(--fg-primary);
        }
        .pam-modes {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 0.6rem;
          margin-bottom: 1rem;
        }
        .pam-mode {
          text-align: left;
          padding: 0.8rem 0.9rem;
          border-radius: 14px;
          background: var(--bg-glass);
          border: 1px solid var(--border-subtle);
          cursor: pointer;
          transition: all 0.15s;
        }
        .pam-mode strong {
          display: block;
          font-size: 0.84rem;
          color: var(--fg-primary);
          margin-bottom: 3px;
        }
        .pam-mode span {
          font-size: 0.72rem;
          color: var(--fg-muted);
          line-height: 1.35;
        }
        .pam-mode--on {
          background: rgba(16, 185, 129, 0.1);
          border-color: rgba(16, 185, 129, 0.45);
        }
        .pam-target {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
          margin-bottom: 1.1rem;
        }
        .pam-target label {
          font-size: 0.76rem;
          font-weight: 700;
          color: var(--fg-secondary);
        }
        .pam-target input {
          padding: 0.72rem 0.95rem;
          border-radius: 12px;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-highlight);
          color: var(--fg-primary);
          font-size: 0.95rem;
          font-weight: 700;
          outline: none;
        }
        .pam-presets {
          display: flex;
          flex-wrap: wrap;
          gap: 0.4rem;
        }
        .pam-presets button {
          padding: 0.35rem 0.65rem;
          border-radius: 8px;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-subtle);
          color: var(--fg-secondary);
          font-size: 0.72rem;
          font-weight: 650;
          cursor: pointer;
        }
        .pam-presets button:hover {
          color: #10b981;
          border-color: rgba(16, 185, 129, 0.35);
        }
        .pam-actions,
        .pam-auth-btns {
          display: flex;
          gap: 0.6rem;
          margin-top: 1rem;
        }
        .pam-auth p {
          font-size: 0.86rem;
          color: var(--fg-secondary);
          line-height: 1.5;
        }
        .pam-btn {
          flex: 1;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 0.72rem 1rem;
          border-radius: 12px;
          font-size: 0.85rem;
          font-weight: 700;
          cursor: pointer;
          text-decoration: none;
          border: 1px solid transparent;
        }
        .pam-btn--primary {
          background: #10b981;
          color: #042f20;
        }
        .pam-btn--primary:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        .pam-btn--ghost {
          background: var(--bg-glass-strong);
          border-color: var(--border-subtle);
          color: var(--fg-primary);
        }
        .pam-btn--danger {
          flex: 0 0 auto;
          background: rgba(239, 68, 68, 0.12);
          border-color: rgba(239, 68, 68, 0.3);
          color: #ef4444;
        }
        [data-theme='light'] .pam-backdrop {
          background: rgba(20, 20, 18, 0.36);
        }
        [data-theme='light'] .pam-icon {
          background: #e6f4ee;
          color: #047857;
          border-color: rgba(4, 120, 87, 0.24);
        }
        [data-theme='light'] .pam-mode--on {
          background: #e6f4ee;
          border-color: rgba(4, 120, 87, 0.42);
          color: #141412;
        }
        [data-theme='light'] .pam-presets button:hover {
          color: #047857;
          border-color: rgba(4, 120, 87, 0.35);
          background: #e6f4ee;
        }
        [data-theme='light'] .pam-btn--primary {
          background: #047857;
          color: #ffffff;
        }
        [data-theme='light'] .pam-btn--primary:hover {
          background: #065f46;
        }
        [data-theme='light'] .pam-btn--danger {
          background: #fdecec;
          border-color: rgba(185, 28, 28, 0.26);
          color: #b91c1c;
        }
      `}</style>
    </div>
  );
}
