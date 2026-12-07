'use client';

import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { toggleFavorite } from '@/actions/favorites';
import {
  FAVORITES_CHANGED_EVENT,
  isGuestFavorite,
  toggleGuestFavorite,
} from '@/lib/guest-favorites';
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
  const [guestFav, setGuestFav] = useState(false);
  const [loading, setLoading] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    const syncGuest = () => {
      setGuestFav(isGuestFavorite(modelId));
    };
    syncGuest();
    window.addEventListener(FAVORITES_CHANGED_EVENT, syncGuest);
    window.addEventListener('storage', syncGuest);
    return () => {
      window.removeEventListener(FAVORITES_CHANGED_EVENT, syncGuest);
      window.removeEventListener('storage', syncGuest);
    };
  }, [modelId]);

  const isFavorite =
    override && override.base === isInitialFavorite
      ? override.value
      : isInitialFavorite || guestFav;

  const handleToggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (loading) return;

    setLoading(true);
    try {
      const result = await toggleFavorite(modelId);

      if (result.requiresAuth) {
        const guestRes = toggleGuestFavorite(modelId);
        const newStatus = guestRes.action === 'added';
        setGuestFav(newStatus);
        setOverride({ base: isInitialFavorite, value: newStatus });
        onToggleChange?.(newStatus);

        if (newStatus) {
          showToast('Garajınıza kaydedildi (Yerel)', { type: 'success' });
        } else {
          showToast('Garajınızdan çıkarıldı', {
            type: 'info',
            action: {
              label: 'Geri Al',
              onClick: () => {
                toggleGuestFavorite(modelId);
                setGuestFav(true);
                setOverride({ base: isInitialFavorite, value: true });
                onToggleChange?.(true);
              },
            },
          });
        }
        return;
      }

      if (result.error) {
        showToast(result.error, { type: 'error' });
        return;
      }

      const newStatus = result.action === 'added';
      setOverride({ base: isInitialFavorite, value: newStatus });
      onToggleChange?.(newStatus);
      window.dispatchEvent(new Event(FAVORITES_CHANGED_EVENT));

      if (newStatus) {
        showToast('Favorilere eklendi', { type: 'success' });
      } else {
        showToast('Favorilerden çıkarıldı', {
          type: 'info',
          action: {
            label: 'Geri Al',
            onClick: async () => {
              await toggleFavorite(modelId);
              setOverride({ base: isInitialFavorite, value: true });
              onToggleChange?.(true);
              window.dispatchEvent(new Event(FAVORITES_CHANGED_EVENT));
              showToast('Geri alındı, favorilere eklendi.', { type: 'success' });
            },
          },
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
      aria-pressed={isFavorite}
    >
      <Heart
        size={17}
        fill={isFavorite ? 'currentColor' : 'none'}
        className={loading ? 'pulse' : ''}
      />

      <style jsx>{`
        .fav-btn {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.1);
          color: var(--fg-muted);
          cursor: pointer;
          transition: background-color 0.18s ease, border-color 0.18s ease, color 0.18s ease, transform 0.15s ease;
          flex-shrink: 0;
        }

        .fav-btn:hover {
          background: rgba(239, 68, 68, 0.12);
          border-color: rgba(239, 68, 68, 0.28);
          color: #ef4444;
          transform: scale(1.06);
        }

        .fav-btn.is-fav {
          color: #ef4444;
          background: rgba(239, 68, 68, 0.12);
          border-color: rgba(239, 68, 68, 0.26);
        }

        :global([data-theme='light']) .fav-btn {
          background: #f3f2ee;
          border: 1px solid rgba(24, 24, 21, 0.12);
          color: #474641;
        }

        :global([data-theme='light']) .fav-btn:hover,
        :global([data-theme='light']) .fav-btn.is-fav {
          background: #fdecec;
          border-color: rgba(185, 28, 28, 0.28);
          color: #b91c1c;
        }

        @keyframes pulse {
          0% { transform: scale(1); }
          50% { transform: scale(1.16); }
          100% { transform: scale(1); }
        }

        .pulse {
          animation: pulse 0.6s infinite ease-in-out;
        }
      `}</style>
    </button>
  );
}
