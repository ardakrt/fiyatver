'use client';

import { useState } from 'react';
import { Heart } from 'lucide-react';
import { toggleFavorite } from '@/actions/favorites';
import { useToast } from './Toast';

interface FavoriteButtonProps {
    modelId: string;
    isInitialFavorite?: boolean;
    className?: string;
    onToggleChange?: (isFavorite: boolean) => void;
}

export default function FavoriteButton({
    modelId,
    isInitialFavorite = false,
    className = '',
    onToggleChange,
}: FavoriteButtonProps) {
    const [override, setOverride] = useState<{ base: boolean; value: boolean } | null>(null);
    const [loading, setLoading] = useState(false);
    const { showToast } = useToast();

    const isFavorite =
        override && override.base === isInitialFavorite ? override.value : isInitialFavorite;

    const handleToggle = async (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();

        if (loading) return;

        setLoading(true);
        try {
            const result = await toggleFavorite(modelId);
            if (result.error) {
                showToast(result.error, { type: 'error' });
                return;
            }

            const newStatus = result.action === 'added';
            setOverride({ base: isInitialFavorite, value: newStatus });
            onToggleChange?.(newStatus);

            if (newStatus) {
                showToast('Favorilere eklendi', { type: 'success' });
            } else {
                showToast('Favorilerden çıkarıldı', {
                    type: 'info',
                    action: {
                        label: 'Geri Al',
                        onClick: async () => {
                            // Undo removal
                            await toggleFavorite(modelId);
                            setOverride({ base: isInitialFavorite, value: true });
                            onToggleChange?.(true);
                            showToast('Geri alındı, favorilere eklendi.', { type: 'success' });
                        }
                    }
                });
            }
        } catch (err) {
            console.error('Favorite error:', err);
            showToast('Bir hata oluştu. Lütfen tekrar deneyin.', { type: 'error' });
        } finally {
            setLoading(false);
        }
    };

    return (
        <button
            type="button"
            onClick={handleToggle}
            disabled={loading}
            className={`fav-btn ${isFavorite ? 'is-fav' : ''} ${className}`}
            aria-label={isFavorite ? 'Favorilerden Çıkar' : 'Favorilere Ekle'}
        >
            <Heart
                size={18}
                fill={isFavorite ? 'currentColor' : 'none'}
                className={loading ? 'pulse' : ''}
            />

            <style jsx>{`
                .fav-btn {
                    width: 36px;
                    height: 36px;
                    border-radius: 12px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: rgba(255, 255, 255, 0.05);
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    color: var(--fg-muted);
                    cursor: pointer;
                    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                    flex-shrink: 0;
                    border: none;
                }

                .fav-btn:hover {
                    background: rgba(255, 255, 255, 0.1);
                    color: #ef4444;
                    transform: scale(1.1);
                }

                .fav-btn.is-fav {
                    color: #ef4444;
                    background: rgba(239, 68, 68, 0.1);
                    border-color: rgba(239, 68, 68, 0.2);
                }

                :global([data-theme='light']) .fav-btn {
                    background: #f3f2ee;
                    border: 1px solid rgba(24, 24, 21, 0.12);
                    color: #474641;
                }

                :global([data-theme='light']) .fav-btn:hover {
                    background: #fdecec;
                    border-color: rgba(185, 28, 28, 0.25);
                    color: #b91c1c;
                }

                :global([data-theme='light']) .fav-btn.is-fav {
                    background: #fdecec;
                    border: 1px solid rgba(185, 28, 28, 0.25);
                    color: #b91c1c;
                }

                @keyframes pulse {
                    0% { transform: scale(1); }
                    50% { transform: scale(1.2); }
                    100% { transform: scale(1); }
                }

                .pulse {
                    animation: pulse 0.6s infinite ease-in-out;
                }
            `}</style>
        </button>
    );
}
