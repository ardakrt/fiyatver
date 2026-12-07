'use client';

import { useCallback } from 'react';
import { BarChart3 } from 'lucide-react';

interface PriceChartButtonProps {
  expanded?: boolean;
  onToggle: () => void;
  size?: 'sm' | 'md';
}

export default function PriceChartButton({ expanded, onToggle, size = 'sm' }: PriceChartButtonProps) {
  const handleClick = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onToggle();
  }, [onToggle]);

  return (
    <button
      type="button"
      className={`phm-trigger phm-trigger--${size}${expanded ? ' phm-trigger--active' : ''}`}
      onClick={handleClick}
      title="Fiyat Geçmişi"
    >
      <BarChart3 size={size === 'sm' ? 13 : 15} />
      {size === 'md' && <span>Fiyat Geçmişi</span>}
    </button>
  );
}
