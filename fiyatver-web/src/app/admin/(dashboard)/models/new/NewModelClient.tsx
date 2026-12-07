'use client';

import { useState } from 'react';
import { createModel } from '../../actions';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

interface Brand {
    id: string;
    name: string;
}

export default function NewModelClient({ brands }: { brands: Brand[] }) {
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const slugify = (text: string) =>
        text.toLowerCase().replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g')
            .replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ı/g, 'i').replace(/İ/g, 'i')
            .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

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
        <div>
            <div className="page-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <Link href="/admin/models" className="btn-back">
                        <ArrowLeft size={18} />
                    </Link>
                    <h1 className="page-title">Yeni Model</h1>
                </div>
            </div>

            <div className="form-card">
                {error && <div className="form-error">{error}</div>}
                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label className="form-label">Marka</label>
                        <select name="brandId" aria-label="Marka Seçin" className="form-input" required>
                            <option value="">Marka Seçin</option>
                            {brands.map(b => (
                                <option key={b.id} value={b.id}>{b.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Model Adı</label>
                        <input aria-label='Girdi alanı'
                            name="name"
                            type="text"
                            className="form-input"
                            placeholder="Örn: Corolla"
                            required
                            onChange={(e) => {
                                const slugInput = e.target.form?.querySelector('input[name="slug"]') as HTMLInputElement;
                                if (slugInput) slugInput.value = slugify(e.target.value);
                            }}
                        />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Slug</label>
                        <input aria-label='Girdi alanı'
                            name="slug"
                            type="text"
                            className="form-input"
                            placeholder="Örn: corolla"
                            required
                        />
                    </div>
                    <div className="form-actions">
                        <Link href="/admin/models" className="btn-cancel">İptal</Link>
                        <button type="submit" className="btn-submit" disabled={loading}>
                            {loading ? 'Kaydediliyor...' : 'Model Oluştur'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
