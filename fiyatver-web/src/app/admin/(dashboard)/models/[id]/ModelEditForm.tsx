'use client';

import { useTransition } from 'react';
import { updateModel } from '@/app/admin/(dashboard)/actions';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Save } from 'lucide-react';
import Link from 'next/link';

interface Model {
  id: string;
  name: string;
  slug: string;
  brand: {
    name: string;
  };
}

export default function ModelEditForm({ model }: { model: Model }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (formData: FormData) => {
    startTransition(async () => {
      try {
        const result = await updateModel(model.id, formData);
        if (result?.error) {
          alert(result.error);
          return;
        }
        router.push('/admin/models');
        router.refresh();
      } catch (error) {
        console.error('Failed to update model:', error);
        alert('Güncelleme başarısız oldu.');
      }
    });
  };

  return (
    <div className="form-container">
      <div className="page-header">
        <Link href="/admin/models" className="back-link">
          <ArrowLeft size={18} />
          Geri Dön
        </Link>
        <h1 className="page-title">Model Düzenle: {model.name}</h1>
      </div>

      <form action={handleSubmit} className="edit-form">
        <div className="form-group">
          <label htmlFor="name">Marka</label>
          <input aria-label='Girdi alanı'
            type="text"
            defaultValue={model.brand.name}
            className="form-input"
            disabled
            style={{ opacity: 0.6, cursor: 'not-allowed' }}
          />
          <small className="form-hint">Marka şu an değiştirilemiyor.</small>
        </div>

        <div className="form-group">
          <label htmlFor="name">Model Adı</label>
          <input aria-label='Girdi alanı'
            type="text"
            id="name"
            name="name"
            defaultValue={model.name}
            className="form-input"
            required
          />
        </div>

        <div className="form-group">
          <label htmlFor="slug">Slug (URL Kısmı)</label>
          <input aria-label='Girdi alanı'
            type="text"
            id="slug"
            name="slug"
            defaultValue={model.slug}
            className="form-input"
            required
          />
        </div>

        <div className="form-actions">
          <button type="submit" className="btn-save" disabled={isPending}>
            <Save size={18} />
            {isPending ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
          </button>
        </div>
      </form>


    </div>
  );
}
